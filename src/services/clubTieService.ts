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
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db as primaryDb, handleFirestoreError, OperationType } from '../lib/firebase';
import { Club, Player } from '../types/league';
import {
  ClubTieBoardRecord,
  ClubTieRecord,
  ClubTieStatus,
  CompetitionCategory,
  TeamFormatSize,
} from '../types/tournament';
import { sanitizeId, truncateString } from '../utils/validation';

function clampTeamSize(raw: unknown): TeamFormatSize {
  const n = Number(raw);
  if (n === 4 || n === 5 || n === 6 || n === 7) return n;
  return 5;
}

const LOCAL_TIES_KEY = 'bd_fc_pro_club_ties_v3_clean';
export const CLUB_TIES_PAGE_SIZE = 12;

interface LocalTieStore {
  ties: ClubTieRecord[];
  boards: Record<string, ClubTieBoardRecord[]>;
}

function makeSeedClubTieStore(): LocalTieStore {
  return {
    ties: [],
    boards: {},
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

function mapClubTieDoc(docId: string, data: Record<string, unknown>): ClubTieRecord {
  const teamSize = clampTeamSize(data.teamSize);
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id: String(data.id || docId),
    tieCode: String(data.tieCode || 'TIE-0000'),
    title: String(data.title || `Club ${teamSize}v${teamSize} Tie`),
    matchday: Number(data.matchday || 1),
    teamSize,
    competitionType: (data.competitionType || 'BDFC_LEAGUE') as CompetitionCategory,
    tournamentId: data.tournamentId ? String(data.tournamentId) : null,
    creatorUid: String(data.creatorUid || ''),
    refereeUid: data.refereeUid ? String(data.refereeUid) : null,
    refereeName: data.refereeName ? String(data.refereeName) : null,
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
    homeBenchIds: Array.isArray(data.homeBenchIds)
      ? data.homeBenchIds.map(String)
      : data.homeBenchId
      ? [String(data.homeBenchId)]
      : [],
    homeDeployed: Boolean(data.homeDeployed),
    awayActiveIds: Array.isArray(data.awayActiveIds) ? data.awayActiveIds.map(String) : [],
    awayBenchId: data.awayBenchId ? String(data.awayBenchId) : null,
    awayBenchIds: Array.isArray(data.awayBenchIds)
      ? data.awayBenchIds.map(String)
      : data.awayBenchId
      ? [String(data.awayBenchId)]
      : [],
    awayDeployed: Boolean(data.awayDeployed),
    pairingOrderAwayIds: Array.isArray(data.pairingOrderAwayIds)
      ? data.pairingOrderAwayIds.map(String)
      : [],
    status: (data.status || 'LINEUP_OPEN') as ClubTieStatus,
    homeWins: Number(data.homeWins || 0),
    awayWins: Number(data.awayWins || 0),
    winnerClubId: data.winnerClubId ? String(data.winnerClubId) : null,
    isSandbox: false,
    createdAtMs: created?.toMillis?.() || Date.now(),
  };
}

export function subscribeCloudClubTies(
  targetDb: Firestore = primaryDb,
  onUpdate: (payload: {
    items: ClubTieRecord[];
    lastDoc: DocumentSnapshot | null;
    hasMore: boolean;
  }) => void
): () => void {
  const q = query(
    collection(targetDb, 'clubTies'),
    where('status', 'in', ['LINEUP_OPEN', 'DEPLOYED', 'COMPLETED']),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(CLUB_TIES_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapClubTieDoc(d.id, d.data()));
      onUpdate({
        items: list,
        lastDoc: snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.docs.length === CLUB_TIES_PAGE_SIZE,
      });
    },
    (err) => {
      console.warn('clubTies subscription notice:', err);
    }
  );
}

export async function fetchMoreClubTies(
  targetDb: Firestore,
  cursorDoc: DocumentSnapshot,
  pageSize = CLUB_TIES_PAGE_SIZE
): Promise<{
  items: ClubTieRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  try {
    const q = query(
      collection(targetDb, 'clubTies'),
      where('status', 'in', ['LINEUP_OPEN', 'DEPLOYED', 'COMPLETED']),
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
      startAfter(cursorDoc),
      limit(pageSize)
    );
    const snap = await getDocs(q);
    return {
      items: snap.docs.map((d) => mapClubTieDoc(d.id, d.data())),
      lastDoc: snap.docs[snap.docs.length - 1] || null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'clubTies');
  }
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
    const snap = await getDocs(
      query(collection(targetDb, 'clubTies', tieId, 'boards'), orderBy('boardNumber', 'asc'), limit(7))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        tieId: String(data.tieId || tieId),
        boardNumber: Number(data.boardNumber || 1) as ClubTieBoardRecord['boardNumber'],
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
    });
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
    teamSize?: TeamFormatSize;
    competitionType?: CompetitionCategory;
    refereeUid?: string | null;
    refereeName?: string | null;
    homeClub: Club;
    awayClub: Club;
    allPlayers: Player[];
    isSandbox?: boolean;
  }
): Promise<ClubTieRecord> {
  const tieId = sanitizeId(`tie-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`);
  const tieCode = generateTieCode();
  const teamSize = clampTeamSize(params.teamSize || 5);
  const competitionType: CompetitionCategory = params.competitionType || 'BDFC_LEAGUE';

  const homeCap = params.allPlayers.find((p) => p.id === params.homeClub.captainId);
  const awayCap = params.allPlayers.find((p) => p.id === params.awayClub.captainId);

  const getInitialActiveAndBench = (club: Club) => {
    const rosterIds = Array.from(
      new Set([
        ...club.activePlayerIds,
        ...(Array.isArray(club.benchPlayerIds) ? club.benchPlayerIds : club.benchPlayerId ? [club.benchPlayerId] : []),
      ])
    );
    const active = rosterIds.slice(0, teamSize);
    const bench = rosterIds.slice(teamSize, 7);
    return { active, bench };
  };

  const homeSplit = getInitialActiveAndBench(params.homeClub);
  const awaySplit = getInitialActiveAndBench(params.awayClub);

  const record: ClubTieRecord = {
    id: tieId,
    tieCode,
    title:
      truncateString(params.title.trim(), 80) ||
      `MD ${params.matchday} · ${params.homeClub.shortCode} vs ${params.awayClub.shortCode} (${teamSize}v${teamSize})`,
    matchday: Math.max(1, Math.min(50, Math.round(params.matchday || 1))),
    teamSize,
    competitionType,
    tournamentId: null,
    creatorUid,
    refereeUid: params.refereeUid ? truncateString(params.refereeUid, 128) : null,
    refereeName: params.refereeName ? truncateString(params.refereeName, 60) : null,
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
    homeActiveIds: homeSplit.active,
    homeBenchId: homeSplit.bench[0] || null,
    homeBenchIds: homeSplit.bench,
    homeDeployed: false,
    awayActiveIds: awaySplit.active,
    awayBenchId: awaySplit.bench[0] || null,
    awayBenchIds: awaySplit.bench,
    awayDeployed: false,
    pairingOrderAwayIds: awaySplit.active,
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
      teamSize: record.teamSize,
      competitionType: record.competitionType,
      tournamentId: null,
      creatorUid: record.creatorUid,
      refereeUid: record.refereeUid,
      refereeName: record.refereeName,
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
      homeBenchIds: record.homeBenchIds || [],
      homeDeployed: false,
      awayActiveIds: record.awayActiveIds,
      awayBenchId: record.awayBenchId,
      awayBenchIds: record.awayBenchIds || [],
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

export async function createClubTiesBatchRecord(
  targetDb: Firestore,
  creatorUid: string,
  items: Array<{
    title: string;
    matchday: number;
    teamSize?: TeamFormatSize;
    competitionType?: CompetitionCategory;
    refereeUid?: string | null;
    refereeName?: string | null;
    homeClub: Club;
    awayClub: Club;
  }>,
  allPlayers: Player[],
  isSandbox?: boolean
): Promise<ClubTieRecord[]> {
  if (items.length === 0) return [];

  const getInitialActiveAndBench = (club: Club, teamSize: TeamFormatSize) => {
    const rosterIds = Array.from(
      new Set([
        ...club.activePlayerIds,
        ...(Array.isArray(club.benchPlayerIds)
          ? club.benchPlayerIds
          : club.benchPlayerId
          ? [club.benchPlayerId]
          : []),
      ])
    );
    return {
      active: rosterIds.slice(0, teamSize),
      bench: rosterIds.slice(teamSize, 7),
    };
  };

  const records: ClubTieRecord[] = items.map((params, idx) => {
    const tieId = sanitizeId(
      `tie-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 6)}`
    );
    const teamSize = clampTeamSize(params.teamSize || 5);
    const homeCap = allPlayers.find((p) => p.id === params.homeClub.captainId);
    const awayCap = allPlayers.find((p) => p.id === params.awayClub.captainId);
    const homeSplit = getInitialActiveAndBench(params.homeClub, teamSize);
    const awaySplit = getInitialActiveAndBench(params.awayClub, teamSize);

    return {
      id: tieId,
      tieCode: generateTieCode(),
      title:
        truncateString(params.title.trim(), 80) ||
        `MD ${params.matchday} · ${params.homeClub.shortCode} vs ${params.awayClub.shortCode} (${teamSize}v${teamSize})`,
      matchday: Math.max(1, Math.min(50, Math.round(params.matchday || 1))),
      teamSize,
      competitionType: params.competitionType || 'BDFC_LEAGUE',
      tournamentId: null,
      creatorUid,
      refereeUid: params.refereeUid ? truncateString(params.refereeUid, 128) : null,
      refereeName: params.refereeName ? truncateString(params.refereeName, 60) : null,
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
      homeActiveIds: homeSplit.active,
      homeBenchId: homeSplit.bench[0] || null,
      homeBenchIds: homeSplit.bench,
      homeDeployed: false,
      awayActiveIds: awaySplit.active,
      awayBenchId: awaySplit.bench[0] || null,
      awayBenchIds: awaySplit.bench,
      awayDeployed: false,
      pairingOrderAwayIds: awaySplit.active,
      status: 'LINEUP_OPEN',
      homeWins: 0,
      awayWins: 0,
      winnerClubId: null,
      isSandbox: Boolean(isSandbox),
      createdAtMs: Date.now() + idx,
    };
  });

  if (isSandbox) {
    const store = loadLocalTieStore();
    store.ties = [...records, ...store.ties];
    records.forEach((r) => {
      store.boards[r.id] = [];
    });
    saveLocalTieStore(store);
    return records;
  }

  try {
    const batch = writeBatch(targetDb);
    records.forEach((record) => {
      batch.set(doc(targetDb, 'clubTies', record.id), {
        id: record.id,
        tieCode: record.tieCode,
        title: record.title,
        matchday: record.matchday,
        teamSize: record.teamSize,
        competitionType: record.competitionType,
        tournamentId: null,
        creatorUid: record.creatorUid,
        refereeUid: record.refereeUid,
        refereeName: record.refereeName,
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
        homeBenchIds: record.homeBenchIds || [],
        homeDeployed: false,
        awayActiveIds: record.awayActiveIds,
        awayBenchId: record.awayBenchId,
        awayBenchIds: record.awayBenchIds || [],
        awayDeployed: false,
        pairingOrderAwayIds: record.pairingOrderAwayIds,
        status: 'LINEUP_OPEN',
        homeWins: 0,
        awayWins: 0,
        winnerClubId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await batch.commit();
    return records;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'clubTies');
  }
}

export async function assignRefereeToClubTie(
  targetDb: Firestore,
  tie: ClubTieRecord,
  refereeUid: string | null,
  refereeName: string | null
): Promise<ClubTieRecord> {
  const updated: ClubTieRecord = {
    ...tie,
    refereeUid: refereeUid ? truncateString(refereeUid, 128) : null,
    refereeName: refereeName ? truncateString(refereeName, 60) : null,
  };

  if (tie.isSandbox) {
    const store = loadLocalTieStore();
    store.ties = store.ties.map((t) => (t.id === tie.id ? updated : t));
    saveLocalTieStore(store);
    return updated;
  }

  try {
    await updateDoc(doc(targetDb, 'clubTies', tie.id), {
      refereeUid: updated.refereeUid,
      refereeName: updated.refereeName,
      updatedAt: serverTimestamp(),
    });
    return updated;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubTies/${tie.id}`);
  }
}

export async function deployCaptainTieLineup(
  targetDb: Firestore,
  tie: ClubTieRecord,
  side: 'home' | 'away',
  input: {
    activePlayerIds: string[];
    benchPlayerId: string | null;
    benchPlayerIds?: string[];
    pairingOrderAwayIds: string[];
  },
  allPlayers: Player[]
): Promise<{ updatedTie: ClubTieRecord; boards: ClubTieBoardRecord[] }> {
  const size = clampTeamSize(tie.teamSize || 5);
  const benchLimit = Math.max(0, 7 - size);
  const nextBenchIds = Array.isArray(input.benchPlayerIds)
    ? input.benchPlayerIds.slice(0, benchLimit)
    : input.benchPlayerId
    ? [input.benchPlayerId]
    : [];

  const nextHomeActive = side === 'home' ? input.activePlayerIds.slice(0, size) : tie.homeActiveIds.slice(0, size);
  const nextAwayActive = side === 'away' ? input.activePlayerIds.slice(0, size) : tie.awayActiveIds.slice(0, size);
  const nextHomeBenchIds = side === 'home' ? nextBenchIds : tie.homeBenchIds || (tie.homeBenchId ? [tie.homeBenchId] : []);
  const nextAwayBenchIds = side === 'away' ? nextBenchIds : tie.awayBenchIds || (tie.awayBenchId ? [tie.awayBenchId] : []);
  const nextHomeBench = nextHomeBenchIds[0] || null;
  const nextAwayBench = nextAwayBenchIds[0] || null;
  const nextHomeDeployed = side === 'home' ? true : tie.homeDeployed;
  const nextAwayDeployed = side === 'away' ? true : tie.awayDeployed;
  const nextPairingAway =
    input.pairingOrderAwayIds.length === size
      ? input.pairingOrderAwayIds.slice(0, size)
      : nextAwayActive.slice(0, size);

  const shouldBuildBoards = nextHomeActive.length === size && nextPairingAway.length === size;
  const nextStatus: ClubTieStatus = shouldBuildBoards ? 'DEPLOYED' : 'LINEUP_OPEN';

  const boardIndices = Array.from({ length: size }, (_, i) => (i + 1) as ClubTieBoardRecord['boardNumber']);
  const boards: ClubTieBoardRecord[] = shouldBuildBoards
    ? boardIndices.map((boardNumber, idx) => {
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
    teamSize: size,
    homeActiveIds: nextHomeActive,
    homeBenchId: nextHomeBench,
    homeBenchIds: nextHomeBenchIds,
    homeDeployed: nextHomeDeployed,
    awayActiveIds: nextAwayActive,
    awayBenchId: nextAwayBench,
    awayBenchIds: nextAwayBenchIds,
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
    const existingBoardsSnap = await getDocs(
      query(collection(targetDb, 'clubTies', tie.id, 'boards'), limit(7))
    );
    const existingBoardIds = new Set(existingBoardsSnap.docs.map((d) => d.id));

    const batch = writeBatch(targetDb);
    const tieUpdates: Record<string, unknown> = {
      pairingOrderAwayIds: nextPairingAway,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    };
    if (side === 'home') {
      tieUpdates.homeActiveIds = nextHomeActive;
      tieUpdates.homeBenchId = nextHomeBench;
      tieUpdates.homeBenchIds = nextHomeBenchIds;
      tieUpdates.homeDeployed = true;
    } else {
      tieUpdates.awayActiveIds = nextAwayActive;
      tieUpdates.awayBenchId = nextAwayBench;
      tieUpdates.awayBenchIds = nextAwayBenchIds;
      tieUpdates.awayDeployed = true;
    }
    batch.update(doc(targetDb, 'clubTies', tie.id), tieUpdates);

    boards.forEach((b) => {
      const boardRef = doc(targetDb, 'clubTies', tie.id, 'boards', b.id);
      if (existingBoardIds.has(b.id)) {
        batch.update(boardRef, {
          homePlayerId: b.homePlayerId,
          homePlayerName: b.homePlayerName,
          homePlayerUid: b.homePlayerUid ?? null,
          awayPlayerId: b.awayPlayerId,
          awayPlayerName: b.awayPlayerName,
          awayPlayerUid: b.awayPlayerUid ?? null,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(boardRef, {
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
      }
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
    const targetCount = clampTeamSize(tie.teamSize || 5);
    const allDone = nextBoards.length >= targetCount && nextBoards.every((b) => b.status === 'completed');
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
    const targetCount = clampTeamSize(tie.teamSize || 5);
    const allDone = allBoards.length >= targetCount && allBoards.every((b) => b.status === 'completed');
    const winnerClubId = allDone
      ? homeWins > awayWins
        ? tie.homeClubId
        : awayWins > homeWins
        ? tie.awayClubId
        : null
      : null;

    if (action === 'confirm') {
      try {
        await updateDoc(doc(targetDb, 'clubTies', tie.id), {
          homeWins,
          awayWins,
          status: allDone ? 'COMPLETED' : tie.status,
          winnerClubId,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-referee players cannot mutate aggregate parent tie tally; UI computes live tally from boards
      }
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
    const targetCount = clampTeamSize(tie.teamSize || 5);
    const allDone = nextBoards.length >= targetCount && nextBoards.every((b) => b.status === 'completed');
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
    const targetCount = clampTeamSize(tie.teamSize || 5);
    const allDone = allBoards.length >= targetCount && allBoards.every((b) => b.status === 'completed');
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
