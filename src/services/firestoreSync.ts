import {
  collection,
  doc,
  DocumentData,
  documentId,
  DocumentSnapshot,
  Firestore,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  Query,
  QuerySnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db as primaryDb,
  getClientInstanceId,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  EMPTY_REVISIONS,
  LeagueRevisions,
  LeagueSubcollectionKey,
} from '../types/infrastructure';
import {
  Club,
  ClubTransactionRecord,
  ClubTrophyRecord,
  LeagueState,
  Match,
  NewsItem,
  Player,
  SeasonArchiveRecord,
  TransferOffer,
} from '../types/league';
import { createOfficial16Clubs } from '../data/seedData';
import { getClubBenchIds, STARTING_BUDGET } from '../utils/leagueEngine';
import {
  BLUEPRINT_LIMITS,
  clampMoney,
  roundMoney,
  sanitizeId,
  sanitizePlayerPhotoUrl,
  truncateString,
} from '../utils/validation';

function mergeWithOfficial16Clubs(remoteClubs: Club[]): Club[] {
  const remoteMap = new Map(remoteClubs.map((c) => [c.id, c]));
  return createOfficial16Clubs().map((baseClub) => {
    const saved = remoteMap.get(baseClub.id);
    if (!saved) return baseClub;
    const activeIds = Array.isArray(saved.activePlayerIds)
      ? saved.activePlayerIds.slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS)
      : [];
    const benchIds = getClubBenchIds(saved);
    const isUntouchedLegacyClub =
      !saved.ownerUid &&
      activeIds.length === 0 &&
      benchIds.length === 0 &&
      !saved.played &&
      typeof saved.budget === 'number' &&
      saved.budget <= 150;

    return {
      ...baseClub,
      ...saved,
      budget: isUntouchedLegacyClub ? STARTING_BUDGET : saved.budget,
      activePlayerIds: activeIds,
      benchPlayerIds: benchIds,
      benchPlayerId: benchIds[0] || null,
      form: Array.isArray(saved.form) ? saved.form.slice(-BLUEPRINT_LIMITS.MAX_FORM_ENTRIES) : [],
    };
  });
}

function isClubPersisted(club: Club): boolean {
  return Boolean(
    club.ownerUid ||
      club.activePlayerIds.length > 0 ||
      getClubBenchIds(club).length > 0 ||
      club.played > 0 ||
      club.budget !== STARTING_BUDGET
  );
}

export interface CloudLeagueMeta {
  seasonName: string;
  currentMatchday: number;
  transferWindowOpen: boolean;
  userClubId: string;
  shardId?: string | null;
  lastClientId?: string | null;
  revisions: LeagueRevisions;
}

export const GLOBAL_LEAGUE_ID = 'bd-fc-pro-global';

export function getLegacyLeagueDocId(uid: string): string {
  return sanitizeId(`league-${uid}`, BLUEPRINT_LIMITS.ID_MAX);
}

export function getLeagueDocId(_uid?: string): string {
  return GLOBAL_LEAGUE_ID;
}

export function normalizeRevisions(raw: unknown): LeagueRevisions {
  if (!raw || typeof raw !== 'object') {
    return { ...EMPTY_REVISIONS };
  }
  const obj = raw as Record<string, unknown>;
  const clampRev = (v: unknown) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(1000000, Math.floor(n));
  };
  return {
    clubs: clampRev(obj.clubs),
    players: clampRev(obj.players),
    matches: clampRev(obj.matches),
    offers: clampRev(obj.offers),
    news: clampRev(obj.news),
  };
}

export function bumpRevisions(
  current: LeagueRevisions | undefined,
  keys: LeagueSubcollectionKey[]
): LeagueRevisions {
  const next = normalizeRevisions(current);
  for (const key of keys) {
    next[key] = Math.min(1000000, next[key] + 1);
  }
  return next;
}

export function diffChangedSubcollections(
  localRevs: LeagueRevisions,
  remoteRevs: LeagueRevisions
): LeagueSubcollectionKey[] {
  const keys: LeagueSubcollectionKey[] = ['clubs', 'players', 'matches', 'offers', 'news'];
  return keys.filter((k) => remoteRevs[k] !== localRevs[k]);
}

async function loadSubcollection<T>(
  targetDb: Firestore,
  leagueId: string,
  uid: string,
  sub: LeagueSubcollectionKey
): Promise<T[]> {
  const subPath = `leagues/${leagueId}/${sub}`;
  const pageSize = 100;
  const collected: T[] = [];
  let cursorDoc: DocumentSnapshot<DocumentData> | null = null;
  const isGlobal = leagueId === GLOBAL_LEAGUE_ID;
  try {
    while (true) {
      const q: Query<DocumentData> = isGlobal
        ? cursorDoc
          ? query(
              collection(targetDb, 'leagues', leagueId, sub),
              orderBy(documentId()),
              startAfter(cursorDoc),
              limit(pageSize)
            )
          : query(
              collection(targetDb, 'leagues', leagueId, sub),
              orderBy(documentId()),
              limit(pageSize)
            )
        : cursorDoc
        ? query(
            collection(targetDb, 'leagues', leagueId, sub),
            where('ownerId', '==', uid),
            orderBy(documentId()),
            startAfter(cursorDoc),
            limit(pageSize)
          )
        : query(
            collection(targetDb, 'leagues', leagueId, sub),
            where('ownerId', '==', uid),
            orderBy(documentId()),
            limit(pageSize)
          );
      const snap: QuerySnapshot<DocumentData> = await getDocs(q);
      snap.docs.forEach((d) => collected.push({ id: d.id, ...d.data() } as T));
      if (snap.docs.length < pageSize) break;
      cursorDoc = snap.docs[snap.docs.length - 1];
    }
    return collected;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, subPath);
  }
}

export async function fetchCloudLeague(
  uid: string,
  targetDb: Firestore = primaryDb
): Promise<{ state: LeagueState; meta: CloudLeagueMeta; migratedFromLegacy?: boolean } | null> {
  let leagueId = getLeagueDocId(uid);
  let leaguePath = `leagues/${leagueId}`;
  let migratedFromLegacy = false;

  let leagueSnap;
  try {
    leagueSnap = await getDoc(doc(targetDb, 'leagues', leagueId));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, leaguePath);
  }

  // Seamless one-time fallback: if the shared global league does not exist yet,
  // check the user's legacy per-user workspace so existing clubs/players aren't lost.
  if (!leagueSnap.exists()) {
    const legacyId = getLegacyLeagueDocId(uid);
    try {
      const legacySnap = await getDoc(doc(targetDb, 'leagues', legacyId));
      if (legacySnap.exists()) {
        leagueSnap = legacySnap;
        leagueId = legacyId;
        leaguePath = `leagues/${legacyId}`;
        migratedFromLegacy = true;
      } else {
        return null;
      }
    } catch {
      return null;
    }
  }

  const leagueData = leagueSnap.data();
  const [clubs, players, matches, offers, news] = await Promise.all([
    loadSubcollection<Club>(targetDb, leagueId, uid, 'clubs'),
    loadSubcollection<Player>(targetDb, leagueId, uid, 'players'),
    loadSubcollection<Match>(targetDb, leagueId, uid, 'matches'),
    loadSubcollection<TransferOffer>(targetDb, leagueId, uid, 'offers'),
    loadSubcollection<NewsItem>(targetDb, leagueId, uid, 'news'),
  ]);

  const mergedClubs = mergeWithOfficial16Clubs(clubs);

  const state: LeagueState = {
    seasonName: String(leagueData.seasonName || 'BD FC PRO · 16-Club Super League'),
    currentMatchday: Number(leagueData.currentMatchday || 1),
    transferWindowOpen: Boolean(leagueData.transferWindowOpen),
    userClubId: String(leagueData.userClubId || mergedClubs[0].id),
    clubs: mergedClubs,
    players,
    matches: matches.sort((a, b) => a.matchday - b.matchday || a.id.localeCompare(b.id)),
    offers,
    news,
  };

  return {
    state,
    migratedFromLegacy,
    meta: {
      seasonName: state.seasonName,
      currentMatchday: state.currentMatchday,
      transferWindowOpen: state.transferWindowOpen,
      userClubId: state.userClubId,
      shardId: leagueData.shardId ? String(leagueData.shardId) : null,
      lastClientId: leagueData.lastClientId ? String(leagueData.lastClientId) : null,
      revisions: normalizeRevisions(leagueData.revisions),
    },
  };
}

/**
 * Fetches ONLY the subcollections whose revision changed, preserving untouched
 * cached subcollections in memory/IndexedDB to minimize Firestore reads.
 */
export async function fetchLeagueSubcollectionsDelta(
  uid: string,
  targetDb: Firestore,
  changedKeys: LeagueSubcollectionKey[],
  meta: CloudLeagueMeta,
  cachedState: LeagueState
): Promise<LeagueState> {
  const leagueId = getLeagueDocId(uid);

  const [clubs, players, matches, offers, news] = await Promise.all([
    changedKeys.includes('clubs')
      ? loadSubcollection<Club>(targetDb, leagueId, uid, 'clubs')
      : Promise.resolve(cachedState.clubs),
    changedKeys.includes('players')
      ? loadSubcollection<Player>(targetDb, leagueId, uid, 'players')
      : Promise.resolve(cachedState.players),
    changedKeys.includes('matches')
      ? loadSubcollection<Match>(targetDb, leagueId, uid, 'matches')
      : Promise.resolve(cachedState.matches),
    changedKeys.includes('offers')
      ? loadSubcollection<TransferOffer>(targetDb, leagueId, uid, 'offers')
      : Promise.resolve(cachedState.offers),
    changedKeys.includes('news')
      ? loadSubcollection<NewsItem>(targetDb, leagueId, uid, 'news')
      : Promise.resolve(cachedState.news),
  ]);

  return {
    seasonName: meta.seasonName,
    currentMatchday: meta.currentMatchday,
    transferWindowOpen: meta.transferWindowOpen,
    userClubId: cachedState.userClubId || meta.userClubId,
    clubs: changedKeys.includes('clubs') ? mergeWithOfficial16Clubs(clubs) : cachedState.clubs,
    players: changedKeys.includes('players') ? players : cachedState.players,
    matches: [...matches].sort((a, b) => a.matchday - b.matchday || a.id.localeCompare(b.id)),
    offers,
    news,
  };
}

/**
 * Single lightweight push listener on the root `leagues/{leagueId}` document.
 * Detects remote mutations without polling or re-reading subcollections unless
 * a specific subcollection revision counter increased.
 */
export function subscribeLeaguePushMeta(
  uid: string,
  targetDb: Firestore,
  onMeta: (meta: CloudLeagueMeta | null) => void,
  onError?: (err: unknown) => void
): () => void {
  const leagueId = getLeagueDocId(uid);
  const leaguePath = `leagues/${leagueId}`;
  return onSnapshot(
    doc(targetDb, 'leagues', leagueId),
    (snap) => {
      if (!snap.exists()) {
        onMeta(null);
        return;
      }
      const data = snap.data();
      onMeta({
        seasonName: String(data.seasonName || 'BD FC PRO Season 1'),
        currentMatchday: Number(data.currentMatchday || 1),
        transferWindowOpen: Boolean(data.transferWindowOpen),
        userClubId: String(data.userClubId || 'manchester-united'),
        shardId: data.shardId ? String(data.shardId) : null,
        lastClientId: data.lastClientId ? String(data.lastClientId) : null,
        revisions: normalizeRevisions(data.revisions),
      });
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        handleFirestoreError(error, OperationType.GET, leaguePath);
      }
    }
  );
}

function buildClubPayload(uid: string, club: Club) {
  const safeShortCode =
    club.shortCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) || 'FC';
  const normalizedShortCode = safeShortCode.length >= 2 ? safeShortCode : `${safeShortCode}FC`.slice(0, 3);
  const safeActiveIds = club.activePlayerIds
    .slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS)
    .map((id) => sanitizeId(id));
  const safeBenchIds = getClubBenchIds(club)
    .slice(0, BLUEPRINT_LIMITS.MAX_BENCH_PLAYERS)
    .map((id) => sanitizeId(id));
  const safeRosterIds = [...safeActiveIds, ...safeBenchIds];
  const safeCaptain =
    club.captainId && safeRosterIds.includes(sanitizeId(club.captainId))
      ? sanitizeId(club.captainId)
      : null;
  const safeForm = club.form
    .filter((f): f is 'W' | 'D' | 'L' => f === 'W' || f === 'D' || f === 'L')
    .slice(-BLUEPRINT_LIMITS.MAX_FORM_ENTRIES);

  const safeTrophies: ClubTrophyRecord[] = Array.isArray(club.trophies)
    ? club.trophies.slice(-20).map((t) => ({
        id: sanitizeId(t.id),
        title: truncateString(t.title, 80) || 'Championship',
        seasonLabel: truncateString(t.seasonLabel, 40) || 'Season 1',
        competitionType: t.competitionType ? truncateString(t.competitionType, 32) : 'BDFC_LEAGUE',
        rank: t.rank === 2 ? 2 : t.rank === 3 ? 3 : 1,
        awardedAtMs: Number(t.awardedAtMs || Date.now()),
      }))
    : [];

  return {
    ownerId: uid,
    name: truncateString(club.name, BLUEPRINT_LIMITS.CLUB_NAME_MAX) || 'Club',
    shortCode: normalizedShortCode,
    city: truncateString(club.city, BLUEPRINT_LIMITS.CITY_MAX) || 'Dhaka',
    managerName: truncateString(club.managerName, BLUEPRINT_LIMITS.MANAGER_NAME_MAX) || 'Manager',
    accentColor: BLUEPRINT_LIMITS.ACCENT_HEX_PATTERN.test(club.accentColor) ? club.accentColor : '#00F0FF',
    budget: Math.max(0, Math.min(100000, roundMoney(club.budget))),
    activePlayerIds: safeActiveIds,
    benchPlayerIds: safeBenchIds,
    benchPlayerId: safeBenchIds[0] || null,
    captainId: safeCaptain,
    fixedPricePlayerId: club.fixedPricePlayerId ? sanitizeId(club.fixedPricePlayerId) : null,
    ownerUid: club.ownerUid ? truncateString(club.ownerUid, 128) : null,
    captainUid: club.captainUid ? truncateString(club.captainUid, 128) : null,
    captainMode: club.captainMode || 'SQUAD_PLAYER',
    shardId: club.shardId ? sanitizeId(club.shardId) : null,
    databaseProjectId: club.databaseProjectId ? sanitizeId(club.databaseProjectId) : null,
    played: Math.max(0, Math.min(200, Math.floor(club.played))),
    won: Math.max(0, Math.min(200, Math.floor(club.won))),
    drawn: Math.max(0, Math.min(200, Math.floor(club.drawn))),
    lost: Math.max(0, Math.min(200, Math.floor(club.lost))),
    gf: Math.max(0, Math.min(1000, Math.floor(club.gf))),
    ga: Math.max(0, Math.min(1000, Math.floor(club.ga))),
    points: Math.max(0, Math.min(600, Math.floor(club.points))),
    form: safeForm,
    trophies: safeTrophies,
  };
}

function buildPlayerPayload(uid: string, player: Player) {
  const safeNat = player.nationality.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
  const normalizedNat = safeNat.length >= 2 ? safeNat : 'INT';
  const safePlayerForm = Array.isArray(player.form)
    ? player.form.filter((f): f is 'W' | 'D' | 'L' => f === 'W' || f === 'D' || f === 'L').slice(-5)
    : [];

  return {
    ownerId: uid,
    name: truncateString(player.name, BLUEPRINT_LIMITS.PLAYER_NAME_MAX) || 'Player',
    shortName: truncateString(player.shortName, BLUEPRINT_LIMITS.PLAYER_SHORT_NAME_MAX) || 'Player',
    ovr: Math.max(50, Math.min(130, Math.floor(player.ovr))),
    position: player.position,
    nationality: normalizedNat,
    clubId: player.clubId ? sanitizeId(player.clubId) : null,
    baseValue: clampMoney(player.baseValue),
    marketValue: clampMoney(player.marketValue),
    listedForSale: Boolean(player.listedForSale),
    askingPrice: player.askingPrice != null ? clampMoney(player.askingPrice) : null,
    signingMode: player.signingMode || 'OPEN',
    fixedPrice: player.fixedPrice != null ? clampMoney(player.fixedPrice) : null,
    goals: Math.max(0, Math.min(500, Math.floor(player.goals))),
    matchesPlayed: Math.max(0, Math.min(500, Math.floor(player.matchesPlayed))),
    wins: Math.max(0, Math.min(500, Math.floor(player.wins ?? 0))),
    draws: Math.max(0, Math.min(500, Math.floor(player.draws ?? 0))),
    losses: Math.max(0, Math.min(500, Math.floor(player.losses ?? 0))),
    form: safePlayerForm,
    recentPriceDelta:
      player.recentPriceDelta != null
        ? Math.max(-5000, Math.min(5000, roundMoney(player.recentPriceDelta)))
        : 0,
    loanFromClubId: player.loanFromClubId ? sanitizeId(player.loanFromClubId) : null,
    loanReturnMatchday:
      player.loanReturnMatchday != null
        ? Math.max(1, Math.min(100, Math.floor(player.loanReturnMatchday)))
        : null,
    tier: player.tier,
    linkedUid: player.linkedUid ? truncateString(player.linkedUid, 128) : null,
    starRating:
      player.starRating != null
        ? Math.max(0, Math.min(500, Math.floor(player.starRating)))
        : null,
    winRate:
      player.winRate != null
        ? Math.max(0, Math.min(100, Math.floor(player.winRate)))
        : null,
    photoUrl: sanitizePlayerPhotoUrl(player.photoUrl),
  };
}

function buildMatchPayload(uid: string, match: Match) {
  return {
    ownerId: uid,
    matchday: Math.max(1, Math.min(50, Math.floor(match.matchday))),
    homeClubId: sanitizeId(match.homeClubId),
    awayClubId: sanitizeId(match.awayClubId),
    homeScore: match.homeScore == null ? null : Math.max(0, Math.min(25, Math.floor(match.homeScore))),
    awayScore: match.awayScore == null ? null : Math.max(0, Math.min(25, Math.floor(match.awayScore))),
    status: match.status,
    goalscorers: match.goalscorers.slice(0, BLUEPRINT_LIMITS.MAX_GOALSCORERS),
    playedAt: match.playedAt ? truncateString(match.playedAt, BLUEPRINT_LIMITS.TIMESTAMP_MAX) : null,
    homePrize: match.homePrize != null ? Math.max(0, Math.min(5000, roundMoney(match.homePrize))) : null,
    awayPrize: match.awayPrize != null ? Math.max(0, Math.min(5000, roundMoney(match.awayPrize))) : null,
  };
}

function buildOfferPayload(uid: string, offer: TransferOffer) {
  return {
    ownerId: uid,
    playerId: sanitizeId(offer.playerId),
    fromClubId: sanitizeId(offer.fromClubId),
    toClubId: sanitizeId(offer.toClubId),
    offerAmount: clampMoney(offer.offerAmount, 0, 50000),
    offerType: offer.offerType || 'CASH',
    swapPlayerId: offer.swapPlayerId ? sanitizeId(offer.swapPlayerId) : null,
    loanDurationMatchdays:
      offer.loanDurationMatchdays != null
        ? Math.max(1, Math.min(30, Math.floor(offer.loanDurationMatchdays)))
        : null,
    status: offer.status,
  };
}

function buildNewsPayload(uid: string, item: NewsItem) {
  return {
    ownerId: uid,
    type: item.type,
    headline: truncateString(item.headline, BLUEPRINT_LIMITS.HEADLINE_MAX) || 'League update',
    detail: truncateString(item.detail, BLUEPRINT_LIMITS.DETAIL_MAX) || 'BD FC PRO match update.',
    timestamp: truncateString(item.timestamp, BLUEPRINT_LIMITS.TIMESTAMP_MAX) || 'Just now',
    highlightValue: item.highlightValue ? truncateString(item.highlightValue, BLUEPRINT_LIMITS.HIGHLIGHT_MAX) : null,
  };
}

async function commitChunked(
  targetDb: Firestore,
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>,
  chunkSize = 200
): Promise<void> {
  for (let i = 0; i < ops.length; i += chunkSize) {
    const batch = writeBatch(targetDb);
    const slice = ops.slice(i, i + chunkSize);
    slice.forEach((op) => op(batch));
    await batch.commit();
  }
}

export async function saveFullLeagueToCloud(
  uid: string,
  state: LeagueState,
  targetDb: Firestore = primaryDb,
  shardId = 'primary-core',
  currentRevisions?: LeagueRevisions
): Promise<LeagueRevisions> {
  const leagueId = getLeagueDocId(uid);
  const leagueRef = doc(targetDb, 'leagues', leagueId);
  const seasonName = truncateString(state.seasonName, BLUEPRINT_LIMITS.SEASON_NAME_MAX) || 'BD FC PRO Season 1';
  const currentMatchday = Math.max(1, Math.min(50, Math.floor(state.currentMatchday)));
  const transferWindowOpen = Boolean(state.transferWindowOpen);
  const userClubId = sanitizeId(state.userClubId || state.clubs[0]?.id || 'manchester-united');
  const nextRevisions = bumpRevisions(currentRevisions, ['clubs', 'players', 'matches', 'offers', 'news']);
  const clientId = getClientInstanceId();

  try {
    const existingLeague = await getDoc(leagueRef);
    if (!existingLeague.exists()) {
      await setDoc(leagueRef, {
        ownerId: uid,
        seasonName,
        currentMatchday,
        transferWindowOpen,
        userClubId,
        shardId: sanitizeId(shardId),
        lastClientId: clientId,
        revisions: nextRevisions,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(leagueRef, {
        seasonName,
        currentMatchday,
        transferWindowOpen,
        userClubId,
        shardId: sanitizeId(shardId),
        lastClientId: clientId,
        revisions: nextRevisions,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leagues/${leagueId}`);
  }

  const subcollections: LeagueSubcollectionKey[] = ['clubs', 'players', 'matches', 'offers', 'news'];
  for (const sub of subcollections) {
    const subPath = `leagues/${leagueId}/${sub}`;
    try {
      while (true) {
        const q =
          leagueId === GLOBAL_LEAGUE_ID
            ? query(collection(targetDb, 'leagues', leagueId, sub), limit(200))
            : query(
                collection(targetDb, 'leagues', leagueId, sub),
                where('ownerId', '==', uid),
                limit(200)
              );
        const snap = await getDocs(q);
        if (snap.empty) break;
        const deleteOps = snap.docs.map((d) => (batch: ReturnType<typeof writeBatch>) => {
          batch.delete(d.ref);
        });
        await commitChunked(targetDb, deleteOps, 200);
        if (snap.size < 200) break;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, subPath);
    }
  }

  const runSubWrite = async (
    sub: LeagueSubcollectionKey,
    ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
  ) => {
    try {
      await commitChunked(targetDb, ops, 200);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `leagues/${leagueId}/${sub}`);
    }
  };

  // Persist ONLY claimed/active clubs (the 16 static club cards live in app code)
  const persistedClubs = state.clubs.filter(isClubPersisted);
  await runSubWrite(
    'clubs',
    persistedClubs.map((club) => (batch) =>
      batch.set(doc(targetDb, 'leagues', leagueId, 'clubs', sanitizeId(club.id)), {
        ...buildClubPayload(uid, club),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  await runSubWrite(
    'players',
    state.players.map((player) => (batch) =>
      batch.set(doc(targetDb, 'leagues', leagueId, 'players', sanitizeId(player.id)), {
        ...buildPlayerPayload(uid, player),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    )
  );

  await runSubWrite(
    'matches',
    state.matches
      .filter((m) => sanitizeId(m.homeClubId) !== sanitizeId(m.awayClubId))
      .map((match) => (batch) =>
        batch.set(doc(targetDb, 'leagues', leagueId, 'matches', sanitizeId(match.id)), {
          ...buildMatchPayload(uid, match),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
  );

  await runSubWrite(
    'offers',
    state.offers
      .filter((o) => sanitizeId(o.fromClubId) !== sanitizeId(o.toClubId))
      .map((offer) => (batch) =>
        batch.set(doc(targetDb, 'leagues', leagueId, 'offers', sanitizeId(offer.id)), {
          ...buildOfferPayload(uid, offer),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      )
  );

  await runSubWrite(
    'news',
    state.news.slice(0, 15).map((item) => (batch) =>
      batch.set(doc(targetDb, 'leagues', leagueId, 'news', sanitizeId(item.id)), {
        ...buildNewsPayload(uid, item),
        createdAt: serverTimestamp(),
      })
    )
  );

  return nextRevisions;
}

export async function syncLeagueSettings(
  uid: string,
  fields: Partial<Pick<LeagueState, 'transferWindowOpen' | 'userClubId' | 'currentMatchday'>>,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const path = `leagues/${leagueId}`;
  try {
    await updateDoc(doc(targetDb, 'leagues', leagueId), {
      ...fields,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function queueClubUpsert(
  targetDb: Firestore,
  leagueId: string,
  uid: string,
  club: Club,
  updateFields: Record<string, unknown>
): Promise<(batch: ReturnType<typeof writeBatch>) => void> {
  const clubRef = doc(targetDb, 'leagues', leagueId, 'clubs', sanitizeId(club.id));
  const existingSnap = await getDoc(clubRef);
  if (!existingSnap.exists()) {
    return (batch) =>
      batch.set(clubRef, {
        ...buildClubPayload(uid, club),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
  }
  return (batch) => batch.update(clubRef, updateFields);
}

export async function syncClubLineup(
  uid: string,
  club: Club,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const clubId = sanitizeId(club.id);
  const path = `leagues/${leagueId}/clubs/${clubId}`;
  try {
    const safeActive = club.activePlayerIds
      .slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS)
      .map((id) => sanitizeId(id));
    const safeBench = getClubBenchIds(club)
      .slice(0, BLUEPRINT_LIMITS.MAX_BENCH_PLAYERS)
      .map((id) => sanitizeId(id));
    const safeRoster = [...safeActive, ...safeBench];
    const safeCap =
      club.captainId && safeRoster.includes(sanitizeId(club.captainId))
        ? sanitizeId(club.captainId)
        : null;

    const clubOp = await queueClubUpsert(targetDb, leagueId, uid, club, {
      activePlayerIds: safeActive,
      benchPlayerIds: safeBench,
      benchPlayerId: safeBench[0] || null,
      captainId: safeCap,
      captainUid: club.captainUid ? truncateString(club.captainUid, 128) : null,
      captainMode: club.captainMode || 'SQUAD_PLAYER',
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(targetDb);
    clubOp(batch);
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncClubOwnershipUpdate(
  uid: string,
  club: Club,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const clubId = sanitizeId(club.id);
  const path = `leagues/${leagueId}/clubs/${clubId}`;
  try {
    const safeRoster = [...club.activePlayerIds, ...getClubBenchIds(club)].map((id) => sanitizeId(id));
    const safeCap =
      club.captainId && safeRoster.includes(sanitizeId(club.captainId))
        ? sanitizeId(club.captainId)
        : null;

    const clubOp = await queueClubUpsert(targetDb, leagueId, uid, club, {
      budget: Math.max(0, Math.min(100000, roundMoney(club.budget))),
      managerName: truncateString(club.managerName, BLUEPRINT_LIMITS.MANAGER_NAME_MAX) || 'Manager',
      ownerUid: club.ownerUid ? truncateString(club.ownerUid, 128) : null,
      captainUid: club.captainUid ? truncateString(club.captainUid, 128) : null,
      captainMode: club.captainMode || 'SQUAD_PLAYER',
      captainId: safeCap,
      updatedAt: serverTimestamp(),
    });

    const batch = writeBatch(targetDb);
    clubOp(batch);
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncAdminPlayerCreate(
  uid: string,
  player: Player,
  updatedClub: Club | null,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const playerId = sanitizeId(player.id);
  try {
    let clubOp: ((batch: ReturnType<typeof writeBatch>) => void) | null = null;
    if (updatedClub) {
      const safeActive = updatedClub.activePlayerIds
        .slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS)
        .map((id) => sanitizeId(id));
      const safeBench = getClubBenchIds(updatedClub)
        .slice(0, BLUEPRINT_LIMITS.MAX_BENCH_PLAYERS)
        .map((id) => sanitizeId(id));
      const safeRoster = [...safeActive, ...safeBench];
      const safeCap =
        updatedClub.captainId && safeRoster.includes(sanitizeId(updatedClub.captainId))
          ? sanitizeId(updatedClub.captainId)
          : null;
      clubOp = await queueClubUpsert(targetDb, leagueId, uid, updatedClub, {
        activePlayerIds: safeActive,
        benchPlayerIds: safeBench,
        benchPlayerId: safeBench[0] || null,
        captainId: safeCap,
        updatedAt: serverTimestamp(),
      });
    }

    const batch = writeBatch(targetDb);
    batch.set(doc(targetDb, 'leagues', leagueId, 'players', playerId), {
      ...buildPlayerPayload(uid, player),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (clubOp) {
      clubOp(batch);
    }
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leagues/${leagueId}/players/${playerId}`);
  }
}

export async function syncDemoPlayersBatch(
  uid: string,
  players: Player[],
  touchedClubs: Club[],
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  if (players.length === 0) return;
  const leagueId = getLeagueDocId(uid);
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const player of players) {
      const playerId = sanitizeId(player.id);
      ops.push((batch) =>
        batch.set(doc(targetDb, 'leagues', leagueId, 'players', playerId), {
          ...buildPlayerPayload(uid, player),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    for (const club of touchedClubs) {
      const safeActive = club.activePlayerIds
        .slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS)
        .map((id) => sanitizeId(id));
      const safeBench = getClubBenchIds(club)
        .slice(0, BLUEPRINT_LIMITS.MAX_BENCH_PLAYERS)
        .map((id) => sanitizeId(id));
      const safeRoster = [...safeActive, ...safeBench];
      const safeCap =
        club.captainId && safeRoster.includes(sanitizeId(club.captainId))
          ? sanitizeId(club.captainId)
          : null;

      const clubOp = await queueClubUpsert(targetDb, leagueId, uid, club, {
        activePlayerIds: safeActive,
        benchPlayerIds: safeBench,
        benchPlayerId: safeBench[0] || null,
        captainId: safeCap,
        updatedAt: serverTimestamp(),
      });
      ops.push(clubOp);
    }

    ops.push((batch) =>
      batch.update(doc(targetDb, 'leagues', leagueId), {
        revisions: nextRevisions,
        lastClientId: getClientInstanceId(),
        updatedAt: serverTimestamp(),
      })
    );

    await commitChunked(targetDb, ops, 200);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leagues/${leagueId}/players`);
  }
}

export async function syncPlayerPhoto(
  uid: string,
  playerId: string,
  photoUrl: string | null,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const safePlayerId = sanitizeId(playerId);
  const path = `leagues/${leagueId}/players/${safePlayerId}`;
  try {
    const batch = writeBatch(targetDb);
    batch.update(doc(targetDb, 'leagues', leagueId, 'players', safePlayerId), {
      photoUrl: sanitizePlayerPhotoUrl(photoUrl),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncPlayerListing(
  uid: string,
  player: Player,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const playerId = sanitizeId(player.id);
  const path = `leagues/${leagueId}/players/${playerId}`;
  try {
    const batch = writeBatch(targetDb);
    batch.update(doc(targetDb, 'leagues', leagueId, 'players', playerId), {
      listedForSale: Boolean(player.listedForSale),
      askingPrice: player.askingPrice != null ? clampMoney(player.askingPrice) : null,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncTransferExecution(
  uid: string,
  params: {
    clubs: Club[];
    player: Player;
    extraPlayers?: Player[];
    updatedOffers?: TransferOffer[];
    newsItem?: NewsItem;
    ledgerEntries?: ClubTransactionRecord[];
    soldAuctionId?: string;
    nextRevisions: LeagueRevisions;
  },
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  try {
    const clubOps = await Promise.all(
      params.clubs.map((club) => {
        const safeActive = club.activePlayerIds
          .slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS)
          .map((id) => sanitizeId(id));
        const safeBench = getClubBenchIds(club)
          .slice(0, BLUEPRINT_LIMITS.MAX_BENCH_PLAYERS)
          .map((id) => sanitizeId(id));
        const safeRoster = [...safeActive, ...safeBench];
        const safeCap =
          club.captainId && safeRoster.includes(sanitizeId(club.captainId))
            ? sanitizeId(club.captainId)
            : null;
        return queueClubUpsert(targetDb, leagueId, uid, club, {
          budget: Math.max(0, Math.min(100000, roundMoney(club.budget))),
          activePlayerIds: safeActive,
          benchPlayerIds: safeBench,
          benchPlayerId: safeBench[0] || null,
          captainId: safeCap,
          fixedPricePlayerId: club.fixedPricePlayerId ? sanitizeId(club.fixedPricePlayerId) : null,
          updatedAt: serverTimestamp(),
        });
      })
    );

    const batch = writeBatch(targetDb);
    clubOps.forEach((op) => op(batch));

    const playersToUpdate = [params.player, ...(params.extraPlayers || [])];
    playersToUpdate.forEach((p) => {
      batch.update(doc(targetDb, 'leagues', leagueId, 'players', sanitizeId(p.id)), {
        clubId: p.clubId ? sanitizeId(p.clubId) : null,
        marketValue: clampMoney(p.marketValue),
        listedForSale: Boolean(p.listedForSale),
        askingPrice: p.askingPrice != null ? clampMoney(p.askingPrice) : null,
        signingMode: p.signingMode || 'OPEN',
        fixedPrice: p.fixedPrice != null ? clampMoney(p.fixedPrice) : null,
        loanFromClubId: p.loanFromClubId ? sanitizeId(p.loanFromClubId) : null,
        loanReturnMatchday: p.loanReturnMatchday != null ? Math.floor(p.loanReturnMatchday) : null,
        updatedAt: serverTimestamp(),
      });
    });

    params.updatedOffers?.forEach((offer) => {
      batch.update(doc(targetDb, 'leagues', leagueId, 'offers', sanitizeId(offer.id)), {
        status: offer.status,
        updatedAt: serverTimestamp(),
      });
    });

    if (params.newsItem) {
      batch.set(doc(targetDb, 'leagues', leagueId, 'news', sanitizeId(params.newsItem.id)), {
        ...buildNewsPayload(uid, params.newsItem),
        createdAt: serverTimestamp(),
      });
    }

    params.ledgerEntries?.forEach((tx) => {
      batch.set(doc(targetDb, 'leagues', leagueId, 'ledger', sanitizeId(tx.id)), {
        ownerId: uid,
        clubId: sanitizeId(tx.clubId),
        type: tx.type,
        amount: roundMoney(tx.amount),
        description: truncateString(tx.description, 160),
        counterparty: tx.counterparty ? truncateString(tx.counterparty, 60) : null,
        balanceAfter: Math.max(0, Math.min(100000, roundMoney(tx.balanceAfter))),
        createdAtMs: Number(tx.createdAtMs || Date.now()),
        createdAt: serverTimestamp(),
      });
    });

    if (params.soldAuctionId && targetDb === primaryDb) {
      batch.update(doc(primaryDb, 'auctions', sanitizeId(params.soldAuctionId)), {
        status: 'SOLD',
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: params.nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leagues/${leagueId}`);
  }
}

export async function syncNewOffer(
  uid: string,
  offer: TransferOffer,
  nextRevisions: LeagueRevisions,
  newsItem?: NewsItem,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const offerId = sanitizeId(offer.id);
  try {
    const batch = writeBatch(targetDb);
    batch.set(doc(targetDb, 'leagues', leagueId, 'offers', offerId), {
      ...buildOfferPayload(uid, offer),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (newsItem) {
      batch.set(doc(targetDb, 'leagues', leagueId, 'news', sanitizeId(newsItem.id)), {
        ...buildNewsPayload(uid, newsItem),
        createdAt: serverTimestamp(),
      });
    }
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `leagues/${leagueId}/offers/${offerId}`);
  }
}

export async function syncOfferRejection(
  uid: string,
  offerId: string,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const safeId = sanitizeId(offerId);
  try {
    const batch = writeBatch(targetDb);
    batch.update(doc(targetDb, 'leagues', leagueId, 'offers', safeId), {
      status: 'REJECTED',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(targetDb, 'leagues', leagueId), {
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leagues/${leagueId}/offers/${safeId}`);
  }
}

export async function syncMatchResult(
  uid: string,
  params: {
    leagueMeta: Pick<LeagueState, 'currentMatchday' | 'transferWindowOpen' | 'userClubId' | 'seasonName'>;
    clubs: Club[];
    players: Player[];
    match: Match;
    isNewMatch: boolean;
    newsItem: NewsItem;
    nextRevisions: LeagueRevisions;
  },
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    ops.push((batch) =>
      batch.update(doc(targetDb, 'leagues', leagueId), {
        currentMatchday: params.leagueMeta.currentMatchday,
        transferWindowOpen: params.leagueMeta.transferWindowOpen,
        userClubId: sanitizeId(params.leagueMeta.userClubId),
        seasonName: truncateString(params.leagueMeta.seasonName, BLUEPRINT_LIMITS.SEASON_NAME_MAX),
        revisions: params.nextRevisions,
        lastClientId: getClientInstanceId(),
        updatedAt: serverTimestamp(),
      })
    );

    const clubOps = await Promise.all(
      params.clubs.map((club) =>
        queueClubUpsert(targetDb, leagueId, uid, club, {
          budget: Math.max(0, Math.min(100000, roundMoney(club.budget))),
          played: club.played,
          won: club.won,
          drawn: club.drawn,
          lost: club.lost,
          gf: club.gf,
          ga: club.ga,
          points: club.points,
          form: club.form.slice(-BLUEPRINT_LIMITS.MAX_FORM_ENTRIES),
          updatedAt: serverTimestamp(),
        })
      )
    );
    clubOps.forEach((op) => ops.push(op));

    params.players.forEach((player) => {
      ops.push((batch) =>
        batch.update(doc(targetDb, 'leagues', leagueId, 'players', sanitizeId(player.id)), {
          marketValue: clampMoney(player.marketValue),
          goals: player.goals,
          matchesPlayed: player.matchesPlayed,
          wins: Math.max(0, Math.min(500, Math.floor(player.wins ?? 0))),
          draws: Math.max(0, Math.min(500, Math.floor(player.draws ?? 0))),
          losses: Math.max(0, Math.min(500, Math.floor(player.losses ?? 0))),
          form: Array.isArray(player.form) ? player.form.slice(-5) : [],
          recentPriceDelta: Math.max(-5000, Math.min(5000, roundMoney(player.recentPriceDelta ?? 0))),
          winRate: player.winRate != null ? Math.max(0, Math.min(100, Math.floor(player.winRate))) : null,
          starRating: player.starRating != null ? Math.max(0, Math.min(500, Math.floor(player.starRating))) : null,
          tier: player.tier,
          updatedAt: serverTimestamp(),
        })
      );
    });

    const matchRef = doc(targetDb, 'leagues', leagueId, 'matches', sanitizeId(params.match.id));
    if (params.isNewMatch) {
      ops.push((batch) =>
        batch.set(matchRef, {
          ...buildMatchPayload(uid, params.match),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      ops.push((batch) =>
        batch.update(matchRef, {
          homeScore: params.match.homeScore,
          awayScore: params.match.awayScore,
          status: params.match.status,
          goalscorers: params.match.goalscorers.slice(0, BLUEPRINT_LIMITS.MAX_GOALSCORERS),
          playedAt: params.match.playedAt ?? null,
          homePrize: params.match.homePrize ?? null,
          awayPrize: params.match.awayPrize ?? null,
          updatedAt: serverTimestamp(),
        })
      );
    }

    ops.push((batch) =>
      batch.set(doc(targetDb, 'leagues', leagueId, 'news', sanitizeId(params.newsItem.id)), {
        ...buildNewsPayload(uid, params.newsItem),
        createdAt: serverTimestamp(),
      })
    );

    await commitChunked(targetDb, ops, 200);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leagues/${leagueId}/matches/${params.match.id}`);
  }
}

export async function syncPlayersStatsBatch(
  uid: string,
  players: Player[],
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  if (players.length === 0) return;
  const leagueId = getLeagueDocId(uid);
  try {
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = players.map((player) => (batch) =>
      batch.update(doc(targetDb, 'leagues', leagueId, 'players', sanitizeId(player.id)), {
        marketValue: clampMoney(player.marketValue),
        goals: Math.max(0, Math.min(500, Math.floor(player.goals))),
        matchesPlayed: Math.max(0, Math.min(500, Math.floor(player.matchesPlayed))),
        wins: Math.max(0, Math.min(500, Math.floor(player.wins ?? 0))),
        draws: Math.max(0, Math.min(500, Math.floor(player.draws ?? 0))),
        losses: Math.max(0, Math.min(500, Math.floor(player.losses ?? 0))),
        form: Array.isArray(player.form) ? player.form.slice(-5) : [],
        recentPriceDelta: Math.max(-5000, Math.min(5000, roundMoney(player.recentPriceDelta ?? 0))),
        winRate: player.winRate != null ? Math.max(0, Math.min(100, Math.floor(player.winRate))) : null,
        starRating: player.starRating != null ? Math.max(0, Math.min(500, Math.floor(player.starRating))) : null,
        tier: player.tier,
        updatedAt: serverTimestamp(),
      })
    );
    ops.push((batch) =>
      batch.update(doc(targetDb, 'leagues', leagueId), {
        revisions: nextRevisions,
        lastClientId: getClientInstanceId(),
        updatedAt: serverTimestamp(),
      })
    );
    await commitChunked(targetDb, ops, 200);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leagues/${leagueId}/players`);
  }
}

export async function syncClubRewardsAndTrophies(
  uid: string,
  clubs: Club[],
  ledgerEntries: ClubTransactionRecord[],
  newsItem: NewsItem | undefined,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  try {
    const clubOps = await Promise.all(
      clubs.map((club) =>
        queueClubUpsert(targetDb, leagueId, uid, club, {
          budget: Math.max(0, Math.min(100000, roundMoney(club.budget))),
          trophies: (club.trophies || []).slice(-20),
          updatedAt: serverTimestamp(),
        })
      )
    );
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [...clubOps];
    ledgerEntries.forEach((tx) => {
      ops.push((batch) =>
        batch.set(doc(targetDb, 'leagues', leagueId, 'ledger', sanitizeId(tx.id)), {
          ownerId: uid,
          clubId: sanitizeId(tx.clubId),
          type: tx.type,
          amount: roundMoney(tx.amount),
          description: truncateString(tx.description, 160),
          counterparty: tx.counterparty ? truncateString(tx.counterparty, 60) : null,
          balanceAfter: Math.max(0, Math.min(100000, roundMoney(tx.balanceAfter))),
          createdAtMs: Number(tx.createdAtMs || Date.now()),
          createdAt: serverTimestamp(),
        })
      );
    });
    if (newsItem) {
      ops.push((batch) =>
        batch.set(doc(targetDb, 'leagues', leagueId, 'news', sanitizeId(newsItem.id)), {
          ...buildNewsPayload(uid, newsItem),
          createdAt: serverTimestamp(),
        })
      );
    }
    ops.push((batch) =>
      batch.update(doc(targetDb, 'leagues', leagueId), {
        revisions: nextRevisions,
        lastClientId: getClientInstanceId(),
        updatedAt: serverTimestamp(),
      })
    );
    await commitChunked(targetDb, ops, 200);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `leagues/${leagueId}/clubs`);
  }
}

export async function syncSeasonArchive(
  uid: string,
  archive: SeasonArchiveRecord,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  const archiveId = sanitizeId(archive.id);
  try {
    await setDoc(doc(targetDb, 'leagues', leagueId, 'archives', archiveId), {
      ownerId: uid,
      id: archiveId,
      seasonName: truncateString(archive.seasonName, 64),
      archivedAtMs: archive.archivedAtMs,
      championClubId: sanitizeId(archive.championClubId),
      championClubName: truncateString(archive.championClubName, 60),
      championShortCode: archive.championShortCode.slice(0, 6),
      championPoints: archive.championPoints,
      runnerUpClubName: truncateString(archive.runnerUpClubName, 60),
      thirdPlaceClubName: truncateString(archive.thirdPlaceClubName, 60),
      goldenBootPlayerName: truncateString(archive.goldenBootPlayerName, 60),
      goldenBootGoals: archive.goldenBootGoals,
      mvpPlayerName: truncateString(archive.mvpPlayerName, 60),
      mvpMarketValue: archive.mvpMarketValue,
      totalGoals: archive.totalGoals,
      matchesPlayed: archive.matchesPlayed,
      topStandings: archive.topStandings.slice(0, 6),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Season archive cloud write notice:', error);
  }
}

export async function syncWindowNews(
  uid: string,
  open: boolean,
  newsItem: NewsItem,
  nextRevisions: LeagueRevisions,
  targetDb: Firestore = primaryDb
): Promise<void> {
  const leagueId = getLeagueDocId(uid);
  try {
    const batch = writeBatch(targetDb);
    batch.update(doc(targetDb, 'leagues', leagueId), {
      transferWindowOpen: open,
      revisions: nextRevisions,
      lastClientId: getClientInstanceId(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(targetDb, 'leagues', leagueId, 'news', sanitizeId(newsItem.id)), {
      ...buildNewsPayload(uid, newsItem),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leagues/${leagueId}`);
  }
}
