import { Club, FormResult, GoalEvent, LeagueState, Match, MatchImpactSummary, NewsItem, Player } from '../types/league';
import { roundMoney } from './validation';

export const MAX_SQUAD_SIZE = 7;
export const MAX_ACTIVE_SIZE = 5;
export const MAX_BENCH_SIZE = 2;
export const STARTING_BUDGET = 5000;
export const QUICK_RELEASE_RATE = 0.8;

export function formatMoney(amount: number): string {
  const abs = Math.abs(amount);
  const rounded = Math.round(abs * 100) / 100;
  const formatted = Number.isInteger(rounded)
    ? rounded.toLocaleString('en-US')
    : rounded.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return `${amount < 0 ? '-' : ''}৳${formatted}`;
}

export function getClubBenchIds(club: Club): string[] {
  if (Array.isArray(club.benchPlayerIds)) {
    return Array.from(new Set(club.benchPlayerIds.filter(Boolean))).slice(0, MAX_BENCH_SIZE);
  }
  return club.benchPlayerId ? [club.benchPlayerId] : [];
}

export function getClubRosterIds(club: Club): string[] {
  return Array.from(new Set([...club.activePlayerIds, ...getClubBenchIds(club)]));
}

export function getClubSquadCount(club: Club): number {
  return getClubRosterIds(club).length;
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

  // Prize Money: +৳500 Win, +৳200 Draw, +৳100 per goal
  const homePrize = roundMoney((isHomeWin ? 500 : isDraw ? 200 : 0) + params.homeScore * 100);
  const awayPrize = roundMoney((isAwayWin ? 500 : isDraw ? 200 : 0) + params.awayScore * 100);

  const playerMap = new Map(state.players.map((p) => [p.id, { ...p }]));
  const goalEvents: GoalEvent[] = [];
  const valueChangesMap = new Map<
    string,
    { playerName: string; clubShortCode: string; delta: number; goalsScored: number; wonBonus: boolean; isCaptain: boolean }
  >();

  const applyGoal = (playerId: string, club: Club) => {
    const player = playerMap.get(playerId);
    if (!player) return;
    const isCaptain = club.captainId === playerId;
    const goalBoost = isCaptain ? 225 : 150;
    player.goals += 1;
    player.marketValue = roundMoney(player.marketValue + goalBoost);
    goalEvents.push({
      playerId: player.id,
      playerName: player.name,
      clubId: club.id,
      wasCaptain: isCaptain,
      valueIncrease: goalBoost,
    });
    const entry = valueChangesMap.get(player.id) || {
      playerName: player.name,
      clubShortCode: club.shortCode,
      delta: 0,
      goalsScored: 0,
      wonBonus: false,
      isCaptain,
    };
    entry.delta = roundMoney(entry.delta + goalBoost);
    entry.goalsScored += 1;
    valueChangesMap.set(player.id, entry);
  };

  params.homeGoalScorerIds.forEach((pid) => applyGoal(pid, homeClub));
  params.awayGoalScorerIds.forEach((pid) => applyGoal(pid, awayClub));

  // Active 5 match appearances & winning Active 5 +৳50 bonus
  const applyAppearanceAndWinBonus = (club: Club, won: boolean) => {
    club.activePlayerIds.forEach((pid) => {
      const player = playerMap.get(pid);
      if (!player) return;
      player.matchesPlayed += 1;
      if (won) {
        player.marketValue = roundMoney(player.marketValue + 50);
        const entry = valueChangesMap.get(player.id) || {
          playerName: player.name,
          clubShortCode: club.shortCode,
          delta: 0,
          goalsScored: 0,
          wonBonus: false,
          isCaptain: club.captainId === pid,
        };
        entry.delta = roundMoney(entry.delta + 50);
        entry.wonBonus = true;
        valueChangesMap.set(player.id, entry);
      }
    });
  };

  applyAppearanceAndWinBonus(homeClub, isHomeWin);
  applyAppearanceAndWinBonus(awayClub, isAwayWin);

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

  const existingMatch = params.matchId ? state.matches.find((m) => m.id === params.matchId) : undefined;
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
      if (info.wonBonus) {
        parts.push('Win Active 5');
      }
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
      ? `Prizes: ${homeClub.shortCode} +${formatMoney(homePrize)}, ${awayClub.shortCode} +${formatMoney(awayPrize)}. Top riser: ${topMover.playerName} (+${formatMoney(topMover.delta)}).`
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
