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

const SHARDS_CACHE_KEY = 'bd_fc_pro_cluster_shards_v1';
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
      appId: shard.appId || PRIMARY_FIREBASE_CONFIG.appId,
    },
    appName
  );
}

export function getFirestoreForShard(shard?: DatabaseShardRecord | null): Firestore {
  if (!shard || shard.shardId === PRIMARY_SHARD.shardId || shard.isBuiltInPrimary) {
    return primaryDb;
  }

  const poolKey = `${shard.projectId}:${shard.databaseId}`;
  const cached = firestorePool.get(poolKey);
  if (cached) return cached;

  const targetApp =
    shard.mode === 'SAME_PROJECT_NAMED_DB' || shard.projectId === PRIMARY_FIREBASE_CONFIG.projectId
      ? primaryApp
      : getOrCreateExternalApp(shard);

  let instance: Firestore;
  try {
    instance = initializeFirestore(
      targetApp,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      shard.databaseId
    );
  } catch {
    try {
      instance = getFirestore(targetApp, shard.databaseId);
    } catch {
      instance = getFirestore(getApp(), shard.databaseId);
    }
  }

  firestorePool.set(poolKey, instance);
  return instance;
}

export function loadCachedShards(): DatabaseShardRecord[] {
  try {
    const raw = window.localStorage.getItem(SHARDS_CACHE_KEY);
    if (!raw) return [PRIMARY_SHARD];
    const parsed = JSON.parse(raw) as DatabaseShardRecord[];
    if (!Array.isArray(parsed) || parsed.length === 0) return [PRIMARY_SHARD];
    const merged = [
      PRIMARY_SHARD,
      ...parsed.filter((s) => s.shardId !== PRIMARY_SHARD.shardId),
    ];
    return merged.sort((a, b) => a.priority - b.priority);
  } catch {
    return [PRIMARY_SHARD];
  }
}

export function saveCachedShards(shards: DatabaseShardRecord[]): void {
  try {
    window.localStorage.setItem(SHARDS_CACHE_KEY, JSON.stringify(shards));
  } catch {
    // Ignore quota issues
  }
}

export function getStoredActiveShardId(): string {
  try {
    return window.localStorage.getItem(ACTIVE_SHARD_STORAGE_KEY) || PRIMARY_SHARD.shardId;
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

      const merged = [PRIMARY_SHARD, ...remoteShards].sort((a, b) => a.priority - b.priority);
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
  if (safeId === PRIMARY_SHARD.shardId) return;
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
      note: 'Connected to Firestore server.',
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const permissionDeniedMeansReachable =
      msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient');
    return {
      reachable: permissionDeniedMeansReachable,
      latencyMs: Math.round(performance.now() - started),
      note: permissionDeniedMeansReachable
        ? 'Firestore endpoint reachable (security rules active).'
        : msg,
    };
  }
}
