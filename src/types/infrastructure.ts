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
    'Master Admin: full website control (assign roles by Gmail, appoint Club Managers, create & manage tournaments, add Tournament Admins & Group Referees, update player profiles). Cannot act as a Club Manager.',
  LEAGUE_ADMIN:
    'Admin: create and manage tournaments, approve registrations, schedule Club Ties, and resolve match disputes. Can update own profile.',
  CLUB_MANAGER:
    'Manager: assigned by Master Admin to manage a specific club, handle squad lineups & transfers, and appoint Club Captain. Can update own profile.',
  REFEREE:
    'Referee: upload & verify match results, review proofs, resolve disputes, and lock official scores. Can update own profile.',
  CAPTAIN:
    'Captain: select Active lineup + Bench for club ties, map 1v1 opponent pairings, and deploy fixtures. Can update own profile.',
  PLAYER:
    'Player (Default): compete in club squads and H2H matches. Profile & player card updates are managed exclusively by Master Admin.',
  MODERATOR: 'Oversee transfer window operations and review match & market activity. Can update own profile.',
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
