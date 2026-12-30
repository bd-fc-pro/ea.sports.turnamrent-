import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  ChevronRight,
  Copy,
  Lock,
  LogIn,
  Plus,
  Search,
  SlidersHorizontal,
  Trophy,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { NavTab } from '../types/league';
import { getCompetitionLabel } from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import {
  formatMoney,
  getClubSquadCount,
  getHighestValuePlayer,
  getTopScorer,
  MAX_SQUAD_SIZE,
  sortStandings,
  STARTING_BUDGET,
} from '../utils/leagueEngine';
import { BrandLogo } from '../components/BrandLogo';
import { ClubCrest } from '../components/ClubCrest';
import { Button } from '../components/ui/Primitives';
import HERO_IMG from '../assets/images/hero_esports_arena_1796960863541.jpg';

interface ArenaHomeViewProps {
  onNavigate: (tab: NavTab, matchId?: string) => void;
}

const NEWS_TYPE_META: Record<string, { label: string; colorClass: string }> = {
  TRANSFER: {
    label: 'Transfer',
    colorClass: 'text-indigo-600 dark:text-sky-400',
  },
  MARKET: {
    label: 'Market',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
  },
  WINDOW: {
    label: 'Window',
    colorClass: 'text-amber-600 dark:text-amber-400',
  },
  LEAGUE: {
    label: 'League',
    colorClass: 'text-violet-600 dark:text-violet-300',
  },
};

export function ArenaHomeView({ onNavigate }: ArenaHomeViewProps) {
  const {
    state,
    userClub,
    authUser,
    canManageSystem,
    canManageTournaments,
    needsProfileSetup,
    setUserClubId,
    setAuthModalOpen,
    setProfileModalOpen,
    pushToast,
  } = useLeague();
  const { allTournaments, openTournamentHub, setCreateModalOpen } = useTournaments();

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [cupSearch, setCupSearch] = useState('');
  const [fixtureTab, setFixtureTab] = useState<'recent' | 'upcoming'>('recent');

  const standings = useMemo(() => sortStandings(state.clubs), [state.clubs]);
  const topClub = standings[0];
  const topFiveClubs = standings.slice(0, 5);

  const mvpPlayer = useMemo(() => getHighestValuePlayer(state.players), [state.players]);
  const mvpClub = mvpPlayer?.clubId ? state.clubs.find((c) => c.id === mvpPlayer.clubId) : null;

  const goldenBoot = useMemo(() => getTopScorer(state.players), [state.players]);
  const goldenBootClub = goldenBoot?.clubId
    ? state.clubs.find((c) => c.id === goldenBoot.clubId)
    : null;

  const visibleTournaments = useMemo(() => {
    const q = cupSearch.trim().toLowerCase();
    const list = q
      ? allTournaments.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.organizerName.toLowerCase().includes(q) ||
            t.shortCode.toLowerCase().includes(q) ||
            getCompetitionLabel(t.competitionType).toLowerCase().includes(q)
        )
      : [...allTournaments].sort((a, b) => {
          const rank = (status: string) =>
            status === 'ACTIVE' ? 0 : status === 'REGISTRATION' ? 1 : 2;
          return rank(a.status) - rank(b.status) || (b.createdAtMs || 0) - (a.createdAtMs || 0);
        });
    return q ? list.slice(0, 6) : list.slice(0, 3);
  }, [allTournaments, cupSearch]);

  const completedMatches = useMemo(
    () =>
      [...state.matches]
        .filter((m) => m.status === 'COMPLETED')
        .sort((a, b) => b.matchday - a.matchday || b.id.localeCompare(a.id))
        .slice(0, 5),
    [state.matches]
  );

  const upcomingMatches = useMemo(
    () =>
      state.matches
        .filter((m) => m.status === 'UPCOMING')
        .sort((a, b) => a.matchday - b.matchday)
        .slice(0, 5),
    [state.matches]
  );

  const userClubSquadCount = getClubSquadCount(userClub);
  const getClub = (id: string) => state.clubs.find((c) => c.id === id);

  const handleOpenClub = (clubId: string) => {
    setUserClubId(clubId);
    onNavigate('my-club');
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* =====================================================================
          SECTION 1: EDITORIAL STADIUM HERO + INTEGRATED ACTIVE CLUB BAR
          ===================================================================== */}
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative overflow-hidden rounded-3xl bg-[#0e1222] text-white ring-1 ring-slate-900/10 dark:ring-white/10 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.55)]"
      >
        {/* Background Stadium Photography */}
        {!heroImgFailed ? (
          <img
            src={HERO_IMG}
            alt="BD FC PRO nocturnal football stadium arena"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-55"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#182040] via-[#11152b] to-[#0a0d1a]" />
        )}

        {/* Measured Contrast Scrim */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0b0e1c]/96 via-[#0d1124]/84 to-[#0d1124]/58" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0e1c]/95 via-transparent to-[#0b0e1c]/40" />

        {/* Two-Column Hero Content */}
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left Focal Block */}
          <div className="lg:col-span-7 xl:col-span-8 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              {/* Quiet Unboxed Season Metadata */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-300 tracking-wide">
                <span className="text-sky-300 font-semibold">{state.seasonName}</span>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span className="tabular-nums">Matchday {state.currentMatchday}</span>
                <span aria-hidden="true" className="text-white/30">
                  ·
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    state.transferWindowOpen ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {state.transferWindowOpen ? (
                    <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  Transfer Window {state.transferWindowOpen ? 'Open' : 'Closed'}
                </span>
              </div>

              {/* Brand Lockup & Display Title */}
              <div className="flex items-center gap-3.5 sm:gap-4">
                <BrandLogo
                  variant="light"
                  className="h-11 sm:h-14 w-auto shrink-0 drop-shadow-[0_6px_16px_rgba(0,0,0,0.5)]"
                  alt="BD FC PRO emblem"
                />
                <h1 className="font-arena-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white leading-[1.05] text-balance">
                  BD FC Pro Arena
                </h1>
              </div>

              <p className="text-sm sm:text-[15px] text-slate-300/95 max-w-xl leading-relaxed">
                16 official clubs competing across {MAX_SQUAD_SIZE}-player squads, live market
                signings, and multi-stage tournaments. Start with{' '}
                <span className="font-mono font-semibold text-white tabular-nums">
                  {formatMoney(STARTING_BUDGET)}
                </span>
                , assemble your lineup, and climb the championship table.
              </p>
            </div>

            {/* Clean Action Hierarchy: 1 Dominant Primary CTA + Crisp Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="md"
                onClick={() => onNavigate('market')}
                className="min-h-[44px] px-5"
              >
                Transfer Market
                <ArrowRight className="w-4 h-4" />
              </Button>

              <button
                type="button"
                onClick={() => onNavigate('my-club')}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-2xl bg-white/10 hover:bg-white/16 border border-white/18 text-white text-xs font-bold tracking-wide whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
              >
                Manage {userClub.shortCode}
              </button>

              {canManageSystem && (
                <button
                  type="button"
                  onClick={() => onNavigate('admin')}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-2xl text-slate-200 hover:text-white hover:bg-white/10 text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  Control Panel
                </button>
              )}
            </div>
          </div>

          {/* Right / Bottom Integrated Active Club Telemetry Panel (Hairline Separated) */}
          <div className="lg:col-span-5 xl:col-span-4 border-t lg:border-t-0 lg:border-l border-white/12 bg-white/[0.04] backdrop-blur-md p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <ClubCrest
                  shortCode={userClub.shortCode}
                  accentColor={userClub.accentColor}
                  clubId={userClub.id}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="text-[11px] font-medium text-slate-400">Your Active Club</div>
                  <div className="font-arena-display text-lg sm:text-xl font-bold text-white truncate leading-tight mt-0.5">
                    {userClub.name}
                  </div>
                  <div className="text-xs text-slate-400 truncate mt-0.5">
                    Manager: {userClub.managerName}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('my-club')}
                aria-label={`Open ${userClub.name} hub`}
                className="min-w-[40px] min-h-[40px] rounded-xl bg-white/8 hover:bg-white/16 border border-white/12 flex items-center justify-center text-slate-200 hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 divide-x divide-white/12 pt-4 border-t border-white/12">
              <div className="pr-3">
                <div className="text-[11px] text-slate-400 font-medium">Budget</div>
                <div className="font-mono text-base font-bold text-emerald-400 tabular-nums mt-1">
                  {formatMoney(userClub.budget)}
                </div>
              </div>
              <div className="px-3">
                <div className="text-[11px] text-slate-400 font-medium">Squad</div>
                <div className="font-mono text-base font-bold text-white tabular-nums mt-1">
                  {userClubSquadCount}/{MAX_SQUAD_SIZE}
                </div>
              </div>
              <div className="pl-3">
                <div className="text-[11px] text-slate-400 font-medium">Points</div>
                <div className="font-mono text-base font-bold text-sky-300 tabular-nums mt-1">
                  {userClub.points}
                </div>
              </div>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Conditional Account / Profile Onboarding Strip */}
      {!authUser ? (
        <section className="rounded-2xl bg-white dark:bg-[#1a1d32] border border-indigo-200/80 dark:border-white/12 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_6px_24px_-16px_rgba(15,23,42,0.16)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/12 dark:bg-[#ff7a45]/15 text-indigo-600 dark:text-[#ff7a45] flex items-center justify-center shrink-0">
              <LogIn className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Sign in for Official Cups & Cloud Sync
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Join H2H brackets, submit match results, and sync your club roster across devices.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => setAuthModalOpen(true)}
            className="min-h-[44px] shrink-0"
          >
            Sign In / Register
          </Button>
        </section>
      ) : needsProfileSetup ? (
        <section className="rounded-2xl bg-white dark:bg-[#1a1d32] border border-amber-300/70 dark:border-amber-400/30 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_6px_24px_-16px_rgba(15,23,42,0.16)]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Complete Your Competitive Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add your FC Mobile In-Game Name, numeric UID, and Team OVR to enter official cups.
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="premium"
            onClick={() => setProfileModalOpen(true)}
            className="min-h-[44px] shrink-0"
          >
            Setup Profile
          </Button>
        </section>
      ) : null}

      {/* =====================================================================
          SECTION 2: OFFICIAL TOURNAMENTS & INSTANT CUP FINDER
          ===================================================================== */}
      <section aria-label="Official tournaments" className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2">
              <span>Championships</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{allTournaments.length} Available</span>
            </div>
            <h2 className="font-arena-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white mt-0.5">
              Official Tournaments
            </h2>
          </div>

          {/* Inline Search + Compact Actions */}
          <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
            <div className="relative flex-1 md:w-64 min-w-[200px]">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={cupSearch}
                onChange={(e) => setCupSearch(e.target.value)}
                placeholder="Search title, organizer, or ID..."
                aria-label="Search tournaments"
                className="w-full h-11 pl-10 pr-9 rounded-xl bg-white dark:bg-[#1a1d32] border border-slate-200/90 dark:border-white/12 text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 dark:focus:border-[#ff7a45] transition-colors"
              />
              {cupSearch && (
                <button
                  type="button"
                  onClick={() => setCupSearch('')}
                  aria-label="Clear tournament search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {canManageTournaments && (
              <Button
                size="sm"
                variant="primary"
                onClick={() => setCreateModalOpen(true)}
                className="min-h-[44px]"
              >
                <Plus className="w-3.5 h-3.5" />
                Host Cup
              </Button>
            )}

            <button
              type="button"
              onClick={() => onNavigate('tournaments')}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200/90 dark:border-white/12 bg-white dark:bg-[#1a1d32] hover:border-indigo-400 dark:hover:border-[#ff7a45]/60 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
            >
              All Cups
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Tournament Cards Grid */}
        {visibleTournaments.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleTournaments.map((cup) => {
              const compLabel = getCompetitionLabel(cup.competitionType);
              const teamSize = cup.teamSize || 5;
              const statusColor =
                cup.status === 'ACTIVE'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : cup.status === 'REGISTRATION'
                  ? 'text-indigo-600 dark:text-sky-400'
                  : 'text-slate-500 dark:text-slate-400';
              const statusLabel =
                cup.status === 'ACTIVE'
                  ? 'Active'
                  : cup.status === 'REGISTRATION'
                  ? 'Registration Open'
                  : 'Completed';

              return (
                <article
                  key={cup.id}
                  onClick={() => openTournamentHub(cup.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openTournamentHub(cup.id);
                    }
                  }}
                  className="group rounded-2xl bg-white dark:bg-[#1a1d32] border border-slate-200/85 dark:border-white/10 p-5 flex flex-col justify-between gap-4 shadow-[0_8px_24px_-18px_rgba(15,23,42,0.18)] hover:border-indigo-400/70 dark:hover:border-[#ff7a45]/60 hover:-translate-y-0.5 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
                >
                  <div className="space-y-2.5">
                    {/* Unboxed Metadata Row */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 truncate">
                        {compLabel} · {teamSize}v{teamSize}
                      </span>
                      <span className={`font-semibold whitespace-nowrap shrink-0 ${statusColor}`}>
                        {statusLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-arena-display text-lg font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-[#ff7a45] transition-colors line-clamp-1">
                        {cup.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="truncate">By {cup.organizerName}</span>
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigator.clipboard?.writeText(cup.shortCode).catch(() => {});
                            pushToast('info', `Copied tournament ID: ${cup.shortCode}`);
                          }}
                          className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-indigo-600 dark:text-sky-400 hover:underline cursor-pointer"
                        >
                          {cup.shortCode}
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Footer Strip */}
                  <div className="pt-3.5 border-t border-slate-100 dark:border-white/8 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium tabular-nums truncate">
                      <span>
                        {cup.registeredCount}/{cup.maxSlots} Clubs
                      </span>
                      {cup.prizePool && (
                        <>
                          <span aria-hidden="true" className="text-slate-300 dark:text-white/20">
                            ·
                          </span>
                          <span className="text-amber-600 dark:text-amber-300 font-semibold truncate">
                            {cup.prizePool}
                          </span>
                        </>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-[#ff7a45] whitespace-nowrap shrink-0">
                      Enter Hub
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-white dark:bg-[#1a1d32] border border-slate-200/85 dark:border-white/10 px-5 py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-sm text-slate-600 dark:text-slate-300">
              {cupSearch
                ? `No tournaments found matching "${cupSearch}".`
                : 'No official tournaments created yet.'}
            </div>
            {cupSearch ? (
              <Button size="sm" variant="secondary" onClick={() => setCupSearch('')}>
                Clear Search
              </Button>
            ) : canManageTournaments ? (
              <Button size="sm" variant="primary" onClick={() => setCreateModalOpen(true)}>
                Host First Cup
              </Button>
            ) : null}
          </div>
        )}
      </section>

      {/* =====================================================================
          SECTION 3: SEASON HONOR ROLL (UNIFIED 3-COLUMN SURFACE)
          ===================================================================== */}
      <section
        aria-label="Season leaders"
        className="rounded-3xl bg-white dark:bg-[#1a1d32] border border-slate-200/85 dark:border-white/10 shadow-[0_10px_28px_-20px_rgba(15,23,42,0.18)] overflow-hidden"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 dark:divide-white/10">
          {/* 1. League Leader */}
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="text-left p-5 sm:p-6 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                League Leader
              </span>
              <span className="text-slate-400 font-mono tabular-nums">Rank #1</span>
            </div>

            {topClub ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <ClubCrest
                    shortCode={topClub.shortCode}
                    accentColor={topClub.accentColor}
                    clubId={topClub.id}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="font-arena-display text-lg font-bold text-slate-900 dark:text-white truncate">
                      {topClub.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      <span className="text-slate-900 dark:text-slate-100 font-bold">
                        {topClub.points} pts
                      </span>
                      {' · '}
                      {topClub.won}W-{topClub.drawn}D-{topClub.lost}L{' · '}
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        GD {topClub.gf - topClub.ga >= 0 ? `+${topClub.gf - topClub.ga}` : topClub.gf - topClub.ga}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Standings update after kickoff.
              </div>
            )}
          </button>

          {/* 2. Top Market Value */}
          <button
            type="button"
            onClick={() => onNavigate('market')}
            className="text-left p-5 sm:p-6 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Top Market Value
              </span>
              {mvpPlayer ? (
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {mvpPlayer.ovr} OVR
                </span>
              ) : (
                <span className="text-indigo-600 dark:text-sky-400 font-medium">Open Market</span>
              )}
            </div>

            {mvpPlayer ? (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-arena-display text-lg font-bold text-slate-900 dark:text-white truncate">
                    {mvpPlayer.name}
                  </div>
                  <span className="font-mono text-base font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                    {formatMoney(mvpPlayer.marketValue)}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="truncate">{mvpClub ? mvpClub.name : 'Free Agent'}</span>
                  <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                    +{formatMoney(Math.max(0, mvpPlayer.marketValue - mvpPlayer.baseValue))}
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <div className="font-arena-display text-base font-bold text-slate-800 dark:text-slate-100">
                  Market Awaiting Signings
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Add or sign players in the Transfer Market to track valuations.
                </div>
              </div>
            )}
          </button>

          {/* 3. Golden Boot */}
          <button
            type="button"
            onClick={() => onNavigate('standings')}
            className="text-left p-5 sm:p-6 hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors flex flex-col justify-between gap-3 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-violet-600 dark:text-violet-300">
                Golden Boot
              </span>
              {goldenBoot ? (
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {goldenBoot.ovr} OVR
                </span>
              ) : (
                <span className="font-mono text-slate-400 tabular-nums">0 Goals</span>
              )}
            </div>

            {goldenBoot ? (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="font-arena-display text-lg font-bold text-slate-900 dark:text-white truncate">
                    {goldenBoot.name}
                  </div>
                  <span className="font-mono text-base font-bold text-amber-600 dark:text-amber-300 tabular-nums shrink-0">
                    {goldenBoot.goals} {goldenBoot.goals === 1 ? 'Goal' : 'Goals'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="truncate">
                    {goldenBootClub ? goldenBootClub.name : 'Free Agent'}
                  </span>
                  <span className="font-mono tabular-nums shrink-0">
                    {formatMoney(goldenBoot.marketValue)}
                  </span>
                </div>
              </div>
            ) : (
              <div>
                <div className="font-arena-display text-base font-bold text-slate-800 dark:text-slate-100">
                  Race Opens on Matchday 1
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Top goalscorer updates automatically as match results are verified.
                </div>
              </div>
            )}
          </button>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: MATCHDAY CENTER (STANDINGS + FIXTURES) & LEAGUE WIRE
          ===================================================================== */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Mini Standings Table + Fixtures */}
        <div className="lg:col-span-7 space-y-6">
          {/* Top 5 Clubs Standings Snapshot */}
          <div className="rounded-3xl bg-white dark:bg-[#1a1d32] border border-slate-200/85 dark:border-white/10 shadow-[0_10px_28px_-20px_rgba(15,23,42,0.18)] overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-white/8 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Season Standings · Top 5 of {state.clubs.length}
                </div>
                <h2 className="font-arena-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  League Table
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('standings')}
                className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-indigo-600 dark:text-[#ff7a45] hover:bg-indigo-50 dark:hover:bg-white/5 inline-flex items-center gap-1 whitespace-nowrap transition-colors cursor-pointer"
              >
                Full Table
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-white/8 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    <th className="py-2.5 pl-5 sm:pl-6 pr-2 w-10">#</th>
                    <th className="py-2.5 px-2">Club</th>
                    <th className="py-2.5 px-2 text-center">P</th>
                    <th className="py-2.5 px-2 text-center hidden sm:table-cell">W-D-L</th>
                    <th className="py-2.5 px-2 text-center">GD</th>
                    <th className="py-2.5 pl-2 pr-5 sm:pr-6 text-right">PTS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/6">
                  {topFiveClubs.map((club, idx) => {
                    const gd = club.gf - club.ga;
                    const isUserClub = club.id === userClub.id;
                    return (
                      <tr
                        key={club.id}
                        onClick={() => handleOpenClub(club.id)}
                        className={`hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer ${
                          isUserClub ? 'bg-indigo-50/45 dark:bg-indigo-500/[0.07]' : ''
                        }`}
                      >
                        <td className="py-3 pl-5 sm:pl-6 pr-2 font-mono text-xs font-bold tabular-nums text-slate-400">
                          <span className={idx === 0 ? 'text-amber-500' : ''}>
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                        </td>
                        <td className="py-3 px-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <ClubCrest
                              shortCode={club.shortCode}
                              accentColor={club.accentColor}
                              clubId={club.id}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                                {club.name}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate sm:hidden font-mono tabular-nums">
                                {club.won}W-{club.drawn}D-{club.lost}L
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-2 text-center font-mono text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                          {club.played}
                        </td>
                        <td className="py-3 px-2 text-center font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums hidden sm:table-cell whitespace-nowrap">
                          {club.won}-{club.drawn}-{club.lost}
                        </td>
                        <td
                          className={`py-3 px-2 text-center font-mono text-xs font-semibold tabular-nums ${
                            gd > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : gd < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {gd > 0 ? `+${gd}` : gd}
                        </td>
                        <td className="py-3 pl-2 pr-5 sm:pr-6 text-right font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {club.points}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Matchday Fixtures & Results Module */}
          <div className="rounded-3xl bg-white dark:bg-[#1a1d32] border border-slate-200/85 dark:border-white/10 shadow-[0_10px_28px_-20px_rgba(15,23,42,0.18)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  Live Schedule & Scores
                </div>
                <h2 className="font-arena-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Matchday Center
                </h2>
              </div>

              {/* Interactive Segmented Control */}
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-white/[0.06] self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setFixtureTab('recent')}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    fixtureTab === 'recent'
                      ? 'bg-white dark:bg-[#262a46] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Results ({completedMatches.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFixtureTab('upcoming')}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    fixtureTab === 'upcoming'
                      ? 'bg-white dark:bg-[#262a46] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Upcoming ({upcomingMatches.length})
                </button>
              </div>
            </div>

            {fixtureTab === 'recent' ? (
              completedMatches.length === 0 ? (
                <div className="py-4 border-t border-slate-100 dark:border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                    No completed league results yet. Jump into an active tournament or log a matchday score.
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(canManageSystem ? 'admin' : 'tournaments')}
                    className="text-xs font-semibold text-indigo-600 dark:text-[#ff7a45] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                  >
                    {canManageSystem ? 'Open Control Panel →' : 'View Tournaments →'}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-white/8">
                  {completedMatches.map((match) => {
                    const home = getClub(match.homeClubId);
                    const away = getClub(match.awayClubId);
                    if (!home || !away) return null;
                    return (
                      <div
                        key={match.id}
                        className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <span className="font-mono text-[11px] font-semibold text-slate-400 w-10 shrink-0 tabular-nums">
                            MD {match.matchday}
                          </span>
                          <div className="flex items-center justify-between sm:justify-start gap-2.5 flex-1 min-w-0">
                            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:w-24 justify-end">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {home.shortCode}
                              </span>
                              <ClubCrest
                                shortCode={home.shortCode}
                                accentColor={home.accentColor}
                                clubId={home.id}
                                size="sm"
                              />
                            </div>

                            <div className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.08] font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                              {match.homeScore} – {match.awayScore}
                            </div>

                            <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:w-24">
                              <ClubCrest
                                shortCode={away.shortCode}
                                accentColor={away.accentColor}
                                clubId={away.id}
                                size="sm"
                              />
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {away.shortCode}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="text-xs text-slate-500 dark:text-slate-400 sm:text-right truncate max-w-full sm:max-w-[180px]">
                          {match.goalscorers.length > 0
                            ? match.goalscorers
                                .map(
                                  (g) =>
                                    `${g.playerName.split(' ').slice(-1)[0]}${
                                      g.wasCaptain ? ' (C)' : ''
                                    }`
                                )
                                .join(', ')
                            : 'Goalless draw'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : upcomingMatches.length === 0 ? (
              <div className="py-4 border-t border-slate-100 dark:border-white/8 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  No upcoming league fixtures scheduled right now.
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tournaments')}
                  className="text-xs font-semibold text-indigo-600 dark:text-[#ff7a45] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  Open Cup Fixtures →
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/8">
                {upcomingMatches.map((m) => {
                  const home = getClub(m.homeClubId);
                  const away = getClub(m.awayClubId);
                  if (!home || !away) return null;
                  return (
                    <div
                      key={m.id}
                      className="py-3.5 first:pt-1 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] font-semibold text-slate-400 w-10 shrink-0 tabular-nums">
                          MD {m.matchday}
                        </span>
                        <ClubCrest
                          shortCode={home.shortCode}
                          accentColor={home.accentColor}
                          clubId={home.id}
                          size="sm"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {home.shortCode}
                        </span>
                        <span className="text-xs text-slate-400 font-medium">vs</span>
                        <ClubCrest
                          shortCode={away.shortCode}
                          accentColor={away.accentColor}
                          clubId={away.id}
                          size="sm"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {away.shortCode}
                        </span>
                      </div>

                      {canManageSystem ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('tournaments')}
                          className="text-xs font-semibold text-indigo-600 dark:text-[#ff7a45] hover:underline whitespace-nowrap cursor-pointer"
                        >
                          Manage
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400 font-medium whitespace-nowrap">
                          Scheduled
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Editorial League Wire (Breaking News & Transfer Activity) */}
        <aside className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#1a1d32] border border-slate-200/85 dark:border-white/10 shadow-[0_10px_28px_-20px_rgba(15,23,42,0.18)] p-5 sm:p-6 space-y-4">
          <div className="flex items-end justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/8">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Transfers & Announcements
              </div>
              <h2 className="font-arena-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                League Wire
              </h2>
            </div>
            <span className="text-xs font-medium text-slate-400 tabular-nums whitespace-nowrap">
              {state.news.length} {state.news.length === 1 ? 'update' : 'updates'}
            </span>
          </div>

          {state.news.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <Trophy className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                No transfer activity or league headlines yet.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/8 max-h-[540px] overflow-y-auto pr-1">
              {state.news.map((item) => {
                const meta = NEWS_TYPE_META[item.type] || NEWS_TYPE_META.LEAGUE;
                return (
                  <article key={item.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className={`font-semibold ${meta.colorClass}`}>{meta.label}</span>
                        <span aria-hidden="true" className="text-slate-300 dark:text-white/25">
                          ·
                        </span>
                        <span className="text-slate-400 truncate">{item.timestamp}</span>
                      </div>
                      {item.highlightValue && (
                        <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                          {item.highlightValue}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                      {item.headline}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {item.detail}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </aside>
      </section>
    </div>
  );
}
