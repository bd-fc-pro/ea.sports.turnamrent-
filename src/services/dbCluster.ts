import { doc, Firestore, getDocFromServer } from 'firebase/firestore';
import { db as primaryDb, PRIMARY_FIREBASE_CONFIG } from '../lib/firebase';
import {
  DatabaseShardDomain,
  DatabaseShardMode,
  DatabaseShardRecord,
  DatabaseShardStatus,
} from '../types/infrastructure';

export const PRIMARY_SHARD: DatabaseShardRecord = {
  shardId: 'primary-core',
  name: 'Primary Core DB (bd-fc-pro-1)',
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
 * Single-database mode: all collections, clubs, players, matches, and tournaments
 * run exclusively on the primary `bd-fc-pro-1` Firestore database.
 */
export const CLUB_SHARD_PRESETS: DatabaseShardRecord[] = [];
export const BUILTIN_SHARDS: DatabaseShardRecord[] = [PRIMARY_SHARD];
export const CLUB_TO_SHARD_MAP: Record<string, DatabaseShardRecord> = {};

export function getClubShard(_clubId?: string | null): DatabaseShardRecord {
  return PRIMARY_SHARD;
}

export function getFirestoreForShard(_shard?: DatabaseShardRecord | null): Firestore {
  return primaryDb;
}

export function loadCachedShards(): DatabaseShardRecord[] {
  return [PRIMARY_SHARD];
}

export function saveCachedShards(_shards: DatabaseShardRecord[]): void {
  // Single-DB mode uses PRIMARY_SHARD exclusively
}

export function isWorkspaceRoutableShard(shard?: DatabaseShardRecord | null): boolean {
  return Boolean(shard && shard.shardId === PRIMARY_SHARD.shardId);
}

export function getStoredActiveShardId(): string {
  return PRIMARY_SHARD.shardId;
}

export function setStoredActiveShardId(_shardId: string): void {
  // Single-DB mode always stays on PRIMARY_SHARD
}

export function subscribeDatabaseShards(
  _isAdmin: boolean,
  onUpdate: (shards: DatabaseShardRecord[]) => void
): () => void {
  onUpdate([PRIMARY_SHARD]);
  return () => {};
}

export async function registerDatabaseShard(
  _adminUid: string,
  _input: {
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
  throw new Error('Multi-database sharding is currently disabled. All data uses bd-fc-pro-1.');
}

export async function updateDatabaseShardStatus(
  _shardId: string,
  _status: DatabaseShardStatus
): Promise<void> {
  // Single-DB mode: primary database remains ACTIVE
}

export async function removeDatabaseShard(_shardId: string): Promise<void> {
  // Single-DB mode: primary database cannot be removed
}

export async function pingDatabaseShard(
  shard: DatabaseShardRecord = PRIMARY_SHARD
): Promise<{ reachable: boolean; latencyMs: number; note: string }> {
  const started = performance.now();
  try {
    await getDocFromServer(doc(primaryDb, 'test', 'connection'));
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
