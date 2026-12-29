export type TournamentFormat = 'group_knockout' | 'knockout';
export type TournamentEntryType = 'public' | 'invited';
export type RewardSplit = 'winner_only' | 'top_3';
export type TournamentStatus = 'REGISTRATION' | 'ACTIVE' | 'COMPLETED';

export type TeamFormatSize = 4 | 5 | 6 | 7;

export type CompetitionCategory =
  | 'PREMIER_LEAGUE'
  | 'LA_LIGA'
  | 'LIGUE_1'
  | 'UCL'
  | 'ASIA_CUP'
  | 'WORLD_CUP'
  | 'BDFC_LEAGUE';

export const COMPETITION_PRESETS: Array<{
  id: CompetitionCategory;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'PREMIER_LEAGUE',
    label: 'Premier League',
    shortLabel: 'EPL',
    description: '16-club round-robin league table format',
  },
  {
    id: 'LA_LIGA',
    label: 'La Liga',
    shortLabel: 'LALIGA',
    description: 'Spanish top-flight style club vs club league',
  },
  {
    id: 'LIGUE_1',
    label: 'Ligue 1',
    shortLabel: 'LIGUE 1',
    description: 'French top-flight club league structure',
  },
  {
    id: 'UCL',
    label: 'UEFA Champions League',
    shortLabel: 'UCL',
    description: 'Group stage + two-leg or knockout club cup',
  },
  {
    id: 'ASIA_CUP',
    label: 'Asia Cup',
    shortLabel: 'ASIA CUP',
    description: 'Continental group + elimination championship',
  },
  {
    id: 'WORLD_CUP',
    label: 'World Cup',
    shortLabel: 'WORLD CUP',
    description: 'Global premier club & national style cup',
  },
  {
    id: 'BDFC_LEAGUE',
    label: 'BDFC Super League',
    shortLabel: 'BDFC',
    description: 'Official BDFC community seasonal competition',
  },
];

export function getCompetitionLabel(category?: CompetitionCategory | null): string {
  return (
    COMPETITION_PRESETS.find((c) => c.id === category)?.label || 'BDFC Super League'
  );
}

export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type TournamentStage =
  | 'GROUP'
  | 'R32'
  | 'R16'
  | 'QTR'
  | 'SEMI'
  | 'FINAL'
  | '3RD_PLACE';

export type TournamentMatchStatus =
  | 'scheduled'
  | 'reported'
  | 'disputed'
  | 'completed';

export type ResultUploadAuthority = 'PLAYER' | 'PUBLISHER_ONLY';

export interface TournamentPlayerLeg {
  id: string;
  pairNumber: number; // 1..teamSize
  legNumber: 1 | 2; // 1 = Home Leg, 2 = Away Leg
  homePlayerId: string;
  homePlayerName: string;
  homePlayerUid?: string | null;
  awayPlayerId: string;
  awayPlayerName: string;
  awayPlayerUid?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  status: TournamentMatchStatus;
  reportedByUid?: string | null;
  disputedByUid?: string | null;
  disputeReason?: string | null;
  proofSummary?: string | null;
  winnerSide?: 'home' | 'away' | 'draw' | null;
}

export interface PlayerTournamentStanding {
  playerId: string;
  playerName: string;
  clubId: string;
  clubName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export const DEFAULT_TOURNAMENT_RULES: string[] = [
  'Only registered clubs enrolled by a Club Manager or Admin may compete. 16 clubs are divided into 4 balanced groups (Group A, B, C, D) of 4 clubs each.',
  'Each Club-vs-Club tie uses the configured squad size (e.g., 6v6). Every paired player plays 2 legs (Leg 1 Home & Leg 2 Away) against their opponent, totaling 12 matches in a 6v6 tie.',
  'Group table points are earned from every individual player match: 3 points for each player win, 1 point for a draw, and 0 for a loss. Goals are added by net margin only (e.g. a 3–2 win adds +1 net goal after opponent goals are deducted), ranked by Points, Net GD, and Net GF.',
  'Individual player points (3 pts per leg win, 1 pt per leg draw) are tracked inside each Club roster profile throughout the tournament.',
  'Top 2 clubs from each group qualify for the Knockout Stage (Quarter-Finals, Semi-Finals, 3rd Place Bronze Match, and Grand Final).',
  'All results must include valid match score verification. Disputes are reviewed and finalized by Official Referees or Tournament Admins.',
];

export type TournamentRefereeSlot = 'A' | 'B' | 'C' | 'D' | 'KNOCKOUT';

export const TOURNAMENT_REFEREE_SLOTS: Array<{
  slot: TournamentRefereeSlot;
  label: string;
}> = [
  { slot: 'A', label: 'Group A Referee' },
  { slot: 'B', label: 'Group B Referee' },
  { slot: 'C', label: 'Group C Referee' },
  { slot: 'D', label: 'Group D Referee' },
  { slot: 'KNOCKOUT', label: 'Knockout Referee' },
];

export interface TournamentStaffMember {
  uid: string;
  displayName: string;
  email?: string | null;
}

export interface TournamentRecord {
  id: string;
  shortCode: string;
  title: string;
  seasonLabel?: string | null;
  description?: string;
  organizerName: string;
  creatorUid: string;
  tournamentAdminUids?: string[];
  tournamentAdmins?: TournamentStaffMember[];
  groupReferees?: Partial<Record<TournamentRefereeSlot, TournamentStaffMember>>;
  refereeUids?: string[];
  format: TournamentFormat;
  competitionType?: CompetitionCategory;
  teamSize?: TeamFormatSize;
  legsPerPairing?: 1 | 2;
  maxSlots: 8 | 16 | 32;
  entryType: TournamentEntryType;
  inviteKey?: string | null;
  prizePool?: string;
  rewardSplit: RewardSplit;
  status: TournamentStatus;
  resultUploadAuthority?: ResultUploadAuthority;
  rules?: string[];
  messengerLink?: string | null;
  whatsappLink?: string | null;
  discordLink?: string | null;
  telegramLink?: string | null;
  otherSocialLink?: string | null;
  supportNotice?: string | null;
  registeredCount: number;
  groupsInitialized: boolean;
  knockoutInitialized: boolean;
  championUid?: string | null;
  championName?: string | null;
  prizesDistributed?: boolean;
  prizeAmountNumeric?: number | null;
  isSandbox?: boolean;
  createdAtMs?: number;
}

export interface TournamentRegistrationRecord {
  id: string;
  tournamentId: string;
  uid: string;
  inGameName: string;
  inGameUID: string;
  ovr: number;
  clubId: string;
  fbUrl?: string | null;
  whatsappNumber?: string | null;
  status: RegistrationStatus;
  groupName?: string | null;
  seedNumber?: number | null;
  createdAtMs?: number;
}

export interface TournamentMatchRecord {
  id: string;
  matchCode: string;
  tournamentId: string;
  tournamentTitle?: string;
  stage: TournamentStage;
  groupName?: string | null;
  roundOrder: number;
  matchIndex: number;
  teamSize?: TeamFormatSize;
  legsPerPairing?: 1 | 2;
  homeUid?: string | null;
  awayUid?: string | null;
  homeName: string;
  awayName: string;
  homeClubId?: string | null;
  awayClubId?: string | null;
  homeOvr?: number | null;
  awayOvr?: number | null;
  homeScore?: number | null;
  awayScore?: number | null;
  homeLegWins?: number | null;
  awayLegWins?: number | null;
  playerLegs?: TournamentPlayerLeg[];
  participantUids?: string[];
  penaltyWinnerUid?: string | null;
  winnerUid?: string | null;
  status: TournamentMatchStatus;
  reportedByUid?: string | null;
  disputedByUid?: string | null;
  disputeReason?: string | null;
  proofSummary?: string | null;
  scheduledAt?: string | null;
  isSandbox?: boolean;
}

export interface GroupStandingRow {
  uid: string;
  inGameName: string;
  clubId: string;
  ovr: number;
  groupName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
}

export type NotificationType =
  | 'MATCH_ASSIGNED'
  | 'SCORE_REPORTED'
  | 'DISPUTE'
  | 'TOURNAMENT_JOIN'
  | 'RESULT_CONFIRMED'
  | 'AUCTION_OUTBID'
  | 'TRANSFER_OFFER'
  | 'PRIZE_AWARDED'
  | 'SYSTEM';

export interface TournamentAwardsSummary {
  goldenBoot: PlayerTournamentStanding | null;
  mvp: PlayerTournamentStanding | null;
  bestWinRate: (PlayerTournamentStanding & { winRate: number }) | null;
  bestCaptain: (PlayerTournamentStanding & { isCaptain: boolean }) | null;
  teamOfTournament: PlayerTournamentStanding[];
  totalGoals: number;
  totalCompletedLegs: number;
}

export interface NotificationItemRecord {
  id: string;
  recipientUid: string;
  senderUid: string;
  type: NotificationType;
  title: string;
  message: string;
  tournamentId?: string | null;
  matchId?: string | null;
  read: boolean;
  createdAtMs: number;
}

export type AnnouncementTone = 'info' | 'warning' | 'live' | 'trophy';

export interface AnnouncementItemRecord {
  id: string;
  title: string;
  body: string;
  tone: AnnouncementTone;
  authorUid: string;
  authorName: string;
  active: boolean;
  createdAtMs: number;
}

export type ClubTieStatus = 'LINEUP_OPEN' | 'DEPLOYED' | 'COMPLETED';
export type ClubTieBoardStatus = 'scheduled' | 'reported' | 'disputed' | 'completed';

export interface ClubTieBoardRecord {
  id: string;
  tieId: string;
  boardNumber: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  homePlayerId: string;
  homePlayerName: string;
  homePlayerUid?: string | null;
  awayPlayerId: string;
  awayPlayerName: string;
  awayPlayerUid?: string | null;
  homeScore?: number | null;
  awayScore?: number | null;
  status: ClubTieBoardStatus;
  reportedByUid?: string | null;
  disputedByUid?: string | null;
  disputeReason?: string | null;
  proofSummary?: string | null;
  resolvedByUid?: string | null;
  winnerSide?: 'home' | 'away' | 'draw' | null;
  isSandbox?: boolean;
}

export interface ClubTieRecord {
  id: string;
  tieCode: string;
  title: string;
  matchday: number;
  teamSize: TeamFormatSize;
  competitionType?: CompetitionCategory;
  tournamentId?: string | null;
  creatorUid: string;
  refereeUid?: string | null;
  refereeName?: string | null;
  homeClubId: string;
  homeClubName: string;
  homeShortCode: string;
  homeManagerUid?: string | null;
  homeCaptainUid?: string | null;
  homeCaptainName: string;
  awayClubId: string;
  awayClubName: string;
  awayShortCode: string;
  awayManagerUid?: string | null;
  awayCaptainUid?: string | null;
  awayCaptainName: string;
  homeActiveIds: string[];
  homeBenchId?: string | null;
  homeBenchIds?: string[];
  homeDeployed: boolean;
  awayActiveIds: string[];
  awayBenchId?: string | null;
  awayBenchIds?: string[];
  awayDeployed: boolean;
  pairingOrderAwayIds: string[]; // N opponent player IDs matched sequentially against homeActiveIds[0..teamSize-1]
  status: ClubTieStatus;
  homeWins: number;
  awayWins: number;
  winnerClubId?: string | null;
  isSandbox?: boolean;
  createdAtMs: number;
}

export interface ClubCrestPreset {
  id: string;
  name: string;
  shortCode: string;
  accentColor: string;
}

export const CLUB_CREST_PRESETS: ClubCrestPreset[] = [
  { id: 'manchester-united', name: 'Manchester United', shortCode: 'MUN', accentColor: '#DA291C' },
  { id: 'arsenal', name: 'Arsenal', shortCode: 'ARS', accentColor: '#EF0107' },
  { id: 'liverpool', name: 'Liverpool', shortCode: 'LIV', accentColor: '#C8102E' },
  { id: 'manchester-city', name: 'Manchester City', shortCode: 'MCI', accentColor: '#38BDF8' },
  { id: 'real-madrid', name: 'Real Madrid', shortCode: 'RMA', accentColor: '#EAB308' },
  { id: 'fc-barcelona', name: 'FC Barcelona', shortCode: 'FCB', accentColor: '#2563EB' },
  { id: 'atletico-madrid', name: 'Atlético Madrid', shortCode: 'ATM', accentColor: '#CB3524' },
  { id: 'sevilla-fc', name: 'Sevilla FC', shortCode: 'SEV', accentColor: '#D41B2C' },
  { id: 'juventus', name: 'Juventus', shortCode: 'JUV', accentColor: '#0EA5E9' },
  { id: 'ac-milan', name: 'AC Milan', shortCode: 'ACM', accentColor: '#FB090B' },
  { id: 'inter-milan', name: 'Inter Milan', shortCode: 'INT', accentColor: '#1D4ED8' },
  { id: 'ssc-napoli', name: 'SSC Napoli', shortCode: 'NAP', accentColor: '#008CD2' },
  { id: 'bayern-munich', name: 'Bayern Munich', shortCode: 'BAY', accentColor: '#DC052D' },
  { id: 'borussia-dortmund', name: 'Borussia Dortmund', shortCode: 'BVB', accentColor: '#EAB308' },
  { id: 'bayer-leverkusen', name: 'Bayer Leverkusen', shortCode: 'B04', accentColor: '#E32221' },
  { id: 'psg', name: 'PSG', shortCode: 'PSG', accentColor: '#4F46E5' },
];

export function getClubPreset(clubId?: string | null): ClubCrestPreset {
  return (
    CLUB_CREST_PRESETS.find((c) => c.id === clubId) ||
    CLUB_CREST_PRESETS[0]
  );
}

export function isValidFbOrMessengerUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.com' ||
      host.endsWith('.fb.com') ||
      host === 'm.me' ||
      host === 'messenger.com' ||
      host.endsWith('.messenger.com')
    );
  } catch {
    return false;
  }
}

export function formatWhatsAppHref(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://wa.me/') || trimmed.startsWith('https://chat.whatsapp.com/')) {
    return trimmed;
  }
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length < 7) return null;
  return `https://wa.me/${digits}`;
}
