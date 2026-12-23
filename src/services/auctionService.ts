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
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db as primaryDb, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AuctionBidEntry,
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
export const ANTI_SNIPE_THRESHOLD_MS = 30_000;
export const ANTI_SNIPE_EXTENSION_MS = 30_000;
export const MAX_BID_HISTORY_ITEMS = 20;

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

function normalizeBidHistory(raw: unknown): AuctionBidEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === 'object'))
    .slice(-MAX_BID_HISTORY_ITEMS)
    .map((entry) => ({
      clubId: String(entry.clubId || ''),
      clubName: String(entry.clubName || 'Club'),
      clubShort: String(entry.clubShort || 'FC'),
      bidderUid: String(entry.bidderUid || ''),
      amount: Number(entry.amount || 0),
      atMs: Number(entry.atMs || Date.now()),
      wasAntiSnipe: Boolean(entry.wasAntiSnipe),
    }));
}

function mapAuctionDoc(docId: string, data: Record<string, unknown>): PlayerAuctionRecord {
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  const createdAtMs = created?.toMillis?.() || Date.now();
  const endsAtMsRaw = typeof data.endsAtMs === 'number' && Number.isFinite(data.endsAtMs) ? data.endsAtMs : null;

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
    buyNowPrice: typeof data.buyNowPrice === 'number' && data.buyNowPrice > 0 ? data.buyNowPrice : null,
    highestBidderClubId: data.highestBidderClubId ? String(data.highestBidderClubId) : null,
    highestBidderClubName: data.highestBidderClubName ? String(data.highestBidderClubName) : null,
    highestBidderClubShort: data.highestBidderClubShort ? String(data.highestBidderClubShort) : null,
    highestBidderUid: data.highestBidderUid ? String(data.highestBidderUid) : null,
    bidCount: Number(data.bidCount || 0),
    bidHistory: normalizeBidHistory(data.bidHistory),
    antiSnipeCount: typeof data.antiSnipeCount === 'number' ? data.antiSnipeCount : 0,
    status: (data.status || 'ACTIVE') as AuctionStatus,
    postedByUid: String(data.postedByUid || ''),
    postedByName: String(data.postedByName || 'Admin'),
    endsAtLabel: data.endsAtLabel ? String(data.endsAtLabel) : null,
    endsAtMs: endsAtMsRaw,
    isSandbox: false,
    createdAtMs,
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
    durationMinutes?: number;
    buyNowPrice?: number | null;
    endsAtLabel?: string;
    postedByUid: string;
    postedByName: string;
    isSandbox?: boolean;
  }
): Promise<PlayerAuctionRecord> {
  const id = sanitizeId(`auc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const startPrice = clampMoney(params.startingPrice, 50, 50000);
  const minInc = clampMoney(params.minIncrement || 50, 10, 5000);
  const durationMins = Math.max(1, Math.min(1440, Math.round(params.durationMinutes || 15)));
  const now = Date.now();
  const endsAtMs = now + durationMins * 60_000;
  const buyNow =
    params.buyNowPrice && params.buyNowPrice > startPrice
      ? clampMoney(params.buyNowPrice, startPrice + minInc, 50000)
      : null;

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
    buyNowPrice: buyNow,
    highestBidderClubId: null,
    highestBidderClubName: null,
    highestBidderClubShort: null,
    highestBidderUid: null,
    bidCount: 0,
    bidHistory: [],
    antiSnipeCount: 0,
    status: 'ACTIVE',
    postedByUid: params.postedByUid,
    postedByName: truncateString(params.postedByName, 60) || 'Admin',
    endsAtLabel: params.endsAtLabel ? truncateString(params.endsAtLabel, 40) : `${durationMins}m Live Round`,
    endsAtMs,
    isSandbox: Boolean(params.isSandbox),
    createdAtMs: now,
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
      buyNowPrice: record.buyNowPrice,
      highestBidderClubId: null,
      highestBidderClubName: null,
      highestBidderClubShort: null,
      highestBidderUid: null,
      bidCount: 0,
      bidHistory: [],
      antiSnipeCount: 0,
      status: 'ACTIVE',
      postedByUid: record.postedByUid,
      postedByName: record.postedByName,
      endsAtLabel: record.endsAtLabel,
      endsAtMs: record.endsAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `auctions/${id}`);
  }
}

export interface PlaceBidResult {
  updated: PlayerAuctionRecord;
  previousHighestBidderUid: string | null;
  wasAntiSnipe: boolean;
}

export async function placeAuctionBidRecord(
  targetDb: Firestore,
  auction: PlayerAuctionRecord,
  club: Club,
  bidderUid: string,
  bidAmount: number,
  availableBudget: number
): Promise<PlaceBidResult> {
  const safeBid = roundMoney(bidAmount);
  if (safeBid > availableBudget) {
    throw new Error(`Insufficient available budget (৳${availableBudget} unlocked after escrow).`);
  }

  const now = Date.now();
  const buildEntry = (wasAntiSnipe: boolean): AuctionBidEntry => ({
    clubId: sanitizeId(club.id),
    clubName: truncateString(club.name, 60) || 'Club',
    clubShort: club.shortCode.slice(0, 6),
    bidderUid: truncateString(bidderUid, 128),
    amount: safeBid,
    atMs: now,
    wasAntiSnipe,
  });

  if (auction.isSandbox) {
    if (auction.status !== 'ACTIVE') {
      throw new Error('This auction is no longer active.');
    }
    if (auction.endsAtMs && now > auction.endsAtMs) {
      throw new Error('Auction countdown has ended. Waiting for settlement.');
    }
    const nextMin =
      auction.bidCount === 0
        ? auction.startingPrice
        : roundMoney(auction.currentBid + auction.minIncrement);
    if (safeBid < nextMin) {
      throw new Error(`Bid must be at least ৳${nextMin}.`);
    }

    const prevUid = auction.highestBidderUid && auction.highestBidderUid !== bidderUid
      ? auction.highestBidderUid
      : null;
    const remaining = auction.endsAtMs ? auction.endsAtMs - now : null;
    const wasAntiSnipe = remaining != null && remaining > 0 && remaining <= ANTI_SNIPE_THRESHOLD_MS;
    const nextEndsAtMs = wasAntiSnipe ? now + ANTI_SNIPE_EXTENSION_MS : auction.endsAtMs ?? null;
    const nextHistory = [...(auction.bidHistory || []), buildEntry(wasAntiSnipe)].slice(-MAX_BID_HISTORY_ITEMS);

    const updated: PlayerAuctionRecord = {
      ...auction,
      currentBid: safeBid,
      highestBidderClubId: club.id,
      highestBidderClubName: club.name,
      highestBidderClubShort: club.shortCode,
      highestBidderUid: bidderUid,
      bidCount: auction.bidCount + 1,
      bidHistory: nextHistory,
      endsAtMs: nextEndsAtMs,
      antiSnipeCount: (auction.antiSnipeCount || 0) + (wasAntiSnipe ? 1 : 0),
    };
    const list = loadLocalAuctions();
    saveLocalAuctions(list.map((a) => (a.id === auction.id ? updated : a)));
    return { updated, previousHighestBidderUid: prevUid, wasAntiSnipe };
  }

  // Atomic Firestore transaction to prevent race conditions & handle Anti-Sniping (+30s)
  try {
    const auctionRef = doc(targetDb, 'auctions', auction.id);
    return await runTransaction(targetDb, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) {
        throw new Error('Auction no longer exists.');
      }
      const live = mapAuctionDoc(snap.id, snap.data());
      if (live.status !== 'ACTIVE') {
        throw new Error('Auction has already closed.');
      }
      if (live.endsAtMs && now > live.endsAtMs) {
        throw new Error('Auction countdown has ended. Waiting for settlement.');
      }
      const nextMin =
        live.bidCount === 0
          ? live.startingPrice
          : roundMoney(live.currentBid + live.minIncrement);
      if (safeBid < nextMin) {
        throw new Error(`Another club just bid higher! Minimum bid is now ৳${nextMin}.`);
      }

      const prevUid =
        live.highestBidderUid && live.highestBidderUid !== bidderUid
          ? live.highestBidderUid
          : null;
      const remaining = live.endsAtMs ? live.endsAtMs - now : null;
      const wasAntiSnipe = remaining != null && remaining > 0 && remaining <= ANTI_SNIPE_THRESHOLD_MS;
      const nextEndsAtMs = wasAntiSnipe ? now + ANTI_SNIPE_EXTENSION_MS : live.endsAtMs ?? null;
      const nextAntiSnipeCount = (live.antiSnipeCount || 0) + (wasAntiSnipe ? 1 : 0);
      const nextHistory = [...(live.bidHistory || []), buildEntry(wasAntiSnipe)].slice(-MAX_BID_HISTORY_ITEMS);

      const updated: PlayerAuctionRecord = {
        ...live,
        currentBid: safeBid,
        highestBidderClubId: club.id,
        highestBidderClubName: club.name,
        highestBidderClubShort: club.shortCode,
        highestBidderUid: bidderUid,
        bidCount: live.bidCount + 1,
        bidHistory: nextHistory,
        endsAtMs: nextEndsAtMs,
        antiSnipeCount: nextAntiSnipeCount,
      };

      tx.update(auctionRef, {
        currentBid: updated.currentBid,
        highestBidderClubId: updated.highestBidderClubId,
        highestBidderClubName: updated.highestBidderClubName,
        highestBidderClubShort: updated.highestBidderClubShort,
        highestBidderUid: updated.highestBidderUid,
        bidCount: updated.bidCount,
        bidHistory: updated.bidHistory,
        endsAtMs: updated.endsAtMs,
        antiSnipeCount: updated.antiSnipeCount,
        updatedAt: serverTimestamp(),
      });

      return { updated, previousHighestBidderUid: prevUid, wasAntiSnipe };
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Minimum bid') || error.message.includes('closed') || error.message.includes('countdown'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `auctions/${auction.id}`);
  }
}

export async function buyNowAuctionRecord(
  targetDb: Firestore,
  auction: PlayerAuctionRecord,
  club: Club,
  bidderUid: string
): Promise<PlayerAuctionRecord> {
  if (!auction.buyNowPrice || auction.buyNowPrice <= 0) {
    throw new Error('Buy Now is unavailable for this auction.');
  }
  const price = roundMoney(auction.buyNowPrice);
  const now = Date.now();
  const entry: AuctionBidEntry = {
    clubId: sanitizeId(club.id),
    clubName: truncateString(club.name, 60) || 'Club',
    clubShort: club.shortCode.slice(0, 4),
    bidderUid: truncateString(bidderUid, 128),
    amount: price,
    atMs: now,
    wasAntiSnipe: false,
  };

  if (auction.isSandbox) {
    if (auction.status !== 'ACTIVE') {
      throw new Error('This auction is no longer active.');
    }
    const updated: PlayerAuctionRecord = {
      ...auction,
      currentBid: price,
      highestBidderClubId: club.id,
      highestBidderClubName: club.name,
      highestBidderClubShort: club.shortCode,
      highestBidderUid: bidderUid,
      bidCount: auction.bidCount + 1,
      bidHistory: [...(auction.bidHistory || []), entry].slice(-MAX_BID_HISTORY_ITEMS),
      status: 'SOLD',
    };
    const list = loadLocalAuctions();
    saveLocalAuctions(list.map((a) => (a.id === auction.id ? updated : a)));
    return updated;
  }

  try {
    const auctionRef = doc(targetDb, 'auctions', auction.id);
    return await runTransaction(targetDb, async (tx) => {
      const snap = await tx.get(auctionRef);
      if (!snap.exists()) {
        throw new Error('Auction no longer exists.');
      }
      const live = mapAuctionDoc(snap.id, snap.data());
      if (live.status !== 'ACTIVE') {
        throw new Error('Auction has already closed.');
      }
      if (!live.buyNowPrice || live.buyNowPrice <= 0) {
        throw new Error('Buy Now is unavailable for this auction.');
      }
      const liveBuyNow = roundMoney(live.buyNowPrice);
      const nextHistory = [...(live.bidHistory || []), { ...entry, amount: liveBuyNow }].slice(
        -MAX_BID_HISTORY_ITEMS
      );
      const updated: PlayerAuctionRecord = {
        ...live,
        currentBid: liveBuyNow,
        highestBidderClubId: club.id,
        highestBidderClubName: club.name,
        highestBidderClubShort: club.shortCode,
        highestBidderUid: bidderUid,
        bidCount: live.bidCount + 1,
        bidHistory: nextHistory,
        status: 'SOLD',
      };
      tx.update(auctionRef, {
        currentBid: updated.currentBid,
        highestBidderClubId: updated.highestBidderClubId,
        highestBidderClubName: updated.highestBidderClubName,
        highestBidderClubShort: updated.highestBidderClubShort,
        highestBidderUid: updated.highestBidderUid,
        bidCount: updated.bidCount,
        bidHistory: updated.bidHistory,
        status: 'SOLD',
        updatedAt: serverTimestamp(),
      });
      return updated;
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('closed') || error.message.includes('unavailable'))) {
      throw error;
    }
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
