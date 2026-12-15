import React, { useMemo, useState } from 'react';
import {
  Copy,
  Globe,
  Lock,
  Plus,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { COMPETITION_PRESETS, CompetitionCategory, getCompetitionLabel } from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

export function TournamentsView() {
  const { authUser, pushToast } = useLeague();
  const { allTournaments, setCreateModalOpen, openTournamentHub } = useTournaments();

  const [tab, setTab] = useState<'discover' | 'my-arena'>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [formatFilter, setFormatFilter] = useState<'all' | 'group_knockout' | 'knockout'>('all');
  const [competitionFilter, setCompetitionFilter] = useState<'all' | CompetitionCategory>('all');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTournaments.filter((t) => {
      if (tab === 'my-arena') {
        const isMine =
          t.isSandbox || (authUser && t.creatorUid === authUser.uid);
        if (!isMine) return false;
      }
      if (formatFilter !== 'all' && t.format !== formatFilter) return false;
      if (competitionFilter !== 'all' && (t.competitionType || 'BDFC_LEAGUE') !== competitionFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.organizerName.toLowerCase().includes(q) ||
        t.shortCode.toLowerCase().includes(q) ||
        getCompetitionLabel(t.competitionType).toLowerCase().includes(q)
      );
    });
  }, [allTournaments, authUser, competitionFilter, formatFilter, searchQuery, tab]);

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            H2H Arena & Cups
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Tournaments Hub
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Compete in Group + Knockout or Direct Elimination cups, or launch your own Official / Sandbox tournament.
          </p>
        </div>

        <Button variant="primary" size="md" onClick={() => setCreateModalOpen(true)}>
          <Plus className="w-4 h-4" />
          Host Tournament
        </Button>
      </div>

      {/* Controls Bar */}
      <SurfaceCard className="p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="nm-inset rounded-2xl p-1 grid grid-cols-2 gap-1 md:w-72">
          <button
            type="button"
            onClick={() => setTab('discover')}
            className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
              tab === 'discover'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Discover ({allTournaments.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('my-arena')}
            className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
              tab === 'my-arena'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            My Arena
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1 md:max-w-2xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, competition, or Cup ID..."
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
            onChange={(e) => setFormatFilter(e.target.value as 'all' | 'group_knockout' | 'knockout')}
            className="h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
          >
            <option value="all">All Stages</option>
            <option value="group_knockout">Group + KO</option>
            <option value="knockout">Direct Knockout</option>
          </select>
        </div>
      </SurfaceCard>

      {/* Tournament Grid */}
      {filtered.length === 0 ? (
        <SurfaceCard className="p-10 text-center space-y-3">
          <Trophy className="w-9 h-9 text-amber-500 mx-auto" />
          <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
            No Tournaments Found
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Try clearing your search filter or launch a brand new tournament in Official or Sandbox mode.
          </p>
          <Button variant="primary" size="sm" onClick={() => setCreateModalOpen(true)}>
            Create First Tournament
          </Button>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((cup, idx) => (
            <SurfaceCard
              key={cup.id}
              hoverLift
              delay={Math.min(0.24, idx * 0.04)}
              className="p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(cup.shortCode).catch(() => {});
                      pushToast('info', `Copied Cup ID: ${cup.shortCode}`);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl nm-chip-btn font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45] cursor-pointer"
                  >
                    ID: {cup.shortCode}
                    <Copy className="w-3 h-3" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    {cup.isSandbox && (
                      <StatusBadge tone="violet">
                        <Sparkles className="w-3 h-3" />
                        Demo
                      </StatusBadge>
                    )}
                    <StatusBadge
                      tone={
                        cup.status === 'ACTIVE'
                          ? 'emerald'
                          : cup.status === 'COMPLETED'
                          ? 'amber'
                          : 'indigo'
                      }
                    >
                      {cup.status}
                    </StatusBadge>
                  </div>
                </div>

                <div>
                  <h2 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white leading-snug line-clamp-2">
                    {cup.title}
                  </h2>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mt-1">
                    Organizer: <span className="text-slate-700 dark:text-slate-200">{cup.organizerName}</span>
                  </p>
                </div>

                {cup.description && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {cup.description}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge tone="indigo">
                    {getCompetitionLabel(cup.competitionType)}
                  </StatusBadge>
                  <StatusBadge tone="violet">
                    {cup.teamSize || 5}v{cup.teamSize || 5}
                  </StatusBadge>
                  <StatusBadge tone="slate">
                    {cup.format === 'group_knockout' ? 'Group + KO' : 'Knockout'}
                  </StatusBadge>
                  <StatusBadge tone={cup.entryType === 'invited' ? 'amber' : 'emerald'}>
                    {cup.entryType === 'invited' ? (
                      <>
                        <Lock className="w-3 h-3" /> Invited
                      </>
                    ) : (
                      <>
                        <Globe className="w-3 h-3" /> Public
                      </>
                    )}
                  </StatusBadge>
                  {cup.prizePool && <StatusBadge tone="amber">{cup.prizePool}</StatusBadge>}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                  <Users className="w-3.5 h-3.5 text-indigo-500 dark:text-[#ff7a45]" />
                  {cup.registeredCount}/{cup.maxSlots}
                </div>
                <Button size="sm" variant="primary" onClick={() => openTournamentHub(cup.id)}>
                  Open Cup Hub
                </Button>
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}
    </div>
  );
}
