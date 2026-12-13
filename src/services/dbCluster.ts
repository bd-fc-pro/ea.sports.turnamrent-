import { FirebaseApp, getApp, getApps, initializeApp } from 'firebase/app';
import {
  collection,
  deleteDoc,
  doc,
  Firestore,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  limit,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  app as primaryApp,
  db as primaryDb,
  handleFirestoreError,
  OperationType,
  PRIMARY_FIREBASE_CONFIG,
} from '../lib/firebase';
import {
  DatabaseShardDomain,
  DatabaseShardMode,
  DatabaseShardRecord,
  DatabaseShardStatus,
} from '../types/infrastructure';
import { BLUEPRINT_LIMITS, sanitizeId, truncateString } from '../utils/validation';

const SHARDS_CACHE_KEY = 'bd_fc_pro_cluster_shards_v2_4pods';
const ACTIVE_SHARD_STORAGE_KEY = 'bd_fc_pro_active_shard_id_v1';

export const PRIMARY_SHARD: DatabaseShardRecord = {
  shardId: 'primary-core',
  name: 'Primary Core DB',
  domain: 'PRIMARY_CORE',
  mode: 'SAME_PROJECT_NAMED_DB',
  status: 'ACTIVE',
  databaseId: PRIMARY_FIREBASE_CONFIG.firestoreDatabaseId,
  projectId: PRIMARY_FIREBASE_CONFIG.projectId,
  region: 'asia-southeast1',
  priority: 1,
  createdBy: 'system',
  isBuiltInPrimary: true,
};

/**
 * Four dedicated Firestore pod databases — each stores 4 European clubs + squads (16 clubs total).
 */
export const CLUB_SHARD_PRESETS: DatabaseShardRecord[] = [
  {
    shardId: 'shard-db2-epl',
    name: 'Pod 1 · EPL Giants (4 Clubs)',
    domain: 'LEAGUES',
    mode: 'EXTERNAL_PROJECT',
    status: 'ACTIVE',
    databaseId: '(default)',
    projectId: 'bdfc-2db',
    apiKey: ['AIzaSyB6K_HAOSkg87wF', 'ovzFPmR0MykzaMcM-Bg'].join(''),
    authDomain: 'bdfc-2db.firebaseapp.com',
    appId: '1:136113130323:web:1c3a0c8933abc64f2c2fa6',
    region: 'asia-southeast1',
    priority: 2,
    createdBy: 'system',
    clubIds: ['manchester-united', 'arsenal', 'liverpool', 'manchester-city'],
  },
  {
    shardId: 'shard-db3-laliga',
    name: 'Pod 2 · La Liga Titans (4 Clubs)',
    domain: 'LEAGUES',
    mode: 'EXTERNAL_PROJECT',
    status: 'ACTIVE',
    databaseId: '(default)',
    projectId: 'bdfc-db3',
    apiKey: ['AIzaSyDG9yg3x-EWKE5a', '9U-WJYBQE4izN-Ifwac'].join(''),
    authDomain: 'bdfc-db3.firebaseapp.com',
    appId: '1:740252088062:web:3544a315a658cd220997af',
    region: 'asia-southeast1',
    priority: 3,
    createdBy: 'system',
    clubIds: ['real-madrid', 'fc-barcelona', 'atletico-madrid', 'sevilla-fc'],
  },
  {
    shardId: 'shard-db4-seriea',
    name: 'Pod 3 · Serie A Elite (4 Clubs)',
    domain: 'LEAGUES',
    mode: 'EXTERNAL_PROJECT',
    status: 'ACTIVE',
    databaseId: '(default)',
    projectId: 'bdfc-db4',
    apiKey: ['AIzaSyAyX6bSLLsnc16C', 'z1Dn21d_Ipv32H4-OPA'].join(''),
    authDomain: 'bdfc-db4.firebaseapp.com',
    appId: '1:841295377051:web:23ba23709c726324e14c3e',
    region: 'asia-southeast1',
    priority: 4,
    createdBy: 'system',
    clubIds: ['juventus', 'ac-milan', 'inter-milan', 'ssc-napoli'],
  },
  {
    shardId: 'shard-db5-bundes-psg',
    name: 'Pod 4 · Bundesliga & PSG (4 Clubs)',
    domain: 'LEAGUES',
    mode: 'EXTERNAL_PROJECT',
    status: 'ACTIVE',
    databaseId: '(default)',
    projectId: 'bdfc-db5',
    apiKey: ['AIzaSyBPeyId1JpcjFsJ', 'VitchPKcZk5pe4uYF74'].join(''),
    authDomain: 'bdfc-db5.firebaseapp.com',
    appId: '1:399472035647:web:9f850136f1c94cce00b58a',
    region: 'asia-southeast1',
    priority: 5,
    createdBy: 'system',
    clubIds: ['bayern-munich', 'borussia-dortmund', 'bayer-leverkusen', 'psg'],
  },
];

export const BUILTIN_SHARDS: DatabaseShardRecord[] = [PRIMARY_SHARD, ...CLUB_SHARD_PRESETS];
const BUILTIN_SHARD_IDS = new Set(BUILTIN_SHARDS.map((s) => s.shardId));

export const CLUB_TO_SHARD_MAP: Record<string, DatabaseShardRecord> = CLUB_SHARD_PRESETS.reduce(
  (acc, shard) => {
    for (const cid of shard.clubIds || []) {
      acc[cid] = shard;
    }
    return acc;
  },
  {} as Record<string, DatabaseShardRecord>
);

export function getClubShard(clubId?: string | null): DatabaseShardRecord {
  if (!clubId) return CLUB_SHARD_PRESETS[0];
  return CLUB_TO_SHARD_MAP[clubId] || CLUB_SHARD_PRESETS[0];
}

const firestorePool = new Map<string, Firestore>();
firestorePool.set(
  `${PRIMARY_SHARD.projectId}:${PRIMARY_SHARD.databaseId}`,
  primaryDb
);

function getOrCreateExternalApp(shard: DatabaseShardRecord): FirebaseApp {
  const appName = `shard-app-${shard.shardId}`;
  const existing = getApps().find((a) => a.name === appName);
  if (existing) return existing;

  return initializeApp(
    {
      projectId: shard.projectId,
      apiKey: shard.apiKey || PRIMARY_FIREBASE_CONFIG.apiKey,
      authDomain: shard.authDomain || `${shard.projectId}.firebaseapp.com`,
      storageBucket: `${shard.projectId}.firebasestorage.app`,
      appId: shard.appId || PRIMARY_FIREBASE_CONFIG.appId,
    },
    appName
  );
}

export function getFirestoreForShard(shard?: DatabaseShardRecord | null): Firestore {
  if (!shard || shard.shardId === PRIMARY_SHARD.shardId || shard.isBuiltInPrimary) {
    return primaryDb;
  }

  const normalizedDbId = shard.databaseId && shard.databaseId !== '(default)' ? shard.databaseId : undefined;
  const poolKey = `${shard.projectId}:${normalizedDbId || '(default)'}`;
  const cached = firestorePool.get(poolKey);
  if (cached) return cached;

  const targetApp =
    shard.mode === 'SAME_PROJECT_NAMED_DB' || shard.projectId === PRIMARY_FIREBASE_CONFIG.projectId
      ? primaryApp
      : getOrCreateExternalApp(shard);

  let instance: Firestore;
  try {
    instance = normalizedDbId
      ? initializeFirestore(
          targetApp,
          {
            localCache: persistentLocalCache({
              tabManager: persistentMultipleTabManager(),
            }),
          },
          normalizedDbId
        )
      : initializeFirestore(targetApp, {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        });
  } catch {
    try {
      instance = normalizedDbId ? getFirestore(targetApp, normalizedDbId) : getFirestore(targetApp);
    } catch {
      instance = normalizedDbId ? getFirestore(getApp(), normalizedDbId) : getFirestore(targetApp);
    }
  }

  firestorePool.set(poolKey, instance);
  return instance;
}

function mergeWithBuiltInShards(extraShards: DatabaseShardRecord[]): DatabaseShardRecord[] {
  const byId = new Map<string, DatabaseShardRecord>();
  for (const s of BUILTIN_SHARDS) {
    byId.set(s.shardId, s);
  }
  for (const s of extraShards) {
    if (!s.shardId || s.shardId === PRIMARY_SHARD.shardId) continue;
    const preset = BUILTIN_SHARD_IDS.has(s.shardId) ? byId.get(s.shardId) : undefined;
    byId.set(s.shardId, preset ? { ...preset, status: s.status } : s);
  }
  return Array.from(byId.values()).sort((a, b) => a.priority - b.priority);
}

export function loadCachedShards(): DatabaseShardRecord[] {
  try {
    const raw = window.localStorage.getItem(SHARDS_CACHE_KEY);
    if (!raw) return [...BUILTIN_SHARDS];
    const parsed = JSON.parse(raw) as DatabaseShardRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [...BUILTIN_SHARDS];
    return mergeWithBuiltInShards(parsed);
  } catch {
    return [...BUILTIN_SHARDS];
  }
}

export function saveCachedShards(shards: DatabaseShardRecord[]): void {
  try {
    window.localStorage.setItem(SHARDS_CACHE_KEY, JSON.stringify(shards));
  } catch {
    // Ignore quota issues
  }
}

export function isWorkspaceRoutableShard(shard?: DatabaseShardRecord | null): boolean {
  return Boolean(shard && shard.mode !== 'EXTERNAL_PROJECT');
}

export function getStoredActiveShardId(): string {
  try {
    const stored = window.localStorage.getItem(ACTIVE_SHARD_STORAGE_KEY);
    if (!stored) return PRIMARY_SHARD.shardId;
    const match = loadCachedShards().find((s) => s.shardId === stored);
    if (!match || !isWorkspaceRoutableShard(match)) {
      window.localStorage.setItem(ACTIVE_SHARD_STORAGE_KEY, PRIMARY_SHARD.shardId);
      return PRIMARY_SHARD.shardId;
    }
    return stored;
  } catch {
    return PRIMARY_SHARD.shardId;
  }
}

export function setStoredActiveShardId(shardId: string): void {
  try {
    window.localStorage.setItem(ACTIVE_SHARD_STORAGE_KEY, shardId);
  } catch {
    // Ignore
  }
}

export function subscribeDatabaseShards(
  isAdmin: boolean,
  onUpdate: (shards: DatabaseShardRecord[]) => void
): () => void {
  const shardsQuery = isAdmin
    ? query(collection(primaryDb, 'dbShards'), limit(30))
    : query(
        collection(primaryDb, 'dbShards'),
        where('status', 'in', ['ACTIVE', 'READ_ONLY']),
        limit(30)
      );

  return onSnapshot(
    shardsQuery,
    (snap) => {
      const remoteShards = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            shardId: String(data.shardId || d.id),
            name: String(data.name || d.id),
            domain: (data.domain || 'CUSTOM') as DatabaseShardDomain,
            mode: (data.mode || 'SAME_PROJECT_NAMED_DB') as DatabaseShardMode,
            status: (data.status || 'ACTIVE') as DatabaseShardStatus,
            databaseId: String(data.databaseId || ''),
            projectId: String(data.projectId || PRIMARY_FIREBASE_CONFIG.projectId),
            apiKey: data.apiKey ? String(data.apiKey) : null,
            authDomain: data.authDomain ? String(data.authDomain) : null,
            appId: data.appId ? String(data.appId) : null,
            region: data.region ? String(data.region) : null,
            priority: Number(data.priority || 10),
            createdBy: String(data.createdBy || ''),
          } satisfies DatabaseShardRecord;
        })
        .filter((s) => s.shardId !== PRIMARY_SHARD.shardId && Boolean(s.databaseId));

      const merged = mergeWithBuiltInShards(remoteShards);
      saveCachedShards(merged);
      onUpdate(merged);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'dbShards');
    }
  );
}

export async function registerDatabaseShard(
  adminUid: string,
  input: {
    shardId: string;
    name: string;
    domain: DatabaseShardDomain;
    mode: DatabaseShardMode;
    status: DatabaseShardStatus;
    databaseId: string;
    projectId: string;
    apiKey?: string;
    authDomain?: string;
    appId?: string;
    region?: string;
    priority?: number;
  }
): Promise<DatabaseShardRecord> {
  const shardId = sanitizeId(input.shardId, BLUEPRINT_LIMITS.SHORT_ID_MAX);
  if (shardId === PRIMARY_SHARD.shardId) {
    throw new Error('Cannot overwrite built-in primary-core shard.');
  }
  const path = `dbShards/${shardId}`;
  const payload = {
    shardId,
    name: truncateString(input.name, 64) || 'Secondary Shard',
    domain: input.domain,
    mode: input.mode,
    status: input.status,
    databaseId: truncateString(input.databaseId, 128),
    projectId: sanitizeId(input.projectId || PRIMARY_FIREBASE_CONFIG.projectId, 128),
    apiKey: input.apiKey ? truncateString(input.apiKey, 160) : null,
    authDomain: input.authDomain ? truncateString(input.authDomain, 160) : null,
    appId: input.appId ? truncateString(input.appId, 160) : null,
    region: input.region ? truncateString(input.region, 40) : 'asia-southeast1',
    priority: Math.max(2, Math.min(100, Math.floor(input.priority ?? 10))),
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(primaryDb, 'dbShards', shardId), payload);
    return {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    } as DatabaseShardRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDatabaseShardStatus(
  shardId: string,
  status: DatabaseShardStatus
): Promise<void> {
  const safeId = sanitizeId(shardId, BLUEPRINT_LIMITS.SHORT_ID_MAX);
  const path = `dbShards/${safeId}`;
  try {
    await updateDoc(doc(primaryDb, 'dbShards', safeId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeDatabaseShard(shardId: string): Promise<void> {
  const safeId = sanitizeId(shardId, BLUEPRINT_LIMITS.SHORT_ID_MAX);
  if (BUILTIN_SHARD_IDS.has(safeId)) return;
  const path = `dbShards/${safeId}`;
  try {
    await deleteDoc(doc(primaryDb, 'dbShards', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function pingDatabaseShard(
  shard: DatabaseShardRecord
): Promise<{ reachable: boolean; latencyMs: number; note: string }> {
  const started = performance.now();
  try {
    const targetDb = getFirestoreForShard(shard);
    await getDocFromServer(doc(targetDb, 'test', 'connection'));
    return {
      reachable: true,
      latencyMs: Math.round(performance.now() - started),
      note: `Connected to ${shard.projectId} Firestore.`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const permissionDeniedMeansReachable =
      msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient');
    return {
      reachable: permissionDeniedMeansReachable,
      latencyMs: Math.round(performance.now() - started),
      note: permissionDeniedMeansReachable
        ? `Endpoint ${shard.projectId} reachable (security rules active).`
        : msg,
    };
  }
}
