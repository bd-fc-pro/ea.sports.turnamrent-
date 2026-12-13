import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { DatabaseShardRecord } from '../types/infrastructure';
import { Club, Player } from '../types/league';
import { sanitizeId, truncateString, clampMoney, roundMoney, BLUEPRINT_LIMITS } from '../utils/validation';
import { CLUB_SHARD_PRESETS, getClubShard, getFirestoreForShard } from './dbCluster';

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

function buildPodClubDoc(club: Club, shard: DatabaseShardRecord, syncedByUid?: string) {
  return {
    id: sanitizeId(club.id),
    name: truncateString(club.name, BLUEPRINT_LIMITS.CLUB_NAME_MAX),
    shortCode: club.shortCode.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4),
    city: truncateString(club.city, BLUEPRINT_LIMITS.CITY_MAX),
    managerName: truncateString(club.managerName, BLUEPRINT_LIMITS.MANAGER_NAME_MAX),
    accentColor: BLUEPRINT_LIMITS.ACCENT_HEX_PATTERN.test(club.accentColor) ? club.accentColor : '#00F0FF',
    budget: Math.max(0, Math.min(10000, roundMoney(club.budget))),
    activePlayerIds: club.activePlayerIds.slice(0, BLUEPRINT_LIMITS.MAX_ACTIVE_PLAYERS).map((id) => sanitizeId(id)),
    benchPlayerId: club.benchPlayerId ? sanitizeId(club.benchPlayerId) : null,
    captainId: club.captainId ? sanitizeId(club.captainId) : null,
    ownerUid: club.ownerUid ?? null,
    captainUid: club.captainUid ?? null,
    captainMode: club.captainMode || 'SQUAD_PLAYER',
    shardId: shard.shardId,
    databaseProjectId: shard.projectId,
    played: club.played,
    won: club.won,
    drawn: club.drawn,
    lost: club.lost,
    gf: club.gf,
    ga: club.ga,
    points: club.points,
    form: club.form.slice(-BLUEPRINT_LIMITS.MAX_FORM_ENTRIES),
    syncedByUid: syncedByUid ? truncateString(syncedByUid, 128) : 'system',
    updatedAt: serverTimestamp(),
  };
}

function buildPodPlayerDoc(player: Player, shard: DatabaseShardRecord) {
  return {
    id: sanitizeId(player.id),
    name: truncateString(player.name, BLUEPRINT_LIMITS.PLAYER_NAME_MAX),
    shortName: truncateString(player.shortName, BLUEPRINT_LIMITS.PLAYER_SHORT_NAME_MAX),
    ovr: Math.max(50, Math.min(130, Math.floor(player.ovr))),
    position: player.position,
    nationality: player.nationality.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4) || 'INT',
    clubId: player.clubId ? sanitizeId(player.clubId) : null,
    baseValue: clampMoney(player.baseValue),
    marketValue: clampMoney(player.marketValue),
    listedForSale: Boolean(player.listedForSale),
    askingPrice: player.askingPrice != null ? clampMoney(player.askingPrice) : null,
    goals: Math.max(0, Math.floor(player.goals)),
    matchesPlayed: Math.max(0, Math.floor(player.matchesPlayed)),
    tier: player.tier,
    linkedUid: player.linkedUid ?? null,
    shardId: shard.shardId,
    databaseProjectId: shard.projectId,
    updatedAt: serverTimestamp(),
  };
}

/**
 * Syncs a specific 4-club pod and its squad players to its dedicated external Firestore project.
 * Errors on external projects (e.g. uninitialized Firestore or strict rules) are caught and
 * surfaced in the returned diagnostic object so the main workspace remains resilient.
 */
export async function syncClubPodToExternalShard(
  shard: DatabaseShardRecord,
  allClubs: Club[],
  allPlayers: Player[],
  syncedByUid?: string
): Promise<ClubPodSyncResult> {
  const started = performance.now();
  const podClubIds = shard.clubIds || [];
  const podClubSet = new Set(podClubIds);
  const podClubs = allClubs.filter((c) => podClubSet.has(c.id) || c.shardId === shard.shardId);
  const podPlayers = allPlayers.filter((p) => p.clubId && podClubSet.has(p.clubId));

  if (shard.status === 'READ_ONLY' || shard.status === 'STANDBY') {
    return {
      shardId: shard.shardId,
      shardName: shard.name,
      projectId: shard.projectId,
      clubIds: podClubs.map((c) => c.id),
      clubsSynced: 0,
      playersSynced: 0,
      ok: false,
      error: `Shard status is ${shard.status}`,
      latencyMs: Math.round(performance.now() - started),
    };
  }

  try {
    const targetDb = getFirestoreForShard(shard);
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const club of podClubs) {
      const clubId = sanitizeId(club.id);
      ops.push((batch) => {
        batch.set(doc(targetDb, 'clubs', clubId), buildPodClubDoc(club, shard, syncedByUid), {
          merge: true,
        });
      });
    }

    for (const player of podPlayers) {
      const playerId = sanitizeId(player.id);
      ops.push((batch) => {
        batch.set(doc(targetDb, 'players', playerId), buildPodPlayerDoc(player, shard), {
          merge: true,
        });
      });
    }

    for (let i = 0; i < ops.length; i += 10) {
      const batch = writeBatch(targetDb);
      ops.slice(i, i + 10).forEach((fn) => fn(batch));
      await batch.commit();
    }

    return {
      shardId: shard.shardId,
      shardName: shard.name,
      projectId: shard.projectId,
      clubIds: podClubs.map((c) => c.id),
      clubsSynced: podClubs.length,
      playersSynced: podPlayers.length,
      ok: true,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.warn(
      `[ClubShardSync] Failed syncing ${shard.projectId} (${shard.shardId}):`,
      JSON.stringify({
        shardId: shard.shardId,
        projectId: shard.projectId,
        clubIds: podClubs.map((c) => c.id),
        error: msg,
      })
    );
    return {
      shardId: shard.shardId,
      shardName: shard.name,
      projectId: shard.projectId,
      clubIds: podClubs.map((c) => c.id),
      clubsSynced: 0,
      playersSynced: 0,
      ok: false,
      error: msg,
      latencyMs: Math.round(performance.now() - started),
    };
  }
}

export async function syncAllClubsAcross4Shards(
  allClubs: Club[],
  allPlayers: Player[],
  shards: DatabaseShardRecord[] = CLUB_SHARD_PRESETS,
  syncedByUid?: string
): Promise<ClubPodSyncResult[]> {
  const podShards = shards.filter((s) => !s.isBuiltInPrimary && (s.clubIds?.length || 0) > 0);
  const targets = podShards.length > 0 ? podShards : CLUB_SHARD_PRESETS;
  return Promise.all(
    targets.map((shard) => syncClubPodToExternalShard(shard, allClubs, allPlayers, syncedByUid))
  );
}

export async function syncSingleClubToAssignedShard(
  club: Club,
  allPlayers: Player[],
  syncedByUid?: string
): Promise<ClubPodSyncResult> {
  const shard = getClubShard(club.id);
  return syncClubPodToExternalShard(shard, [club], allPlayers, syncedByUid);
}

export async function fetchClubPodFromShard(
  shard: DatabaseShardRecord
): Promise<{ clubs: Club[]; players: Player[]; ok: boolean; error?: string }> {
  try {
    const targetDb = getFirestoreForShard(shard);
    const [clubsSnap, playersSnap] = await Promise.all([
      getDocs(query(collection(targetDb, 'clubs'), limit(10))),
      getDocs(query(collection(targetDb, 'players'), limit(40))),
    ]);
    const clubs = clubsSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Club));
    const players = playersSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Player));
    return { clubs, players, ok: true };
  } catch (error) {
    return {
      clubs: [],
      players: [],
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
