export type Position = 'ATT' | 'MID' | 'DEF' | 'GK';

export type CardTier = 'ICON' | 'TOTY' | 'PRO';

export type FormResult = 'W' | 'D' | 'L';

export type NavTab =
  | 'arena'
  | 'tournaments'
  | 'my-matches'
  | 'standings'
  | 'market'
  | 'my-club'
  | 'admin'
  | 'profile';

export interface Player {
  id: string;
  name: string;
  shortName: string;
  ovr: number;
  position: Position;
  nationality: string;
  clubId: string | null;
  baseValue: number; // In $ millions (e.g. 34.0 = $34.0M)
  marketValue: number; // In $ millions
  listedForSale: boolean;
  askingPrice?: number; // In $ millions
  goals: number;
  matchesPlayed: number;
  tier: CardTier;
  linkedUid?: string | null;
}

export interface Club {
  id: string;
  name: string;
  shortCode: string;
  city: string;
  managerName: string;
  accentColor: string;
  budget: number; // In $ millions
  activePlayerIds: string[]; // Max 5 active matchday players
  benchPlayerId: string | null; // Max 1 bench player
  captainId: string | null; // Must be one of activePlayerIds
  ownerUid?: string | null;
  captainUid?: string | null;
  captainMode?: 'MANAGER' | 'SQUAD_PLAYER';
  shardId?: string;
  databaseProjectId?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
  form: FormResult[]; // Most recent up to 5 results (oldest -> newest)
}

export interface GoalEvent {
  playerId: string;
  playerName: string;
  clubId: string;
  wasCaptain: boolean;
  valueIncrease: number;
}

export interface Match {
  id: string;
  matchday: number;
  homeClubId: string;
  awayClubId: string;
  homeScore: number | null;
  awayScore: number | null;
  status: 'UPCOMING' | 'COMPLETED';
  goalscorers: GoalEvent[];
  playedAt?: string;
  homePrize?: number;
  awayPrize?: number;
}

export interface TransferOffer {
  id: string;
  playerId: string;
  fromClubId: string;
  toClubId: string;
  offerAmount: number; // In $ millions
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
}

export interface NewsItem {
  id: string;
  type: 'TRANSFER' | 'MATCH' | 'MARKET' | 'WINDOW';
  headline: string;
  detail: string;
  timestamp: string;
  highlightValue?: string;
}

export interface LeagueState {
  seasonName: string;
  currentMatchday: number;
  transferWindowOpen: boolean;
  userClubId: string;
  clubs: Club[];
  players: Player[];
  matches: Match[];
  offers: TransferOffer[];
  news: NewsItem[];
}

export interface MatchImpactSummary {
  matchId: string;
  homeClubName: string;
  awayClubName: string;
  homeScore: number;
  awayScore: number;
  homePrize: number;
  awayPrize: number;
  valueChanges: Array<{
    playerName: string;
    clubShortCode: string;
    delta: number;
    newValue: number;
    reason: string;
    isCaptain: boolean;
  }>;
}
