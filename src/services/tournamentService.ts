import {
  collection,
  collectionGroup,
  deleteDoc,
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
  writeBatch,
} from 'firebase/firestore';
import { db as primaryDb, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AnnouncementItemRecord,
  AnnouncementTone,
  CompetitionCategory,
  DEFAULT_TOURNAMENT_RULES,
  getClubPreset,
  GroupStandingRow,
  NotificationItemRecord,
  NotificationType,
  PlayerTournamentStanding,
  RegistrationStatus,
  ResultUploadAuthority,
  RewardSplit,
  TeamFormatSize,
  TournamentEntryType,
  TournamentFormat,
  TournamentMatchRecord,
  TournamentPlayerLeg,
  TournamentRecord,
  TournamentRefereeSlot,
  TournamentRegistrationRecord,
  TournamentStaffMember,
  TournamentStage,
} from '../types/tournament';
import { Player } from '../types/league';
import {
  buildDemo16ClubTournamentBundle,
  DEMO_TOURNAMENT_ID,
  getDemoRosterForClub,
} from '../data/demoTournamentSeed';
import { BLUEPRINT_LIMITS, sanitizeId, truncateString } from '../utils/validation';

const SANDBOX_STORAGE_KEY = 'bd_fc_pro_sandbox_tournaments_v4_demo';
const OFFLINE_TOURNAMENTS_CACHE_KEY = 'bd_fc_pro_cloud_tournaments_cache_v1';

interface SandboxStore {
  tournaments: TournamentRecord[];
  registrations: Record<string, TournamentRegistrationRecord[]>;
  matches: Record<string, TournamentMatchRecord[]>;
}

export function generateShortCode(prefix = 'BDFP'): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${rand}`;
}

export function generateInviteKey(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `INV-${suffix}`;
}

export function generateMatchCode(): string {
  const digits = Math.floor(100000 + Math.random() * 899999);
  return `M-${digits}`;
}

function createInitialSandboxStore(): SandboxStore {
  const demo = buildDemo16ClubTournamentBundle();
  return {
    tournaments: [demo.tournament],
    registrations: {
      [demo.tournament.id]: demo.registrations,
    },
    matches: {
      [demo.tournament.id]: demo.matches,
    },
  };
}

export function loadSandboxStore(): SandboxStore {
  try {
    const raw = window.localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSandboxStore();
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as SandboxStore;
    if (!parsed || !Array.isArray(parsed.tournaments)) {
      const seed = createInitialSandboxStore();
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return parsed;
  } catch {
    return createInitialSandboxStore();
  }
}

export function saveSandboxStore(store: SandboxStore): void {
  try {
    window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota issues
  }
}

export function readCachedCloudTournaments(): TournamentRecord[] {
  try {
    const raw = window.localStorage.getItem(OFFLINE_TOURNAMENTS_CACHE_KEY);
    return raw ? (JSON.parse(raw) as TournamentRecord[]) : [];
  } catch {
    return [];
  }
}

function writeCachedCloudTournaments(list: TournamentRecord[]): void {
  try {
    window.localStorage.setItem(OFFLINE_TOURNAMENTS_CACHE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage issues
  }
}

function mapTournamentDoc(id: string, data: Record<string, unknown>): TournamentRecord {
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  const rawRules = Array.isArray(data.rules)
    ? data.rules.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, 20)
    : undefined;
  const rawTournamentAdmins: TournamentStaffMember[] = Array.isArray(data.tournamentAdmins)
    ? (data.tournamentAdmins as unknown[])
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          uid: String(item.uid || ''),
          displayName: String(item.displayName || 'Tournament Admin'),
          email: item.email ? String(item.email) : undefined,
        }))
        .filter((item) => item.uid.length > 0)
        .slice(0, 10)
    : [];

  const rawTournamentAdminUids: string[] = Array.isArray(data.tournamentAdminUids)
    ? data.tournamentAdminUids
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .slice(0, 10)
    : rawTournamentAdmins.map((a) => a.uid);

  const validSlots: TournamentRefereeSlot[] = ['A', 'B', 'C', 'D', 'KNOCKOUT'];
  const rawGroupReferees: Partial<Record<TournamentRefereeSlot, TournamentStaffMember>> = {};
  if (data.groupReferees && typeof data.groupReferees === 'object') {
    const src = data.groupReferees as Record<string, unknown>;
    validSlots.forEach((slot) => {
      const entry = src[slot];
      if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        const refUid = String(obj.uid || '').trim();
        if (refUid) {
          rawGroupReferees[slot] = {
            uid: refUid,
            displayName: String(obj.displayName || 'Group Referee'),
            email: obj.email ? String(obj.email) : undefined,
          };
        }
      }
    });
  }

  const rawRefereeUids: string[] = Array.isArray(data.refereeUids)
    ? data.refereeUids
        .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
        .slice(0, 10)
    : Array.from(
        new Set(
          Object.values(rawGroupReferees)
            .map((r) => r?.uid || '')
            .filter(Boolean)
        )
      );

  return {
    id: String(data.id || id),
    shortCode: String(data.shortCode || id.slice(0, 8).toUpperCase()),
    title: String(data.title || 'Untitled Tournament'),
    seasonLabel: data.seasonLabel ? String(data.seasonLabel) : null,
    description: data.description ? String(data.description) : '',
    organizerName: String(data.organizerName || 'Organizer'),
    creatorUid: String(data.creatorUid || ''),
    format: (data.format || 'group_knockout') as TournamentFormat,
    competitionType: (data.competitionType || 'BDFC_LEAGUE') as CompetitionCategory,
    teamSize: (data.teamSize === 4 || data.teamSize === 5 || data.teamSize === 6 || data.teamSize === 7 ? data.teamSize : 6) as TeamFormatSize,
    legsPerPairing: (data.legsPerPairing === 1 ? 1 : 2) as 1 | 2,
    maxSlots: (data.maxSlots === 8 || data.maxSlots === 16 || data.maxSlots === 32 ? data.maxSlots : 16) as 8 | 16 | 32,
    entryType: (data.entryType || 'public') as TournamentEntryType,
    inviteKey: data.inviteKey ? String(data.inviteKey) : null,
    prizePool: data.prizePool ? String(data.prizePool) : '',
    rewardSplit: (data.rewardSplit || 'top_3') as RewardSplit,
    status: (data.status || 'REGISTRATION') as TournamentRecord['status'],
    resultUploadAuthority: (data.resultUploadAuthority === 'PUBLISHER_ONLY' ? 'PUBLISHER_ONLY' : 'PLAYER') as ResultUploadAuthority,
    rules: rawRules && rawRules.length > 0 ? rawRules : DEFAULT_TOURNAMENT_RULES,
    messengerLink: data.messengerLink ? String(data.messengerLink) : null,
    whatsappLink: data.whatsappLink ? String(data.whatsappLink) : null,
    discordLink: data.discordLink ? String(data.discordLink) : null,
    telegramLink: data.telegramLink ? String(data.telegramLink) : null,
    otherSocialLink: data.otherSocialLink ? String(data.otherSocialLink) : null,
    supportNotice: data.supportNotice ? String(data.supportNotice) : null,
    tournamentAdminUids: rawTournamentAdminUids,
    tournamentAdmins: rawTournamentAdmins,
    groupReferees: rawGroupReferees,
    refereeUids: rawRefereeUids,
    registeredCount: Number(data.registeredCount || 0),
    groupsInitialized: Boolean(data.groupsInitialized),
    knockoutInitialized: Boolean(data.knockoutInitialized),
    championUid: data.championUid ? String(data.championUid) : null,
    championName: data.championName ? String(data.championName) : null,
    prizesDistributed: Boolean(data.prizesDistributed),
    isSandbox: false,
    createdAtMs: created?.toMillis ? created.toMillis() : Date.now(),
  };
}

// =========================================================================
// Official Firestore + Sandbox Subscriptions & CRUD
// =========================================================================

export const TOURNAMENTS_PAGE_SIZE = 15;

export function subscribeCloudTournaments(
  db: Firestore,
  uid: string,
  isAdmin: boolean,
  onUpdate: (payload: {
    items: TournamentRecord[];
    lastDoc: DocumentSnapshot | null;
    hasMore: boolean;
  }) => void
): () => void {
  let primaryList: TournamentRecord[] = [];
  let ownList: TournamentRecord[] = [];
  let adminAssignedList: TournamentRecord[] = [];
  let refAssignedList: TournamentRecord[] = [];
  let lastPrimaryDoc: DocumentSnapshot | null = null;
  let primaryHasMore = false;

  const emitMerged = () => {
    const mergedMap = new Map<string, TournamentRecord>();
    primaryList.forEach((t) => mergedMap.set(t.id, t));
    ownList.forEach((t) => mergedMap.set(t.id, t));
    adminAssignedList.forEach((t) => mergedMap.set(t.id, t));
    refAssignedList.forEach((t) => mergedMap.set(t.id, t));
    const merged = Array.from(mergedMap.values()).sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
    writeCachedCloudTournaments(merged);
    onUpdate({
      items: merged,
      lastDoc: lastPrimaryDoc,
      hasMore: primaryHasMore,
    });
  };

  const primaryConstraints: QueryConstraint[] = isAdmin
    ? [orderBy('createdAt', 'desc'), orderBy(documentId(), 'desc'), limit(TOURNAMENTS_PAGE_SIZE)]
    : [
        where('entryType', '==', 'public'),
        orderBy('createdAt', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(TOURNAMENTS_PAGE_SIZE),
      ];

  const unsubPrimary = onSnapshot(
    query(collection(db, 'tournaments'), ...primaryConstraints),
    (snap) => {
      primaryList = snap.docs.map((d) => mapTournamentDoc(d.id, d.data()));
      lastPrimaryDoc = snap.docs[snap.docs.length - 1] || null;
      primaryHasMore = snap.docs.length === TOURNAMENTS_PAGE_SIZE;
      emitMerged();
    },
    (err) => {
      console.error('Tournament listener warning:', err);
      onUpdate({
        items: readCachedCloudTournaments(),
        lastDoc: null,
        hasMore: false,
      });
    }
  );

  // Regular users also listen to their own hosted cups and tournaments where they are assigned Admin or Group Referee
  let unsubOwn: () => void = () => {};
  let unsubAdminAssigned: () => void = () => {};
  let unsubRefAssigned: () => void = () => {};
  if (!isAdmin && uid) {
    unsubOwn = onSnapshot(
      query(
        collection(db, 'tournaments'),
        where('creatorUid', '==', uid),
        orderBy('createdAt', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(TOURNAMENTS_PAGE_SIZE)
      ),
      (snap) => {
        ownList = snap.docs.map((d) => mapTournamentDoc(d.id, d.data()));
        emitMerged();
      },
      (err) => {
        console.warn('Own tournaments listener warning:', err);
      }
    );

    unsubAdminAssigned = onSnapshot(
      query(
        collection(db, 'tournaments'),
        where('tournamentAdminUids', 'array-contains', uid),
        limit(TOURNAMENTS_PAGE_SIZE)
      ),
      (snap) => {
        adminAssignedList = snap.docs.map((d) => mapTournamentDoc(d.id, d.data()));
        emitMerged();
      },
      (err) => {
        console.warn('Assigned tournament admins listener warning:', err);
      }
    );

    unsubRefAssigned = onSnapshot(
      query(
        collection(db, 'tournaments'),
        where('refereeUids', 'array-contains', uid),
        limit(TOURNAMENTS_PAGE_SIZE)
      ),
      (snap) => {
        refAssignedList = snap.docs.map((d) => mapTournamentDoc(d.id, d.data()));
        emitMerged();
      },
      (err) => {
        console.warn('Assigned tournament referees listener warning:', err);
      }
    );
  }

  return () => {
    unsubPrimary();
    unsubOwn();
    unsubAdminAssigned();
    unsubRefAssigned();
  };
}

export async function fetchMoreTournaments(
  db: Firestore,
  cursorDoc: DocumentSnapshot,
  isAdmin: boolean,
  pageSize = TOURNAMENTS_PAGE_SIZE
): Promise<{
  items: TournamentRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  try {
    const constraints: QueryConstraint[] = isAdmin
      ? [
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(cursorDoc),
          limit(pageSize),
        ]
      : [
          where('entryType', '==', 'public'),
          orderBy('createdAt', 'desc'),
          orderBy(documentId(), 'desc'),
          startAfter(cursorDoc),
          limit(pageSize),
        ];
    const snap = await getDocs(query(collection(db, 'tournaments'), ...constraints));
    return {
      items: snap.docs.map((d) => mapTournamentDoc(d.id, d.data())),
      lastDoc: snap.docs[snap.docs.length - 1] || null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tournaments');
  }
}

export async function createTournamentRecord(
  db: Firestore,
  creatorUid: string,
  input: {
    title: string;
    seasonLabel?: string;
    description?: string;
    organizerName: string;
    format: TournamentFormat;
    competitionType?: CompetitionCategory;
    teamSize?: TeamFormatSize;
    legsPerPairing?: 1 | 2;
    maxSlots: 8 | 16 | 32;
    entryType: TournamentEntryType;
    prizePool?: string;
    rewardSplit: RewardSplit;
    resultUploadAuthority?: ResultUploadAuthority;
    rules?: string[];
    messengerLink?: string;
    whatsappLink?: string;
    discordLink?: string;
    telegramLink?: string;
    otherSocialLink?: string;
    supportNotice?: string;
    isSandbox?: boolean;
  }
): Promise<TournamentRecord> {
  const id = sanitizeId(`cup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, BLUEPRINT_LIMITS.ID_MAX);
  const shortCode = generateShortCode('BDFP');
  const inviteKey = input.entryType === 'invited' ? generateInviteKey() : null;
  const teamSize: TeamFormatSize =
    input.teamSize === 4 || input.teamSize === 5 || input.teamSize === 6 || input.teamSize === 7
      ? input.teamSize
      : 6;
  const legsPerPairing: 1 | 2 = input.legsPerPairing === 1 ? 1 : 2;
  const competitionType: CompetitionCategory = input.competitionType || 'BDFC_LEAGUE';
  const resultUploadAuthority: ResultUploadAuthority =
    input.resultUploadAuthority === 'PUBLISHER_ONLY' ? 'PUBLISHER_ONLY' : 'PLAYER';
  const sanitizedRules = (input.rules && input.rules.length > 0 ? input.rules : DEFAULT_TOURNAMENT_RULES)
    .map((r) => truncateString(r.trim(), 240))
    .filter(Boolean)
    .slice(0, 20);

  const record: TournamentRecord = {
    id,
    shortCode,
    title: truncateString(input.title, 80) || 'BD FC PRO Cup',
    seasonLabel: input.seasonLabel ? truncateString(input.seasonLabel, 40) : 'SEASON 1',
    description: truncateString(input.description || '', 400),
    organizerName: truncateString(input.organizerName, 60) || 'Official TM',
    creatorUid,
    format: input.format,
    competitionType,
    teamSize,
    legsPerPairing,
    maxSlots: input.maxSlots,
    entryType: input.entryType,
    inviteKey,
    prizePool: truncateString(input.prizePool || '', 60),
    rewardSplit: input.rewardSplit,
    status: 'REGISTRATION',
    resultUploadAuthority,
    rules: sanitizedRules,
    messengerLink: input.messengerLink ? truncateString(input.messengerLink, 240) : null,
    whatsappLink: input.whatsappLink ? truncateString(input.whatsappLink, 240) : null,
    discordLink: input.discordLink ? truncateString(input.discordLink, 240) : null,
    telegramLink: input.telegramLink ? truncateString(input.telegramLink, 240) : null,
    otherSocialLink: input.otherSocialLink ? truncateString(input.otherSocialLink, 240) : null,
    supportNotice: input.supportNotice ? truncateString(input.supportNotice, 400) : null,
    tournamentAdminUids: [],
    tournamentAdmins: [],
    groupReferees: {},
    refereeUids: [],
    registeredCount: 0,
    groupsInitialized: false,
    knockoutInitialized: false,
    championUid: null,
    championName: null,
    isSandbox: Boolean(input.isSandbox),
    createdAtMs: Date.now(),
  };

  if (input.isSandbox) {
    const store = loadSandboxStore();
    store.tournaments = [record, ...store.tournaments];
    store.registrations[id] = [];
    store.matches[id] = [];
    saveSandboxStore(store);
    return record;
  }

  const path = `tournaments/${id}`;
  try {
    await setDoc(doc(db, 'tournaments', id), {
      id: record.id,
      shortCode: record.shortCode,
      title: record.title,
      seasonLabel: record.seasonLabel,
      description: record.description || '',
      organizerName: record.organizerName,
      creatorUid: record.creatorUid,
      format: record.format,
      competitionType: record.competitionType,
      teamSize: record.teamSize,
      legsPerPairing: record.legsPerPairing,
      maxSlots: record.maxSlots,
      entryType: record.entryType,
      inviteKey: record.inviteKey,
      prizePool: record.prizePool || '',
      rewardSplit: record.rewardSplit,
      status: record.status,
      resultUploadAuthority: record.resultUploadAuthority,
      rules: record.rules,
      messengerLink: record.messengerLink,
      whatsappLink: record.whatsappLink,
      discordLink: record.discordLink,
      telegramLink: record.telegramLink,
      otherSocialLink: record.otherSocialLink,
      supportNotice: record.supportNotice,
      tournamentAdminUids: [],
      tournamentAdmins: [],
      groupReferees: {},
      refereeUids: [],
      registeredCount: 0,
      groupsInitialized: false,
      knockoutInitialized: false,
      championUid: null,
      championName: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return record;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

function mapRegistrationDoc(
  docId: string,
  tournamentId: string,
  data: Record<string, unknown>
): TournamentRegistrationRecord {
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id: String(data.id || docId),
    tournamentId: String(data.tournamentId || tournamentId),
    uid: String(data.uid || docId),
    inGameName: String(data.inGameName || 'Player'),
    inGameUID: String(data.inGameUID || '000000'),
    ovr: Number(data.ovr || 100),
    clubId: String(data.clubId || 'manchester-united'),
    fbUrl: data.fbUrl ? String(data.fbUrl) : null,
    whatsappNumber: data.whatsappNumber ? String(data.whatsappNumber) : null,
    status: (data.status || 'PENDING') as RegistrationStatus,
    groupName: data.groupName ? String(data.groupName) : null,
    seedNumber: typeof data.seedNumber === 'number' ? data.seedNumber : null,
    createdAtMs: created?.toMillis ? created.toMillis() : Date.now(),
  };
}

export async function fetchTournamentDetails(
  db: Firestore,
  tournamentId: string,
  isSandbox?: boolean,
  options?: { uid?: string | null; isHostOrAdmin?: boolean }
): Promise<{
  registrations: TournamentRegistrationRecord[];
  matches: TournamentMatchRecord[];
}> {
  if (isSandbox) {
    const store = loadSandboxStore();
    return {
      registrations: store.registrations[tournamentId] || [],
      matches: store.matches[tournamentId] || [],
    };
  }

  try {
    const isHostOrAdmin = Boolean(options?.isHostOrAdmin);
    const viewerUid = options?.uid || null;

    const regPromise = isHostOrAdmin
      ? getDocs(
          query(
            collection(db, 'tournaments', tournamentId, 'registrations'),
            orderBy('createdAt', 'desc'),
            limit(64)
          )
        )
      : viewerUid
      ? getDocs(
          query(
            collection(db, 'tournaments', tournamentId, 'registrations'),
            where('uid', '==', viewerUid),
            limit(1)
          )
        )
      : Promise.resolve(null);

    const matchPromise = getDocs(
      query(
        collection(db, 'tournaments', tournamentId, 'tMatches'),
        orderBy('roundOrder', 'asc'),
        orderBy('matchIndex', 'asc'),
        limit(120)
      )
    );

    const [regSnap, matchSnap] = await Promise.all([regPromise, matchPromise]);

    const registrations: TournamentRegistrationRecord[] = regSnap
      ? regSnap.docs.map((d) => mapRegistrationDoc(d.id, tournamentId, d.data()))
      : [];

    const matches: TournamentMatchRecord[] = matchSnap.docs.map((d) =>
      mapMatchDoc(d.id, tournamentId, d.data())
    );

    return { registrations, matches };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `tournaments/${tournamentId}`);
  }
}

export async function fetchUserTournamentMatches(
  db: Firestore,
  uid: string
): Promise<TournamentMatchRecord[]> {
  if (!uid) return [];
  try {
    const [homeSnap, awaySnap, participantSnap] = await Promise.all([
      getDocs(
        query(collectionGroup(db, 'tMatches'), where('homeUid', '==', uid), limit(30))
      ).catch(() => null),
      getDocs(
        query(collectionGroup(db, 'tMatches'), where('awayUid', '==', uid), limit(30))
      ).catch(() => null),
      getDocs(
        query(collectionGroup(db, 'tMatches'), where('participantUids', 'array-contains', uid), limit(30))
      ).catch(() => null),
    ]);
    const map = new Map<string, TournamentMatchRecord>();
    [
      ...(homeSnap?.docs || []),
      ...(awaySnap?.docs || []),
      ...(participantSnap?.docs || []),
    ].forEach((d) => {
      const data = d.data();
      const tId = String(data.tournamentId || d.ref.parent.parent?.id || '');
      const mapped = mapMatchDoc(d.id, tId, data);
      map.set(`${tId}:${mapped.id}`, mapped);
    });
    return Array.from(map.values()).sort(
      (a, b) => a.roundOrder - b.roundOrder || a.matchIndex - b.matchIndex
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tMatches');
  }
}

export async function fetchDisputedTournamentMatches(
  db: Firestore
): Promise<TournamentMatchRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collectionGroup(db, 'tMatches'),
        where('status', 'in', ['reported', 'disputed']),
        orderBy('updatedAt', 'desc'),
        limit(25)
      )
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const tId = String(data.tournamentId || d.ref.parent.parent?.id || '');
      return mapMatchDoc(d.id, tId, data);
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tMatches');
  }
}

export async function fetchPendingRegistrationsForTournaments(
  db: Firestore,
  tournaments: TournamentRecord[]
): Promise<Array<{ tournament: TournamentRecord; registration: TournamentRegistrationRecord }>> {
  if (tournaments.length === 0) return [];
  const results: Array<{ tournament: TournamentRecord; registration: TournamentRegistrationRecord }> = [];
  await Promise.all(
    tournaments.slice(0, 6).map(async (t) => {
      if (t.isSandbox) return;
      try {
        const snap = await getDocs(
          query(
            collection(db, 'tournaments', t.id, 'registrations'),
            where('status', '==', 'PENDING'),
            orderBy('createdAt', 'desc'),
            limit(32)
          )
        );
        snap.docs.forEach((d) => {
          results.push({
            tournament: t,
            registration: mapRegistrationDoc(d.id, t.id, d.data()),
          });
        });
      } catch {
        // Skip tournaments without permission
      }
    })
  );
  return results;
}

function mapPlayerLegs(raw: unknown): TournamentPlayerLeg[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(0, 14)
    .map((item, idx) => ({
      id: String(item.id || `leg-${idx + 1}`),
      pairNumber: Math.max(1, Math.min(7, Number(item.pairNumber || Math.floor(idx / 2) + 1))),
      legNumber: (Number(item.legNumber) === 2 ? 2 : 1) as 1 | 2,
      homePlayerId: String(item.homePlayerId || `hp-${idx}`),
      homePlayerName: String(item.homePlayerName || 'Home Player'),
      homePlayerUid: item.homePlayerUid ? String(item.homePlayerUid) : null,
      awayPlayerId: String(item.awayPlayerId || `ap-${idx}`),
      awayPlayerName: String(item.awayPlayerName || 'Away Player'),
      awayPlayerUid: item.awayPlayerUid ? String(item.awayPlayerUid) : null,
      homeScore: typeof item.homeScore === 'number' ? item.homeScore : null,
      awayScore: typeof item.awayScore === 'number' ? item.awayScore : null,
      status: (item.status || 'scheduled') as TournamentPlayerLeg['status'],
      reportedByUid: item.reportedByUid ? String(item.reportedByUid) : null,
      disputedByUid: item.disputedByUid ? String(item.disputedByUid) : null,
      disputeReason: item.disputeReason ? String(item.disputeReason) : null,
      proofSummary: item.proofSummary ? String(item.proofSummary) : null,
      winnerSide: (item.winnerSide === 'home' || item.winnerSide === 'away' || item.winnerSide === 'draw'
        ? item.winnerSide
        : null) as TournamentPlayerLeg['winnerSide'],
    }));
}

function mapMatchDoc(
  docId: string,
  tournamentId: string,
  data: Record<string, unknown>
): TournamentMatchRecord {
  const participantUids = Array.isArray(data.participantUids)
    ? data.participantUids.filter((u): u is string => typeof u === 'string' && u.length > 0).slice(0, 18)
    : [];
  return {
    id: String(data.id || docId),
    matchCode: String(data.matchCode || generateMatchCode()),
    tournamentId: String(data.tournamentId || tournamentId),
    stage: (data.stage || 'GROUP') as TournamentStage,
    groupName: data.groupName ? String(data.groupName) : null,
    roundOrder: Number(data.roundOrder || 0),
    matchIndex: Number(data.matchIndex || 0),
    teamSize: (data.teamSize === 4 || data.teamSize === 5 || data.teamSize === 6 || data.teamSize === 7
      ? data.teamSize
      : 6) as TeamFormatSize,
    legsPerPairing: (data.legsPerPairing === 1 ? 1 : 2) as 1 | 2,
    homeUid: data.homeUid ? String(data.homeUid) : null,
    awayUid: data.awayUid ? String(data.awayUid) : null,
    homeName: String(data.homeName || 'TBD'),
    awayName: String(data.awayName || 'TBD'),
    homeClubId: data.homeClubId ? String(data.homeClubId) : null,
    awayClubId: data.awayClubId ? String(data.awayClubId) : null,
    homeOvr: typeof data.homeOvr === 'number' ? data.homeOvr : null,
    awayOvr: typeof data.awayOvr === 'number' ? data.awayOvr : null,
    homeScore: typeof data.homeScore === 'number' ? data.homeScore : null,
    awayScore: typeof data.awayScore === 'number' ? data.awayScore : null,
    homeLegWins: typeof data.homeLegWins === 'number' ? data.homeLegWins : null,
    awayLegWins: typeof data.awayLegWins === 'number' ? data.awayLegWins : null,
    playerLegs: mapPlayerLegs(data.playerLegs),
    participantUids,
    penaltyWinnerUid: data.penaltyWinnerUid ? String(data.penaltyWinnerUid) : null,
    winnerUid: data.winnerUid ? String(data.winnerUid) : null,
    status: (data.status || 'scheduled') as TournamentMatchRecord['status'],
    reportedByUid: data.reportedByUid ? String(data.reportedByUid) : null,
    disputedByUid: data.disputedByUid ? String(data.disputedByUid) : null,
    disputeReason: data.disputeReason ? String(data.disputeReason) : null,
    proofSummary: data.proofSummary ? String(data.proofSummary) : null,
    scheduledAt: data.scheduledAt ? String(data.scheduledAt) : null,
    isSandbox: false,
  };
}

export async function registerPlayerInTournament(
  db: Firestore,
  tournament: TournamentRecord,
  player: {
    uid: string;
    inGameName: string;
    inGameUID: string;
    ovr: number;
    clubId: string;
    fbUrl?: string;
    whatsappNumber?: string;
  }
): Promise<TournamentRegistrationRecord> {
  const normalizedClubId = sanitizeId(player.clubId || 'manchester-united', BLUEPRINT_LIMITS.SHORT_ID_MAX);
  const regId = normalizedClubId;
  const reg: TournamentRegistrationRecord = {
    id: regId,
    tournamentId: tournament.id,
    uid: player.uid,
    inGameName: truncateString(player.inGameName, 50) || 'Club',
    inGameUID: truncateString(player.inGameUID, 24) || 'CLUB',
    ovr: Math.max(50, Math.min(130, Math.round(player.ovr || 100))),
    clubId: normalizedClubId,
    fbUrl: player.fbUrl ? truncateString(player.fbUrl, 240) : null,
    whatsappNumber: player.whatsappNumber ? truncateString(player.whatsappNumber, 24) : null,
    status: tournament.isSandbox ? 'APPROVED' : 'PENDING',
    groupName: null,
    seedNumber: null,
    createdAtMs: Date.now(),
  };

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    const list = store.registrations[tournament.id] || [];
    if (!list.some((r) => r.clubId === normalizedClubId)) {
      store.registrations[tournament.id] = [...list, reg];
      store.tournaments = store.tournaments.map((t) =>
        t.id === tournament.id ? { ...t, registeredCount: store.registrations[tournament.id].length } : t
      );
      saveSandboxStore(store);
    }
    return reg;
  }

  const path = `tournaments/${tournament.id}/registrations/${regId}`;
  try {
    await setDoc(doc(db, 'tournaments', tournament.id, 'registrations', regId), {
      id: reg.id,
      tournamentId: reg.tournamentId,
      uid: reg.uid,
      inGameName: reg.inGameName,
      inGameUID: reg.inGameUID,
      ovr: reg.ovr,
      clubId: reg.clubId,
      fbUrl: reg.fbUrl,
      whatsappNumber: reg.whatsappNumber,
      status: 'PENDING',
      groupName: null,
      seedNumber: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return reg;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRegistrationDecision(
  db: Firestore,
  tournament: TournamentRecord,
  regId: string,
  decision: RegistrationStatus,
  approvedTotalAfter: number
): Promise<void> {
  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.registrations[tournament.id] = (store.registrations[tournament.id] || []).map((r) =>
      r.id === regId ? { ...r, status: decision } : r
    );
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, registeredCount: approvedTotalAfter } : t
    );
    saveSandboxStore(store);
    return;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tournaments', tournament.id, 'registrations', regId), {
      status: decision,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      registeredCount: Math.max(0, Math.min(64, approvedTotalAfter)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${tournament.id}/registrations/${regId}`);
  }
}

export function buildPlayerLegsForClubTie(params: {
  homeClubId?: string | null;
  homeClubName: string;
  homeUid?: string | null;
  awayClubId?: string | null;
  awayClubName: string;
  awayUid?: string | null;
  allPlayers: Player[];
  teamSize: TeamFormatSize;
  legsPerPairing: 1 | 2;
  useDemoFallback?: boolean;
}): { playerLegs: TournamentPlayerLeg[]; participantUids: string[] } {
  const {
    homeClubId,
    homeClubName,
    homeUid,
    awayClubId,
    awayClubName,
    awayUid,
    allPlayers,
    teamSize,
    legsPerPairing,
    useDemoFallback = false,
  } = params;

  const homeSquad = homeClubId
    ? allPlayers
        .filter((p) => p.clubId === homeClubId)
        .sort((a, b) => b.ovr - a.ovr)
        .slice(0, teamSize)
    : [];
  const awaySquad = awayClubId
    ? allPlayers
        .filter((p) => p.clubId === awayClubId)
        .sort((a, b) => b.ovr - a.ovr)
        .slice(0, teamSize)
    : [];

  const homeDemoFallback = useDemoFallback
    ? getDemoRosterForClub(homeClubId, homeClubName, teamSize)
    : [];
  const awayDemoFallback = useDemoFallback
    ? getDemoRosterForClub(awayClubId, awayClubName, teamSize)
    : [];

  const legs: TournamentPlayerLeg[] = [];
  const uidSet = new Set<string>();
  if (homeUid) uidSet.add(homeUid);
  if (awayUid) uidSet.add(awayUid);

  for (let i = 0; i < teamSize; i += 1) {
    const pairNumber = i + 1;
    const hp = homeSquad[i];
    const ap = awaySquad[i];
    const hFallback = homeDemoFallback[i];
    const aFallback = awayDemoFallback[i];
    const homePlayerId = hp?.id || hFallback?.id || `${homeClubId || 'home'}-slot-${pairNumber}`;
    const homePlayerName = truncateString(
      hp?.name || hFallback?.name || `${homeClubName} P${pairNumber}`,
      60
    );
    const homePlayerUid = hp?.linkedUid || homeUid || null;
    const awayPlayerId = ap?.id || aFallback?.id || `${awayClubId || 'away'}-slot-${pairNumber}`;
    const awayPlayerName = truncateString(
      ap?.name || aFallback?.name || `${awayClubName} P${pairNumber}`,
      60
    );
    const awayPlayerUid = ap?.linkedUid || awayUid || null;

    if (homePlayerUid) uidSet.add(homePlayerUid);
    if (awayPlayerUid) uidSet.add(awayPlayerUid);

    const legCount = legsPerPairing === 1 ? 1 : 2;
    for (let legNum = 1; legNum <= legCount; legNum += 1) {
      legs.push({
        id: `p${pairNumber}-l${legNum}`,
        pairNumber,
        legNumber: legNum as 1 | 2,
        homePlayerId,
        homePlayerName,
        homePlayerUid,
        awayPlayerId,
        awayPlayerName,
        awayPlayerUid,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        reportedByUid: null,
        disputedByUid: null,
        disputeReason: null,
        proofSummary: null,
        winnerSide: null,
      });
    }
  }

  return {
    playerLegs: legs,
    participantUids: Array.from(uidSet).slice(0, 18),
  };
}

export interface ClubTiePointsSummary {
  homePoints: number;
  awayPoints: number;
  homeLegWins: number;
  awayLegWins: number;
  draws: number;
  completedLegs: number;
  hasLegData: boolean;
}

export function computeClubTiePoints(
  match: Pick<TournamentMatchRecord, 'playerLegs' | 'homeScore' | 'awayScore' | 'status'>
): ClubTiePointsSummary {
  const legs = match.playerLegs || [];
  let homePoints = 0;
  let awayPoints = 0;
  let homeLegWins = 0;
  let awayLegWins = 0;
  let draws = 0;
  let completedLegs = 0;

  legs.forEach((leg) => {
    if (leg.status !== 'completed') return;
    completedLegs += 1;
    const hs = Math.max(0, Math.min(30, leg.homeScore ?? 0));
    const as = Math.max(0, Math.min(30, leg.awayScore ?? 0));
    if (hs > as) {
      homePoints += 3;
      homeLegWins += 1;
    } else if (as > hs) {
      awayPoints += 3;
      awayLegWins += 1;
    } else {
      homePoints += 1;
      awayPoints += 1;
      draws += 1;
    }
  });

  if (
    legs.length === 0 &&
    match.status === 'completed' &&
    match.homeScore != null &&
    match.awayScore != null
  ) {
    if (match.homeScore > match.awayScore) {
      homePoints = 3;
    } else if (match.awayScore > match.homeScore) {
      awayPoints = 3;
    } else {
      homePoints = 1;
      awayPoints = 1;
    }
  }

  return {
    homePoints,
    awayPoints,
    homeLegWins,
    awayLegWins,
    draws,
    completedLegs,
    hasLegData: legs.length > 0,
  };
}

export function getClubTieWinnerSide(match: TournamentMatchRecord): 'home' | 'away' | null {
  if (match.status !== 'completed') return null;
  const pts = computeClubTiePoints(match);

  // Primary decider when player legs exist: higher earned club points (3 pts win, 1 pt draw)
  if (pts.hasLegData && pts.completedLegs > 0) {
    if (pts.homePoints > pts.awayPoints) return 'home';
    if (pts.awayPoints > pts.homePoints) return 'away';
  }

  // Tiebreaker 1 (or primary for direct aggregate matches): aggregate goals
  const homeGoals = match.homeScore ?? 0;
  const awayGoals = match.awayScore ?? 0;
  if (homeGoals > awayGoals) return 'home';
  if (awayGoals > homeGoals) return 'away';

  // Tiebreaker 2 (Knockout only): leg wins, penalty shootout winner, or explicit winnerUid
  if (match.stage !== 'GROUP') {
    if (pts.homeLegWins > pts.awayLegWins) return 'home';
    if (pts.awayLegWins > pts.homeLegWins) return 'away';
    const homeKey = match.homeClubId || match.homeUid;
    const awayKey = match.awayClubId || match.awayUid;
    const deciderUid = match.penaltyWinnerUid || match.winnerUid;
    if (deciderUid && (deciderUid === homeKey || deciderUid === match.homeUid)) return 'home';
    if (deciderUid && (deciderUid === awayKey || deciderUid === match.awayUid)) return 'away';
  }

  return null;
}

export function resolveMatchWinnerUid(
  match: TournamentMatchRecord,
  homeScore: number,
  awayScore: number,
  penaltyWinnerUid?: string | null,
  homeLegWins?: number | null,
  awayLegWins?: number | null,
  homePoints?: number | null,
  awayPoints?: number | null
): string | null {
  const homeKey = match.homeClubId || match.homeUid || null;
  const awayKey = match.awayClubId || match.awayUid || null;

  // Primary decider when leg points are provided: higher earned points wins the club tie
  if (typeof homePoints === 'number' && typeof awayPoints === 'number') {
    if (homePoints > awayPoints) return homeKey;
    if (awayPoints > homePoints) return awayKey;
  }

  // Tiebreaker 1 (or direct aggregate): higher goals
  if (homeScore > awayScore) return homeKey;
  if (awayScore > homeScore) return awayKey;

  // Tiebreaker 2 (strictly Knockout): leg wins or penalty winner
  if (match.stage !== 'GROUP') {
    if (typeof homeLegWins === 'number' && typeof awayLegWins === 'number') {
      if (homeLegWins > awayLegWins) return homeKey;
      if (awayLegWins > homeLegWins) return awayKey;
    }
    if (penaltyWinnerUid) return penaltyWinnerUid;
  }
  return null;
}

export function recalculateClubMatchFromLegs(
  match: TournamentMatchRecord,
  nextLegs: TournamentPlayerLeg[],
  penaltyWinnerUid?: string | null
): Pick<
  TournamentMatchRecord,
  'homeScore' | 'awayScore' | 'homeLegWins' | 'awayLegWins' | 'status' | 'winnerUid' | 'playerLegs'
> {
  let homeGoals = 0;
  let awayGoals = 0;
  let homeLegWins = 0;
  let awayLegWins = 0;
  let homePoints = 0;
  let awayPoints = 0;
  let completedCount = 0;
  let reportedCount = 0;
  let disputedCount = 0;

  nextLegs.forEach((leg) => {
    if (leg.status === 'disputed') disputedCount += 1;
    if (leg.status === 'reported') reportedCount += 1;
    if (leg.status === 'completed') {
      completedCount += 1;
      const hs = Math.max(0, Math.min(30, leg.homeScore ?? 0));
      const as = Math.max(0, Math.min(30, leg.awayScore ?? 0));
      homeGoals += hs;
      awayGoals += as;
      if (hs > as) {
        homeLegWins += 1;
        homePoints += 3;
      } else if (as > hs) {
        awayLegWins += 1;
        awayPoints += 3;
      } else {
        homePoints += 1;
        awayPoints += 1;
      }
    }
  });

  let status: TournamentMatchRecord['status'] = 'scheduled';
  if (disputedCount > 0) {
    status = 'disputed';
  } else if (nextLegs.length > 0 && completedCount === nextLegs.length) {
    status = 'completed';
  } else if (reportedCount > 0 || completedCount > 0) {
    status = 'reported';
  }

  const hasAnyScore = completedCount > 0;
  const homeScore = hasAnyScore ? Math.min(200, homeGoals) : null;
  const awayScore = hasAnyScore ? Math.min(200, awayGoals) : null;

  const winnerUid =
    status === 'completed'
      ? resolveMatchWinnerUid(
          match,
          homeGoals,
          awayGoals,
          penaltyWinnerUid ?? match.penaltyWinnerUid,
          homeLegWins,
          awayLegWins,
          homePoints,
          awayPoints
        )
      : null;

  return {
    homeScore,
    awayScore,
    homeLegWins,
    awayLegWins,
    status,
    winnerUid,
    playerLegs: nextLegs,
  };
}

function serializePlayerLegsForFirestore(legs?: TournamentPlayerLeg[]): Array<Record<string, unknown>> {
  if (!legs || legs.length === 0) return [];
  return legs.slice(0, 14).map((leg) => ({
    id: leg.id,
    pairNumber: leg.pairNumber,
    legNumber: leg.legNumber,
    homePlayerId: leg.homePlayerId,
    homePlayerName: truncateString(leg.homePlayerName, 60),
    homePlayerUid: leg.homePlayerUid || null,
    awayPlayerId: leg.awayPlayerId,
    awayPlayerName: truncateString(leg.awayPlayerName, 60),
    awayPlayerUid: leg.awayPlayerUid || null,
    homeScore: typeof leg.homeScore === 'number' ? leg.homeScore : null,
    awayScore: typeof leg.awayScore === 'number' ? leg.awayScore : null,
    status: leg.status,
    reportedByUid: leg.reportedByUid || null,
    disputedByUid: leg.disputedByUid || null,
    disputeReason: leg.disputeReason ? truncateString(leg.disputeReason, 200) : null,
    proofSummary: leg.proofSummary ? truncateString(leg.proofSummary, 180) : null,
    winnerSide: leg.winnerSide || null,
  }));
}

function serializeMatchForFirestore(m: TournamentMatchRecord): Record<string, unknown> {
  return {
    id: m.id,
    matchCode: m.matchCode,
    tournamentId: m.tournamentId,
    stage: m.stage,
    groupName: m.groupName || null,
    roundOrder: m.roundOrder,
    matchIndex: m.matchIndex,
    teamSize: m.teamSize || 6,
    legsPerPairing: m.legsPerPairing === 1 ? 1 : 2,
    homeUid: m.homeUid || null,
    awayUid: m.awayUid || null,
    homeName: truncateString(m.homeName || 'TBD', 60),
    awayName: truncateString(m.awayName || 'TBD', 60),
    homeClubId: m.homeClubId || null,
    awayClubId: m.awayClubId || null,
    homeOvr: typeof m.homeOvr === 'number' ? m.homeOvr : null,
    awayOvr: typeof m.awayOvr === 'number' ? m.awayOvr : null,
    homeScore: typeof m.homeScore === 'number' ? m.homeScore : null,
    awayScore: typeof m.awayScore === 'number' ? m.awayScore : null,
    homeLegWins: typeof m.homeLegWins === 'number' ? m.homeLegWins : 0,
    awayLegWins: typeof m.awayLegWins === 'number' ? m.awayLegWins : 0,
    playerLegs: serializePlayerLegsForFirestore(m.playerLegs),
    participantUids: (m.participantUids || []).slice(0, 18),
    penaltyWinnerUid: m.penaltyWinnerUid || null,
    winnerUid: m.winnerUid || null,
    status: m.status,
    reportedByUid: m.reportedByUid || null,
    disputedByUid: m.disputedByUid || null,
    disputeReason: m.disputeReason ? truncateString(m.disputeReason, 240) : null,
    proofSummary: m.proofSummary ? truncateString(m.proofSummary, 200) : null,
    scheduledAt: m.scheduledAt ? truncateString(m.scheduledAt, 40) : null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function autoAssignTournamentGroups(
  db: Firestore,
  tournament: TournamentRecord,
  approvedRegs: TournamentRegistrationRecord[]
): Promise<TournamentRegistrationRecord[]> {
  const groupCount = approvedRegs.length >= 8 ? 4 : approvedRegs.length >= 4 ? 2 : 1;
  const groupNames = ['A', 'B', 'C', 'D'].slice(0, groupCount);
  const sorted = [...approvedRegs].sort((a, b) => b.ovr - a.ovr);

  const updatedRegs: TournamentRegistrationRecord[] = sorted.map((r, idx) => {
    const pot = Math.floor(idx / groupCount);
    const posInPot = idx % groupCount;
    // Snake seeding (Pot 0: A,B,C,D; Pot 1: D,C,B,A) for balanced groups
    const groupIdx = pot % 2 === 0 ? posInPot : groupCount - 1 - posInPot;
    return {
      ...r,
      groupName: groupNames[groupIdx],
      seedNumber: idx + 1,
    };
  });

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    const others = (store.registrations[tournament.id] || []).filter(
      (r) => !updatedRegs.some((u) => u.id === r.id)
    );
    store.registrations[tournament.id] = [...updatedRegs, ...others];
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id
        ? { ...t, groupsInitialized: true, registeredCount: updatedRegs.length }
        : t
    );
    saveSandboxStore(store);
    return updatedRegs;
  }

  try {
    const batch = writeBatch(db);
    updatedRegs.forEach((r) => {
      batch.update(doc(db, 'tournaments', tournament.id, 'registrations', r.id), {
        groupName: r.groupName || null,
        seedNumber: r.seedNumber || null,
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      groupsInitialized: true,
      registeredCount: updatedRegs.length,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return updatedRegs;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/registrations`);
  }
}

export async function setRegistrationGroupManual(
  db: Firestore,
  tournament: TournamentRecord,
  regId: string,
  groupName: string | null
): Promise<void> {
  const cleaned = groupName ? groupName.trim().toUpperCase().slice(0, 2) : null;

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.registrations[tournament.id] = (store.registrations[tournament.id] || []).map((r) =>
      r.id === regId ? { ...r, groupName: cleaned } : r
    );
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, groupsInitialized: true } : t
    );
    saveSandboxStore(store);
    return;
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tournaments', tournament.id, 'registrations', regId), {
      groupName: cleaned,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      groupsInitialized: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${tournament.id}/registrations/${regId}`);
  }
}

export async function deployGroupFixturesWithPlayerLegs(
  db: Firestore,
  tournament: TournamentRecord,
  approvedRegs: TournamentRegistrationRecord[],
  allPlayers: Player[] = [],
  existingMatches: TournamentMatchRecord[] = []
): Promise<{
  updatedRegs: TournamentRegistrationRecord[];
  newMatches: TournamentMatchRecord[];
}> {
  const allHaveGroups = approvedRegs.every((r) => Boolean(r.groupName));
  const updatedRegs = allHaveGroups
    ? approvedRegs
    : await autoAssignTournamentGroups(db, tournament, approvedRegs);

  const teamSize: TeamFormatSize = tournament.teamSize || 6;
  const legsPerPairing: 1 | 2 = tournament.legsPerPairing === 1 ? 1 : 2;
  const groupNames = Array.from(
    new Set(updatedRegs.map((r) => r.groupName).filter(Boolean) as string[])
  ).sort();

  const newMatches: TournamentMatchRecord[] = [];
  let matchIndex = 0;

  groupNames.forEach((gName) => {
    const members = updatedRegs.filter((r) => r.groupName === gName);
    let roundCounter = 1;
    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        const home = members[i];
        const away = members[j];
        const { playerLegs, participantUids } = buildPlayerLegsForClubTie({
          homeClubId: home.clubId,
          homeClubName: home.inGameName,
          homeUid: home.uid,
          awayClubId: away.clubId,
          awayClubName: away.inGameName,
          awayUid: away.uid,
          allPlayers,
          teamSize,
          legsPerPairing,
          useDemoFallback: Boolean(tournament.isSandbox),
        });

        newMatches.push({
          id: sanitizeId(`gm-${gName.toLowerCase()}-${Date.now().toString(36)}-${matchIndex}`, BLUEPRINT_LIMITS.ID_MAX),
          matchCode: generateMatchCode(),
          tournamentId: tournament.id,
          tournamentTitle: tournament.title,
          stage: 'GROUP',
          groupName: gName,
          roundOrder: 1,
          matchIndex,
          teamSize,
          legsPerPairing,
          homeUid: home.uid,
          awayUid: away.uid,
          homeName: home.inGameName,
          awayName: away.inGameName,
          homeClubId: home.clubId,
          awayClubId: away.clubId,
          homeOvr: home.ovr,
          awayOvr: away.ovr,
          homeScore: null,
          awayScore: null,
          homeLegWins: 0,
          awayLegWins: 0,
          playerLegs,
          participantUids,
          status: 'scheduled',
          scheduledAt: truncateString(
            `Group ${gName} · Tie #${roundCounter} (${teamSize}v${teamSize} · ${playerLegs.length}L)`,
            40
          ),
          isSandbox: tournament.isSandbox,
        });
        matchIndex += 1;
        roundCounter += 1;
      }
    }
  });

  const preservedKnockout = existingMatches.filter((m) => m.stage !== 'GROUP');

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = [...newMatches, ...preservedKnockout];
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id
        ? { ...t, status: 'ACTIVE', groupsInitialized: true, registeredCount: updatedRegs.length }
        : t
    );
    saveSandboxStore(store);
    return { updatedRegs, newMatches };
  }

  try {
    const batch = writeBatch(db);
    existingMatches
      .filter((m) => m.stage === 'GROUP')
      .forEach((oldMatch) => {
        batch.delete(doc(db, 'tournaments', tournament.id, 'tMatches', oldMatch.id));
      });
    newMatches.forEach((m) => {
      batch.set(doc(db, 'tournaments', tournament.id, 'tMatches', m.id), serializeMatchForFirestore(m));
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      status: 'ACTIVE',
      groupsInitialized: true,
      registeredCount: updatedRegs.length,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return { updatedRegs, newMatches };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/tMatches`);
  }
}

export async function generateGroupStageFixtures(
  db: Firestore,
  tournament: TournamentRecord,
  approvedRegs: TournamentRegistrationRecord[],
  allPlayers: Player[] = [],
  existingMatches: TournamentMatchRecord[] = []
): Promise<{
  updatedRegs: TournamentRegistrationRecord[];
  newMatches: TournamentMatchRecord[];
}> {
  const assigned = await autoAssignTournamentGroups(db, tournament, approvedRegs);
  return deployGroupFixturesWithPlayerLegs(db, tournament, assigned, allPlayers, existingMatches);
}

export async function createManualClubFixture(
  db: Firestore,
  tournament: TournamentRecord,
  input: {
    stage: TournamentStage;
    groupName?: string | null;
    homeReg: TournamentRegistrationRecord;
    awayReg: TournamentRegistrationRecord;
    existingCount: number;
  },
  allPlayers: Player[] = []
): Promise<TournamentMatchRecord> {
  const teamSize: TeamFormatSize = tournament.teamSize || 6;
  const legsPerPairing: 1 | 2 = tournament.legsPerPairing === 1 ? 1 : 2;
  const { playerLegs, participantUids } = buildPlayerLegsForClubTie({
    homeClubId: input.homeReg.clubId,
    homeClubName: input.homeReg.inGameName,
    homeUid: input.homeReg.uid,
    awayClubId: input.awayReg.clubId,
    awayClubName: input.awayReg.inGameName,
    awayUid: input.awayReg.uid,
    allPlayers,
    teamSize,
    legsPerPairing,
    useDemoFallback: Boolean(tournament.isSandbox),
  });

  const roundOrderMap: Record<TournamentStage, number> = {
    GROUP: 1,
    R32: 2,
    R16: 3,
    QTR: 4,
    SEMI: 5,
    '3RD_PLACE': 6,
    FINAL: 7,
  };

  const randSuffix = Math.random().toString(36).slice(2, 6);
  const match: TournamentMatchRecord = {
    id: sanitizeId(
      `man-${input.stage.toLowerCase()}-${Date.now().toString(36)}-${randSuffix}`,
      BLUEPRINT_LIMITS.ID_MAX
    ),
    matchCode: generateMatchCode(),
    tournamentId: tournament.id,
    tournamentTitle: tournament.title,
    stage: input.stage,
    groupName: input.stage === 'GROUP' ? (input.groupName || input.homeReg.groupName || 'A') : null,
    roundOrder: roundOrderMap[input.stage] || 1,
    matchIndex: input.existingCount,
    teamSize,
    legsPerPairing,
    homeUid: input.homeReg.uid,
    awayUid: input.awayReg.uid,
    homeName: input.homeReg.inGameName,
    awayName: input.awayReg.inGameName,
    homeClubId: input.homeReg.clubId,
    awayClubId: input.awayReg.clubId,
    homeOvr: input.homeReg.ovr,
    awayOvr: input.awayReg.ovr,
    homeScore: null,
    awayScore: null,
    homeLegWins: 0,
    awayLegWins: 0,
    playerLegs,
    participantUids,
    status: 'scheduled',
    scheduledAt: truncateString(
      input.stage === 'GROUP'
        ? `Group ${input.groupName || input.homeReg.groupName || 'A'} · Custom (${teamSize}v${teamSize})`
        : `${input.stage} · Custom (${teamSize}v${teamSize})`,
      40
    ),
    isSandbox: tournament.isSandbox,
  };

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = [...(store.matches[tournament.id] || []), match];
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id
        ? {
            ...t,
            status: 'ACTIVE',
            groupsInitialized: input.stage === 'GROUP' ? true : t.groupsInitialized,
            knockoutInitialized: input.stage !== 'GROUP' ? true : t.knockoutInitialized,
          }
        : t
    );
    saveSandboxStore(store);
    return match;
  }

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'tournaments', tournament.id, 'tMatches', match.id), serializeMatchForFirestore(match));
    batch.update(doc(db, 'tournaments', tournament.id), {
      status: 'ACTIVE',
      ...(input.stage === 'GROUP' ? { groupsInitialized: true } : { knockoutInitialized: true }),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return match;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/tMatches/${match.id}`);
  }
}

export async function generateKnockoutBracketMatches(
  db: Firestore,
  tournament: TournamentRecord,
  seededPlayers: TournamentRegistrationRecord[],
  existingMatches: TournamentMatchRecord[],
  allPlayers: Player[] = []
): Promise<TournamentMatchRecord[]> {
  const count = seededPlayers.length;
  const startingStage: TournamentStage =
    count > 16 ? 'R32' : count > 8 ? 'R16' : count > 4 ? 'QTR' : count > 2 ? 'SEMI' : 'FINAL';

  const stagesOrder: TournamentStage[] =
    startingStage === 'R32'
      ? ['R32', 'R16', 'QTR', 'SEMI', 'FINAL']
      : startingStage === 'R16'
      ? ['R16', 'QTR', 'SEMI', 'FINAL']
      : startingStage === 'QTR'
      ? ['QTR', 'SEMI', 'FINAL']
      : startingStage === 'SEMI'
      ? ['SEMI', 'FINAL']
      : ['FINAL'];

  const firstRoundMatchCount =
    startingStage === 'R32'
      ? 16
      : startingStage === 'R16'
      ? 8
      : startingStage === 'QTR'
      ? 4
      : startingStage === 'SEMI'
      ? 2
      : 1;

  const teamSize: TeamFormatSize = tournament.teamSize || 6;
  const legsPerPairing: 1 | 2 = tournament.legsPerPairing === 1 ? 1 : 2;

  const generated: TournamentMatchRecord[] = [];
  let roundMatchCount = firstRoundMatchCount;

  stagesOrder.forEach((stage, stageIdx) => {
    for (let i = 0; i < roundMatchCount; i += 1) {
      const homeReg = stageIdx === 0 ? seededPlayers[i * 2] : undefined;
      const awayReg = stageIdx === 0 ? seededPlayers[i * 2 + 1] : undefined;
      const homeName =
        homeReg?.inGameName ||
        (stageIdx === 0 ? 'Open Slot' : `Winner ${stagesOrder[stageIdx - 1]} #${i * 2 + 1}`);
      const awayName =
        awayReg?.inGameName ||
        (stageIdx === 0 ? 'Open Slot' : `Winner ${stagesOrder[stageIdx - 1]} #${i * 2 + 2}`);

      const legsBundle =
        homeReg && awayReg
          ? buildPlayerLegsForClubTie({
              homeClubId: homeReg.clubId,
              homeClubName: homeName,
              homeUid: homeReg.uid,
              awayClubId: awayReg.clubId,
              awayClubName: awayName,
              awayUid: awayReg.uid,
              allPlayers,
              teamSize,
              legsPerPairing,
              useDemoFallback: Boolean(tournament.isSandbox),
            })
          : { playerLegs: [], participantUids: [] };

      generated.push({
        id: sanitizeId(`ko-${stage.toLowerCase()}-${Date.now().toString(36)}-${i}`, BLUEPRINT_LIMITS.ID_MAX),
        matchCode: `${stage}_M${i + 1}`,
        tournamentId: tournament.id,
        tournamentTitle: tournament.title,
        stage,
        groupName: null,
        roundOrder: stageIdx + 2,
        matchIndex: i,
        teamSize,
        legsPerPairing,
        homeUid: homeReg?.uid || null,
        awayUid: awayReg?.uid || null,
        homeName,
        awayName,
        homeClubId: homeReg?.clubId || null,
        awayClubId: awayReg?.clubId || null,
        homeOvr: homeReg?.ovr || null,
        awayOvr: awayReg?.ovr || null,
        homeScore: null,
        awayScore: null,
        homeLegWins: 0,
        awayLegWins: 0,
        playerLegs: legsBundle.playerLegs,
        participantUids: legsBundle.participantUids,
        status: 'scheduled',
        scheduledAt: `${stage} · Match #${i + 1} (${teamSize}v${teamSize})`,
        isSandbox: tournament.isSandbox,
      });
    }
    roundMatchCount = Math.max(1, Math.floor(roundMatchCount / 2));
  });

  if (stagesOrder.includes('SEMI')) {
    generated.push({
      id: sanitizeId(`ko-3rd-${Date.now().toString(36)}`, BLUEPRINT_LIMITS.ID_MAX),
      matchCode: 'BRONZE_M1',
      tournamentId: tournament.id,
      tournamentTitle: tournament.title,
      stage: '3RD_PLACE',
      groupName: null,
      roundOrder: stagesOrder.length + 1,
      matchIndex: 1,
      teamSize,
      legsPerPairing,
      homeName: 'Loser Semi #1',
      awayName: 'Loser Semi #2',
      homeScore: null,
      awayScore: null,
      homeLegWins: 0,
      awayLegWins: 0,
      playerLegs: [],
      participantUids: [],
      status: 'scheduled',
      scheduledAt: `3rd Place Bronze Decider (${teamSize}v${teamSize})`,
      isSandbox: tournament.isSandbox,
    });
  }

  const nonKnockout = existingMatches.filter((m) => m.stage === 'GROUP');
  const oldKnockout = existingMatches.filter((m) => m.stage !== 'GROUP');
  const merged = [...nonKnockout, ...generated];

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = merged;
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, status: 'ACTIVE', knockoutInitialized: true } : t
    );
    saveSandboxStore(store);
    return merged;
  }

  try {
    const batch = writeBatch(db);
    oldKnockout.forEach((old) => {
      batch.delete(doc(db, 'tournaments', tournament.id, 'tMatches', old.id));
    });
    generated.forEach((m) => {
      batch.set(doc(db, 'tournaments', tournament.id, 'tMatches', m.id), serializeMatchForFirestore(m));
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      status: 'ACTIVE',
      knockoutInitialized: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/tMatches`);
  }
}

function getClubSideFromMatch(
  match: TournamentMatchRecord,
  side: 'winner' | 'loser'
): { uid: string | null; name: string; clubId: string | null; ovr: number | null } | null {
  const winnerSide = getClubTieWinnerSide(match);
  if (!winnerSide) return null;
  const pickHome = side === 'winner' ? winnerSide === 'home' : winnerSide === 'away';
  return pickHome
    ? {
        uid: match.homeUid || null,
        name: match.homeName,
        clubId: match.homeClubId || null,
        ovr: match.homeOvr || null,
      }
    : {
        uid: match.awayUid || null,
        name: match.awayName,
        clubId: match.awayClubId || null,
        ovr: match.awayOvr || null,
      };
}

export async function autoProgressTournamentStage(
  db: Firestore,
  tournament: TournamentRecord,
  approvedRegs: TournamentRegistrationRecord[],
  existingMatches: TournamentMatchRecord[],
  allPlayers: Player[] = []
): Promise<{ summary: string }> {
  const teamSize: TeamFormatSize = tournament.teamSize || 6;
  const legsPerPairing: 1 | 2 = tournament.legsPerPairing === 1 ? 1 : 2;
  const knockoutMatches = existingMatches.filter((m) => m.stage !== 'GROUP');

  // Step A: Direct Knockout OR Group Stage -> Knockout Quarter-Finals (Top 2 from Groups A/B/C/D)
  if (knockoutMatches.length === 0) {
    if (tournament.format === 'knockout') {
      const seededDirect = [...approvedRegs].sort((a, b) => b.ovr - a.ovr);
      if (seededDirect.length < 2) {
        throw new Error('Approve at least 2 clubs before generating Direct Knockout Bracket.');
      }
      await generateKnockoutBracketMatches(db, tournament, seededDirect, existingMatches, allPlayers);
      return {
        summary: `Seeded ${seededDirect.length} clubs directly into Knockout Bracket (${teamSize}v${teamSize})!`,
      };
    }

    const groupMatches = existingMatches.filter((m) => m.stage === 'GROUP');
    if (groupMatches.length === 0) {
      throw new Error('Deploy Group Fixtures first before advancing to Knockout Stage.');
    }
    const completedGroupCount = groupMatches.filter((m) => m.status === 'completed').length;
    if (completedGroupCount === 0) {
      throw new Error('Complete group ties first before advancing Top 2 clubs to Quarter-Finals.');
    }

    const standings = computeGroupStandings(approvedRegs, existingMatches);
    const groupKeys = Object.keys(standings).sort();
    if (groupKeys.length === 0) {
      throw new Error('No group standings found. Run Group Setup & Match Deploy first.');
    }

    const rowToReg = (row: GroupStandingRow): TournamentRegistrationRecord => {
      const found = approvedRegs.find(
        (r) => r.clubId === row.clubId || (r.uid === row.uid && r.inGameName === row.inGameName)
      );
      return (
        found || {
          id: row.clubId || row.uid,
          tournamentId: tournament.id,
          uid: row.uid,
          inGameName: row.inGameName,
          inGameUID: getClubPreset(row.clubId).shortCode,
          ovr: row.ovr,
          clubId: row.clubId,
          status: 'APPROVED',
          groupName: row.groupName,
        }
      );
    };

    const seeded: TournamentRegistrationRecord[] = [];
    if (groupKeys.length >= 4) {
      // Standard 4-Group cross-seeding: A1 vs B2, C1 vs D2, B1 vs A2, D1 vs C2
      const [gA, gB, gC, gD] = [
        standings[groupKeys[0]] || [],
        standings[groupKeys[1]] || [],
        standings[groupKeys[2]] || [],
        standings[groupKeys[3]] || [],
      ];
      const pairs = [
        [gA[0], gB[1]],
        [gC[0], gD[1]],
        [gB[0], gA[1]],
        [gD[0], gC[1]],
      ];
      pairs.forEach(([h, a]) => {
        if (h) seeded.push(rowToReg(h));
        if (a) seeded.push(rowToReg(a));
      });
    } else if (groupKeys.length === 2) {
      const gA = standings[groupKeys[0]] || [];
      const gB = standings[groupKeys[1]] || [];
      if (gA[0]) seeded.push(rowToReg(gA[0]));
      if (gB[1]) seeded.push(rowToReg(gB[1]));
      if (gB[0]) seeded.push(rowToReg(gB[0]));
      if (gA[1]) seeded.push(rowToReg(gA[1]));
    } else {
      const gA = standings[groupKeys[0]] || [];
      gA.slice(0, 4).forEach((r) => seeded.push(rowToReg(r)));
    }

    if (seeded.length < 2) {
      throw new Error('At least 2 qualified clubs are needed to generate Knockout Bracket.');
    }

    await generateKnockoutBracketMatches(db, tournament, seeded, existingMatches, allPlayers);
    const remainingGroups = groupMatches.length - completedGroupCount;
    return {
      summary:
        remainingGroups > 0
          ? `Advanced Top ${seeded.length} clubs to Quarter-Finals (${remainingGroups} group tie(s) were still unfinished).`
          : `Advanced Top ${seeded.length} clubs from Groups into Quarter-Finals (${teamSize}v${teamSize} · ${teamSize * legsPerPairing} legs/tie)!`,
    };
  }

  // Step B: Final completed -> Crown Tournament Champion
  const finalMatch = knockoutMatches.find((m) => m.stage === 'FINAL');
  if (finalMatch && finalMatch.status === 'completed') {
    const champ = getClubSideFromMatch(finalMatch, 'winner');
    if (!champ) {
      throw new Error(
        `Grand Final (${finalMatch.matchCode}) is tied on aggregate and leg wins. Use Admin Override on the Final to pick the tiebreaker winner.`
      );
    }
    if (tournament.isSandbox) {
      const store = loadSandboxStore();
      store.tournaments = store.tournaments.map((t) =>
        t.id === tournament.id
          ? {
              ...t,
              status: 'COMPLETED',
              championUid: champ.clubId || champ.uid,
              championName: truncateString(champ.name, 60),
            }
          : t
      );
      saveSandboxStore(store);
    } else {
      await updateDoc(doc(db, 'tournaments', tournament.id), {
        status: 'COMPLETED',
        championUid: champ.clubId || champ.uid || null,
        championName: truncateString(champ.name, 60),
        updatedAt: serverTimestamp(),
      });
    }
    return { summary: `Tournament completed! Crowned ${champ.name} as Champion!` };
  }

  // Check for any completed knockout match stuck in an exact draw with no tiebreaker winner
  const tiedKnockout = knockoutMatches.find(
    (m) => m.stage !== '3RD_PLACE' && m.status === 'completed' && !getClubSideFromMatch(m, 'winner')
  );
  if (tiedKnockout) {
    throw new Error(
      `Knockout tie ${tiedKnockout.matchCode} (${tiedKnockout.homeName} vs ${tiedKnockout.awayName}) is level on aggregate and leg wins. Use Admin Override to set the tiebreaker winner.`
    );
  }

  // Step C: Propagate completed knockout rounds forward (R32 -> R16 -> QTR -> SEMI -> FINAL + 3RD_PLACE)
  const transitions: Array<{ from: TournamentStage; to: TournamentStage }> = [
    { from: 'R32', to: 'R16' },
    { from: 'R16', to: 'QTR' },
    { from: 'QTR', to: 'SEMI' },
    { from: 'SEMI', to: 'FINAL' },
  ];

  const updates: Array<{ matchId: string; patch: Partial<TournamentMatchRecord> }> = [];
  let advancedLabel = '';

  transitions.forEach(({ from, to }) => {
    const fromMatches = knockoutMatches
      .filter((m) => m.stage === from)
      .sort((a, b) => a.matchIndex - b.matchIndex);
    const toMatches = knockoutMatches
      .filter((m) => m.stage === to)
      .sort((a, b) => a.matchIndex - b.matchIndex);
    if (fromMatches.length === 0 || toMatches.length === 0) return;

    toMatches.forEach((target, idx) => {
      const m1 = fromMatches[idx * 2];
      const m2 = fromMatches[idx * 2 + 1];
      const w1 = m1 ? getClubSideFromMatch(m1, 'winner') : null;
      const w2 = m2 ? getClubSideFromMatch(m2, 'winner') : null;
      if (!w1 && !w2) return;

      const nextHomeClubId = w1?.clubId ?? target.homeClubId ?? null;
      const nextAwayClubId = w2?.clubId ?? target.awayClubId ?? null;
      const nextHomeName = w1?.name ?? target.homeName;
      const nextAwayName = w2?.name ?? target.awayName;
      const nextHomeUid = w1?.uid ?? target.homeUid ?? null;
      const nextAwayUid = w2?.uid ?? target.awayUid ?? null;

      const changed =
        nextHomeClubId !== target.homeClubId ||
        nextAwayClubId !== target.awayClubId ||
        nextHomeName !== target.homeName ||
        nextAwayName !== target.awayName;

      if (!changed && (target.playerLegs?.length || 0) > 0) return;

      const needsLegs = Boolean(
        nextHomeClubId &&
          nextAwayClubId &&
          ((target.playerLegs?.length || 0) === 0 || (changed && target.status === 'scheduled'))
      );
      const legsBundle = needsLegs
        ? buildPlayerLegsForClubTie({
            homeClubId: nextHomeClubId,
            homeClubName: nextHomeName,
            homeUid: nextHomeUid,
            awayClubId: nextAwayClubId,
            awayClubName: nextAwayName,
            awayUid: nextAwayUid,
            allPlayers,
            teamSize,
            legsPerPairing,
            useDemoFallback: Boolean(tournament.isSandbox),
          })
        : null;

      updates.push({
        matchId: target.id,
        patch: {
          homeUid: nextHomeUid,
          homeName: truncateString(nextHomeName, 60),
          homeClubId: nextHomeClubId,
          homeOvr: w1?.ovr ?? target.homeOvr ?? null,
          awayUid: nextAwayUid,
          awayName: truncateString(nextAwayName, 60),
          awayClubId: nextAwayClubId,
          awayOvr: w2?.ovr ?? target.awayOvr ?? null,
          ...(legsBundle
            ? {
                playerLegs: legsBundle.playerLegs,
                participantUids: legsBundle.participantUids,
              }
            : {}),
        },
      });
      advancedLabel = `${from} → ${to}`;
    });

    // Also populate 3RD_PLACE Bronze match from SEMI losers
    if (from === 'SEMI') {
      const thirdMatch = knockoutMatches.find((m) => m.stage === '3RD_PLACE');
      if (thirdMatch && fromMatches.length >= 2) {
        const l1 = getClubSideFromMatch(fromMatches[0], 'loser');
        const l2 = getClubSideFromMatch(fromMatches[1], 'loser');
        if (l1 || l2) {
          const nextHomeClubId = l1?.clubId ?? thirdMatch.homeClubId ?? null;
          const nextAwayClubId = l2?.clubId ?? thirdMatch.awayClubId ?? null;
          const nextHomeName = l1?.name ?? thirdMatch.homeName;
          const nextAwayName = l2?.name ?? thirdMatch.awayName;
          const nextHomeUid = l1?.uid ?? thirdMatch.homeUid ?? null;
          const nextAwayUid = l2?.uid ?? thirdMatch.awayUid ?? null;

          const changed =
            nextHomeClubId !== thirdMatch.homeClubId ||
            nextAwayClubId !== thirdMatch.awayClubId ||
            nextHomeName !== thirdMatch.homeName ||
            nextAwayName !== thirdMatch.awayName;

          const needsLegs = Boolean(
            nextHomeClubId &&
              nextAwayClubId &&
              ((thirdMatch.playerLegs?.length || 0) === 0 ||
                (changed && thirdMatch.status === 'scheduled'))
          );

          if (changed || needsLegs) {
            const legsBundle = needsLegs
              ? buildPlayerLegsForClubTie({
                  homeClubId: nextHomeClubId,
                  homeClubName: nextHomeName,
                  homeUid: nextHomeUid,
                  awayClubId: nextAwayClubId,
                  awayClubName: nextAwayName,
                  awayUid: nextAwayUid,
                  allPlayers,
                  teamSize,
                  legsPerPairing,
                  useDemoFallback: Boolean(tournament.isSandbox),
                })
              : null;
            updates.push({
              matchId: thirdMatch.id,
              patch: {
                homeUid: nextHomeUid,
                homeName: truncateString(nextHomeName, 60),
                homeClubId: nextHomeClubId,
                homeOvr: l1?.ovr ?? thirdMatch.homeOvr ?? null,
                awayUid: nextAwayUid,
                awayName: truncateString(nextAwayName, 60),
                awayClubId: nextAwayClubId,
                awayOvr: l2?.ovr ?? thirdMatch.awayOvr ?? null,
                ...(legsBundle
                  ? {
                      playerLegs: legsBundle.playerLegs,
                      participantUids: legsBundle.participantUids,
                    }
                  : {}),
              },
            });
          }
        }
      }
    }
  });

  if (updates.length === 0) {
    return { summary: 'No completed ties ready to advance yet. Finish current round ties first.' };
  }

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = (store.matches[tournament.id] || []).map((m) => {
      const hit = updates.find((u) => u.matchId === m.id);
      return hit ? { ...m, ...hit.patch } : m;
    });
    saveSandboxStore(store);
    return { summary: `Auto-progressed ${updates.length} knockout tie(s) (${advancedLabel || 'Bracket updated'}).` };
  }

  try {
    const batch = writeBatch(db);
    updates.forEach(({ matchId, patch }) => {
      const firestorePatch: Record<string, unknown> = {
        ...patch,
        updatedAt: serverTimestamp(),
      };
      if (patch.playerLegs) {
        firestorePatch.playerLegs = serializePlayerLegsForFirestore(patch.playerLegs);
      }
      batch.update(doc(db, 'tournaments', tournament.id, 'tMatches', matchId), firestorePatch);
    });
    await batch.commit();
    return { summary: `Auto-progressed ${updates.length} knockout tie(s) (${advancedLabel || 'Bracket updated'}).` };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/tMatches`);
  }
}

export async function assignKnockoutSlot(
  db: Firestore,
  tournament: TournamentRecord,
  match: TournamentMatchRecord,
  side: 'home' | 'away',
  clubReg: TournamentRegistrationRecord,
  allPlayers: Player[] = []
): Promise<void> {
  const nextHomeClubId = side === 'home' ? clubReg.clubId : match.homeClubId || null;
  const nextHomeName = side === 'home' ? clubReg.inGameName : match.homeName;
  const nextHomeUid = side === 'home' ? clubReg.uid : match.homeUid || null;
  const nextAwayClubId = side === 'away' ? clubReg.clubId : match.awayClubId || null;
  const nextAwayName = side === 'away' ? clubReg.inGameName : match.awayName;
  const nextAwayUid = side === 'away' ? clubReg.uid : match.awayUid || null;

  const teamSize: TeamFormatSize = match.teamSize || tournament.teamSize || 6;
  const legsPerPairing: 1 | 2 = (match.legsPerPairing || tournament.legsPerPairing) === 1 ? 1 : 2;

  const legsBundle =
    nextHomeClubId && nextAwayClubId
      ? buildPlayerLegsForClubTie({
          homeClubId: nextHomeClubId,
          homeClubName: nextHomeName,
          homeUid: nextHomeUid,
          awayClubId: nextAwayClubId,
          awayClubName: nextAwayName,
          awayUid: nextAwayUid,
          allPlayers,
          teamSize,
          legsPerPairing,
          useDemoFallback: Boolean(tournament.isSandbox),
        })
      : null;

  const patch: Partial<TournamentMatchRecord> = {
    ...(side === 'home'
      ? {
          homeUid: clubReg.uid,
          homeName: truncateString(clubReg.inGameName, 60),
          homeClubId: clubReg.clubId,
          homeOvr: clubReg.ovr,
        }
      : {
          awayUid: clubReg.uid,
          awayName: truncateString(clubReg.inGameName, 60),
          awayClubId: clubReg.clubId,
          awayOvr: clubReg.ovr,
        }),
    homeScore: null,
    awayScore: null,
    homeLegWins: 0,
    awayLegWins: 0,
    winnerUid: null,
    penaltyWinnerUid: null,
    status: 'scheduled',
    disputeReason: null,
    ...(legsBundle
      ? {
          playerLegs: legsBundle.playerLegs,
          participantUids: legsBundle.participantUids,
        }
      : {}),
  };

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = (store.matches[tournament.id] || []).map((m) =>
      m.id === match.id ? { ...m, ...patch } : m
    );
    saveSandboxStore(store);
    return;
  }

  try {
    const firestorePatch: Record<string, unknown> = {
      ...patch,
      updatedAt: serverTimestamp(),
    };
    if (patch.playerLegs) {
      firestorePatch.playerLegs = serializePlayerLegsForFirestore(patch.playerLegs);
    }
    await updateDoc(doc(db, 'tournaments', tournament.id, 'tMatches', match.id), firestorePatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${tournament.id}/tMatches/${match.id}`);
  }
}

export interface KnockoutSlotClubChoice {
  clubId: string;
  name: string;
  uid?: string | null;
  ovr?: number | null;
}

export async function upsertKnockoutSlotClub(
  db: Firestore,
  tournament: TournamentRecord,
  existingMatches: TournamentMatchRecord[],
  stage: 'QTR' | 'SEMI' | 'FINAL' | '3RD_PLACE',
  matchIndex: number,
  side: 'home' | 'away',
  clubChoice: KnockoutSlotClubChoice | null,
  allPlayers: Player[] = []
): Promise<TournamentMatchRecord | null> {
  const existing =
    existingMatches.find((m) => m.stage === stage && m.matchIndex === matchIndex) || null;

  if (!existing && !clubChoice) {
    return null;
  }

  const fallbackLabel =
    stage === 'QTR'
      ? 'Open Slot'
      : stage === 'SEMI'
      ? `Winner QF #${matchIndex * 2 + (side === 'home' ? 1 : 2)}`
      : stage === 'FINAL'
      ? side === 'home'
        ? 'Winner Semi #1'
        : 'Winner Semi #2'
      : side === 'home'
      ? 'Loser Semi #1'
      : 'Loser Semi #2';

  const nextHomeClubId =
    side === 'home' ? clubChoice?.clubId || null : existing?.homeClubId || null;
  const nextHomeName =
    side === 'home'
      ? truncateString(clubChoice?.name || fallbackLabel, 60)
      : existing?.homeName || (stage === 'QTR' ? 'Open Slot' : `Winner ${stage} #1`);
  const nextHomeUid =
    side === 'home' ? clubChoice?.uid || null : existing?.homeUid || null;
  const nextHomeOvr =
    side === 'home' ? clubChoice?.ovr ?? null : existing?.homeOvr ?? null;

  const nextAwayClubId =
    side === 'away' ? clubChoice?.clubId || null : existing?.awayClubId || null;
  const nextAwayName =
    side === 'away'
      ? truncateString(clubChoice?.name || fallbackLabel, 60)
      : existing?.awayName || (stage === 'QTR' ? 'Open Slot' : `Winner ${stage} #2`);
  const nextAwayUid =
    side === 'away' ? clubChoice?.uid || null : existing?.awayUid || null;
  const nextAwayOvr =
    side === 'away' ? clubChoice?.ovr ?? null : existing?.awayOvr ?? null;

  if (nextHomeClubId && nextAwayClubId && nextHomeClubId === nextAwayClubId) {
    throw new Error('Cannot assign the same club to both sides of a knockout tie.');
  }

  const teamSize: TeamFormatSize = existing?.teamSize || tournament.teamSize || 6;
  const legsPerPairing: 1 | 2 = (existing?.legsPerPairing || tournament.legsPerPairing) === 1 ? 1 : 2;

  const bothReady = Boolean(nextHomeClubId && nextAwayClubId);
  const legsBundle = bothReady
    ? buildPlayerLegsForClubTie({
        homeClubId: nextHomeClubId,
        homeClubName: nextHomeName,
        homeUid: nextHomeUid,
        awayClubId: nextAwayClubId,
        awayClubName: nextAwayName,
        awayUid: nextAwayUid,
        allPlayers,
        teamSize,
        legsPerPairing,
        useDemoFallback: Boolean(tournament.isSandbox),
      })
    : {
        playerLegs: [] as TournamentPlayerLeg[],
        participantUids: [nextHomeUid, nextAwayUid].filter((u): u is string => Boolean(u)),
      };

  const roundOrder =
    stage === 'QTR' ? 2 : stage === 'SEMI' ? 3 : 4;
  const matchCode =
    stage === '3RD_PLACE' ? 'BRONZE_M1' : `${stage}_M${matchIndex + 1}`;
  const scheduledAt =
    stage === '3RD_PLACE'
      ? truncateString(`3rd Place Bronze (${teamSize}v${teamSize})`, 40)
      : truncateString(`${stage} · Match #${matchIndex + 1} (${teamSize}v${teamSize})`, 40);

  if (existing) {
    const updatedMatch: TournamentMatchRecord = {
      ...existing,
      homeUid: nextHomeUid,
      homeName: nextHomeName,
      homeClubId: nextHomeClubId,
      homeOvr: nextHomeOvr,
      awayUid: nextAwayUid,
      awayName: nextAwayName,
      awayClubId: nextAwayClubId,
      awayOvr: nextAwayOvr,
      homeScore: null,
      awayScore: null,
      homeLegWins: 0,
      awayLegWins: 0,
      winnerUid: null,
      penaltyWinnerUid: null,
      status: 'scheduled',
      disputeReason: null,
      playerLegs: legsBundle.playerLegs,
      participantUids: legsBundle.participantUids,
    };

    if (tournament.isSandbox) {
      const store = loadSandboxStore();
      store.matches[tournament.id] = (store.matches[tournament.id] || []).map((m) =>
        m.id === existing.id ? updatedMatch : m
      );
      store.tournaments = store.tournaments.map((t) =>
        t.id === tournament.id ? { ...t, knockoutInitialized: true } : t
      );
      saveSandboxStore(store);
      return updatedMatch;
    }

    try {
      await updateDoc(doc(db, 'tournaments', tournament.id, 'tMatches', existing.id), {
        homeUid: updatedMatch.homeUid || null,
        homeName: updatedMatch.homeName,
        homeClubId: updatedMatch.homeClubId || null,
        homeOvr: updatedMatch.homeOvr ?? null,
        awayUid: updatedMatch.awayUid || null,
        awayName: updatedMatch.awayName,
        awayClubId: updatedMatch.awayClubId || null,
        awayOvr: updatedMatch.awayOvr ?? null,
        homeScore: null,
        awayScore: null,
        homeLegWins: 0,
        awayLegWins: 0,
        winnerUid: null,
        penaltyWinnerUid: null,
        status: 'scheduled',
        disputeReason: null,
        playerLegs: serializePlayerLegsForFirestore(legsBundle.playerLegs),
        participantUids: legsBundle.participantUids.slice(0, 18),
        updatedAt: serverTimestamp(),
      });
      return updatedMatch;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.UPDATE,
        `tournaments/${tournament.id}/tMatches/${existing.id}`
      );
    }
  }

  const newMatch: TournamentMatchRecord = {
    id: sanitizeId(
      `ko-${stage.toLowerCase()}-${matchIndex}-${Date.now().toString(36)}`,
      BLUEPRINT_LIMITS.ID_MAX
    ),
    matchCode,
    tournamentId: tournament.id,
    tournamentTitle: tournament.title,
    stage,
    groupName: null,
    roundOrder,
    matchIndex,
    teamSize,
    legsPerPairing,
    homeUid: nextHomeUid,
    awayUid: nextAwayUid,
    homeName: nextHomeName,
    awayName: nextAwayName,
    homeClubId: nextHomeClubId,
    awayClubId: nextAwayClubId,
    homeOvr: nextHomeOvr,
    awayOvr: nextAwayOvr,
    homeScore: null,
    awayScore: null,
    homeLegWins: 0,
    awayLegWins: 0,
    playerLegs: legsBundle.playerLegs,
    participantUids: legsBundle.participantUids,
    status: 'scheduled',
    scheduledAt,
    isSandbox: tournament.isSandbox,
  };

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = [...(store.matches[tournament.id] || []), newMatch];
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id
        ? { ...t, status: t.status !== 'COMPLETED' ? 'ACTIVE' : t.status, knockoutInitialized: true }
        : t
    );
    saveSandboxStore(store);
    return newMatch;
  }

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'tournaments', tournament.id, 'tMatches', newMatch.id),
      serializeMatchForFirestore(newMatch)
    );
    if (!tournament.knockoutInitialized || tournament.status !== 'COMPLETED') {
      batch.update(doc(db, 'tournaments', tournament.id), {
        knockoutInitialized: true,
        ...(tournament.status !== 'COMPLETED' ? { status: 'ACTIVE' } : {}),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return newMatch;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `tournaments/${tournament.id}/tMatches/${newMatch.id}`
    );
  }
}

export interface PlayerLegPairingUpdate {
  legId: string;
  homePlayerId: string;
  homePlayerName: string;
  homePlayerUid: string | null;
  awayPlayerId: string;
  awayPlayerName: string;
  awayPlayerUid: string | null;
}

export async function updateMatchPlayerPairings(
  db: Firestore,
  match: TournamentMatchRecord,
  legUpdates: PlayerLegPairingUpdate[]
): Promise<TournamentMatchRecord> {
  const updateMap = new Map<string, PlayerLegPairingUpdate>();
  legUpdates.forEach((u) => updateMap.set(u.legId, u));

  const nextLegs: TournamentPlayerLeg[] = (match.playerLegs || []).map((leg) => {
    const patch = updateMap.get(leg.id);
    if (!patch || leg.status !== 'scheduled') return leg;
    return {
      ...leg,
      homePlayerId: sanitizeId(patch.homePlayerId || leg.homePlayerId, BLUEPRINT_LIMITS.ID_MAX),
      homePlayerName: truncateString(patch.homePlayerName || leg.homePlayerName, 40),
      homePlayerUid: patch.homePlayerUid || null,
      awayPlayerId: sanitizeId(patch.awayPlayerId || leg.awayPlayerId, BLUEPRINT_LIMITS.ID_MAX),
      awayPlayerName: truncateString(patch.awayPlayerName || leg.awayPlayerName, 40),
      awayPlayerUid: patch.awayPlayerUid || null,
    };
  });

  const uidSet = new Set<string>();
  if (match.homeUid) uidSet.add(match.homeUid);
  if (match.awayUid) uidSet.add(match.awayUid);
  nextLegs.forEach((leg) => {
    if (leg.homePlayerUid) uidSet.add(leg.homePlayerUid);
    if (leg.awayPlayerUid) uidSet.add(leg.awayPlayerUid);
  });
  const nextParticipantUids = Array.from(uidSet).slice(0, 18);

  const updatedMatch: TournamentMatchRecord = {
    ...match,
    playerLegs: nextLegs,
    participantUids: nextParticipantUids,
  };

  if (match.isSandbox) {
    const store = loadSandboxStore();
    store.matches[match.tournamentId] = (store.matches[match.tournamentId] || []).map((m) =>
      m.id === match.id ? updatedMatch : m
    );
    saveSandboxStore(store);
    return updatedMatch;
  }

  try {
    await updateDoc(doc(db, 'tournaments', match.tournamentId, 'tMatches', match.id), {
      playerLegs: serializePlayerLegsForFirestore(nextLegs),
      participantUids: nextParticipantUids,
      updatedAt: serverTimestamp(),
    });
    return updatedMatch;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `tournaments/${match.tournamentId}/tMatches/${match.id}`
    );
  }
}

export async function updatePlayerLegResult(
  db: Firestore,
  match: TournamentMatchRecord,
  legId: string,
  action: 'report' | 'confirm' | 'dispute' | 'adminResolve',
  payload: {
    actingUid: string;
    homeScore?: number;
    awayScore?: number;
    proofSummary?: string | null;
    disputeReason?: string | null;
    penaltyWinnerUid?: string | null;
  }
): Promise<TournamentMatchRecord> {
  const currentLegs = match.playerLegs || [];
  const nextLegs: TournamentPlayerLeg[] = currentLegs.map((leg) => {
    if (leg.id !== legId) return leg;
    if (action === 'report') {
      const hs = Math.max(0, Math.min(30, payload.homeScore ?? 0));
      const as = Math.max(0, Math.min(30, payload.awayScore ?? 0));
      return {
        ...leg,
        homeScore: hs,
        awayScore: as,
        status: 'reported',
        reportedByUid: payload.actingUid,
        proofSummary: payload.proofSummary ? truncateString(payload.proofSummary, 180) : null,
        disputeReason: null,
        winnerSide: hs > as ? 'home' : as > hs ? 'away' : 'draw',
      };
    }
    if (action === 'confirm') {
      const hs = Math.max(0, Math.min(30, leg.homeScore ?? 0));
      const as = Math.max(0, Math.min(30, leg.awayScore ?? 0));
      return {
        ...leg,
        homeScore: hs,
        awayScore: as,
        status: 'completed',
        disputeReason: null,
        winnerSide: hs > as ? 'home' : as > hs ? 'away' : 'draw',
      };
    }
    if (action === 'dispute') {
      return {
        ...leg,
        status: 'disputed',
        disputedByUid: payload.actingUid,
        disputeReason: truncateString(payload.disputeReason || 'Score mismatch reported.', 200),
      };
    }
    // adminResolve
    const hs = Math.max(0, Math.min(30, payload.homeScore ?? leg.homeScore ?? 0));
    const as = Math.max(0, Math.min(30, payload.awayScore ?? leg.awayScore ?? 0));
    return {
      ...leg,
      homeScore: hs,
      awayScore: as,
      status: 'completed',
      disputeReason: null,
      winnerSide: hs > as ? 'home' : as > hs ? 'away' : 'draw',
    };
  });

  const computed = recalculateClubMatchFromLegs(match, nextLegs, payload.penaltyWinnerUid);
  const updatedMatch: TournamentMatchRecord = {
    ...match,
    ...computed,
    reportedByUid: action === 'report' ? payload.actingUid : match.reportedByUid,
    disputedByUid: action === 'dispute' ? payload.actingUid : match.disputedByUid,
    disputeReason:
      action === 'dispute'
        ? truncateString(payload.disputeReason || 'Leg dispute flagged.', 240)
        : computed.status !== 'disputed'
        ? null
        : match.disputeReason,
    penaltyWinnerUid: payload.penaltyWinnerUid ?? match.penaltyWinnerUid ?? null,
  };

  if (match.isSandbox) {
    const store = loadSandboxStore();
    store.matches[match.tournamentId] = (store.matches[match.tournamentId] || []).map((m) =>
      m.id === match.id ? updatedMatch : m
    );
    saveSandboxStore(store);
    return updatedMatch;
  }

  try {
    await updateDoc(doc(db, 'tournaments', match.tournamentId, 'tMatches', match.id), {
      homeScore: updatedMatch.homeScore,
      awayScore: updatedMatch.awayScore,
      homeLegWins: updatedMatch.homeLegWins ?? 0,
      awayLegWins: updatedMatch.awayLegWins ?? 0,
      status: updatedMatch.status,
      winnerUid: updatedMatch.winnerUid || null,
      penaltyWinnerUid: updatedMatch.penaltyWinnerUid || null,
      reportedByUid: updatedMatch.reportedByUid || null,
      disputedByUid: updatedMatch.disputedByUid || null,
      disputeReason: updatedMatch.disputeReason || null,
      playerLegs: serializePlayerLegsForFirestore(nextLegs),
      updatedAt: serverTimestamp(),
    });
    return updatedMatch;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${match.tournamentId}/tMatches/${match.id}`);
  }
}

export async function reportTournamentMatchScore(
  db: Firestore,
  match: TournamentMatchRecord,
  reporterUid: string,
  homeScore: number,
  awayScore: number,
  penaltyWinnerUid: string | null,
  proofSummary: string | null
): Promise<void> {
  const patch = {
    homeScore: Math.max(0, Math.min(200, homeScore)),
    awayScore: Math.max(0, Math.min(200, awayScore)),
    penaltyWinnerUid: penaltyWinnerUid || null,
    status: 'reported' as const,
    reportedByUid: reporterUid,
    proofSummary: proofSummary ? truncateString(proofSummary, 200) : null,
  };

  if (match.isSandbox) {
    const store = loadSandboxStore();
    store.matches[match.tournamentId] = (store.matches[match.tournamentId] || []).map((m) =>
      m.id === match.id ? { ...m, ...patch } : m
    );
    saveSandboxStore(store);
    return;
  }

  try {
    await updateDoc(doc(db, 'tournaments', match.tournamentId, 'tMatches', match.id), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${match.tournamentId}/tMatches/${match.id}`);
  }
}

export async function confirmOrDisputeTournamentMatch(
  db: Firestore,
  match: TournamentMatchRecord,
  actingUid: string,
  action: 'confirm' | 'dispute',
  disputeReason?: string
): Promise<void> {
  if (action === 'dispute') {
    const patch = {
      status: 'disputed' as const,
      disputedByUid: actingUid,
      disputeReason: truncateString(disputeReason || 'Score mismatch reported by opponent.', 240),
    };
    if (match.isSandbox) {
      const store = loadSandboxStore();
      store.matches[match.tournamentId] = (store.matches[match.tournamentId] || []).map((m) =>
        m.id === match.id ? { ...m, ...patch } : m
      );
      saveSandboxStore(store);
      return;
    }
    try {
      await updateDoc(doc(db, 'tournaments', match.tournamentId, 'tMatches', match.id), {
        ...patch,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `tournaments/${match.tournamentId}/tMatches/${match.id}`);
    }
    return;
  }

  const winnerUid = resolveMatchWinnerUid(
    match,
    match.homeScore ?? 0,
    match.awayScore ?? 0,
    match.penaltyWinnerUid,
    match.homeLegWins,
    match.awayLegWins
  );
  if (match.isSandbox) {
    const store = loadSandboxStore();
    store.matches[match.tournamentId] = (store.matches[match.tournamentId] || []).map((m) =>
      m.id === match.id ? { ...m, status: 'completed', winnerUid } : m
    );
    saveSandboxStore(store);
    return;
  }

  try {
    await updateDoc(doc(db, 'tournaments', match.tournamentId, 'tMatches', match.id), {
      status: 'completed',
      winnerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${match.tournamentId}/tMatches/${match.id}`);
  }
}

export async function adminResolveTournamentMatch(
  db: Firestore,
  match: TournamentMatchRecord,
  homeScore: number,
  awayScore: number,
  penaltyWinnerUid: string | null
): Promise<void> {
  const safeHome = Math.max(0, Math.min(200, homeScore));
  const safeAway = Math.max(0, Math.min(200, awayScore));
  const winnerUid = resolveMatchWinnerUid(
    match,
    safeHome,
    safeAway,
    penaltyWinnerUid,
    match.homeLegWins,
    match.awayLegWins
  );
  const patch = {
    homeScore: safeHome,
    awayScore: safeAway,
    penaltyWinnerUid: penaltyWinnerUid || null,
    winnerUid,
    status: 'completed' as const,
    disputeReason: null,
  };

  if (match.isSandbox) {
    const store = loadSandboxStore();
    store.matches[match.tournamentId] = (store.matches[match.tournamentId] || []).map((m) =>
      m.id === match.id ? { ...m, ...patch } : m
    );
    saveSandboxStore(store);
    return;
  }

  try {
    await updateDoc(doc(db, 'tournaments', match.tournamentId, 'tMatches', match.id), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${match.tournamentId}/tMatches/${match.id}`);
  }
}

export interface TournamentSettingsPatch {
  title?: string;
  seasonLabel?: string | null;
  description?: string;
  prizePool?: string;
  rewardSplit?: RewardSplit;
  status?: TournamentRecord['status'];
  entryType?: TournamentEntryType;
  inviteKey?: string | null;
  maxSlots?: 8 | 16 | 32;
  teamSize?: TeamFormatSize;
  legsPerPairing?: 1 | 2;
  resultUploadAuthority?: ResultUploadAuthority;
  rules?: string[];
  messengerLink?: string | null;
  whatsappLink?: string | null;
  discordLink?: string | null;
  telegramLink?: string | null;
  otherSocialLink?: string | null;
  supportNotice?: string | null;
  prizesDistributed?: boolean;
  tournamentAdmins?: TournamentStaffMember[];
  groupReferees?: Partial<Record<TournamentRefereeSlot, TournamentStaffMember>>;
}

export async function updateTournamentSettings(
  db: Firestore,
  tournament: TournamentRecord,
  patch: TournamentSettingsPatch
): Promise<void> {
  const sanitized: Record<string, unknown> = {};
  if (patch.title !== undefined && patch.title.trim()) {
    sanitized.title = truncateString(patch.title.trim(), 80);
  }
  if (patch.seasonLabel !== undefined) {
    sanitized.seasonLabel = patch.seasonLabel ? truncateString(patch.seasonLabel, 40) : null;
  }
  if (patch.description !== undefined) {
    sanitized.description = truncateString(patch.description, 400);
  }
  if (patch.prizePool !== undefined) {
    sanitized.prizePool = truncateString(patch.prizePool, 60);
  }
  if (patch.rewardSplit !== undefined) {
    sanitized.rewardSplit = patch.rewardSplit;
  }
  if (patch.status !== undefined) {
    sanitized.status = patch.status;
  }
  if (patch.entryType !== undefined) {
    sanitized.entryType = patch.entryType;
    if (patch.entryType === 'public') {
      sanitized.inviteKey = null;
    } else if (!patch.inviteKey && !tournament.inviteKey) {
      sanitized.inviteKey = generateInviteKey();
    }
  }
  if (patch.inviteKey !== undefined) {
    sanitized.inviteKey = patch.inviteKey ? truncateString(patch.inviteKey.trim().toUpperCase(), 24) : null;
  }
  if (patch.maxSlots !== undefined && (patch.maxSlots === 8 || patch.maxSlots === 16 || patch.maxSlots === 32)) {
    sanitized.maxSlots = patch.maxSlots;
  }
  if (
    patch.teamSize !== undefined &&
    (patch.teamSize === 4 || patch.teamSize === 5 || patch.teamSize === 6 || patch.teamSize === 7)
  ) {
    sanitized.teamSize = patch.teamSize;
  }
  if (patch.legsPerPairing !== undefined && (patch.legsPerPairing === 1 || patch.legsPerPairing === 2)) {
    sanitized.legsPerPairing = patch.legsPerPairing;
  }
  if (patch.resultUploadAuthority !== undefined) {
    sanitized.resultUploadAuthority = patch.resultUploadAuthority;
  }
  if (patch.rules !== undefined) {
    sanitized.rules = patch.rules
      .map((r) => truncateString(r.trim(), 240))
      .filter(Boolean)
      .slice(0, 20);
  }
  if (patch.messengerLink !== undefined) {
    sanitized.messengerLink = patch.messengerLink ? truncateString(patch.messengerLink, 240) : null;
  }
  if (patch.whatsappLink !== undefined) {
    sanitized.whatsappLink = patch.whatsappLink ? truncateString(patch.whatsappLink, 240) : null;
  }
  if (patch.discordLink !== undefined) {
    sanitized.discordLink = patch.discordLink ? truncateString(patch.discordLink, 240) : null;
  }
  if (patch.telegramLink !== undefined) {
    sanitized.telegramLink = patch.telegramLink ? truncateString(patch.telegramLink, 240) : null;
  }
  if (patch.otherSocialLink !== undefined) {
    sanitized.otherSocialLink = patch.otherSocialLink ? truncateString(patch.otherSocialLink, 240) : null;
  }
  if (patch.supportNotice !== undefined) {
    sanitized.supportNotice = patch.supportNotice ? truncateString(patch.supportNotice, 300) : null;
  }
  if (patch.prizesDistributed !== undefined) {
    sanitized.prizesDistributed = Boolean(patch.prizesDistributed);
  }
  if (patch.tournamentAdmins !== undefined) {
    const seen = new Set<string>();
    const cleanAdmins: TournamentStaffMember[] = [];
    patch.tournamentAdmins.forEach((member) => {
      const uid = String(member.uid || '').trim();
      if (!uid || seen.has(uid) || cleanAdmins.length >= 10) return;
      seen.add(uid);
      cleanAdmins.push({
        uid: truncateString(uid, 128),
        displayName: truncateString((member.displayName || 'Tournament Admin').trim(), 60),
        ...(member.email ? { email: truncateString(member.email.trim().toLowerCase(), 120) } : {}),
      });
    });
    sanitized.tournamentAdmins = cleanAdmins;
    sanitized.tournamentAdminUids = cleanAdmins.map((a) => a.uid);
  }
  if (patch.groupReferees !== undefined) {
    const validSlots: TournamentRefereeSlot[] = ['A', 'B', 'C', 'D', 'KNOCKOUT'];
    const cleanMap: Partial<Record<TournamentRefereeSlot, TournamentStaffMember>> = {};
    const refUidSet = new Set<string>();
    validSlots.forEach((slot) => {
      const member = patch.groupReferees?.[slot];
      const uid = member?.uid ? String(member.uid).trim() : '';
      if (!uid) return;
      const cleanUid = truncateString(uid, 128);
      cleanMap[slot] = {
        uid: cleanUid,
        displayName: truncateString((member?.displayName || 'Group Referee').trim(), 60),
        ...(member?.email ? { email: truncateString(member.email.trim().toLowerCase(), 120) } : {}),
      };
      refUidSet.add(cleanUid);
    });
    sanitized.groupReferees = cleanMap;
    sanitized.refereeUids = Array.from(refUidSet).slice(0, 10);
  }

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, ...sanitized } : t
    );
    saveSandboxStore(store);
    return;
  }

  try {
    await updateDoc(doc(db, 'tournaments', tournament.id), {
      ...sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${tournament.id}`);
  }
}

export async function adminEnrollClubsInTournament(
  db: Firestore,
  tournament: TournamentRecord,
  adminUid: string,
  clubs: Array<{ clubId: string; name: string; shortCode: string; ovr: number }>,
  existingRegs: TournamentRegistrationRecord[]
): Promise<number> {
  const existingClubIds = new Set(existingRegs.map((r) => r.clubId));
  const currentApprovedCount = existingRegs.filter((r) => r.status === 'APPROVED').length;
  const openSlots = Math.max(0, tournament.maxSlots - currentApprovedCount);
  const toEnroll = clubs.filter((c) => !existingClubIds.has(c.clubId)).slice(0, openSlots);

  if (toEnroll.length === 0) return 0;

  const nextApprovedCount = Math.min(64, currentApprovedCount + toEnroll.length);

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    const list = store.registrations[tournament.id] || [];
    const added: TournamentRegistrationRecord[] = toEnroll.map((c) => ({
      id: sanitizeId(c.clubId, BLUEPRINT_LIMITS.ID_MAX),
      tournamentId: tournament.id,
      uid: `mgr-${c.clubId}`,
      inGameName: truncateString(c.name, 50),
      inGameUID: truncateString(c.shortCode, 24),
      ovr: Math.max(50, Math.min(130, Math.round(c.ovr))),
      clubId: sanitizeId(c.clubId, BLUEPRINT_LIMITS.SHORT_ID_MAX),
      status: 'APPROVED',
      groupName: null,
      seedNumber: null,
      createdAtMs: Date.now(),
    }));
    store.registrations[tournament.id] = [...list, ...added];
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, registeredCount: nextApprovedCount } : t
    );
    saveSandboxStore(store);
    return added.length;
  }

  try {
    // Step 1: Create registration docs with status='PENDING' & uid=adminUid (strictly obeys Firestore create rule)
    const createBatch = writeBatch(db);
    toEnroll.forEach((c) => {
      const safeClubId = sanitizeId(c.clubId, BLUEPRINT_LIMITS.SHORT_ID_MAX);
      createBatch.set(doc(db, 'tournaments', tournament.id, 'registrations', safeClubId), {
        id: safeClubId,
        tournamentId: tournament.id,
        uid: adminUid,
        inGameName: truncateString(c.name, 50),
        inGameUID: truncateString(c.shortCode, 24),
        ovr: Math.max(50, Math.min(130, Math.round(c.ovr))),
        clubId: safeClubId,
        fbUrl: null,
        whatsappNumber: null,
        status: 'PENDING',
        groupName: null,
        seedNumber: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    await createBatch.commit();

    // Step 2: Approve all newly enrolled clubs & sync registeredCount
    const approveBatch = writeBatch(db);
    toEnroll.forEach((c) => {
      const safeClubId = sanitizeId(c.clubId, BLUEPRINT_LIMITS.SHORT_ID_MAX);
      approveBatch.update(doc(db, 'tournaments', tournament.id, 'registrations', safeClubId), {
        status: 'APPROVED',
        updatedAt: serverTimestamp(),
      });
    });
    approveBatch.update(doc(db, 'tournaments', tournament.id), {
      registeredCount: nextApprovedCount,
      updatedAt: serverTimestamp(),
    });
    await approveBatch.commit();
    return toEnroll.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/registrations`);
  }
}

export async function adminApproveAllPendingRegistrations(
  db: Firestore,
  tournament: TournamentRecord,
  existingRegs: TournamentRegistrationRecord[]
): Promise<number> {
  const approvedCount = existingRegs.filter((r) => r.status === 'APPROVED').length;
  const openSlots = Math.max(0, tournament.maxSlots - approvedCount);
  const pending = existingRegs.filter((r) => r.status === 'PENDING').slice(0, openSlots);
  if (pending.length === 0) return 0;

  const nextTotal = Math.min(64, approvedCount + pending.length);
  const pendingIds = new Set(pending.map((p) => p.id));

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.registrations[tournament.id] = (store.registrations[tournament.id] || []).map((r) =>
      pendingIds.has(r.id) ? { ...r, status: 'APPROVED' } : r
    );
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, registeredCount: nextTotal } : t
    );
    saveSandboxStore(store);
    return pending.length;
  }

  try {
    const batch = writeBatch(db);
    pending.forEach((r) => {
      batch.update(doc(db, 'tournaments', tournament.id, 'registrations', r.id), {
        status: 'APPROVED',
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      registeredCount: nextTotal,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return pending.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}/registrations`);
  }
}

export async function adminRemoveClubRegistration(
  db: Firestore,
  tournament: TournamentRecord,
  regId: string,
  existingRegs: TournamentRegistrationRecord[]
): Promise<void> {
  const remainingApproved = existingRegs.filter(
    (r) => r.id !== regId && r.status === 'APPROVED'
  ).length;

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.registrations[tournament.id] = (store.registrations[tournament.id] || []).filter(
      (r) => r.id !== regId
    );
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id ? { ...t, registeredCount: remainingApproved } : t
    );
    saveSandboxStore(store);
    return;
  }

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tournaments', tournament.id, 'registrations', regId));
    batch.update(doc(db, 'tournaments', tournament.id), {
      registeredCount: Math.max(0, Math.min(64, remainingApproved)),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tournaments/${tournament.id}/registrations/${regId}`);
  }
}

export async function deleteTournamentMatch(
  db: Firestore,
  tournament: TournamentRecord,
  matchId: string
): Promise<void> {
  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = (store.matches[tournament.id] || []).filter(
      (m) => m.id !== matchId
    );
    saveSandboxStore(store);
    return;
  }

  try {
    await deleteDoc(doc(db, 'tournaments', tournament.id, 'tMatches', matchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tournaments/${tournament.id}/tMatches/${matchId}`);
  }
}

export function launchFreshDemoTournament(
  creatorUid: string,
  organizerName: string
): TournamentRecord {
  const store = loadSandboxStore();
  const hasPrimaryDemo = store.tournaments.some((t) => t.id === DEMO_TOURNAMENT_ID);
  const bundle = buildDemo16ClubTournamentBundle({
    id: hasPrimaryDemo
      ? sanitizeId(`demo-cup-${Date.now().toString(36)}`, BLUEPRINT_LIMITS.ID_MAX)
      : DEMO_TOURNAMENT_ID,
    shortCode: hasPrimaryDemo ? generateShortCode('DEMO') : 'BDFP16',
    title: hasPrimaryDemo
      ? `BD FC 16-Club Demo Cup #${store.tournaments.length + 1}`
      : 'BD FC PRO 16-Club Champions Cup (Demo)',
    creatorUid,
    organizerName,
  });

  store.tournaments = [
    bundle.tournament,
    ...store.tournaments.filter((t) => t.id !== bundle.tournament.id),
  ];
  store.registrations[bundle.tournament.id] = bundle.registrations;
  store.matches[bundle.tournament.id] = bundle.matches;
  saveSandboxStore(store);
  return bundle.tournament;
}

export function restoreDemoTournamentToFreshSeed(
  tournamentId: string,
  creatorUid: string,
  organizerName: string
): TournamentRecord {
  const store = loadSandboxStore();
  const existing = store.tournaments.find((t) => t.id === tournamentId);
  const bundle = buildDemo16ClubTournamentBundle({
    id: tournamentId,
    shortCode: existing?.shortCode || 'BDFP16',
    title: existing?.title || 'BD FC PRO 16-Club Champions Cup (Demo)',
    creatorUid,
    organizerName,
  });

  store.tournaments = store.tournaments.map((t) =>
    t.id === tournamentId ? bundle.tournament : t
  );
  store.registrations[tournamentId] = bundle.registrations;
  store.matches[tournamentId] = bundle.matches;
  saveSandboxStore(store);
  return bundle.tournament;
}

export function simulateSandboxCurrentStageMatches(
  tournament: TournamentRecord,
  existingMatches: TournamentMatchRecord[]
): { simulatedTies: number; stageLabel: string } {
  if (!tournament.isSandbox) {
    throw new Error('Quick match simulation is available only on Demo / Sandbox tournaments.');
  }

  const stagePriority: TournamentStage[] = ['GROUP', 'R32', 'R16', 'QTR', 'SEMI', '3RD_PLACE', 'FINAL'];
  const activeStage = stagePriority.find((st) =>
    existingMatches.some(
      (m) =>
        m.stage === st &&
        m.status !== 'completed' &&
        Boolean(m.homeClubId && m.awayClubId) &&
        (m.playerLegs?.length || 0) > 0
    )
  );

  if (!activeStage) {
    return { simulatedTies: 0, stageLabel: 'None' };
  }

  // If FINAL & 3RD_PLACE are both ready at the same time, simulate both together
  const targetStages: TournamentStage[] =
    activeStage === '3RD_PLACE' || activeStage === 'FINAL'
      ? ['3RD_PLACE', 'FINAL']
      : [activeStage];

  let simulatedTies = 0;

  const updatedMatches = existingMatches.map((m, idx) => {
    if (!targetStages.includes(m.stage)) return m;
    if (m.status === 'completed' || !m.homeClubId || !m.awayClubId) return m;
    const legs = m.playerLegs || [];
    if (legs.length === 0) return m;

    simulatedTies += 1;
    const nextLegs: TournamentPlayerLeg[] = legs.map((leg, legIdx) => {
      if (leg.status === 'completed') return leg;
      const seed = (idx + 1) * 97 + (legIdx + 1) * 31 + (m.homeOvr || 106);
      const r1 = Math.abs(Math.sin(seed * 12.9898) * 43758.5453) % 1;
      const r2 = Math.abs(Math.sin(seed * 78.233) * 24634.6345) % 1;
      const hs = Math.floor(r1 * 4);
      const as = Math.floor(r2 * 4);
      return {
        ...leg,
        homeScore: hs,
        awayScore: as,
        status: 'completed',
        disputeReason: null,
        proofSummary: leg.proofSummary || 'Simulated Demo Leg',
        winnerSide: hs > as ? 'home' : as > hs ? 'away' : 'draw',
      };
    });

    // Ensure knockout ties don't end in an unresolved points+goals deadlock during demo simulation
    let computed = recalculateClubMatchFromLegs(m, nextLegs);
    if (m.stage !== 'GROUP' && !computed.winnerUid && nextLegs.length > 0) {
      const last = nextLegs[nextLegs.length - 1];
      const winningHomeScore = Math.max((last.homeScore ?? 0) + 1, (last.awayScore ?? 0) + 1);
      const bumpedLegs = nextLegs.map((l, i) =>
        i === nextLegs.length - 1
          ? {
              ...l,
              homeScore: winningHomeScore,
              winnerSide: 'home' as const,
            }
          : l
      );
      computed = recalculateClubMatchFromLegs(m, bumpedLegs);
    }

    return {
      ...m,
      ...computed,
      disputeReason: null,
    };
  });

  const store = loadSandboxStore();
  store.matches[tournament.id] = updatedMatches;
  saveSandboxStore(store);

  return {
    simulatedTies,
    stageLabel: targetStages.join(' & '),
  };
}

export async function emergencyResetTournament(
  db: Firestore,
  tournament: TournamentRecord,
  existingMatches: TournamentMatchRecord[],
  existingRegs: TournamentRegistrationRecord[]
): Promise<void> {
  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = [];
    store.registrations[tournament.id] = (store.registrations[tournament.id] || []).map((r) => ({
      ...r,
      groupName: null,
      seedNumber: null,
    }));
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id
        ? {
            ...t,
            status: 'REGISTRATION',
            groupsInitialized: false,
            knockoutInitialized: false,
            championUid: null,
            championName: null,
          }
        : t
    );
    saveSandboxStore(store);
    return;
  }

  try {
    const batch = writeBatch(db);
    existingMatches.forEach((m) => {
      batch.delete(doc(db, 'tournaments', tournament.id, 'tMatches', m.id));
    });
    existingRegs.forEach((r) => {
      batch.update(doc(db, 'tournaments', tournament.id, 'registrations', r.id), {
        groupName: null,
        seedNumber: null,
        updatedAt: serverTimestamp(),
      });
    });
    batch.update(doc(db, 'tournaments', tournament.id), {
      status: 'REGISTRATION',
      groupsInitialized: false,
      knockoutInitialized: false,
      championUid: null,
      championName: null,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}`);
  }
}

export function computeGroupStandings(
  registrations: TournamentRegistrationRecord[],
  matches: TournamentMatchRecord[]
): Record<string, GroupStandingRow[]> {
  const groups: Record<string, Record<string, GroupStandingRow>> = {};

  registrations
    .filter((r) => r.status === 'APPROVED' && r.groupName)
    .forEach((r) => {
      const g = r.groupName!;
      const rowKey = r.clubId || r.uid;
      if (!groups[g]) groups[g] = {};
      groups[g][rowKey] = {
        uid: r.uid,
        inGameName: r.inGameName,
        clubId: r.clubId,
        ovr: r.ovr,
        groupName: g,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0,
      };
    });

  matches
    .filter((m) => m.stage === 'GROUP' && m.groupName)
    .forEach((m) => {
      const g = m.groupName!;
      if (!groups[g]) groups[g] = {};
      const table = groups[g];
      const homeKey = m.homeClubId || m.homeUid;
      const awayKey = m.awayClubId || m.awayUid;

      if (homeKey && !table[homeKey]) {
        table[homeKey] = {
          uid: m.homeUid || homeKey,
          inGameName: m.homeName || getClubPreset(m.homeClubId).name,
          clubId: m.homeClubId || homeKey,
          ovr: m.homeOvr || 100,
          groupName: g,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          gf: 0,
          ga: 0,
          gd: 0,
          points: 0,
        };
      }
      if (awayKey && !table[awayKey]) {
        table[awayKey] = {
          uid: m.awayUid || awayKey,
          inGameName: m.awayName || getClubPreset(m.awayClubId).name,
          clubId: m.awayClubId || awayKey,
          ovr: m.awayOvr || 100,
          groupName: g,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          gf: 0,
          ga: 0,
          gd: 0,
          points: 0,
        };
      }

      if (!homeKey || !awayKey) return;
      const home = table[homeKey];
      const away = table[awayKey];
      if (!home || !away) return;

      const applyPlayerMatch = (hs: number, as: number) => {
        home.played += 1;
        away.played += 1;

        if (hs > as) {
          const netGoal = hs - as;
          home.won += 1;
          home.points += 3;
          home.gf += netGoal;
          away.lost += 1;
          away.ga += netGoal;
        } else if (as > hs) {
          const netGoal = as - hs;
          away.won += 1;
          away.points += 3;
          away.gf += netGoal;
          home.lost += 1;
          home.ga += netGoal;
        } else {
          // Equal goals cancel each other out (0 net goals added)
          home.drawn += 1;
          away.drawn += 1;
          home.points += 1;
          away.points += 1;
        }

        home.gd = home.gf - home.ga;
        away.gd = away.gf - away.ga;
      };

      const legs = m.playerLegs || [];
      if (legs.length > 0) {
        // Points table updates per individual completed player match (leg)
        legs.forEach((leg) => {
          if (leg.status !== 'completed') return;
          applyPlayerMatch(leg.homeScore ?? 0, leg.awayScore ?? 0);
        });
      } else if (m.status === 'completed') {
        // Legacy / direct aggregate match fallback without player legs
        applyPlayerMatch(m.homeScore ?? 0, m.awayScore ?? 0);
      }
    });

  const sortedByGroup: Record<string, GroupStandingRow[]> = {};
  Object.keys(groups)
    .sort()
    .forEach((g) => {
      sortedByGroup[g] = Object.values(groups[g]).sort(
        (a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || b.ovr - a.ovr
      );
    });

  return sortedByGroup;
}

export function computePlayerTournamentStandings(
  matches: TournamentMatchRecord[]
): PlayerTournamentStanding[] {
  const byPlayer = new Map<string, PlayerTournamentStanding>();

  const ensureEntry = (
    playerId: string,
    playerName: string,
    clubId: string,
    clubName: string
  ): PlayerTournamentStanding => {
    const existing = byPlayer.get(playerId);
    if (existing) return existing;
    const entry: PlayerTournamentStanding = {
      playerId,
      playerName,
      clubId,
      clubName,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    };
    byPlayer.set(playerId, entry);
    return entry;
  };

  matches.forEach((m) => {
    const legs = m.playerLegs || [];
    const homeClubId = m.homeClubId || m.homeUid || 'home';
    const awayClubId = m.awayClubId || m.awayUid || 'away';

    legs.forEach((leg) => {
      const homeEntry = ensureEntry(leg.homePlayerId, leg.homePlayerName, homeClubId, m.homeName);
      const awayEntry = ensureEntry(leg.awayPlayerId, leg.awayPlayerName, awayClubId, m.awayName);

      if (leg.status !== 'completed') return;
      const hs = leg.homeScore ?? 0;
      const as = leg.awayScore ?? 0;

      homeEntry.played += 1;
      awayEntry.played += 1;
      homeEntry.gf += hs;
      homeEntry.ga += as;
      awayEntry.gf += as;
      awayEntry.ga += hs;
      homeEntry.gd = homeEntry.gf - homeEntry.ga;
      awayEntry.gd = awayEntry.gf - awayEntry.ga;

      if (hs > as) {
        homeEntry.won += 1;
        homeEntry.points += 3;
        awayEntry.lost += 1;
      } else if (as > hs) {
        awayEntry.won += 1;
        awayEntry.points += 3;
        homeEntry.lost += 1;
      } else {
        homeEntry.drawn += 1;
        awayEntry.drawn += 1;
        homeEntry.points += 1;
        awayEntry.points += 1;
      }
    });
  });

  return Array.from(byPlayer.values()).sort(
    (a, b) =>
      b.points - a.points ||
      b.gf - a.gf ||
      b.won - a.won ||
      b.played - a.played
  );
}

export async function deleteTournamentRecord(
  db: Firestore,
  tournament: TournamentRecord
): Promise<void> {
  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.tournaments = store.tournaments.filter((t) => t.id !== tournament.id);
    delete store.registrations[tournament.id];
    delete store.matches[tournament.id];
    saveSandboxStore(store);
    return;
  }

  try {
    await deleteDoc(doc(db, 'tournaments', tournament.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tournaments/${tournament.id}`);
  }
}

// =========================================================================
// Real-Time Notifications & Global Announcements
// =========================================================================

export const NOTIFICATIONS_PAGE_SIZE = 15;

function mapNotificationDoc(
  docId: string,
  fallbackUid: string,
  data: Record<string, unknown>
): NotificationItemRecord {
  const created = data.createdAt as { toMillis?: () => number } | undefined;
  return {
    id: String(data.id || docId),
    recipientUid: String(data.recipientUid || fallbackUid),
    senderUid: String(data.senderUid || ''),
    type: (data.type || 'SYSTEM') as NotificationType,
    title: String(data.title || 'Alert'),
    message: String(data.message || ''),
    tournamentId: data.tournamentId ? String(data.tournamentId) : null,
    matchId: data.matchId ? String(data.matchId) : null,
    read: Boolean(data.read),
    createdAtMs: created?.toMillis ? created.toMillis() : Date.now(),
  };
}

export function subscribeUserNotifications(
  uid: string,
  onUpdate: (payload: {
    items: NotificationItemRecord[];
    lastDoc: DocumentSnapshot | null;
    hasMore: boolean;
  }) => void
): () => void {
  const q = query(
    collection(primaryDb, 'notifications'),
    where('recipientUid', '==', uid),
    orderBy('createdAt', 'desc'),
    orderBy(documentId(), 'desc'),
    limit(NOTIFICATIONS_PAGE_SIZE)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapNotificationDoc(d.id, uid, d.data()));
      onUpdate({
        items: list,
        lastDoc: snap.docs[snap.docs.length - 1] || null,
        hasMore: snap.docs.length === NOTIFICATIONS_PAGE_SIZE,
      });
    },
    (err) => {
      console.error('Notifications listener error:', err);
    }
  );
}

export async function fetchMoreNotifications(
  uid: string,
  cursorDoc: DocumentSnapshot,
  pageSize = NOTIFICATIONS_PAGE_SIZE
): Promise<{
  items: NotificationItemRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  try {
    const snap = await getDocs(
      query(
        collection(primaryDb, 'notifications'),
        where('recipientUid', '==', uid),
        orderBy('createdAt', 'desc'),
        orderBy(documentId(), 'desc'),
        startAfter(cursorDoc),
        limit(pageSize)
      )
    );
    return {
      items: snap.docs.map((d) => mapNotificationDoc(d.id, uid, d.data())),
      lastDoc: snap.docs[snap.docs.length - 1] || null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'notifications');
  }
}

export async function sendUserNotification(input: {
  recipientUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  message: string;
  tournamentId?: string | null;
  matchId?: string | null;
}): Promise<void> {
  if (!input.recipientUid || input.recipientUid.startsWith('bot-') || input.recipientUid === 'sandbox-host') {
    return;
  }
  const id = sanitizeId(`ntf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, BLUEPRINT_LIMITS.ID_MAX);
  try {
    await setDoc(doc(primaryDb, 'notifications', id), {
      id,
      recipientUid: sanitizeId(input.recipientUid, BLUEPRINT_LIMITS.ID_MAX),
      senderUid: sanitizeId(input.senderUid, BLUEPRINT_LIMITS.ID_MAX),
      type: input.type,
      title: truncateString(input.title, 100),
      message: truncateString(input.message, 260),
      tournamentId: input.tournamentId || null,
      matchId: input.matchId || null,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Could not dispatch notification:', err);
  }
}

export async function markNotificationAsRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(primaryDb, 'notifications', notifId), { read: true });
  } catch (err) {
    console.warn('Mark read failed:', err);
  }
}

export async function batchMarkNotificationsAsRead(notifIds: string[]): Promise<void> {
  if (notifIds.length === 0) return;
  try {
    for (let i = 0; i < notifIds.length; i += 400) {
      const batch = writeBatch(primaryDb);
      notifIds.slice(i, i + 400).forEach((id) => {
        batch.update(doc(primaryDb, 'notifications', id), { read: true });
      });
      await batch.commit();
    }
  } catch (err) {
    console.warn('Batch mark read failed:', err);
  }
}

export function subscribeGlobalAnnouncements(
  includeArchived: boolean,
  onUpdate: (items: AnnouncementItemRecord[]) => void
): () => void {
  const q = includeArchived
    ? query(
        collection(primaryDb, 'announcements'),
        orderBy('createdAt', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(20)
      )
    : query(
        collection(primaryDb, 'announcements'),
        where('active', '==', true),
        orderBy('createdAt', 'desc'),
        orderBy(documentId(), 'desc'),
        limit(10)
      );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          title: String(data.title || 'Arena Update'),
          body: String(data.body || ''),
          tone: (data.tone || 'info') as AnnouncementTone,
          authorUid: String(data.authorUid || ''),
          authorName: String(data.authorName || 'League Admin'),
          active: Boolean(data.active),
          createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
        } satisfies AnnouncementItemRecord;
      });
      onUpdate(list);
    },
    (err) => {
      console.warn('Announcements listener error:', err);
    }
  );
}

export async function publishGlobalAnnouncement(input: {
  authorUid: string;
  authorName: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
}): Promise<void> {
  const id = sanitizeId(`ann-${Date.now().toString(36)}`, BLUEPRINT_LIMITS.ID_MAX);
  const path = `announcements/${id}`;
  try {
    await setDoc(doc(primaryDb, 'announcements', id), {
      id,
      title: truncateString(input.title, 100),
      body: truncateString(input.body, 300),
      tone: input.tone,
      authorUid: input.authorUid,
      authorName: truncateString(input.authorName, 60) || 'Admin',
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function setAnnouncementActiveState(annId: string, active: boolean): Promise<void> {
  const path = `announcements/${annId}`;
  try {
    await updateDoc(doc(primaryDb, 'announcements', annId), { active });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
