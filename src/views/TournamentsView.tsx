import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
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
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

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
          <Button variant="primary" size="md" onClick={() => setCreateModalOpen(true)}>
            <Plus className="w-4 h-4" />
            Host Tournament
          </Button>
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
            const filledDots = Math.min(
              6,
              Math.max(
                cup.registeredCount > 0 ? 1 : 0,
                Math.round((cup.registeredCount / Math.max(1, cup.maxSlots)) * 6)
              )
            );
            const statusText =
              cup.status === 'ACTIVE'
                ? 'LIVE'
                : cup.status === 'COMPLETED'
                ? 'END'
                : 'UPCOMING';
            const statusStyle =
              cup.status === 'ACTIVE'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                : cup.status === 'COMPLETED'
                ? 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 border-slate-300/60 dark:border-white/15'
                : 'bg-teal-500/15 text-teal-600 dark:text-teal-300 border-teal-500/30';
            const statusDot =
              cup.status === 'ACTIVE'
                ? 'bg-emerald-500 animate-pulse'
                : cup.status === 'COMPLETED'
                ? 'bg-slate-400'
                : 'bg-teal-500';

            return (
              <SurfaceCard
                key={cup.id}
                hoverLift
                delay={Math.min(0.24, idx * 0.04)}
                className="p-5 flex flex-col justify-between gap-4 rounded-[28px]"
              >
                <div className="space-y-3.5">
                  {/* Top Pill Row: Status | Format | Access */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${statusStyle}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${statusDot}`} />
                      {statusText}
                    </span>

                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-white/10">
                        {cup.format === 'group_knockout' ? 'GROUP + KNOCKOUT' : 'KNOCKOUT'}
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[9px] font-black uppercase tracking-wider border ${
                          cup.entryType === 'invited'
                            ? 'bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-300 border-fuchsia-500/25'
                            : 'bg-violet-500/10 text-violet-600 dark:text-violet-300 border-violet-500/25'
                        }`}
                      >
                        {cup.entryType === 'invited' ? 'INVITED' : 'PUBLIC'}
                      </span>
                    </div>
                  </div>

                  {/* Season & Copyable ID Row */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      {cup.seasonLabel || 'SEASON 01'}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(cup.shortCode).catch(() => {});
                        pushToast('info', `Copied Cup ID: ${cup.shortCode}`);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.06] hover:bg-indigo-50 dark:hover:bg-white/10 font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45] transition-colors cursor-pointer"
                    >
                      <Hash className="w-3 h-3 opacity-70" />
                      {cup.shortCode}
                      <Copy className="w-2.5 h-2.5 ml-0.5 opacity-70" />
                    </button>
                  </div>

                  {/* Organizer Chip */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
                      <Shield className="w-3 h-3 text-indigo-500 dark:text-[#ff7a45]" />
                      ORGANIZER:{' '}
                      <span className="text-slate-900 dark:text-white">{cup.organizerName}</span>
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    </span>
                    {cup.isSandbox && (
                      <StatusBadge tone="violet">
                        <Sparkles className="w-3 h-3" />
                        Demo
                      </StatusBadge>
                    )}
                  </div>

                  {/* Title & Tagline */}
                  <div>
                    <h2 className="text-lg font-black uppercase tracking-tight text-slate-900 dark:text-white leading-snug line-clamp-2">
                      {cup.title}
                    </h2>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {cup.description || 'Join the club tournament and prove your squad dominance.'}
                    </p>
                  </div>

                  {/* Format Pill Summary */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase tracking-wider">
                    <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
                      {teamSize}v{teamSize} · {matchesPerTie} Matches/Tie
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300">
                      {legsPerPairing === 2 ? 'Home & Away' : 'Single Leg'}
                    </span>
                  </div>

                  {/* Prize Pool & Slots Dual Inset Boxes */}
                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="nm-inset rounded-2xl p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                          Prize Pool
                        </span>
                        <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                          {cup.rewardSplit === 'top_3' ? 'TOP 3' : '1ST'}
                        </span>
                      </div>
                      <div className="text-base font-black tracking-tight text-slate-900 dark:text-white truncate">
                        {cup.prizePool || 'TROPHY CUP'}
                      </div>
                      <div className="flex items-center gap-1 text-[9px] font-bold uppercase text-emerald-600 dark:text-emerald-400 truncate">
                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                        {cup.rewardSplit === 'top_3' ? 'Top 3 Clubs' : 'Champion Club'}
                      </div>
                    </div>

                    <div className="nm-inset rounded-2xl p-3 space-y-2 flex flex-col justify-between">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                          Slots
                        </span>
                        <span className="text-xs font-mono font-black text-slate-900 dark:text-white">
                          {cup.registeredCount}/{cup.maxSlots}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {Array.from({ length: 6 }).map((_, dotIdx) => (
                          <span
                            key={dotIdx}
                            className={`w-2.5 h-2.5 rounded-full transition-colors ${
                              dotIdx < filledDots
                                ? 'bg-slate-900 dark:bg-[#ff7a45]'
                                : 'bg-slate-300/80 dark:bg-white/15'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="text-[9px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        {spotsLeft} {spotsLeft === 1 ? 'SPOT' : 'SPOTS'} REMAINING
                      </div>
                    </div>
                  </div>
                </div>

                {/* Full-Width Enter Arena CTA */}
                <button
                  type="button"
                  onClick={() => openTournamentHub(cup.id)}
                  className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-400 hover:from-emerald-300 hover:to-teal-300 text-slate-950 font-black uppercase tracking-widest text-xs inline-flex items-center justify-center gap-2 shadow-md shadow-emerald-500/20 border-2 border-slate-900/80 dark:border-emerald-300/60 transition-all cursor-pointer active:scale-[0.98]"
                >
                  ENTER ARENA
                  <ArrowRight className="w-4 h-4" />
                </button>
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
