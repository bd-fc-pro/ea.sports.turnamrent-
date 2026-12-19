import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Copy,
  Hash,
  Plus,
  Search,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  COMPETITION_PRESETS,
  CompetitionCategory,
  getCompetitionLabel,
} from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { TournamentHubModal } from '../components/TournamentHubModal';
import { Button, SurfaceCard } from '../components/ui/Primitives';

export function TournamentsView() {
  const { authUser, canManageTournaments, pushToast } = useLeague();
  const {
    allTournaments,
    selectedTournament,
    hasMoreTournaments,
    loadingMoreTournaments,
    loadMoreTournaments,
    setCreateModalOpen,
    openTournamentHub,
    createDemoTournament,
  } = useTournaments();

  const [tab, setTab] = useState<'my-arena' | 'discover'>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | 'group_knockout' | 'knockout'>('all');
  const [competitionFilter, setCompetitionFilter] = useState<'all' | CompetitionCategory>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTournaments.filter((t) => {
      if (tab === 'my-arena') {
        const isMine = t.isSandbox || (authUser && t.creatorUid === authUser.uid);
        if (!isMine) return false;
      }
      if (formatFilter !== 'all' && t.format !== formatFilter) return false;
      if (
        competitionFilter !== 'all' &&
        (t.competitionType || 'BDFC_LEAGUE') !== competitionFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.organizerName.toLowerCase().includes(q) ||
        t.shortCode.toLowerCase().includes(q) ||
        (t.seasonLabel || '').toLowerCase().includes(q) ||
        getCompetitionLabel(t.competitionType).toLowerCase().includes(q)
      );
    });
  }, [allTournaments, authUser, competitionFilter, formatFilter, searchQuery, tab]);

  if (selectedTournament) {
    return <TournamentHubModal />;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            BD FC Club Arena
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Club Tournaments
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Club-vs-Club Championships · 16 Clubs in 4 Groups · 2-Leg Home & Away Player Ties.
          </p>
        </div>

        {canManageTournaments && (
          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="secondary" size="md" onClick={() => createDemoTournament()}>
              <Sparkles className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45]" />
              16-Club Demo
            </Button>
            <Button variant="primary" size="md" onClick={() => setCreateModalOpen(true)}>
              <Plus className="w-4 h-4" />
              Host Tournament
            </Button>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <SurfaceCard className="p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="nm-inset rounded-full p-1.5 grid grid-cols-2 gap-1.5 md:w-72">
          <button
            type="button"
            onClick={() => setTab('my-arena')}
            className={`py-2.5 px-3 rounded-full text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
              tab === 'my-arena'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            My Arena
          </button>
          <button
            type="button"
            onClick={() => setTab('discover')}
            className={`py-2.5 px-3 rounded-full text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
              tab === 'discover'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Discover ({allTournaments.length})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 md:max-w-2xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tournament title, season, or ID..."
              className="w-full h-11 pl-10 pr-4 rounded-2xl nm-input text-xs font-semibold"
            />
          </div>
          <select
            value={competitionFilter}
            onChange={(e) => setCompetitionFilter(e.target.value as 'all' | CompetitionCategory)}
            className="h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
          >
            <option value="all">All Competitions</option>
            {COMPETITION_PRESETS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <select
            value={formatFilter}
            onChange={(e) =>
              setFormatFilter(e.target.value as 'all' | 'group_knockout' | 'knockout')
            }
            className="h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
          >
            <option value="all">All Formats</option>
            <option value="group_knockout">Group + Knockout</option>
            <option value="knockout">Direct Knockout</option>
          </select>
        </div>
      </SurfaceCard>

      {/* Tournament Arena Cards */}
      {filtered.length === 0 ? (
        <SurfaceCard className="p-10 text-center space-y-3">
          <Trophy className="w-9 h-9 text-amber-500 mx-auto" />
          <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
            No Tournaments Found
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {canManageTournaments
              ? 'Try clearing your filters or launch a new 16-club 2-leg tournament.'
              : 'No matching tournaments right now. Admins and Master Admins will publish upcoming club competitions here.'}
          </p>
          {canManageTournaments && (
            <Button variant="primary" size="sm" onClick={() => setCreateModalOpen(true)}>
              Launch Club Tournament
            </Button>
          )}
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((cup, idx) => {
            const teamSize = cup.teamSize || 6;
            const legsPerPairing = cup.legsPerPairing === 1 ? 1 : 2;
            const matchesPerTie = teamSize * legsPerPairing;
            const spotsLeft = Math.max(0, cup.maxSlots - cup.registeredCount);
            const fillPercent = Math.min(
              100,
              Math.round((cup.registeredCount / Math.max(1, cup.maxSlots)) * 100)
            );
            const isLive = cup.status === 'ACTIVE';
            const isCompleted = cup.status === 'COMPLETED';
            const statusText = isLive ? 'Live' : isCompleted ? 'Completed' : 'Upcoming';
            const statusAccentBar = isLive
              ? 'from-emerald-500 via-teal-500 to-emerald-400'
              : isCompleted
              ? 'from-amber-400 via-amber-500 to-orange-400'
              : 'from-indigo-600 via-violet-500 to-indigo-400 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6]';
            const statusTextColor = isLive
              ? 'text-emerald-600 dark:text-emerald-400'
              : isCompleted
              ? 'text-amber-700 dark:text-amber-300'
              : 'text-indigo-600 dark:text-[#ff7a45]';

            return (
              <SurfaceCard
                key={cup.id}
                hoverLift
                delay={Math.min(0.24, idx * 0.04)}
                className="overflow-hidden flex flex-col justify-between rounded-[26px]"
              >
                {/* Top Status Accent Hairline */}
                <div className={`h-1 w-full bg-gradient-to-r ${statusAccentBar}`} />

                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                  <div className="space-y-4">
                    {/* Clean Metadata Kicker + Copyable Cup ID */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 min-w-0">
                        <span className={`font-extrabold ${statusTextColor}`}>{statusText}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{cup.seasonLabel || 'Season 01'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">
                          {cup.format === 'group_knockout' ? 'Group + KO' : 'Knockout'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(cup.shortCode).catch(() => {});
                          pushToast('info', `Copied Cup ID: ${cup.shortCode}`);
                        }}
                        title="Copy Tournament ID"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-[#ff7a45] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                      >
                        <Hash className="w-3 h-3 opacity-70" />
                        {cup.shortCode}
                        <Copy className="w-3 h-3 opacity-60" />
                      </button>
                    </div>

                    {/* Title & Description */}
                    <div className="space-y-1.5">
                      <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white leading-snug line-clamp-2 [text-wrap:balance]">
                        {cup.title}
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {cup.description ||
                          'Official club-vs-club championship with two-leg Home & Away player ties.'}
                      </p>
                    </div>

                    {/* Organizer & Format Summary Line */}
                    <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-semibold truncate max-w-full">
                        <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
                        <span className="truncate">{cup.organizerName}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                        {teamSize}v{teamSize} ({matchesPerTie} matches/tie)
                      </span>
                      {cup.entryType === 'invited' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-fuchsia-600 dark:text-fuchsia-300 font-semibold">
                            Invite Only
                          </span>
                        </>
                      )}
                      {cup.isSandbox && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-violet-600 dark:text-violet-300 font-semibold">
                            Demo
                          </span>
                        </>
                      )}
                    </div>

                    {/* Prize Pool & Club Capacity Dual Inset Metrics */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="nm-inset rounded-2xl p-3.5 space-y-1">
                        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Prize Pool
                        </div>
                        <div className="text-base font-black tracking-tight text-slate-900 dark:text-white truncate tabular-nums">
                          {cup.prizePool || 'Trophy Cup'}
                        </div>
                        <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                          {cup.rewardSplit === 'top_3' ? 'Top 3 clubs' : 'Champion club'}
                        </div>
                      </div>

                      <div className="nm-inset rounded-2xl p-3.5 flex flex-col justify-between gap-2">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            Clubs
                          </span>
                          <span className="font-mono text-xs font-black text-slate-900 dark:text-white tabular-nums">
                            {cup.registeredCount}/{cup.maxSlots}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-white/10 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              spotsLeft === 0
                                ? 'bg-emerald-500'
                                : 'bg-indigo-600 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899]'
                            }`}
                            style={{ width: `${fillPercent}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                          {spotsLeft === 0
                            ? 'All slots filled'
                            : `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} open`}
                        </div>
                      </div>
                    </div>

                    {/* Champion Ribbon (if tournament completed) */}
                    {cup.championName && (
                      <div className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-500/12 border border-amber-300/70 dark:border-amber-400/30 flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300 shrink-0">
                          <Trophy className="w-3.5 h-3.5 text-amber-500" />
                          Champion
                        </span>
                        <span className="font-black text-slate-900 dark:text-white truncate">
                          {cup.championName}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Authoritative Full-Width Primary CTA */}
                  <button
                    type="button"
                    onClick={() => openTournamentHub(cup.id)}
                    className="group w-full min-h-[44px] py-2.5 px-4 rounded-2xl bg-slate-900 hover:bg-indigo-600 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] dark:hover:brightness-110 text-white font-bold text-xs tracking-wide inline-flex items-center justify-center gap-2 shadow-sm dark:shadow-[0_10px_24px_-8px_rgba(236,72,153,0.45)] transition-all duration-150 cursor-pointer active:scale-[0.98] whitespace-nowrap"
                  >
                    <span>{isCompleted ? 'View Results' : 'Enter Tournament'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </button>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      {tab === 'discover' && hasMoreTournaments && (
        <div className="flex justify-center pt-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={loadingMoreTournaments}
            onClick={loadMoreTournaments}
          >
            {loadingMoreTournaments ? 'Loading More...' : 'Load More Tournaments'}
          </Button>
        </div>
      )}
    </div>
  );
}
