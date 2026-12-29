import {
  CardTier,
  Club,
  FormResult,
  GoalEvent,
  LeagueState,
  Match,
  MatchImpactSummary,
  NewsItem,
  Player,
  PlayerAuctionRecord,
  SeasonArchiveRecord,
} from '../types/league';
import {
  PlayerTournamentStanding,
  RewardSplit,
  TournamentAwardsSummary,
  TournamentMatchRecord,
} from '../types/tournament';
import { roundMoney } from './validation';

export const MAX_SQUAD_SIZE = 7;
export const MAX_ACTIVE_SIZE = 5;
export const MAX_BENCH_SIZE = 2;
export const MIN_ACTIVE_SQUAD_FLOOR = 5;
export const STARTING_BUDGET = 5000;
export const QUICK_RELEASE_RATE = 0.8;

export type MatchdayFormatSize = 5 | 6 | 7;

export function getFormatLineupSplit(formatSize: MatchdayFormatSize): {
  active: number;
  bench: number;
  total: number;
  label: string;
} {
  const active = Math.max(5, Math.min(MAX_SQUAD_SIZE, formatSize));
  const bench = Math.max(0, MAX_SQUAD_SIZE - active);
  return {
    active,
    bench,
    total: MAX_SQUAD_SIZE,
    label: `${active}v${active}`,
  };
}

export function formatMoney(amount: number): string {
  const abs = Math.abs(amount);
  const rounded = Math.round(abs * 100) / 100;
  const formatted = Number.isInteger(rounded)
    ? rounded.toLocaleString('en-US')
    : rounded.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${amount < 0 ? '-' : ''}৳${formatted}`;
}

export function getClubBenchIds(club: Club): string[] {
  const maxAllowedBench = Math.max(0, Math.min(MAX_BENCH_SIZE, MAX_SQUAD_SIZE - club.activePlayerIds.length));
  if (Array.isArray(club.benchPlayerIds)) {
    return Array.from(
      new Set(club.benchPlayerIds.filter((id) => Boolean(id) && !club.activePlayerIds.includes(id)))
    ).slice(0, maxAllowedBench);
  }
  if (club.benchPlayerId && !club.activePlayerIds.includes(club.benchPlayerId) && maxAllowedBench > 0) {
    return [club.benchPlayerId];
  }
  return [];
}

export function getClubRosterIds(club: Club): string[] {
  return Array.from(new Set([...club.activePlayerIds, ...getClubBenchIds(club)]));
}

export function getClubSquadCount(club: Club): number {
  return getClubRosterIds(club).length;
}

export function computeClubLockedAuctionBudget(
  clubId: string,
  auctions: PlayerAuctionRecord[]
): number {
  return roundMoney(
    auctions
      .filter((a) => a.status === 'ACTIVE' && a.highestBidderClubId === clubId)
      .reduce((sum, a) => sum + (a.currentBid || 0), 0)
  );
}

export function getClubAvailableBudget(
  club: Club,
  auctions: PlayerAuctionRecord[],
  excludeAuctionId?: string
): number {
  const locked = auctions
    .filter(
      (a) =>
        a.status === 'ACTIVE' &&
        a.highestBidderClubId === club.id &&
        a.id !== excludeAuctionId
    )
    .reduce((sum, a) => sum + (a.currentBid || 0), 0);
  return roundMoney(Math.max(0, club.budget - locked));
}

export function computePlayerCardProgression(player: {
  ovr: number;
  goals: number;
  matchesPlayed: number;
  wins?: number;
  draws?: number;
  losses?: number;
  starRating?: number | null;
  winRate?: number | null;
  tier: CardTier;
}): { winRate: number; starRating: number; tier: CardTier } {
  const wins = Math.max(0, player.wins ?? 0);
  const draws = Math.max(0, player.draws ?? 0);
  const losses = Math.max(0, player.losses ?? 0);
  const trackedTotal = wins + draws + losses;

  const winRate =
    trackedTotal > 0
      ? Math.round((wins / trackedTotal) * 100)
      : player.winRate != null
      ? Math.max(0, Math.min(100, Math.round(player.winRate)))
      : 50;

  const baseStars = player.starRating != null ? Math.max(5, Math.round(player.starRating)) : Math.max(10, Math.round((player.ovr - 85) * 0.8));
  const perfStars = Math.min(500, Math.max(baseStars, Math.round((player.ovr - 90) * 0.7 + wins * 1.5 + player.goals * 0.8)));

  let tier: CardTier = player.tier;
  if (player.ovr >= 122 || perfStars >= 45 || (trackedTotal >= 5 && winRate >= 80 && player.goals >= 10)) {
    tier = 'ICON';
  } else if (player.ovr >= 112 || perfStars >= 28 || (trackedTotal >= 3 && winRate >= 65)) {
    tier = tier === 'ICON' ? 'ICON' : 'TOTY';
  }

  return {
    winRate: Math.max(0, Math.min(100, winRate)),
    starRating: Math.max(0, Math.min(500, perfStars)),
    tier,
  };
}

export function sortStandings(clubs: Club[]): Club[] {
  return [...clubs].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return a.name.localeCompare(b.name);
  });
}

export function getTopScorer(players: Player[]): Player | null {
  if (players.length === 0) return null;
  return [...players].sort((a, b) => {
    if (b.goals !== a.goals) return b.goals - a.goals;
    if (b.ovr !== a.ovr) return b.ovr - a.ovr;
    return b.marketValue - a.marketValue;
  })[0];
}

export function getHighestValuePlayer(players: Player[]): Player | null {
  if (players.length === 0) return null;
  return [...players].sort((a, b) => {
    if (b.marketValue !== a.marketValue) return b.marketValue - a.marketValue;
    return b.ovr - a.ovr;
  })[0];
}

export function getClubTotalSquadValue(clubId: string, players: Player[]): number {
  return roundMoney(
    players.filter((p) => p.clubId === clubId).reduce((sum, p) => sum + p.marketValue, 0)
  );
}

export function getClubAverageOvr(club: Club, players: Player[]): number {
  const roster = players.filter((p) => p.clubId === club.id);
  if (roster.length === 0) return 100;
  return Math.round(roster.reduce((sum, p) => sum + p.ovr, 0) / roster.length);
}

export function parsePrizePoolAmount(prizePool?: string | null): number {
  if (!prizePool) return 0;
  const cleaned = prizePool.replace(/,/g, '');
  const match = cleaned.match(/(\d+(?:\.\d+)?)/);
  if (!match) return 0;
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(50000, roundMoney(num));
}

export function computeTournamentPrizePayouts(
  prizePoolAmount: number,
  rewardSplit: RewardSplit,
  rankedClubIds: string[]
): Array<{ clubId: string; rank: 1 | 2 | 3; amount: number }> {
  if (prizePoolAmount <= 0 || rankedClubIds.length === 0) return [];
  if (rewardSplit === 'winner_only' || rankedClubIds.length === 1) {
    return [{ clubId: rankedClubIds[0], rank: 1, amount: roundMoney(prizePoolAmount) }];
  }
  const payouts: Array<{ clubId: string; rank: 1 | 2 | 3; amount: number }> = [];
  if (rankedClubIds[0]) {
    payouts.push({ clubId: rankedClubIds[0], rank: 1, amount: roundMoney(prizePoolAmount * 0.6) });
  }
  if (rankedClubIds[1]) {
    payouts.push({ clubId: rankedClubIds[1], rank: 2, amount: roundMoney(prizePoolAmount * 0.25) });
  }
  if (rankedClubIds[2]) {
    payouts.push({ clubId: rankedClubIds[2], rank: 3, amount: roundMoney(prizePoolAmount * 0.15) });
  }
  return payouts;
}

export function computeTournamentAwards(
  matches: TournamentMatchRecord[],
  players: Player[],
  clubs: Club[]
): TournamentAwardsSummary {
  const statsMap = new Map<string, PlayerTournamentStanding>();
  const captainIds = new Set(clubs.map((c) => c.captainId).filter((id): id is string => Boolean(id)));
  let totalGoals = 0;
  let totalCompletedLegs = 0;

  const ensureRow = (
    playerId: string,
    playerName: string,
    clubId: string,
    clubName: string
  ): PlayerTournamentStanding => {
    const existing = statsMap.get(playerId);
    if (existing) return existing;
    const created: PlayerTournamentStanding = {
      playerId,
      playerName,
      clubId,
      clubName,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      gf: 0,
      ga: 0,
      gd: 0,
      points: 0,
    };
    statsMap.set(playerId, created);
    return created;
  };

  for (const match of matches) {
    for (const leg of match.playerLegs || []) {
      if (leg.status !== 'completed' || leg.homeScore == null || leg.awayScore == null) continue;
      totalCompletedLegs += 1;
      totalGoals += leg.homeScore + leg.awayScore;

      const homeRow = ensureRow(
        leg.homePlayerId,
        leg.homePlayerName,
        match.homeClubId || '',
        match.homeName
      );
      const awayRow = ensureRow(
        leg.awayPlayerId,
        leg.awayPlayerName,
        match.awayClubId || '',
        match.awayName
      );

      homeRow.played += 1;
      awayRow.played += 1;
      homeRow.gf += leg.homeScore;
      homeRow.ga += leg.awayScore;
      awayRow.gf += leg.awayScore;
      awayRow.ga += leg.homeScore;

      if (leg.homeScore > leg.awayScore) {
        homeRow.won += 1;
        homeRow.points += 3;
        awayRow.lost += 1;
      } else if (leg.awayScore > leg.homeScore) {
        awayRow.won += 1;
        awayRow.points += 3;
        homeRow.lost += 1;
      } else {
        homeRow.drawn += 1;
        awayRow.drawn += 1;
        homeRow.points += 1;
        awayRow.points += 1;
      }
      homeRow.gd = homeRow.gf - homeRow.ga;
      awayRow.gd = awayRow.gf - awayRow.ga;
    }
  }

  const rows = Array.from(statsMap.values());
  const byGoals = [...rows].sort((a, b) => b.gf - a.gf || b.points - a.points || b.gd - a.gd);
  const byMvp = [...rows].sort((a, b) => {
    const scoreA = a.points * 3 + a.gf * 1.5 + a.gd;
    const scoreB = b.points * 3 + b.gf * 1.5 + b.gd;
    return scoreB - scoreA || b.won - a.won;
  });

  const qualifiedForWinRate = rows
    .filter((r) => r.played >= 2)
    .map((r) => ({ ...r, winRate: Math.round((r.won / Math.max(1, r.played)) * 100) }))
    .sort((a, b) => b.winRate - a.winRate || b.won - a.won || b.gd - a.gd);

  const playerLookup = new Map(players.map((p) => [p.id, p]));
  const captainRows = rows
    .filter((r) => {
      if (captainIds.has(r.playerId)) return true;
      const matched = playerLookup.get(r.playerId);
      return matched ? captainIds.has(matched.id) : false;
    })
    .map((r) => ({ ...r, isCaptain: true }))
    .sort((a, b) => b.points - a.points || b.gf - a.gf || b.gd - a.gd);

  return {
    goldenBoot: byGoals[0] || null,
    mvp: byMvp[0] || null,
    bestWinRate: qualifiedForWinRate[0] || (rows[0] ? { ...rows[0], winRate: Math.round((rows[0].won / Math.max(1, rows[0].played)) * 100) } : null),
    bestCaptain: captainRows[0] || null,
    teamOfTournament: byMvp.slice(0, 6),
    totalGoals,
    totalCompletedLegs,
  };
}

/**
 * Syncs confirmed tournament player leg statistics into club Player Cards
 * (winRate, starRating, tier, form, goals, matchesPlayed, and balanced marketValue).
 */
export function syncPlayersFromTournamentLegs(
  players: Player[],
  matches: TournamentMatchRecord[]
): { updatedPlayers: Player[]; syncedCount: number } {
  const aggByPlayerId = new Map<
    string,
    { played: number; won: number; drawn: number; lost: number; goals: number; form: FormResult[] }
  >();

  for (const match of matches) {
    for (const leg of match.playerLegs || []) {
      if (leg.status !== 'completed' || leg.homeScore == null || leg.awayScore == null) continue;
      const record = (pid: string, gf: number, ga: number) => {
        const cur = aggByPlayerId.get(pid) || {
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goals: 0,
          form: [],
        };
        cur.played += 1;
        cur.goals += gf;
        const res: FormResult = gf > ga ? 'W' : gf < ga ? 'L' : 'D';
        if (res === 'W') cur.won += 1;
        else if (res === 'D') cur.drawn += 1;
        else cur.lost += 1;
        cur.form = [...cur.form, res].slice(-5);
        aggByPlayerId.set(pid, cur);
      };
      record(leg.homePlayerId, leg.homeScore, leg.awayScore);
      record(leg.awayPlayerId, leg.awayScore, leg.homeScore);
    }
  }

  let syncedCount = 0;
  const updatedPlayers = players.map((player) => {
    const legStats = aggByPlayerId.get(player.id);
    if (!legStats || legStats.played === 0) return player;
    syncedCount += 1;

    const prevWins = player.wins || 0;
    const prevDraws = player.draws || 0;
    const prevLosses = player.losses || 0;
    const prevTracked = prevWins + prevDraws + prevLosses;

    // Prefer the complete tournament ledger when it covers at least as many games,
    // avoiding mismatched W/D/L totals when syncing across multiple cups.
    const useTournamentLedger = legStats.played >= prevTracked;
    const wins = useTournamentLedger ? legStats.won : Math.max(prevWins, legStats.won);
    const draws = useTournamentLedger ? legStats.drawn : Math.max(prevDraws, legStats.drawn);
    const losses = useTournamentLedger ? legStats.lost : Math.max(prevLosses, legStats.lost);
    const trackedTotal = wins + draws + losses;
    const matchesPlayed = Math.max(player.matchesPlayed, trackedTotal, legStats.played);
    const goals = Math.max(player.goals, legStats.goals);

    const floorValue = Math.max(50, Math.round(player.baseValue * 0.5));
    const netValueShift = roundMoney(legStats.goals * 45 + legStats.won * 35 - legStats.lost * 20);
    const targetMarketValue = Math.max(floorValue, Math.min(50000, roundMoney(player.baseValue + netValueShift)));
    const nextValue = Math.max(floorValue, Math.max(player.marketValue, targetMarketValue));

    const progression = computePlayerCardProgression({
      ovr: player.ovr,
      goals,
      matchesPlayed,
      wins,
      draws,
      losses,
      starRating: player.starRating,
      winRate: player.winRate,
      tier: player.tier,
    });

    return {
      ...player,
      goals,
      matchesPlayed,
      wins,
      draws,
      losses,
      form: legStats.form.length > 0 ? legStats.form : player.form,
      winRate: progression.winRate,
      starRating: progression.starRating,
      tier: progression.tier,
      marketValue: nextValue,
      recentPriceDelta: roundMoney(nextValue - player.marketValue),
    };
  });

  return { updatedPlayers, syncedCount };
}

export function buildSeasonArchiveSnapshot(state: LeagueState): SeasonArchiveRecord {
  const ranked = sortStandings(state.clubs);
  const champion = ranked[0];
  const runnerUp = ranked[1];
  const thirdPlace = ranked[2];
  const topScorer = getTopScorer(state.players);
  const mvp = getHighestValuePlayer(state.players);
  const completedMatches = state.matches.filter((m) => m.status === 'COMPLETED');
  const totalGoals = completedMatches.reduce(
    (sum, m) => sum + (m.homeScore || 0) + (m.awayScore || 0),
    0
  );

  return {
    id: `archive-${Date.now().toString(36)}`,
    seasonName: state.seasonName,
    archivedAtMs: Date.now(),
    championClubId: champion?.id || 'manchester-united',
    championClubName: champion?.name || 'TBD',
    championShortCode: champion?.shortCode || 'FC',
    championPoints: champion?.points || 0,
    runnerUpClubName: runnerUp?.name || 'TBD',
    thirdPlaceClubName: thirdPlace?.name || 'TBD',
    goldenBootPlayerName: topScorer?.name || 'TBD',
    goldenBootGoals: topScorer?.goals || 0,
    mvpPlayerName: mvp?.name || 'TBD',
    mvpMarketValue: mvp?.marketValue || 0,
    totalGoals,
    matchesPlayed: completedMatches.length,
    topStandings: ranked.slice(0, 6).map((c) => ({
      clubId: c.id,
      clubName: c.name,
      shortCode: c.shortCode,
      played: c.played,
      won: c.won,
      drawn: c.drawn,
      lost: c.lost,
      gd: c.gf - c.ga,
      points: c.points,
    })),
  };
}

export function computeMatchSimulation(
  state: LeagueState,
  params: {
    matchId?: string;
    matchday: number;
    homeClubId: string;
    awayClubId: string;
    homeScore: number;
    awayScore: number;
    homeGoalScorerIds: string[];
    awayGoalScorerIds: string[];
  }
): { nextState: LeagueState; impact: MatchImpactSummary; updatedMatch: Match; newsItem: NewsItem } {
  const existingMatch = params.matchId ? state.matches.find((m) => m.id === params.matchId) : undefined;
  if (existingMatch && existingMatch.status === 'COMPLETED') {
    throw new Error('This match has already been recorded as completed.');
  }

  const homeClub = state.clubs.find((c) => c.id === params.homeClubId);
  const awayClub = state.clubs.find((c) => c.id === params.awayClubId);

  if (!homeClub || !awayClub || homeClub.id === awayClub.id) {
    throw new Error('Select two distinct valid clubs.');
  }

  const isHomeWin = params.homeScore > params.awayScore;
  const isAwayWin = params.awayScore > params.homeScore;
  const isDraw = params.homeScore === params.awayScore;

  const homeResult: FormResult = isHomeWin ? 'W' : isDraw ? 'D' : 'L';
  const awayResult: FormResult = isAwayWin ? 'W' : isDraw ? 'D' : 'L';

  const homeAvgOvr = getClubAverageOvr(homeClub, state.players);
  const awayAvgOvr = getClubAverageOvr(awayClub, state.players);
  const homeGiantKiller = isHomeWin && awayAvgOvr - homeAvgOvr >= 2;
  const awayGiantKiller = isAwayWin && homeAvgOvr - awayAvgOvr >= 2;

  // Prize Money: +৳500 Win, +৳200 Draw, +৳100 per goal
  const homePrize = roundMoney((isHomeWin ? 500 : isDraw ? 200 : 0) + params.homeScore * 100);
  const awayPrize = roundMoney((isAwayWin ? 500 : isDraw ? 200 : 0) + params.awayScore * 100);

  const playerMap = new Map(state.players.map((p) => [p.id, { ...p }]));
  const goalEvents: GoalEvent[] = [];
  const valueChangesMap = new Map<
    string,
    {
      playerName: string;
      clubShortCode: string;
      delta: number;
      goalsScored: number;
      wonBonus: boolean;
      hatTrickBonus: boolean;
      giantKillerBonus: boolean;
      coolingApplied: boolean;
      isCaptain: boolean;
    }
  >();

  const ensureEntry = (player: Player, club: Club, isCaptain: boolean) => {
    const existing = valueChangesMap.get(player.id);
    if (existing) return existing;
    const created = {
      playerName: player.name,
      clubShortCode: club.shortCode,
      delta: 0,
      goalsScored: 0,
      wonBonus: false,
      hatTrickBonus: false,
      giantKillerBonus: false,
      coolingApplied: false,
      isCaptain,
    };
    valueChangesMap.set(player.id, created);
    return created;
  };

  const goalsPerPlayerInMatch = new Map<string, number>();

  const applyGoal = (playerId: string, club: Club) => {
    const player = playerMap.get(playerId);
    if (!player) return;
    const isCaptain = club.captainId === playerId;
    const goalBoost = isCaptain ? 225 : 150;
    player.goals += 1;
    player.marketValue = roundMoney(Math.min(50000, player.marketValue + goalBoost));

    const matchGoals = (goalsPerPlayerInMatch.get(player.id) || 0) + 1;
    goalsPerPlayerInMatch.set(player.id, matchGoals);

    goalEvents.push({
      playerId: player.id,
      playerName: player.name,
      clubId: club.id,
      wasCaptain: isCaptain,
      valueIncrease: goalBoost,
    });

    const entry = ensureEntry(player, club, isCaptain);
    entry.delta = roundMoney(entry.delta + goalBoost);
    entry.goalsScored += 1;

    // Hat-trick bonus (+৳100 once on 3rd goal in same match)
    if (matchGoals === 3) {
      player.marketValue = roundMoney(Math.min(50000, player.marketValue + 100));
      entry.delta = roundMoney(entry.delta + 100);
      entry.hatTrickBonus = true;
    }
  };

  params.homeGoalScorerIds.forEach((pid) => applyGoal(pid, homeClub));
  params.awayGoalScorerIds.forEach((pid) => applyGoal(pid, awayClub));

  // Active 6 appearances, win/giant-killer bonus, anti-inflation loss-streak cooling & auto card stats
  const processedAppearanceIds = new Set<string>();
  const applyAppearanceAndDynamicBalance = (
    club: Club,
    result: FormResult,
    giantKiller: boolean
  ) => {
    const won = result === 'W';
    const lost = result === 'L';
    const prevForm = club.form || [];
    const consecutiveLoss = lost && prevForm.length > 0 && prevForm[prevForm.length - 1] === 'L';

    club.activePlayerIds.forEach((pid) => {
      const player = playerMap.get(pid);
      if (!player) return;
      processedAppearanceIds.add(pid);
      const isCaptain = club.captainId === pid;
      player.matchesPlayed += 1;
      player.wins = (player.wins || 0) + (won ? 1 : 0);
      player.draws = (player.draws || 0) + (result === 'D' ? 1 : 0);
      player.losses = (player.losses || 0) + (lost ? 1 : 0);
      player.form = [...(player.form || []), result].slice(-5);

      if (won) {
        const winBonus = 50 + (giantKiller ? 75 : 0);
        player.marketValue = roundMoney(Math.min(50000, player.marketValue + winBonus));
        const entry = ensureEntry(player, club, isCaptain);
        entry.delta = roundMoney(entry.delta + winBonus);
        entry.wonBonus = true;
        if (giantKiller) entry.giantKillerBonus = true;
      } else if (consecutiveLoss && !goalsPerPlayerInMatch.has(player.id)) {
        // Anti-inflation cooling on 2+ consecutive losses for goalless starters (floor = 50% baseValue)
        const floorVal = Math.max(50, Math.round(player.baseValue * 0.5));
        const nextVal = Math.max(floorVal, roundMoney(player.marketValue - 40));
        const actualDrop = roundMoney(nextVal - player.marketValue);
        if (actualDrop < 0) {
          player.marketValue = nextVal;
          const entry = ensureEntry(player, club, isCaptain);
          entry.delta = roundMoney(entry.delta + actualDrop);
          entry.coolingApplied = true;
        }
      }

      const progression = computePlayerCardProgression(player);
      player.winRate = progression.winRate;
      player.starRating = progression.starRating;
      player.tier = progression.tier;
      player.recentPriceDelta = valueChangesMap.get(player.id)?.delta ?? 0;
    });
  };

  applyAppearanceAndDynamicBalance(homeClub, homeResult, homeGiantKiller);
  applyAppearanceAndDynamicBalance(awayClub, awayResult, awayGiantKiller);

  // Also update appearance & card progression for any substitute/bench goalscorer
  goalsPerPlayerInMatch.forEach((_, pid) => {
    if (processedAppearanceIds.has(pid)) return;
    const player = playerMap.get(pid);
    if (!player) return;
    const isHomeScorer = player.clubId === homeClub.id;
    const result: FormResult = isHomeScorer ? homeResult : awayResult;
    player.matchesPlayed += 1;
    player.wins = (player.wins || 0) + (result === 'W' ? 1 : 0);
    player.draws = (player.draws || 0) + (result === 'D' ? 1 : 0);
    player.losses = (player.losses || 0) + (result === 'L' ? 1 : 0);
    player.form = [...(player.form || []), result].slice(-5);
    const progression = computePlayerCardProgression(player);
    player.winRate = progression.winRate;
    player.starRating = progression.starRating;
    player.tier = progression.tier;
    player.recentPriceDelta = valueChangesMap.get(player.id)?.delta ?? 0;
  });

  const updatedClubs = state.clubs.map((club) => {
    if (club.id === homeClub.id) {
      return {
        ...club,
        budget: roundMoney(club.budget + homePrize),
        played: club.played + 1,
        won: club.won + (isHomeWin ? 1 : 0),
        drawn: club.drawn + (isDraw ? 1 : 0),
        lost: club.lost + (isAwayWin ? 1 : 0),
        gf: club.gf + params.homeScore,
        ga: club.ga + params.awayScore,
        points: club.points + (isHomeWin ? 3 : isDraw ? 1 : 0),
        form: [...club.form, homeResult].slice(-5),
      };
    }
    if (club.id === awayClub.id) {
      return {
        ...club,
        budget: roundMoney(club.budget + awayPrize),
        played: club.played + 1,
        won: club.won + (isAwayWin ? 1 : 0),
        drawn: club.drawn + (isDraw ? 1 : 0),
        lost: club.lost + (isHomeWin ? 1 : 0),
        gf: club.gf + params.awayScore,
        ga: club.ga + params.homeScore,
        points: club.points + (isAwayWin ? 3 : isDraw ? 1 : 0),
        form: [...club.form, awayResult].slice(-5),
      };
    }
    return club;
  });

  const resolvedMatchId = existingMatch ? existingMatch.id : `m-${Date.now()}`;
  const updatedMatch: Match = {
    id: resolvedMatchId,
    matchday: existingMatch ? existingMatch.matchday : params.matchday,
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    homeScore: params.homeScore,
    awayScore: params.awayScore,
    status: 'COMPLETED',
    goalscorers: goalEvents,
    playedAt: `Matchday ${existingMatch ? existingMatch.matchday : params.matchday}`,
    homePrize,
    awayPrize,
  };

  const updatedMatches = existingMatch
    ? state.matches.map((m) => (m.id === existingMatch.id ? updatedMatch : m))
    : [updatedMatch, ...state.matches];

  // Advance currentMatchday if all scheduled matches in currentMatchday are completed
  const currentMdMatches = updatedMatches.filter((m) => m.matchday === state.currentMatchday);
  const allCurrentCompleted =
    currentMdMatches.length > 0 && currentMdMatches.every((m) => m.status === 'COMPLETED');
  const nextMatchday = allCurrentCompleted ? state.currentMatchday + 1 : state.currentMatchday;

  const valueChanges = Array.from(valueChangesMap.entries())
    .map(([pid, info]) => {
      const updatedPlayer = playerMap.get(pid)!;
      const parts: string[] = [];
      if (info.goalsScored > 0) {
        parts.push(
          `${info.goalsScored} ${info.goalsScored === 1 ? 'goal' : 'goals'}${info.isCaptain ? ' (1.5x C)' : ''}`
        );
      }
      if (info.hatTrickBonus) parts.push('Hat-Trick +৳100');
      if (info.wonBonus) parts.push(`Win Active ${MAX_ACTIVE_SIZE}`);
      if (info.giantKillerBonus) parts.push('Giant-Killer +৳75');
      if (info.coolingApplied) parts.push('Form Dip -৳40');
      return {
        playerName: info.playerName,
        clubShortCode: info.clubShortCode,
        delta: info.delta,
        newValue: updatedPlayer.marketValue,
        reason: parts.join(' + '),
        isCaptain: info.isCaptain,
      };
    })
    .sort((a, b) => b.delta - a.delta);

  const topMover = valueChanges[0];
  const scoreLine = `${homeClub.shortCode} ${params.homeScore} - ${params.awayScore} ${awayClub.shortCode}`;
  const outcomeHeadline = isDraw
    ? `${homeClub.name} and ${awayClub.name} draw ${params.homeScore}-${params.awayScore}`
    : isHomeWin
    ? `${homeClub.name} defeat ${awayClub.name} ${params.homeScore}-${params.awayScore}`
    : `${awayClub.name} defeat ${homeClub.name} ${params.awayScore}-${params.homeScore}`;

  const newsItem: NewsItem = {
    id: `news-${Date.now()}`,
    type: 'MATCH',
    headline: outcomeHeadline,
    detail: topMover
      ? `Prizes: ${homeClub.shortCode} +${formatMoney(homePrize)}, ${awayClub.shortCode} +${formatMoney(awayPrize)}. Top mover: ${topMover.playerName} (${topMover.delta >= 0 ? '+' : ''}${formatMoney(topMover.delta)}).`
      : `Prizes awarded: ${homeClub.shortCode} +${formatMoney(homePrize)}, ${awayClub.shortCode} +${formatMoney(awayPrize)}.`,
    timestamp: 'Just now',
    highlightValue: scoreLine,
  };

  return {
    nextState: {
      ...state,
      currentMatchday: nextMatchday,
      clubs: updatedClubs,
      players: Array.from(playerMap.values()),
      matches: updatedMatches,
      news: [newsItem, ...state.news].slice(0, 30),
    },
    impact: {
      matchId: resolvedMatchId,
      homeClubName: homeClub.name,
      awayClubName: awayClub.name,
      homeScore: params.homeScore,
      awayScore: params.awayScore,
      homePrize,
      awayPrize,
      valueChanges,
    },
    updatedMatch,
    newsItem,
  };
}
