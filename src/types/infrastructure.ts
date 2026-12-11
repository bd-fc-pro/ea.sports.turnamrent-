import { LeagueState } from './league';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'LEAGUE_ADMIN'
  | 'MODERATOR'
  | 'CLUB_MANAGER'
  | 'SPECTATOR';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Super Admin',
  LEAGUE_ADMIN: 'League Admin',
  MODERATOR: 'Moderator',
  CLUB_MANAGER: 'Club Manager',
  SPECTATOR: 'Spectator',
};

export const USER_ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Full platform access: RBAC roles, multi-database shards, match engine, and transfer window.',
  LEAGUE_ADMIN: 'Run Match Engine simulations, open/close Transfer Window, and manage standings.',
  MODERATOR: 'Oversee transfer window operations and review match & market activity.',
  CLUB_MANAGER: 'Manage Active 5 lineup, Captain [C], Bench swaps, transfer bids, and player listings.',
  SPECTATOR: 'Read-only access to Arena standings, fixtures, live market prices, and transfer news.',
};

export type CompetitiveAccountType = 'player' | 'publisher' | 'admin';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email?: string | null;
  role: UserRole;
  assignedClubId?: string | null;
  selectedClubId: string;
  accountType?: CompetitiveAccountType;
  inGameName?: string;
  inGameUID?: string;
  ovr?: number;
  clubId?: string;
  fbUrl?: string;
  whatsappNumber?: string;
  leagueName?: string;
  leagueMessengerGroupLink?: string;
  profileCompleted?: boolean;
}

export interface RoleAssignmentRecord {
  emailHash: string;
  role: UserRole;
  assignedClubId?: string | null;
  label?: string | null;
  assignedBy: string;
}

export type DatabaseShardDomain =
  | 'PRIMARY_CORE'
  | 'LEAGUES'
  | 'TRANSFERS'
  | 'MATCHES'
  | 'ARCHIVE'
  | 'CUSTOM';

export type DatabaseShardMode = 'SAME_PROJECT_NAMED_DB' | 'EXTERNAL_PROJECT';

export type DatabaseShardStatus = 'ACTIVE' | 'READ_ONLY' | 'STANDBY';

export interface DatabaseShardRecord {
  shardId: string;
  name: string;
  domain: DatabaseShardDomain;
  mode: DatabaseShardMode;
  status: DatabaseShardStatus;
  databaseId: string;
  projectId: string;
  apiKey?: string | null;
  authDomain?: string | null;
  appId?: string | null;
  region?: string | null;
  priority: number;
  createdBy: string;
  isBuiltInPrimary?: boolean;
}

export interface LeagueRevisions {
  clubs: number;
  players: number;
  matches: number;
  offers: number;
  news: number;
}

export const EMPTY_REVISIONS: LeagueRevisions = {
  clubs: 0,
  players: 0,
  matches: 0,
  offers: 0,
  news: 0,
};

export type LeagueSubcollectionKey = keyof LeagueRevisions;

export interface CachedLeagueSnapshot {
  cacheKey: string;
  shardId: string;
  revisions: LeagueRevisions;
  updatedAt: number;
  state: LeagueState;
}

export interface SyncLoaderMetrics {
  cacheSource: 'INDEXED_DB' | 'LOCAL_STORAGE' | 'CLOUD_PUSH' | 'SEED';
  activeShardId: string;
  connectedShards: number;
  lastPushAt: number | null;
  avoidedReadsCount: number;
  revisions: LeagueRevisions;
  listenerActive: boolean;
}
