import {
  collection,
  deleteDoc,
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
  where,
  writeBatch,
} from 'firebase/firestore';
import { db as primaryDb, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  AnnouncementItemRecord,
  AnnouncementTone,
  GroupStandingRow,
  NotificationItemRecord,
  NotificationType,
  RegistrationStatus,
  RewardSplit,
  TournamentEntryType,
  TournamentFormat,
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRegistrationRecord,
  TournamentStage,
} from '../types/tournament';
import { BLUEPRINT_LIMITS, sanitizeId, truncateString } from '../utils/validation';

const SANDBOX_STORAGE_KEY = 'bd_fc_pro_sandbox_tournaments_v1';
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
  const t1Id = 'demo-bd-champions-cup';
  const t2Id = 'demo-dhaka-midnight-ko';

  const demoRegs1: TournamentRegistrationRecord[] = [
    { id: 'bot-rakib', tournamentId: t1Id, uid: 'bot-rakib', inGameName: 'BD_RakibX', inGameUID: '90881234', ovr: 109, clubId: 'dhaka-titans', fbUrl: 'https://facebook.com/bd.rakibx', whatsappNumber: '+8801711000101', status: 'APPROVED', groupName: 'A', seedNumber: 1 },
    { id: 'bot-tasin', tournamentId: t1Id, uid: 'bot-tasin', inGameName: 'TasinFC_Pro', inGameUID: '84221901', ovr: 108, clubId: 'real-madrid', fbUrl: 'https://facebook.com/tasinfc', whatsappNumber: '+8801711000102', status: 'APPROVED', groupName: 'A', seedNumber: 2 },
    { id: 'bot-nihad', tournamentId: t1Id, uid: 'bot-nihad', inGameName: 'NihadStriker', inGameUID: '77410293', ovr: 107, clubId: 'barcelona', fbUrl: 'https://m.me/nihadstriker', whatsappNumber: '+8801711000103', status: 'APPROVED', groupName: 'A', seedNumber: 3 },
    { id: 'bot-siam', tournamentId: t1Id, uid: 'bot-siam', inGameName: 'SiamUltra', inGameUID: '66301988', ovr: 106, clubId: 'ctg-mariners', status: 'APPROVED', groupName: 'A', seedNumber: 4 },
    { id: 'bot-arif', tournamentId: t1Id, uid: 'bot-arif', inGameName: 'ArifGoal99', inGameUID: '55192034', ovr: 108, clubId: 'man-city', status: 'APPROVED', groupName: 'B', seedNumber: 5 },
    { id: 'bot-farhan', tournamentId: t1Id, uid: 'bot-farhan', inGameName: 'FarhanVIP', inGameUID: '44901283', ovr: 107, clubId: 'arsenal', status: 'APPROVED', groupName: 'B', seedNumber: 6 },
    { id: 'bot-zayed', tournamentId: t1Id, uid: 'bot-zayed', inGameName: 'ZayedBlitz', inGameUID: '33891029', ovr: 105, clubId: 'sylhet-royals', status: 'APPROVED', groupName: 'B', seedNumber: 7 },
    { id: 'bot-mahin', tournamentId: t1Id, uid: 'bot-mahin', inGameName: 'MahinBoss', inGameUID: '22789012', ovr: 104, clubId: 'liverpool', status: 'APPROVED', groupName: 'B', seedNumber: 8 },
  ];

  const demoMatches1: TournamentMatchRecord[] = [
    {
      id: 'dm-1',
      matchCode: 'M-401201',
      tournamentId: t1Id,
      tournamentTitle: 'BD FC PRO Champions Cup (Demo)',
      stage: 'GROUP',
      groupName: 'A',
      roundOrder: 1,
      matchIndex: 0,
      homeUid: 'bot-rakib',
      awayUid: 'bot-tasin',
      homeName: 'BD_RakibX',
      awayName: 'TasinFC_Pro',
      homeClubId: 'dhaka-titans',
      awayClubId: 'real-madrid',
      homeOvr: 109,
      awayOvr: 108,
      homeScore: 3,
      awayScore: 1,
      winnerUid: 'bot-rakib',
      status: 'completed',
      isSandbox: true,
    },
    {
      id: 'dm-2',
      matchCode: 'M-401202',
      tournamentId: t1Id,
      tournamentTitle: 'BD FC PRO Champions Cup (Demo)',
      stage: 'GROUP',
      groupName: 'A',
      roundOrder: 1,
      matchIndex: 1,
      homeUid: 'bot-nihad',
      awayUid: 'bot-siam',
      homeName: 'NihadStriker',
      awayName: 'SiamUltra',
      homeClubId: 'barcelona',
      awayClubId: 'ctg-mariners',
      homeOvr: 107,
      awayOvr: 106,
      homeScore: 2,
      awayScore: 2,
      status: 'completed',
      isSandbox: true,
    },
    {
      id: 'dm-3',
      matchCode: 'M-401203',
      tournamentId: t1Id,
      tournamentTitle: 'BD FC PRO Champions Cup (Demo)',
      stage: 'GROUP',
      groupName: 'B',
      roundOrder: 1,
      matchIndex: 2,
      homeUid: 'bot-arif',
      awayUid: 'bot-farhan',
      homeName: 'ArifGoal99',
      awayName: 'FarhanVIP',
      homeClubId: 'man-city',
      awayClubId: 'arsenal',
      homeOvr: 108,
      awayOvr: 107,
      homeScore: 2,
      awayScore: 0,
      winnerUid: 'bot-arif',
      status: 'completed',
      isSandbox: true,
    },
    {
      id: 'dm-4',
      matchCode: 'M-401204',
      tournamentId: t1Id,
      tournamentTitle: 'BD FC PRO Champions Cup (Demo)',
      stage: 'SEMI',
      roundOrder: 2,
      matchIndex: 0,
      homeUid: 'bot-rakib',
      awayUid: 'bot-farhan',
      homeName: 'BD_RakibX',
      awayName: 'FarhanVIP',
      homeClubId: 'dhaka-titans',
      awayClubId: 'arsenal',
      homeOvr: 109,
      awayOvr: 107,
      status: 'scheduled',
      scheduledAt: 'Tonight · 21:30 BDT',
      isSandbox: true,
    },
    {
      id: 'dm-5',
      matchCode: 'M-401205',
      tournamentId: t1Id,
      tournamentTitle: 'BD FC PRO Champions Cup (Demo)',
      stage: 'SEMI',
      roundOrder: 2,
      matchIndex: 1,
      homeUid: 'bot-arif',
      awayUid: 'bot-tasin',
      homeName: 'ArifGoal99',
      awayName: 'TasinFC_Pro',
      homeClubId: 'man-city',
      awayClubId: 'real-madrid',
      homeOvr: 108,
      awayOvr: 108,
      status: 'scheduled',
      scheduledAt: 'Tonight · 22:00 BDT',
      isSandbox: true,
    },
    {
      id: 'dm-6',
      matchCode: 'M-401206',
      tournamentId: t1Id,
      tournamentTitle: 'BD FC PRO Champions Cup (Demo)',
      stage: 'FINAL',
      roundOrder: 3,
      matchIndex: 0,
      homeName: 'Winner Semi 1',
      awayName: 'Winner Semi 2',
      status: 'scheduled',
      scheduledAt: 'Tomorrow · 21:00 BDT',
      isSandbox: true,
    },
  ];

  return {
    tournaments: [
      {
        id: t1Id,
        shortCode: 'BDFP2026',
        title: 'BD FC PRO Champions Cup (Demo)',
        description: 'Official-format Sandbox cup with Group Stage + Knockout Semis & Final. Test joining, bracket inspection, and H2H match reporting.',
        organizerName: 'BD FC PRO Federation',
        creatorUid: 'sandbox-host',
        format: 'group_knockout',
        maxSlots: 8,
        entryType: 'public',
        prizePool: '5,000 BDT',
        rewardSplit: 'top_3',
        status: 'ACTIVE',
        messengerLink: 'https://m.me/bdfcpro',
        whatsappLink: 'https://chat.whatsapp.com/demo',
        registeredCount: 8,
        groupsInitialized: true,
        knockoutInitialized: true,
        isSandbox: true,
        createdAtMs: Date.now() - 86400000,
      },
      {
        id: t2Id,
        shortCode: 'DHAKA88',
        title: 'Dhaka Midnight H2H Knockout',
        description: 'Fast 16-player single-elimination FC Mobile H2H cup. Winner takes all.',
        organizerName: 'Dhaka Titans Esports',
        creatorUid: 'sandbox-host',
        format: 'knockout',
        maxSlots: 16,
        entryType: 'public',
        prizePool: '2,500 BDT',
        rewardSplit: 'winner_only',
        status: 'REGISTRATION',
        registeredCount: 3,
        groupsInitialized: false,
        knockoutInitialized: false,
        isSandbox: true,
        createdAtMs: Date.now() - 3600000,
      },
    ],
    registrations: {
      [t1Id]: demoRegs1,
      [t2Id]: demoRegs1.slice(0, 3).map((r) => ({ ...r, tournamentId: t2Id, groupName: null })),
    },
    matches: {
      [t1Id]: demoMatches1,
      [t2Id]: [],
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

// =========================================================================
// Official Firestore + Sandbox Subscriptions & CRUD
// =========================================================================

export function subscribeCloudTournaments(
  db: Firestore,
  onUpdate: (items: TournamentRecord[]) => void
): () => void {
  const q = query(collection(db, 'tournaments'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          shortCode: String(data.shortCode || d.id.slice(0, 8).toUpperCase()),
          title: String(data.title || 'Untitled Tournament'),
          description: data.description ? String(data.description) : '',
          organizerName: String(data.organizerName || 'Organizer'),
          creatorUid: String(data.creatorUid || ''),
          format: (data.format || 'knockout') as TournamentFormat,
          maxSlots: (data.maxSlots === 8 || data.maxSlots === 16 || data.maxSlots === 32 ? data.maxSlots : 16) as 8 | 16 | 32,
          entryType: (data.entryType || 'public') as TournamentEntryType,
          inviteKey: data.inviteKey ? String(data.inviteKey) : null,
          prizePool: data.prizePool ? String(data.prizePool) : '',
          rewardSplit: (data.rewardSplit || 'winner_only') as RewardSplit,
          status: (data.status || 'REGISTRATION') as TournamentRecord['status'],
          messengerLink: data.messengerLink ? String(data.messengerLink) : null,
          whatsappLink: data.whatsappLink ? String(data.whatsappLink) : null,
          discordLink: data.discordLink ? String(data.discordLink) : null,
          telegramLink: data.telegramLink ? String(data.telegramLink) : null,
          registeredCount: Number(data.registeredCount || 0),
          groupsInitialized: Boolean(data.groupsInitialized),
          knockoutInitialized: Boolean(data.knockoutInitialized),
          championUid: data.championUid ? String(data.championUid) : null,
          championName: data.championName ? String(data.championName) : null,
          isSandbox: false,
          createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
        } satisfies TournamentRecord;
      });
      writeCachedCloudTournaments(list);
      onUpdate(list);
    },
    (err) => {
      console.error('Tournament listener warning:', err);
      onUpdate(readCachedCloudTournaments());
    }
  );
}

export async function createTournamentRecord(
  db: Firestore,
  creatorUid: string,
  input: {
    title: string;
    description?: string;
    organizerName: string;
    format: TournamentFormat;
    maxSlots: 8 | 16 | 32;
    entryType: TournamentEntryType;
    prizePool?: string;
    rewardSplit: RewardSplit;
    messengerLink?: string;
    whatsappLink?: string;
    discordLink?: string;
    telegramLink?: string;
    isSandbox?: boolean;
  }
): Promise<TournamentRecord> {
  const id = sanitizeId(`cup-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, BLUEPRINT_LIMITS.ID_MAX);
  const shortCode = generateShortCode('BDFP');
  const inviteKey = input.entryType === 'invited' ? generateInviteKey() : null;

  const record: TournamentRecord = {
    id,
    shortCode,
    title: truncateString(input.title, 80) || 'BD FC PRO Cup',
    description: truncateString(input.description || '', 400),
    organizerName: truncateString(input.organizerName, 60) || 'Club Host',
    creatorUid,
    format: input.format,
    maxSlots: input.maxSlots,
    entryType: input.entryType,
    inviteKey,
    prizePool: truncateString(input.prizePool || '', 60),
    rewardSplit: input.rewardSplit,
    status: 'REGISTRATION',
    messengerLink: input.messengerLink ? truncateString(input.messengerLink, 240) : null,
    whatsappLink: input.whatsappLink ? truncateString(input.whatsappLink, 240) : null,
    discordLink: input.discordLink ? truncateString(input.discordLink, 240) : null,
    telegramLink: input.telegramLink ? truncateString(input.telegramLink, 240) : null,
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
      description: record.description || '',
      organizerName: record.organizerName,
      creatorUid: record.creatorUid,
      format: record.format,
      maxSlots: record.maxSlots,
      entryType: record.entryType,
      inviteKey: record.inviteKey,
      prizePool: record.prizePool || '',
      rewardSplit: record.rewardSplit,
      status: record.status,
      messengerLink: record.messengerLink,
      whatsappLink: record.whatsappLink,
      discordLink: record.discordLink,
      telegramLink: record.telegramLink,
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

export async function fetchTournamentDetails(
  db: Firestore,
  tournamentId: string,
  isSandbox?: boolean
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
    const [regSnap, matchSnap] = await Promise.all([
      getDocs(query(collection(db, 'tournaments', tournamentId, 'registrations'), limit(64))),
      getDocs(query(collection(db, 'tournaments', tournamentId, 'tMatches'), limit(120))),
    ]);

    const registrations: TournamentRegistrationRecord[] = regSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        tournamentId: String(data.tournamentId || tournamentId),
        uid: String(data.uid || d.id),
        inGameName: String(data.inGameName || 'Player'),
        inGameUID: String(data.inGameUID || '000000'),
        ovr: Number(data.ovr || 100),
        clubId: String(data.clubId || 'dhaka-titans'),
        fbUrl: data.fbUrl ? String(data.fbUrl) : null,
        whatsappNumber: data.whatsappNumber ? String(data.whatsappNumber) : null,
        status: (data.status || 'PENDING') as RegistrationStatus,
        groupName: data.groupName ? String(data.groupName) : null,
        seedNumber: typeof data.seedNumber === 'number' ? data.seedNumber : null,
        createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
      };
    });

    const matches: TournamentMatchRecord[] = matchSnap.docs
      .map((d) => mapMatchDoc(d.id, tournamentId, d.data()))
      .sort((a, b) => a.roundOrder - b.roundOrder || a.matchIndex - b.matchIndex);

    return { registrations, matches };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `tournaments/${tournamentId}`);
  }
}

function mapMatchDoc(
  docId: string,
  tournamentId: string,
  data: Record<string, unknown>
): TournamentMatchRecord {
  return {
    id: String(data.id || docId),
    matchCode: String(data.matchCode || generateMatchCode()),
    tournamentId: String(data.tournamentId || tournamentId),
    stage: (data.stage || 'GROUP') as TournamentStage,
    groupName: data.groupName ? String(data.groupName) : null,
    roundOrder: Number(data.roundOrder || 0),
    matchIndex: Number(data.matchIndex || 0),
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
  const regId = sanitizeId(player.uid, BLUEPRINT_LIMITS.ID_MAX);
  const reg: TournamentRegistrationRecord = {
    id: regId,
    tournamentId: tournament.id,
    uid: player.uid,
    inGameName: truncateString(player.inGameName, 50) || 'Player',
    inGameUID: truncateString(player.inGameUID, 24) || '000000',
    ovr: Math.max(50, Math.min(130, Math.round(player.ovr || 100))),
    clubId: sanitizeId(player.clubId || 'dhaka-titans', BLUEPRINT_LIMITS.SHORT_ID_MAX),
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
    if (!list.some((r) => r.uid === player.uid)) {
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

export async function generateGroupStageFixtures(
  db: Firestore,
  tournament: TournamentRecord,
  approvedRegs: TournamentRegistrationRecord[]
): Promise<{
  updatedRegs: TournamentRegistrationRecord[];
  newMatches: TournamentMatchRecord[];
}> {
  const groupCount = approvedRegs.length >= 12 ? 4 : approvedRegs.length >= 6 ? 2 : 1;
  const groupNames = ['A', 'B', 'C', 'D'].slice(0, groupCount);

  const sorted = [...approvedRegs].sort((a, b) => b.ovr - a.ovr);
  const updatedRegs: TournamentRegistrationRecord[] = sorted.map((r, idx) => ({
    ...r,
    groupName: groupNames[idx % groupCount],
    seedNumber: idx + 1,
  }));

  const newMatches: TournamentMatchRecord[] = [];
  let matchIndex = 0;

  groupNames.forEach((gName) => {
    const members = updatedRegs.filter((r) => r.groupName === gName);
    for (let i = 0; i < members.length; i++) {
      for (let j = i + 1; j < members.length; j++) {
        const home = members[i];
        const away = members[j];
        newMatches.push({
          id: sanitizeId(`gm-${Date.now().toString(36)}-${matchIndex}`, BLUEPRINT_LIMITS.ID_MAX),
          matchCode: generateMatchCode(),
          tournamentId: tournament.id,
          tournamentTitle: tournament.title,
          stage: 'GROUP',
          groupName: gName,
          roundOrder: 1,
          matchIndex,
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
          status: 'scheduled',
          scheduledAt: `Group ${gName} · Round ${matchIndex + 1}`,
          isSandbox: tournament.isSandbox,
        });
        matchIndex++;
      }
    }
  });

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.registrations[tournament.id] = updatedRegs;
    store.matches[tournament.id] = newMatches;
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
    updatedRegs.forEach((r) => {
      batch.update(doc(db, 'tournaments', tournament.id, 'registrations', r.id), {
        groupName: r.groupName || null,
        seedNumber: r.seedNumber || null,
        updatedAt: serverTimestamp(),
      });
    });
    newMatches.forEach((m) => {
      batch.set(doc(db, 'tournaments', tournament.id, 'tMatches', m.id), {
        id: m.id,
        matchCode: m.matchCode,
        tournamentId: m.tournamentId,
        stage: m.stage,
        groupName: m.groupName || null,
        roundOrder: m.roundOrder,
        matchIndex: m.matchIndex,
        homeUid: m.homeUid || null,
        awayUid: m.awayUid || null,
        homeName: m.homeName,
        awayName: m.awayName,
        homeClubId: m.homeClubId || null,
        awayClubId: m.awayClubId || null,
        homeOvr: m.homeOvr || null,
        awayOvr: m.awayOvr || null,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        scheduledAt: m.scheduledAt || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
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
    handleFirestoreError(error, OperationType.WRITE, `tournaments/${tournament.id}`);
  }
}

export async function generateKnockoutBracketMatches(
  db: Firestore,
  tournament: TournamentRecord,
  seededPlayers: TournamentRegistrationRecord[],
  existingMatches: TournamentMatchRecord[]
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

  const generated: TournamentMatchRecord[] = [];
  let roundMatchCount = firstRoundMatchCount;

  stagesOrder.forEach((stage, stageIdx) => {
    for (let i = 0; i < roundMatchCount; i++) {
      const homeReg = stageIdx === 0 ? seededPlayers[i * 2] : undefined;
      const awayReg = stageIdx === 0 ? seededPlayers[i * 2 + 1] : undefined;
      generated.push({
        id: sanitizeId(`ko-${stage.toLowerCase()}-${Date.now().toString(36)}-${i}`, BLUEPRINT_LIMITS.ID_MAX),
        matchCode: generateMatchCode(),
        tournamentId: tournament.id,
        tournamentTitle: tournament.title,
        stage,
        groupName: null,
        roundOrder: stageIdx + 2,
        matchIndex: i,
        homeUid: homeReg?.uid || null,
        awayUid: awayReg?.uid || null,
        homeName: homeReg?.inGameName || (stageIdx === 0 ? 'Open Slot' : `Winner ${stagesOrder[stageIdx - 1]} #${i * 2 + 1}`),
        awayName: awayReg?.inGameName || (stageIdx === 0 ? 'Open Slot' : `Winner ${stagesOrder[stageIdx - 1]} #${i * 2 + 2}`),
        homeClubId: homeReg?.clubId || null,
        awayClubId: awayReg?.clubId || null,
        homeOvr: homeReg?.ovr || null,
        awayOvr: awayReg?.ovr || null,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        scheduledAt: `${stage} · Match #${i + 1}`,
        isSandbox: tournament.isSandbox,
      });
    }
    roundMatchCount = Math.max(1, Math.floor(roundMatchCount / 2));
  });

  // Add 3rd Place Playoff when Semi-Finals exist
  if (stagesOrder.includes('SEMI')) {
    generated.push({
      id: sanitizeId(`ko-3rd-${Date.now().toString(36)}`, BLUEPRINT_LIMITS.ID_MAX),
      matchCode: generateMatchCode(),
      tournamentId: tournament.id,
      tournamentTitle: tournament.title,
      stage: '3RD_PLACE',
      groupName: null,
      roundOrder: stagesOrder.length + 1,
      matchIndex: 1,
      homeName: 'Loser Semi #1',
      awayName: 'Loser Semi #2',
      homeScore: null,
      awayScore: null,
      status: 'scheduled',
      scheduledAt: '3rd Place Decider',
      isSandbox: tournament.isSandbox,
    });
  }

  const nonKnockout = existingMatches.filter((m) => m.stage === 'GROUP');
  const merged = [...nonKnockout, ...generated];

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = merged;
    store.tournaments = store.tournaments.map((t) =>
      t.id === tournament.id
        ? { ...t, status: 'ACTIVE', knockoutInitialized: true }
        : t
    );
    saveSandboxStore(store);
    return merged;
  }

  try {
    const batch = writeBatch(db);
    generated.forEach((m) => {
      batch.set(doc(db, 'tournaments', tournament.id, 'tMatches', m.id), {
        id: m.id,
        matchCode: m.matchCode,
        tournamentId: m.tournamentId,
        stage: m.stage,
        groupName: null,
        roundOrder: m.roundOrder,
        matchIndex: m.matchIndex,
        homeUid: m.homeUid || null,
        awayUid: m.awayUid || null,
        homeName: m.homeName,
        awayName: m.awayName,
        homeClubId: m.homeClubId || null,
        awayClubId: m.awayClubId || null,
        homeOvr: m.homeOvr || null,
        awayOvr: m.awayOvr || null,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        scheduledAt: m.scheduledAt || null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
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

export async function assignKnockoutSlot(
  db: Firestore,
  tournament: TournamentRecord,
  matchId: string,
  side: 'home' | 'away',
  player: TournamentRegistrationRecord
): Promise<void> {
  const patch =
    side === 'home'
      ? {
          homeUid: player.uid,
          homeName: player.inGameName,
          homeClubId: player.clubId,
          homeOvr: player.ovr,
        }
      : {
          awayUid: player.uid,
          awayName: player.inGameName,
          awayClubId: player.clubId,
          awayOvr: player.ovr,
        };

  if (tournament.isSandbox) {
    const store = loadSandboxStore();
    store.matches[tournament.id] = (store.matches[tournament.id] || []).map((m) =>
      m.id === matchId ? { ...m, ...patch } : m
    );
    saveSandboxStore(store);
    return;
  }

  try {
    await updateDoc(doc(db, 'tournaments', tournament.id, 'tMatches', matchId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${tournament.id}/tMatches/${matchId}`);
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
    homeScore,
    awayScore,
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

export function resolveMatchWinnerUid(
  match: TournamentMatchRecord,
  homeScore: number,
  awayScore: number,
  penaltyWinnerUid?: string | null
): string | null {
  if (homeScore > awayScore) return match.homeUid || null;
  if (awayScore > homeScore) return match.awayUid || null;
  if (match.stage !== 'GROUP' && penaltyWinnerUid) return penaltyWinnerUid;
  return null;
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
    match.penaltyWinnerUid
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
  const winnerUid = resolveMatchWinnerUid(match, homeScore, awayScore, penaltyWinnerUid);
  const patch = {
    homeScore,
    awayScore,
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

export function computeGroupStandings(
  registrations: TournamentRegistrationRecord[],
  matches: TournamentMatchRecord[]
): Record<string, GroupStandingRow[]> {
  const groups: Record<string, Record<string, GroupStandingRow>> = {};

  registrations
    .filter((r) => r.status === 'APPROVED' && r.groupName)
    .forEach((r) => {
      const g = r.groupName!;
      if (!groups[g]) groups[g] = {};
      groups[g][r.uid] = {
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
    .filter((m) => m.stage === 'GROUP' && m.status === 'completed' && m.groupName)
    .forEach((m) => {
      const g = m.groupName!;
      const table = groups[g];
      if (!table || !m.homeUid || !m.awayUid) return;
      const home = table[m.homeUid];
      const away = table[m.awayUid];
      if (!home || !away) return;

      const hs = m.homeScore ?? 0;
      const as = m.awayScore ?? 0;

      home.played += 1;
      away.played += 1;
      home.gf += hs;
      home.ga += as;
      away.gf += as;
      away.ga += hs;
      home.gd = home.gf - home.ga;
      away.gd = away.gf - away.ga;

      if (hs > as) {
        home.won += 1;
        home.points += 3;
        away.lost += 1;
      } else if (as > hs) {
        away.won += 1;
        away.points += 3;
        home.lost += 1;
      } else {
        home.drawn += 1;
        away.drawn += 1;
        home.points += 1;
        away.points += 1;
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

export function subscribeUserNotifications(
  uid: string,
  onUpdate: (items: NotificationItemRecord[]) => void
): () => void {
  const q = query(
    collection(primaryDb, 'notifications'),
    where('recipientUid', '==', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            recipientUid: String(data.recipientUid || uid),
            senderUid: String(data.senderUid || ''),
            type: (data.type || 'SYSTEM') as NotificationType,
            title: String(data.title || 'Alert'),
            message: String(data.message || ''),
            tournamentId: data.tournamentId ? String(data.tournamentId) : null,
            matchId: data.matchId ? String(data.matchId) : null,
            read: Boolean(data.read),
            createdAtMs: data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now(),
          } satisfies NotificationItemRecord;
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (err) => {
      console.error('Notifications listener error:', err);
    }
  );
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

export function subscribeGlobalAnnouncements(
  onUpdate: (items: AnnouncementItemRecord[]) => void
): () => void {
  const q = query(collection(primaryDb, 'announcements'), limit(20));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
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
        })
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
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
