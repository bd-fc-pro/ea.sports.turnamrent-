import {
  collection,
  doc,
  documentId,
  DocumentSnapshot,
  Firestore,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryConstraint,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db as primaryDb, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AuctionStatus,
  CardTier,
  Club,
  Player,
  PlayerAuctionRecord,
  Position,
} from '../types/league';
import { clampMoney, roundMoney, sanitizeId, sanitizePlayerPhotoUrl, truncateString } from '../utils/validation';

const LOCAL_AUCTIONS_KEY = 'bd_fc_pro_local_auctions_v1';
export const ACTIVE_AUCTIONS_LIMIT = 20;
export const PAST_AUCTIONS_PAGE_SIZE = 10;

export function loadLocalAuctions(): PlayerAuctionRecord[] {
  try {
    const raw = window.localStorage.getItem(LOCAL_AUCTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PlayerAuctionRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAuctions(list: PlayerAuctionRecord[]): void {
  try {
    window.localStorage.setItem(LOCAL_AUCTIONS_KEY, JSON.stringify(list));
  } catch {
    // Ignore local storage quota errors
  }
}

function mapAuctionDoc(docId: string, data: Record<string, unknown>): PlayerAuctionRecord {
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id: String(data.id || docId),
    playerId: String(data.playerId || ''),
    playerName: String(data.playerName || 'Player'),
    playerOvr: Number(data.playerOvr || 100),
    playerPosition: (data.playerPosition || 'ATT') as Position,
    playerTier: (data.playerTier || 'PRO') as CardTier,
    playerPhotoUrl: data.playerPhotoUrl ? String(data.playerPhotoUrl) : null,
    startingPrice: Number(data.startingPrice || 200),
    currentBid: Number(data.currentBid || data.startingPrice || 200),
    minIncrement: Number(data.minIncrement || 50),
    highestBidderClubId: data.highestBidderClubId ? String(data.highestBidderClubId) : null,
    highestBidderClubName: data.highestBidderClubName ? String(data.highestBidderClubName) : null,
    highestBidderClubShort: data.highestBidderClubShort ? String(data.highestBidderClubShort) : null,
    highestBidderUid: data.highestBidderUid ? String(data.highestBidderUid) : null,
    bidCount: Number(data.bidCount || 0),
    status: (data.status || 'ACTIVE') as AuctionStatus,
    postedByUid: String(data.postedByUid || ''),
    postedByName: String(data.postedByName || 'Admin'),
    endsAtLabel: data.endsAtLabel ? String(data.endsAtLabel) : null,
    isSandbox: false,
    createdAtMs: created?.toMillis?.() || Date.now(),
  };
}

export function subscribeCloudAuctions(
  targetDb: Firestore = primaryDb,
  onUpdate: (items: PlayerAuctionRecord[]) => void
): () => void {
  const q = query(
    collection(targetDb, 'auctions'),
    where('status', '==', 'ACTIVE'),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(ACTIVE_AUCTIONS_LIMIT)
  );
  return onSnapshot(
    q,
    (snap) => {
      onUpdate(snap.docs.map((d) => mapAuctionDoc(d.id, d.data())));
    },
    (err) => {
      console.warn('Auctions subscription notice:', err);
    }
  );
}

export async function fetchPastAuctionsPage(
  targetDb: Firestore,
  uid: string,
  isAdmin: boolean,
  cursorDoc: DocumentSnapshot | null = null,
  pageSize = PAST_AUCTIONS_PAGE_SIZE
): Promise<{
  items: PlayerAuctionRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  try {
    const constraints: QueryConstraint[] = isAdmin
      ? [
          where('status', 'in', ['SOLD', 'CANCELLED']),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
        ]
      : [
          where('highestBidderUid', '==', uid),
          where('status', 'in', ['SOLD', 'CANCELLED']),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
        ];

    if (cursorDoc) {
      constraints.push(startAfter(cursorDoc));
    }
    constraints.push(limit(pageSize));

    const snap = await getDocs(query(collection(targetDb, 'auctions'), ...constraints));
    return {
      items: snap.docs.map((d) => mapAuctionDoc(d.id, d.data())),
      lastDoc: snap.docs[snap.docs.length - 1] || null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'auctions');
  }
}

export async function createPlayerAuctionRecord(
  targetDb: Firestore,
  params: {
    player: Player;
    startingPrice: number;
    minIncrement: number;
    endsAtLabel?: string;
    postedByUid: string;
    postedByName: string;
    isSandbox?: boolean;
  }
): Promise<PlayerAuctionRecord> {
  const id = sanitizeId(`auc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const startPrice = clampMoney(params.startingPrice, 50, 50000);
  const minInc = clampMoney(params.minIncrement || 50, 10, 5000);
  const record: PlayerAuctionRecord = {
    id,
    playerId: sanitizeId(params.player.id),
    playerName: truncateString(params.player.name, 60) || 'Player',
    playerOvr: Math.max(50, Math.min(130, Math.round(params.player.ovr))),
    playerPosition: params.player.position,
    playerTier: params.player.tier,
    playerPhotoUrl: sanitizePlayerPhotoUrl(params.player.photoUrl),
    startingPrice: startPrice,
    currentBid: startPrice,
    minIncrement: minInc,
    highestBidderClubId: null,
    highestBidderClubName: null,
    highestBidderClubShort: null,
    highestBidderUid: null,
    bidCount: 0,
    status: 'ACTIVE',
    postedByUid: params.postedByUid,
    postedByName: truncateString(params.postedByName, 60) || 'Admin',
    endsAtLabel: params.endsAtLabel ? truncateString(params.endsAtLabel, 40) : 'Live Round',
    isSandbox: Boolean(params.isSandbox),
    createdAtMs: Date.now(),
  };

  if (params.isSandbox) {
    const existing = loadLocalAuctions();
    saveLocalAuctions([record, ...existing]);
    return record;
  }

  try {
    await setDoc(doc(targetDb, 'auctions', id), {
      id: record.id,
      playerId: record.playerId,
      playerName: record.playerName,
      playerOvr: record.playerOvr,
      playerPosition: record.playerPosition,
      playerTier: record.playerTier,
      playerPhotoUrl: record.playerPhotoUrl,
      startingPrice: record.startingPrice,
      currentBid: record.currentBid,
      minIncrement: record.minIncrement,
      highestBidderClubId: null,
      highestBidderClubName: null,
      highestBidderClubShort: null,
      highestBidderUid: null,
      bidCount: 0,
      status: 'ACTIVE',
      postedByUid: record.postedByUid,
      postedByName: record.postedByName,
      endsAtLabel: record.endsAtLabel,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auctions/${id}`);
  }
}

export async function placeAuctionBidRecord(
  targetDb: Firestore,
  auction: PlayerAuctionRecord,
  club: Club,
  bidderUid: string,
  bidAmount: number
): Promise<PlayerAuctionRecord> {
  const safeBid = roundMoney(bidAmount);
  const nextMin =
    auction.bidCount === 0
      ? auction.startingPrice
      : roundMoney(auction.currentBid + auction.minIncrement);

  if (safeBid < nextMin) {
    throw new Error(`Bid must be at least ৳${nextMin}.`);
  }
  if (safeBid > club.budget) {
    throw new Error(`Insufficient club budget (৳${club.budget} available).`);
  }

  const updated: PlayerAuctionRecord = {
    ...auction,
    currentBid: safeBid,
    highestBidderClubId: club.id,
    highestBidderClubName: club.name,
    highestBidderClubShort: club.shortCode,
    highestBidderUid: bidderUid,
    bidCount: auction.bidCount + 1,
  };

  if (auction.isSandbox) {
    const list = loadLocalAuctions();
    saveLocalAuctions(list.map((a) => (a.id === auction.id ? updated : a)));
    return updated;
  }

  try {
    await updateDoc(doc(targetDb, 'auctions', auction.id), {
      currentBid: updated.currentBid,
      highestBidderClubId: updated.highestBidderClubId,
      highestBidderClubName: updated.highestBidderClubName,
      highestBidderClubShort: updated.highestBidderClubShort,
      highestBidderUid: updated.highestBidderUid,
      bidCount: updated.bidCount,
      updatedAt: serverTimestamp(),
    });
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `auctions/${auction.id}`);
  }
}

export async function finalizeAuctionStatusRecord(
  targetDb: Firestore,
  auction: PlayerAuctionRecord,
  status: 'SOLD' | 'CANCELLED'
): Promise<PlayerAuctionRecord> {
  const updated: PlayerAuctionRecord = {
    ...auction,
    status,
  };

  if (auction.isSandbox) {
    const list = loadLocalAuctions();
    saveLocalAuctions(list.map((a) => (a.id === auction.id ? updated : a)));
    return updated;
  }

  try {
    await updateDoc(doc(targetDb, 'auctions', auction.id), {
      status,
      updatedAt: serverTimestamp(),
    });
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `auctions/${auction.id}`);
  }
}
