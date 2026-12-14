import { DatabaseShardRecord } from '../types/infrastructure';
import { Club, Player } from '../types/league';
import { PRIMARY_SHARD } from './dbCluster';

export interface ClubPodSyncResult {
  shardId: string;
  shardName: string;
  projectId: string;
  clubIds: string[];
  clubsSynced: number;
  playersSynced: number;
  ok: boolean;
  error?: string;
  latencyMs: number;
}

/**
 * Single-database mode: all 16 clubs and squads are stored directly in `bd-fc-pro-1`
 * via the main Firestore workspace sync (`firestoreSync.ts`), so external pod syncs are disabled.
 */
export async function syncAllClubsAcross4Shards(
  _allClubs: Club[],
  _allPlayers: Player[],
  _shards?: DatabaseShardRecord[],
  _syncedByUid?: string
): Promise<ClubPodSyncResult[]> {
  return [];
}

export async function syncSingleClubToAssignedShard(
  club: Club,
  _allPlayers: Player[],
  _syncedByUid?: string
): Promise<ClubPodSyncResult> {
  return {
    shardId: PRIMARY_SHARD.shardId,
    shardName: PRIMARY_SHARD.name,
    projectId: PRIMARY_SHARD.projectId,
    clubIds: [club.id],
    clubsSynced: 1,
    playersSynced: 0,
    ok: true,
    latencyMs: 0,
  };
}
