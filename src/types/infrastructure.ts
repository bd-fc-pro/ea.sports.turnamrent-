import { LeagueState } from './league';

export type UserRole =
  | 'SUPER_ADMIN'
  | 'LEAGUE_ADMIN'
  | 'CLUB_MANAGER'
  | 'REFEREE'
  | 'CAPTAIN'
  | 'PLAYER'
  | 'MODERATOR'
  | 'SPECTATOR';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  SUPER_ADMIN: 'Master Admin',
  LEAGUE_ADMIN: 'Admin',
  CLUB_MANAGER: 'Manager',
  REFEREE: 'Referee',
  CAPTAIN: 'Captain',
  PLAYER: 'Player',
  MODERATOR: 'Moderator',
  SPECTATOR: 'Spectator',
};

export const USER_ROLE_DESCRIPTIONS: Record<UserRole, string> = {
  SUPER_ADMIN:
    'Master Admin: exclusive website Control Panel access (assign user roles, Database & Cache, Global Alerts, Match Engine & Player Pool).',
  LEAGUE_ADMIN:
    'Admin: create and manage tournaments, approve registrations, schedule 5v5 Club Ties, and resolve match disputes.',
  CLUB_MANAGER:
    'Manager: acquire and manage a club, handle squad lineups & transfers, and appoint Club Captain.',
  REFEREE:
    'Referee: verify H2H screenshot proofs, resolve reported or disputed matches, and lock official scores.',
  CAPTAIN:
    'Captain: select Active 5 + Bench for club ties, map 1v1 opponent pairings, and deploy matchday fixtures.',
  PLAYER:
    'Player (Default): sign into a club squad, compete in 1v1 H2H matches, and report or confirm match scores.',
  MODERATOR: 'Oversee transfer window operations and review match & market activity.',
  SPECTATOR: 'Read-only access to Arena standings, fixtures, live market prices, and transfer news.',
};

export const PRIMARY_ROLE_HIERARCHY: UserRole[] = [
  'PLAYER',
  'CLUB_MANAGER',
  'REFEREE',
  'LEAGUE_ADMIN',
  'CAPTAIN',
  'SUPER_ADMIN',
];

export const BDFC_IN_GAME_LEAGUES = [
  'BDFC WARBORN',
  'BDFC VANGUARD',
  'BDFC FALCON',
  'BDFC SUPREME',
] as const;

export type BdfcInGameLeague = (typeof BDFC_IN_GAME_LEAGUES)[number];

export type CompetitiveAccountType = 'player' | 'publisher' | 'admin';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  email?: string | null;
  role: UserRole;
  assignedClubId?: string | null;
  selectedClubId: string;
  accountType?: CompetitiveAccountType;
  bdfcLeague?: BdfcInGameLeague | null;
  inGameName?: string;
  inGameUID?: string;
  ovr?: number;
  starRating?: number | null;
  winRate?: number | null;
  playerPrice?: number | null;
  photoUrl?: string | null;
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
  clubIds?: string[];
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
