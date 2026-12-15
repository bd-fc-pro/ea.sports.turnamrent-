import React, { useMemo, useState } from 'react';
import { Calendar, Crown, Play } from 'lucide-react';
import { FormResult, NavTab } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, sortStandings } from '../utils/leagueEngine';
import { ClubCrest } from '../components/ClubCrest';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface StandingsViewProps {
  onNavigate: (tab: NavTab, matchId?: string) => void;
}

function FormPill({ result }: { result: FormResult }) {
  const styles =
    result === 'W'
      ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-400/35'
      : result === 'D'
      ? 'bg-slate-500/12 text-slate-600 border-slate-400/30 dark:bg-white/10 dark:text-slate-300 dark:border-white/15'
      : 'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-400/35';

  return (
    <span
      className={`inline-flex items-center justify-center w-6 h-6 rounded-lg border font-mono text-[10px] font-black ${styles}`}
    >
      {result}
    </span>
  );
}

export function StandingsView({ onNavigate }: StandingsViewProps) {
  const { state, userClub, canManageSystem } = useLeague();
  const [selectedMatchday, setSelectedMatchday] = useState<'ALL' | number>('ALL');

  const standings = useMemo(() => sortStandings(state.clubs), [state.clubs]);

  const matchdays = useMemo(() => {
    return Array.from(new Set(state.matches.map((m) => m.matchday))).sort((a, b) => a - b);
  }, [state.matches]);

  const filteredMatches = useMemo(() => {
    const list =
      selectedMatchday === 'ALL'
        ? state.matches
        : state.matches.filter((m) => m.matchday === selectedMatchday);
    return [...list].sort((a, b) => a.matchday - b.matchday || a.id.localeCompare(b.id));
  }, [selectedMatchday, state.matches]);

  const getClub = (id: string) => state.clubs.find((c) => c.id === id);

  return (
    <div className="space-y-7">
      {/* Page Heading */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            {state.seasonName}
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Standings & Fixtures
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Points: Win 3 · Draw 1 · Loss 0 · Tiebreakers: Goal Difference, Goals For
          </p>
        </div>
        <StatusBadge tone="indigo">Current Matchday · MD {state.currentMatchday}</StatusBadge>
      </div>

      {/* League Table */}
      <SurfaceCard ariaLabel="League table" className="overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
            League Table
          </h2>
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            {standings.length} Clubs · #1 Claims Champions Cup
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="border-b border-slate-200/80 dark:border-white/10 text-[9.5px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 bg-slate-200/45 dark:bg-white/[0.03]">
                <th className="py-3.5 pl-6 pr-3 w-14">#</th>
                <th className="py-3.5 px-3">Club</th>
                <th className="py-3.5 px-2.5 text-right">P</th>
                <th className="py-3.5 px-2.5 text-right">W</th>
                <th className="py-3.5 px-2.5 text-right">D</th>
                <th className="py-3.5 px-2.5 text-right">L</th>
                <th className="py-3.5 px-2.5 text-right">GF</th>
                <th className="py-3.5 px-2.5 text-right">GA</th>
                <th className="py-3.5 px-2.5 text-right">GD</th>
                <th className="py-3.5 px-3 text-right">Pts</th>
                <th className="py-3.5 pl-3 pr-6 text-right">Last 5</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/8 text-sm">
              {standings.map((club, index) => {
                const rank = index + 1;
                const gd = club.gf - club.ga;
                const isUserClub = club.id === userClub.id;
                return (
                  <tr
                    key={club.id}
                    className={`transition-colors hover:bg-white/60 dark:hover:bg-white/[0.04] ${
                      isUserClub ? 'bg-indigo-500/[0.07] dark:bg-[#ff7a45]/[0.09]' : ''
                    }`}
                  >
                    <td className="py-3.5 pl-6 pr-3 font-mono font-extrabold tabular-nums">
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-xl text-xs ${
                          rank === 1
                            ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300 border border-amber-400/40'
                            : rank === 2
                            ? 'bg-indigo-500/15 text-indigo-600 dark:bg-sky-400/15 dark:text-sky-300'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {rank}
                      </span>
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-3">
                        <ClubCrest
                          shortCode={club.shortCode}
                          accentColor={club.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="font-extrabold text-slate-900 dark:text-slate-50 flex items-center gap-2">
                            <span className="truncate">{club.name}</span>
                            {isUserClub && <StatusBadge tone="indigo">You</StatusBadge>}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                            {club.managerName} · {formatMoney(club.budget)}
                            {club.databaseProjectId ? ` · DB:${club.databaseProjectId}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300 font-semibold">
                      {club.played}
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-bold">
                      {club.won}
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {club.drawn}
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 font-bold">
                      {club.lost}
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {club.gf}
                    </td>
                    <td className="py-3.5 px-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {club.ga}
                    </td>
                    <td
                      className={`py-3.5 px-2.5 text-right font-mono font-bold tabular-nums ${
                        gd > 0
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : gd < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-400'
                      }`}
                    >
                      {gd > 0 ? `+${gd}` : gd}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-base font-black text-slate-900 dark:text-white tabular-nums">
                      {club.points}
                    </td>
                    <td className="py-3.5 pl-3 pr-6">
                      <div className="flex items-center justify-end gap-1">
                        {club.form.length === 0 ? (
                          <span className="text-xs text-slate-400 font-mono">—</span>
                        ) : (
                          club.form.map((res, idx) => <FormPill key={idx} result={res} />)
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Fixtures & Results Section */}
      <section aria-label="Fixtures and results" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                Match Schedule
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                Fixtures & Results
              </h2>
            </div>
          </div>

          {/* Matchday Segmented Pill Track */}
          <div className="nm-inset rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setSelectedMatchday('ALL')}
              className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                selectedMatchday === 'ALL'
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All
            </button>
            {matchdays.map((md) => (
              <button
                key={md}
                type="button"
                onClick={() => setSelectedMatchday(md)}
                className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest font-mono whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                  selectedMatchday === md
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                MD {md}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredMatches.map((match) => {
            const home = getClub(match.homeClubId);
            const away = getClub(match.awayClubId);
            if (!home || !away) return null;

            const homeGoals = match.goalscorers.filter((g) => g.clubId === home.id);
            const awayGoals = match.goalscorers.filter((g) => g.clubId === away.id);

            return (
              <SurfaceCard
                key={match.id}
                hoverLift
                className="p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  {/* Card Meta Header */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 font-mono">
                      Matchday {match.matchday}
                    </span>
                    <StatusBadge tone={match.status === 'COMPLETED' ? 'emerald' : 'amber'}>
                      {match.status === 'COMPLETED' ? 'Full Time' : 'Upcoming'}
                    </StatusBadge>
                  </div>

                  {/* Teams & Scoreboard */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <div className="flex flex-col items-center text-center gap-2">
                      <ClubCrest
                        shortCode={home.shortCode}
                        accentColor={home.accentColor}
                        size="md"
                      />
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                        {home.name}
                      </span>
                    </div>

                    <div className="nm-inset px-3.5 py-2.5 rounded-2xl text-center">
                      {match.status === 'COMPLETED' ? (
                        <div className="font-mono text-xl font-black text-slate-900 dark:text-white tabular-nums tracking-wider">
                          {match.homeScore} : {match.awayScore}
                        </div>
                      ) : (
                        <div className="text-base font-black uppercase italic text-slate-400 tracking-wider">
                          VS
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col items-center text-center gap-2">
                      <ClubCrest
                        shortCode={away.shortCode}
                        accentColor={away.accentColor}
                        size="md"
                      />
                      <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100 leading-tight">
                        {away.name}
                      </span>
                    </div>
                  </div>

                  {/* Goalscorers breakdown */}
                  {match.status === 'COMPLETED' && (
                    <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-2 gap-3 text-xs">
                      <div className="space-y-1">
                        {homeGoals.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          homeGoals.map((g, i) => (
                            <div
                              key={i}
                              className="flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium truncate"
                            >
                              {g.wasCaptain && (
                                <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                              )}
                              <span className="truncate">{g.playerName}</span>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="space-y-1 text-right">
                        {awayGoals.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          awayGoals.map((g, i) => (
                            <div
                              key={i}
                              className="flex items-center justify-end gap-1 text-slate-600 dark:text-slate-300 font-medium truncate"
                            >
                              <span className="truncate">{g.playerName}</span>
                              {g.wasCaptain && (
                                <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Footer: Prize Money or Quick Simulate Action */}
                {match.status === 'COMPLETED' ? (
                  <div className="nm-inset rounded-xl px-3 py-2 flex items-center justify-between text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                    <span>
                      {home.shortCode} +{formatMoney(match.homePrize || 0)}
                    </span>
                    <span>
                      {away.shortCode} +{formatMoney(match.awayPrize || 0)}
                    </span>
                  </div>
                ) : canManageSystem ? (
                  <Button
                    fullWidth
                    size="sm"
                    variant="secondary"
                    onClick={() => onNavigate('admin', match.id)}
                  >
                    <Play className="w-3.5 h-3.5" />
                    Record Match Result
                  </Button>
                ) : (
                  <div className="nm-inset rounded-xl px-3 py-2 text-center text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Scheduled · Matchday {match.matchday}
                  </div>
                )}
              </SurfaceCard>
            );
          })}
        </div>
      </section>
    </div>
  );
}
