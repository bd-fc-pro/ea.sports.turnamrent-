import {
  collection,
  doc,
  Firestore,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db as primaryDb, handleFirestoreError, OperationType } from '../lib/firebase';
import { Club, Player } from '../types/league';
import {
  ClubTieBoardRecord,
  ClubTieRecord,
  ClubTieStatus,
} from '../types/tournament';
import { sanitizeId, truncateString } from '../utils/validation';

const LOCAL_TIES_KEY = 'bd_fc_pro_club_ties_v1';

interface LocalTieStore {
  ties: ClubTieRecord[];
  boards: Record<string, ClubTieBoardRecord[]>;
}

function makeSeedClubTieStore(): LocalTieStore {
  const tieId = 'tie-demo-dht-ctm';
  const tie: ClubTieRecord = {
    id: tieId,
    tieCode: 'TIE-5V51',
    title: 'Matchday 1 · Dhaka Titans vs Chittagong Mariners',
    matchday: 1,
    creatorUid: 'seed-admin',
    homeClubId: 'dhaka-titans',
    homeClubName: 'Dhaka Titans FC',
    homeShortCode: 'DHT',
    homeManagerUid: null,
    homeCaptainUid: null,
    homeCaptainName: 'Tanvir Ahmed',
    awayClubId: 'ctg-mariners',
    awayClubName: 'Chittagong Mariners',
    awayShortCode: 'CTM',
    awayManagerUid: null,
    awayCaptainUid: null,
    awayCaptainName: 'Sajib Hasan',
    homeActiveIds: ['p-dht-1', 'p-dht-2', 'p-dht-3', 'p-dht-4', 'p-dht-5'],
    homeBenchId: 'p-dht-6',
    homeDeployed: false,
    awayActiveIds: ['p-ctm-1', 'p-ctm-2', 'p-ctm-3', 'p-ctm-4', 'p-ctm-5'],
    awayBenchId: 'p-ctm-6',
    awayDeployed: false,
    pairingOrderAwayIds: ['p-ctm-1', 'p-ctm-2', 'p-ctm-3', 'p-ctm-4', 'p-ctm-5'],
    status: 'LINEUP_OPEN',
    homeWins: 0,
    awayWins: 0,
    winnerClubId: null,
    isSandbox: true,
    createdAtMs: Date.now() - 1800_000,
  };

  return {
    ties: [tie],
    boards: {
      [tieId]: [],
    },
  };
}

export function loadLocalTieStore(): LocalTieStore {
  try {
    const raw = window.localStorage.getItem(LOCAL_TIES_KEY);
    if (!raw) {
      const seeded = makeSeedClubTieStore();
      saveLocalTieStore(seeded);
      return seeded;
    }
    const parsed = JSON.parse(raw) as LocalTieStore;
    if (!parsed || !Array.isArray(parsed.ties)) {
      const seeded = makeSeedClubTieStore();
      saveLocalTieStore(seeded);
      return seeded;
    }
    return parsed;
  } catch {
    return makeSeedClubTieStore();
  }
}

export function saveLocalTieStore(store: LocalTieStore): void {
  try {
    window.localStorage.setItem(LOCAL_TIES_KEY, JSON.stringify(store));
  } catch {
    // Ignore quota errors
  }
}

function generateTieCode(): string {
  const num = Math.floor(1000 + Math.random() * 8999);
  return `TIE-${num}`;
}

export function subscribeCloudClubTies(
  targetDb: Firestore = primaryDb,
  onUpdate: (ties: ClubTieRecord[]) => void
): () => void {
  const q = query(
    collection(targetDb, 'clubTies'),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: ClubTieRecord[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          tieCode: String(data.tieCode || 'TIE-0000'),
          title: String(data.title || 'Club 5v5 Tie'),
          matchday: Number(data.matchday || 1),
          tournamentId: data.tournamentId ? String(data.tournamentId) : null,
          creatorUid: String(data.creatorUid || ''),
          homeClubId: String(data.homeClubId || ''),
          homeClubName: String(data.homeClubName || 'Home Club'),
          homeShortCode: String(data.homeShortCode || 'HOM'),
          homeManagerUid: data.homeManagerUid ? String(data.homeManagerUid) : null,
          homeCaptainUid: data.homeCaptainUid ? String(data.homeCaptainUid) : null,
          homeCaptainName: String(data.homeCaptainName || 'Captain'),
          awayClubId: String(data.awayClubId || ''),
          awayClubName: String(data.awayClubName || 'Away Club'),
          awayShortCode: String(data.awayShortCode || 'AWY'),
          awayManagerUid: data.awayManagerUid ? String(data.awayManagerUid) : null,
          awayCaptainUid: data.awayCaptainUid ? String(data.awayCaptainUid) : null,
          awayCaptainName: String(data.awayCaptainName || 'Captain'),
          homeActiveIds: Array.isArray(data.homeActiveIds) ? data.homeActiveIds.map(String) : [],
          homeBenchId: data.homeBenchId ? String(data.homeBenchId) : null,
          homeDeployed: Boolean(data.homeDeployed),
          awayActiveIds: Array.isArray(data.awayActiveIds) ? data.awayActiveIds.map(String) : [],
          awayBenchId: data.awayBenchId ? String(data.awayBenchId) : null,
          awayDeployed: Boolean(data.awayDeployed),
          pairingOrderAwayIds: Array.isArray(data.pairingOrderAwayIds)
            ? data.pairingOrderAwayIds.map(String)
            : [],
          status: (data.status || 'LINEUP_OPEN') as ClubTieStatus,
          homeWins: Number(data.homeWins || 0),
          awayWins: Number(data.awayWins || 0),
          winnerClubId: data.winnerClubId ? String(data.winnerClubId) : null,
          isSandbox: false,
          createdAtMs: data.createdAt?.toMillis?.() || Date.now(),
        };
      });
      onUpdate(list);
    },
    (err) => {
      console.warn('clubTies subscription notice:', err);
    }
  );
}

export async function fetchClubTieBoards(
  targetDb: Firestore,
  tieId: string,
  isSandbox?: boolean
): Promise<ClubTieBoardRecord[]> {
  if (isSandbox) {
    const store = loadLocalTieStore();
    return [...(store.boards[tieId] || [])].sort((a, b) => a.boardNumber - b.boardNumber);
  }
  try {
    const snap = await getDocs(query(collection(targetDb, 'clubTies', tieId, 'boards'), limit(10)));
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          tieId: String(data.tieId || tieId),
          boardNumber: Number(data.boardNumber || 1) as 1 | 2 | 3 | 4 | 5,
          homePlayerId: String(data.homePlayerId || ''),
          homePlayerName: String(data.homePlayerName || 'Home Player'),
          homePlayerUid: data.homePlayerUid ? String(data.homePlayerUid) : null,
          awayPlayerId: String(data.awayPlayerId || ''),
          awayPlayerName: String(data.awayPlayerName || 'Away Player'),
          awayPlayerUid: data.awayPlayerUid ? String(data.awayPlayerUid) : null,
          homeScore: typeof data.homeScore === 'number' ? data.homeScore : null,
          awayScore: typeof data.awayScore === 'number' ? data.awayScore : null,
          status: (data.status || 'scheduled') as ClubTieBoardRecord['status'],
          reportedByUid: data.reportedByUid ? String(data.reportedByUid) : null,
          disputedByUid: data.disputedByUid ? String(data.disputedByUid) : null,
          disputeReason: data.disputeReason ? String(data.disputeReason) : null,
          proofSummary: data.proofSummary ? String(data.proofSummary) : null,
          resolvedByUid: data.resolvedByUid ? String(data.resolvedByUid) : null,
          winnerSide: (data.winnerSide || null) as ClubTieBoardRecord['winnerSide'],
          isSandbox: false,
        };
      })
      .sort((a, b) => a.boardNumber - b.boardNumber);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `clubTies/${tieId}/boards`);
  }
}

export async function createClubTieRecord(
  targetDb: Firestore,
  creatorUid: string,
  params: {
    title: string;
    matchday: number;
    homeClub: Club;
    awayClub: Club;
    allPlayers: Player[];
    isSandbox?: boolean;
  }
): Promise<ClubTieRecord> {
  const tieId = sanitizeId(`tie-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const tieCode = generateTieCode();

  const homeCap = params.allPlayers.find((p) => p.id === params.homeClub.captainId);
  const awayCap = params.allPlayers.find((p) => p.id === params.awayClub.captainId);

  const record: ClubTieRecord = {
    id: tieId,
    tieCode,
    title:
      truncateString(params.title.trim(), 80) ||
      `MD ${params.matchday} · ${params.homeClub.shortCode} vs ${params.awayClub.shortCode}`,
    matchday: Math.max(1, Math.min(50, Math.round(params.matchday || 1))),
    tournamentId: null,
    creatorUid,
    homeClubId: params.homeClub.id,
    homeClubName: params.homeClub.name,
    homeShortCode: params.homeClub.shortCode,
    homeManagerUid: params.homeClub.ownerUid || creatorUid,
    homeCaptainUid: params.homeClub.captainUid || params.homeClub.ownerUid || creatorUid,
    homeCaptainName: homeCap?.name || params.homeClub.managerName,
    awayClubId: params.awayClub.id,
    awayClubName: params.awayClub.name,
    awayShortCode: params.awayClub.shortCode,
    awayManagerUid: params.awayClub.ownerUid || null,
    awayCaptainUid: params.awayClub.captainUid || params.awayClub.ownerUid || null,
    awayCaptainName: awayCap?.name || params.awayClub.managerName,
    homeActiveIds: params.homeClub.activePlayerIds.slice(0, 5),
    homeBenchId: params.homeClub.benchPlayerId || null,
    homeDeployed: false,
    awayActiveIds: params.awayClub.activePlayerIds.slice(0, 5),
    awayBenchId: params.awayClub.benchPlayerId || null,
    awayDeployed: false,
    pairingOrderAwayIds: params.awayClub.activePlayerIds.slice(0, 5),
    status: 'LINEUP_OPEN',
    homeWins: 0,
    awayWins: 0,
    winnerClubId: null,
    isSandbox: Boolean(params.isSandbox),
    createdAtMs: Date.now(),
  };

  if (params.isSandbox) {
    const store = loadLocalTieStore();
    store.ties.unshift(record);
    store.boards[tieId] = [];
    saveLocalTieStore(store);
    return record;
  }

  try {
    await setDoc(doc(targetDb, 'clubTies', tieId), {
      id: record.id,
      tieCode: record.tieCode,
      title: record.title,
      matchday: record.matchday,
      tournamentId: null,
      creatorUid: record.creatorUid,
      homeClubId: record.homeClubId,
      homeClubName: record.homeClubName,
      homeShortCode: record.homeShortCode,
      homeManagerUid: record.homeManagerUid,
      homeCaptainUid: record.homeCaptainUid,
      homeCaptainName: record.homeCaptainName,
      awayClubId: record.awayClubId,
      awayClubName: record.awayClubName,
      awayShortCode: record.awayShortCode,
      awayManagerUid: record.awayManagerUid,
      awayCaptainUid: record.awayCaptainUid,
      awayCaptainName: record.awayCaptainName,
      homeActiveIds: record.homeActiveIds,
      homeBenchId: record.homeBenchId,
      homeDeployed: false,
      awayActiveIds: record.awayActiveIds,
      awayBenchId: record.awayBenchId,
      awayDeployed: false,
      pairingOrderAwayIds: record.pairingOrderAwayIds,
      status: 'LINEUP_OPEN',
      homeWins: 0,
      awayWins: 0,
      winnerClubId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `clubTies/${tieId}`);
  }
}

export async function deployCaptainTieLineup(
  targetDb: Firestore,
  tie: ClubTieRecord,
  side: 'home' | 'away',
  input: {
    activePlayerIds: string[];
    benchPlayerId: string | null;
    pairingOrderAwayIds: string[];
  },
  allPlayers: Player[]
): Promise<{ updatedTie: ClubTieRecord; boards: ClubTieBoardRecord[] }> {
  const nextHomeActive = side === 'home' ? input.activePlayerIds.slice(0, 5) : tie.homeActiveIds;
  const nextAwayActive = side === 'away' ? input.activePlayerIds.slice(0, 5) : tie.awayActiveIds;
  const nextHomeBench = side === 'home' ? input.benchPlayerId : tie.homeBenchId || null;
  const nextAwayBench = side === 'away' ? input.benchPlayerId : tie.awayBenchId || null;
  const nextHomeDeployed = side === 'home' ? true : tie.homeDeployed;
  const nextAwayDeployed = side === 'away' ? true : tie.awayDeployed;
  const nextPairingAway =
    input.pairingOrderAwayIds.length === 5
      ? input.pairingOrderAwayIds.slice(0, 5)
      : nextAwayActive.slice(0, 5);

  const shouldBuildBoards = nextHomeActive.length === 5 && nextPairingAway.length === 5;
  const nextStatus: ClubTieStatus = shouldBuildBoards ? 'DEPLOYED' : 'LINEUP_OPEN';

  const boards: ClubTieBoardRecord[] = shouldBuildBoards
    ? ([1, 2, 3, 4, 5] as const).map((boardNumber, idx) => {
        const hp = allPlayers.find((p) => p.id === nextHomeActive[idx]);
        const ap = allPlayers.find((p) => p.id === nextPairingAway[idx]);
        return {
          id: `board-${boardNumber}`,
          tieId: tie.id,
          boardNumber,
          homePlayerId: hp?.id || nextHomeActive[idx],
          homePlayerName: hp?.name || `Home Slot #${boardNumber}`,
          homePlayerUid: hp?.linkedUid || null,
          awayPlayerId: ap?.id || nextPairingAway[idx],
          awayPlayerName: ap?.name || `Away Slot #${boardNumber}`,
          awayPlayerUid: ap?.linkedUid || null,
          homeScore: null,
          awayScore: null,
          status: 'scheduled',
          reportedByUid: null,
          disputedByUid: null,
          disputeReason: null,
          proofSummary: null,
          resolvedByUid: null,
          winnerSide: null,
          isSandbox: tie.isSandbox,
        };
      })
    : [];

  const updatedTie: ClubTieRecord = {
    ...tie,
    homeActiveIds: nextHomeActive,
    homeBenchId: nextHomeBench,
    homeDeployed: nextHomeDeployed,
    awayActiveIds: nextAwayActive,
    awayBenchId: nextAwayBench,
    awayDeployed: nextAwayDeployed,
    pairingOrderAwayIds: nextPairingAway,
    status: nextStatus,
  };

  if (tie.isSandbox) {
    const store = loadLocalTieStore();
    store.ties = store.ties.map((t) => (t.id === tie.id ? updatedTie : t));
    if (boards.length > 0) {
      store.boards[tie.id] = boards;
    }
    saveLocalTieStore(store);
    return { updatedTie, boards };
  }

  try {
    const batch = writeBatch(targetDb);
    const tieUpdates: Record<string, unknown> = {
      pairingOrderAwayIds: nextPairingAway,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (side === 'home') {
      tieUpdates.homeActiveIds = nextHomeActive;
      tieUpdates.homeBenchId = nextHomeBench;
      tieUpdates.homeDeployed = true;
    } else {
      tieUpdates.awayActiveIds = nextAwayActive;
      tieUpdates.awayBenchId = nextAwayBench;
      tieUpdates.awayDeployed = true;
    }
    batch.update(doc(targetDb, 'clubTies', tie.id), tieUpdates);

    boards.forEach((b) => {
      batch.set(doc(targetDb, 'clubTies', tie.id, 'boards', b.id), {
        id: b.id,
        tieId: b.tieId,
        boardNumber: b.boardNumber,
        homePlayerId: b.homePlayerId,
        homePlayerName: b.homePlayerName,
        homePlayerUid: b.homePlayerUid ?? null,
        awayPlayerId: b.awayPlayerId,
        awayPlayerName: b.awayPlayerName,
        awayPlayerUid: b.awayPlayerUid ?? null,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        reportedByUid: null,
        disputedByUid: null,
        disputeReason: null,
        proofSummary: null,
        resolvedByUid: null,
        winnerSide: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return { updatedTie, boards };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubTies/${tie.id}`);
  }
}

function computeWinnerSide(hs: number, as: number): 'home' | 'away' | 'draw' {
  if (hs > as) return 'home';
  if (as > hs) return 'away';
  return 'draw';
}

export async function reportClubTieBoardScore(
  targetDb: Firestore,
  tie: ClubTieRecord,
  board: ClubTieBoardRecord,
  homeScore: number,
  awayScore: number,
  proofSummary: string | null,
  callerUid: string
): Promise<ClubTieBoardRecord> {
  const updated: ClubTieBoardRecord = {
    ...board,
    homeScore,
    awayScore,
    status: 'reported',
    reportedByUid: callerUid,
    proofSummary,
  };

  if (tie.isSandbox) {
    const store = loadLocalTieStore();
    store.boards[tie.id] = (store.boards[tie.id] || []).map((b) =>
      b.id === board.id ? updated : b
    );
    saveLocalTieStore(store);
    return updated;
  }

  try {
    await updateDoc(doc(targetDb, 'clubTies', tie.id, 'boards', board.id), {
      homeScore,
      awayScore,
      status: 'reported',
      reportedByUid: callerUid,
      proofSummary: proofSummary ? truncateString(proofSummary, 200) : null,
      updatedAt: serverTimestamp(),
    });
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubTies/${tie.id}/boards/${board.id}`);
  }
}

export async function confirmOrDisputeClubTieBoard(
  targetDb: Firestore,
  tie: ClubTieRecord,
  board: ClubTieBoardRecord,
  action: 'confirm' | 'dispute',
  callerUid: string,
  reason?: string
): Promise<{ updatedBoard: ClubTieBoardRecord; updatedTie: ClubTieRecord }> {
  const hs = Number(board.homeScore ?? 0);
  const as = Number(board.awayScore ?? 0);
  const winnerSide = action === 'confirm' ? computeWinnerSide(hs, as) : null;

  const updatedBoard: ClubTieBoardRecord = {
    ...board,
    status: action === 'confirm' ? 'completed' : 'disputed',
    winnerSide,
    disputedByUid: action === 'dispute' ? callerUid : board.disputedByUid || null,
    disputeReason: action === 'dispute' ? reason || 'Score contested by opponent.' : board.disputeReason || null,
  };

  if (tie.isSandbox) {
    const store = loadLocalTieStore();
    const nextBoards = (store.boards[tie.id] || []).map((b) =>
      b.id === board.id ? updatedBoard : b
    );
    store.boards[tie.id] = nextBoards;
    const homeWins = nextBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'home').length;
    const awayWins = nextBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'away').length;
    const allDone = nextBoards.length === 5 && nextBoards.every((b) => b.status === 'completed');
    const updatedTie: ClubTieRecord = {
      ...tie,
      homeWins,
      awayWins,
      status: allDone ? 'COMPLETED' : tie.status,
      winnerClubId: allDone
        ? homeWins > awayWins
          ? tie.homeClubId
          : awayWins > homeWins
          ? tie.awayClubId
          : null
        : null,
    };
    store.ties = store.ties.map((t) => (t.id === tie.id ? updatedTie : t));
    saveLocalTieStore(store);
    return { updatedBoard, updatedTie };
  }

  try {
    await updateDoc(doc(targetDb, 'clubTies', tie.id, 'boards', board.id), {
      status: updatedBoard.status,
      winnerSide,
      disputedByUid: updatedBoard.disputedByUid,
      disputeReason: updatedBoard.disputeReason,
      updatedAt: serverTimestamp(),
    });
    const allBoards = await fetchClubTieBoards(targetDb, tie.id, false);
    const homeWins = allBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'home').length;
    const awayWins = allBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'away').length;
    const allDone = allBoards.length === 5 && allBoards.every((b) => b.status === 'completed');
    const winnerClubId = allDone
      ? homeWins > awayWins
        ? tie.homeClubId
        : awayWins > homeWins
        ? tie.awayClubId
        : null
      : null;

    if (action === 'confirm') {
      await updateDoc(doc(targetDb, 'clubTies', tie.id), {
        homeWins,
        awayWins,
        status: allDone ? 'COMPLETED' : tie.status,
        winnerClubId,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      updatedBoard,
      updatedTie: { ...tie, homeWins, awayWins, status: allDone ? 'COMPLETED' : tie.status, winnerClubId },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubTies/${tie.id}/boards/${board.id}`);
  }
}

export async function resolveClubTieBoardAsReferee(
  targetDb: Firestore,
  tie: ClubTieRecord,
  board: ClubTieBoardRecord,
  homeScore: number,
  awayScore: number,
  refereeUid: string
): Promise<{ updatedBoard: ClubTieBoardRecord; updatedTie: ClubTieRecord }> {
  const winnerSide = computeWinnerSide(homeScore, awayScore);
  const updatedBoard: ClubTieBoardRecord = {
    ...board,
    homeScore,
    awayScore,
    status: 'completed',
    winnerSide,
    resolvedByUid: refereeUid,
    disputeReason: null,
  };

  if (tie.isSandbox) {
    const store = loadLocalTieStore();
    const nextBoards = (store.boards[tie.id] || []).map((b) =>
      b.id === board.id ? updatedBoard : b
    );
    store.boards[tie.id] = nextBoards;
    const homeWins = nextBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'home').length;
    const awayWins = nextBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'away').length;
    const allDone = nextBoards.length === 5 && nextBoards.every((b) => b.status === 'completed');
    const updatedTie: ClubTieRecord = {
      ...tie,
      homeWins,
      awayWins,
      status: allDone ? 'COMPLETED' : tie.status,
      winnerClubId: allDone
        ? homeWins > awayWins
          ? tie.homeClubId
          : awayWins > homeWins
          ? tie.awayClubId
          : null
        : null,
    };
    store.ties = store.ties.map((t) => (t.id === tie.id ? updatedTie : t));
    saveLocalTieStore(store);
    return { updatedBoard, updatedTie };
  }

  try {
    await updateDoc(doc(targetDb, 'clubTies', tie.id, 'boards', board.id), {
      homeScore,
      awayScore,
      status: 'completed',
      winnerSide,
      resolvedByUid: refereeUid,
      disputeReason: null,
      updatedAt: serverTimestamp(),
    });
    const allBoards = await fetchClubTieBoards(targetDb, tie.id, false);
    const homeWins = allBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'home').length;
    const awayWins = allBoards.filter((b) => b.status === 'completed' && b.winnerSide === 'away').length;
    const allDone = allBoards.length === 5 && allBoards.every((b) => b.status === 'completed');
    const winnerClubId = allDone
      ? homeWins > awayWins
        ? tie.homeClubId
        : awayWins > homeWins
        ? tie.awayClubId
        : null
      : null;
    await updateDoc(doc(targetDb, 'clubTies', tie.id), {
      homeWins,
      awayWins,
      status: allDone ? 'COMPLETED' : tie.status,
      winnerClubId,
      updatedAt: serverTimestamp(),
    });
    return {
      updatedBoard,
      updatedTie: { ...tie, homeWins, awayWins, status: allDone ? 'COMPLETED' : tie.status, winnerClubId },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubTies/${tie.id}/boards/${board.id}`);
  }
}
