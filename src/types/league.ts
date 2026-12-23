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

export type SigningMode = 'OPEN' | 'FIXED' | 'AUCTION';

export type TransferOfferType = 'CASH' | 'SWAP' | 'LOAN';

export interface Player {
  id: string;
  name: string;
  shortName: string;
  ovr: number;
  position: Position;
  nationality: string;
  clubId: string | null;
  baseValue: number; // In BDT Taka (e.g. 500 = ৳500)
  marketValue: number; // In BDT Taka
  listedForSale: boolean;
  askingPrice?: number; // In BDT Taka
  signingMode?: SigningMode;
  fixedPrice?: number | null;
  goals: number;
  matchesPlayed: number;
  wins?: number;
  draws?: number;
  losses?: number;
  form?: FormResult[]; // Most recent up to 5 match results
  recentPriceDelta?: number; // Last market valuation delta (+/- BDT)
  loanFromClubId?: string | null; // Origin club if currently on 1-season loan
  loanReturnMatchday?: number | null; // Auto-return matchday for active loan
  tier: CardTier;
  linkedUid?: string | null;
  starRating?: number | null;
  winRate?: number | null;
  photoUrl?: string | null;
}

export type AuctionStatus = 'ACTIVE' | 'SOLD' | 'CANCELLED';

export interface AuctionBidEntry {
  clubId: string;
  clubName: string;
  clubShort: string;
  bidderUid: string;
  amount: number;
  atMs: number;
  wasAntiSnipe?: boolean;
}

export interface PlayerAuctionRecord {
  id: string;
  playerId: string;
  playerName: string;
  playerOvr: number;
  playerPosition: Position;
  playerTier: CardTier;
  playerPhotoUrl?: string | null;
  startingPrice: number;
  currentBid: number;
  minIncrement: number;
  buyNowPrice?: number | null;
  highestBidderClubId?: string | null;
  highestBidderClubName?: string | null;
  highestBidderClubShort?: string | null;
  highestBidderUid?: string | null;
  bidCount: number;
  bidHistory?: AuctionBidEntry[];
  antiSnipeCount?: number;
  status: AuctionStatus;
  postedByUid: string;
  postedByName: string;
  endsAtLabel?: string | null;
  endsAtMs?: number | null;
  isSandbox?: boolean;
  createdAtMs: number;
}

export interface ClubTrophyRecord {
  id: string;
  title: string;
  seasonLabel: string;
  competitionType?: string;
  rank: 1 | 2 | 3;
  awardedAtMs: number;
}

export interface Club {
  id: string;
  name: string;
  shortCode: string;
  city: string;
  managerName: string;
  accentColor: string;
  budget: number; // In BDT Taka (starting ৳5,000 per club)
  activePlayerIds: string[]; // Max 5 active matchday players
  benchPlayerIds?: string[]; // Max 2 bench/reserve players (total 7-player squad)
  benchPlayerId: string | null; // Mirror of benchPlayerIds[0] for legacy 5v5 compatibility
  captainId: string | null; // Any 1 of the club's 7 squad players selected by the Club Manager
  fixedPricePlayerId?: string | null; // Limit: max 1 fixed-price signing per club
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
  trophies?: ClubTrophyRecord[];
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
  offerAmount: number; // In BDT Taka
  offerType?: TransferOfferType; // Default 'CASH'; supports 'SWAP' (Player + Cash) & 'LOAN'
  swapPlayerId?: string | null; // Offered player in SWAP deal
  loanDurationMatchdays?: number | null; // Loan duration in matchdays (e.g. 5)
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  createdAt: string;
}

export type ClubTransactionType =
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'AUCTION_WIN'
  | 'AUCTION_SALE'
  | 'FREE_AGENT_SIGN'
  | 'QUICK_RELEASE'
  | 'LOAN_FEE'
  | 'MATCH_PRIZE'
  | 'TOURNAMENT_PRIZE';

export interface ClubTransactionRecord {
  id: string;
  clubId: string;
  type: ClubTransactionType;
  amount: number; // Positive = credit (+৳), Negative = debit (-৳)
  description: string;
  counterparty?: string | null;
  balanceAfter: number;
  createdAtMs: number;
}

export interface SeasonArchiveRecord {
  id: string;
  seasonName: string;
  archivedAtMs: number;
  championClubId: string;
  championClubName: string;
  championShortCode: string;
  championPoints: number;
  runnerUpClubName: string;
  thirdPlaceClubName: string;
  goldenBootPlayerName: string;
  goldenBootGoals: number;
  mvpPlayerName: string;
  mvpMarketValue: number;
  totalGoals: number;
  matchesPlayed: number;
  topStandings: Array<{
    clubId: string;
    clubName: string;
    shortCode: string;
    played: number;
    won: number;
    drawn: number;
    lost: number;
    gd: number;
    points: number;
  }>;
}

export type AdminAuditAction =
  | 'TRANSFER_WINDOW'
  | 'MATCH_RECORDED'
  | 'PLAYER_ADDED'
  | 'AUCTION_POSTED'
  | 'AUCTION_CLOSED'
  | 'TOURNAMENT_PRIZES'
  | 'SEASON_ARCHIVED'
  | 'STATS_SYNCED'
  | 'LEAGUE_RESET'
  | 'LOANS_RETURNED'
  | 'UNDO_APPLIED';

export interface AdminAuditLogRecord {
  id: string;
  action: AdminAuditAction;
  actorUid: string;
  actorName: string;
  summary: string;
  createdAtMs: number;
  canUndo?: boolean;
  undone?: boolean;
  snapshotJson?: string | null;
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
  ledger?: ClubTransactionRecord[];
  archives?: SeasonArchiveRecord[];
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
