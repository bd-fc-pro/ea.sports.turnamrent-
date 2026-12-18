import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  Copy,
  Flame,
  Lock,
  LogIn,
  Search,
  SlidersHorizontal,
  TrendingUp,
  Trophy,
  Unlock,
  UserCheck,
} from 'lucide-react';
import { NavTab } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import {
  formatMoney,
  getClubSquadCount,
  getHighestValuePlayer,
  getTopScorer,
  sortStandings,
} from '../utils/leagueEngine';
import { BrandLogo } from '../components/BrandLogo';
import { ClubCrest } from '../components/ClubCrest';
import { BadgeTone, Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';
import HERO_IMG from '../assets/images/hero_esports_arena_1796960863541.jpg';
import TROPHY_IMG from '../assets/images/trophy_champions_cup_1796960866401.jpg';

interface ArenaHomeViewProps {
  onNavigate: (tab: NavTab, matchId?: string) => void;
}

export function ArenaHomeView({ onNavigate }: ArenaHomeViewProps) {
  const {
    state,
    userClub,
    authUser,
    canManageSystem,
    canManageTournaments,
    needsProfileSetup,
    setAuthModalOpen,
    setProfileModalOpen,
    pushToast,
  } = useLeague();
  const { allTournaments, openTournamentHub, setCreateModalOpen } = useTournaments();
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [trophyImgFailed, setTrophyImgFailed] = useState(false);
  const [cupSearch, setCupSearch] = useState('');

  const searchResults = useMemo(() => {
    const q = cupSearch.trim().toLowerCase();
    if (!q) return [];
    return allTournaments
      .filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.organizerName.toLowerCase().includes(q) ||
          t.shortCode.toLowerCase().includes(q)
      )
      .slice(0, 5);
  }, [allTournaments, cupSearch]);

  const standings = sortStandings(state.clubs);
  const topClub = standings[0];
  const mvpPlayer = getHighestValuePlayer(state.players);
  const mvpClub = mvpPlayer?.clubId ? state.clubs.find((c) => c.id === mvpPlayer.clubId) : null;
  const goldenBoot = getTopScorer(state.players);
  const goldenBootClub = goldenBoot?.clubId
    ? state.clubs.find((c) => c.id === goldenBoot.clubId)
    : null;

  const completedMatches = [...state.matches]
    .filter((m) => m.status === 'COMPLETED')
    .sort((a, b) => b.matchday - a.matchday || b.id.localeCompare(a.id))
    .slice(0, 6);

  const upcomingMatches = state.matches
    .filter((m) => m.status === 'UPCOMING')
    .sort((a, b) => a.matchday - b.matchday)
    .slice(0, 3);

  const getClub = (id: string) => state.clubs.find((c) => c.id === id);

  return (
    <div className="space-y-7">
      {/* Quick Search & Profile Onboarding Strip */}
      <section className="space-y-3">
        <div className="relative">
          <div className="nm-flat rounded-[1.75rem] p-2.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cupSearch}
                onChange={(e) => setCupSearch(e.target.value)}
                placeholder="Find your tournament by Title, Organizer, or ID (e.g. BDFP2026)..."
                className="w-full h-11 pl-11 pr-4 rounded-2xl nm-input text-xs sm:text-sm font-semibold"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button size="sm" variant="secondary" onClick={() => onNavigate('tournaments')}>
                <Award className="w-3.5 h-3.5" />
                All Cups ({allTournaments.length})
              </Button>
              {canManageTournaments && (
                <Button size="sm" variant="primary" onClick={() => setCreateModalOpen(true)}>
                  Host Cup
                </Button>
              )}
            </div>
          </div>

          {searchResults.length > 0 && (
            <div className="absolute left-0 right-0 mt-2 solid-modal rounded-[1.75rem] p-3 z-30 space-y-2">
              {searchResults.map((cup) => (
                <div
                  key={cup.id}
                  className="p-3 rounded-2xl nm-inset flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(cup.shortCode).catch(() => {});
                          pushToast('info', `Copied ID: ${cup.shortCode}`);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45] cursor-pointer"
                      >
                        ID: {cup.shortCode}
                        <Copy className="w-2.5 h-2.5" />
                      </button>
                      <StatusBadge tone={cup.status === 'ACTIVE' ? 'emerald' : 'indigo'}>
                        {cup.status}
                      </StatusBadge>
                      <StatusBadge tone={cup.entryType === 'invited' ? 'amber' : 'slate'}>
                        {cup.entryType === 'invited' ? (
                          <>
                            <Lock className="w-2.5 h-2.5" /> INVITED
                          </>
                        ) : (
                          'PUBLIC'
                        )}
                      </StatusBadge>
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {cup.title}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Organizer: {cup.organizerName}
                    </div>
                  </div>
                  <Button
                    size="xs"
                    variant="primary"
                    onClick={() => {
                      setCupSearch('');
                      openTournamentHub(cup.id);
                    }}
                  >
                    Enter
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Profile Onboarding / Auth CTA Banner */}
        {!authUser ? (
          <div className="nm-flat rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-indigo-400/30 dark:border-[#ff7a45]/30">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/15 dark:bg-[#ff7a45]/15 text-indigo-600 dark:text-[#ff7a45] flex items-center justify-center shrink-0">
                <LogIn className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  Sign In for Official Cups & Cloud Sync
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Use Google or Email/Password to join official H2H brackets, submit scores, and sync your club across devices.
                </p>
              </div>
            </div>
            <Button size="sm" variant="primary" onClick={() => setAuthModalOpen(true)}>
              Sign In / Register
            </Button>
          </div>
        ) : needsProfileSetup ? (
          <div className="nm-flat rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-amber-400/45">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wider text-slate-900 dark:text-white">
                  Setup Your Competitive Profile
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add your FC Mobile In-Game Name, numeric UID, Team OVR, and WhatsApp/Messenger link before entering cups.
                </p>
              </div>
            </div>
            <Button size="sm" variant="premium" onClick={() => setProfileModalOpen(true)}>
              Setup Profile
            </Button>
          </div>
        ) : null}
      </section>
      {/* Animated 9s RGB Border Shell wrapping the Hero Arena Banner */}
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="rgb-border-shell"
      >
        <section className="relative rounded-[2.38rem] overflow-hidden bg-[#13162a] min-h-[300px] flex items-end">
          {!heroImgFailed ? (
            <img
              src={HERO_IMG}
              alt="BD FC PRO nocturnal esports football stadium arena"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#1d2042] via-[#171828] to-[#0f1120]" />
          )}

          {/* Deep Contrast Scrim (always dark over stadium photography for razor-sharp white copy in both modes) */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#101223]/95 via-[#13162b]/82 to-[#13162b]/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101223]/96 via-transparent to-[#101223]/35" />

          <div className="relative z-10 w-full p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-4 max-w-2xl">
              {/* Season, Matchday & Transfer Window Status Chips */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-[9.5px] font-black uppercase tracking-widest text-sky-300 backdrop-blur-md">
                  {state.seasonName}
                </span>
                <span className="inline-flex items-center px-3 py-1 rounded-xl bg-white/10 border border-white/15 text-[9.5px] font-black uppercase tracking-widest text-slate-200 backdrop-blur-md">
                  Matchday {state.currentMatchday}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-xl border text-[9.5px] font-black uppercase tracking-widest backdrop-blur-md ${
                    state.transferWindowOpen
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : 'bg-rose-500/20 border-rose-400/45 text-rose-300'
                  }`}
                >
                  {state.transferWindowOpen ? (
                    <Unlock className="w-3 h-3" />
                  ) : (
                    <Lock className="w-3 h-3" />
                  )}
                  Window {state.transferWindowOpen ? 'Open' : 'Closed'}
                </span>
              </div>

              <div className="flex items-center gap-3.5 sm:gap-4">
                <BrandLogo
                  variant="light"
                  className="h-12 sm:h-16 w-auto shrink-0 drop-shadow-[0_6px_18px_rgba(0,0,0,0.55)]"
                  alt="BD FC PRO emblem"
                />
                <h1 className="text-3xl sm:text-5xl font-black uppercase italic tracking-tighter text-white leading-[1.02]">
                  BD FC PRO{' '}
                  <span className="bg-gradient-to-r from-[#ff7a45] via-[#ec4899] to-[#a855f7] bg-clip-text text-transparent">
                    ARENA
                  </span>
                </h1>
              </div>

              <p className="text-sm text-slate-200/90 max-w-xl leading-relaxed">
                16-club · 7-player squad FC Mobile pro league powered by BD FC PRO Cloud. Every club starts with ৳5,000 to build its squad, appoint a Captain, and dominate live transfers.
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <Button variant="primary" size="md" onClick={() => onNavigate('market')}>
                  Transfer Market
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <button
                  type="button"
                  onClick={() => onNavigate('my-club')}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-black uppercase tracking-wider backdrop-blur-md transition-all active:scale-95 cursor-pointer"
                >
                  Manage {userClub.shortCode}
                </button>
                {canManageSystem && (
                  <button
                    type="button"
                    onClick={() => onNavigate('admin')}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-2xl bg-white/8 hover:bg-white/16 border border-white/15 text-slate-200 text-xs font-black uppercase tracking-wider backdrop-blur-md transition-all active:scale-95 cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Control Panel
                  </button>
                )}
              </div>
            </div>

            {/* Active Club Snapshot Glass Panel */}
            <div className="shrink-0 rounded-[1.75rem] border border-white/15 bg-[#191c34]/82 backdrop-blur-xl p-4 sm:p-5 min-w-[265px] shadow-2xl">
              <div className="flex items-center gap-3 pb-3.5 border-b border-white/10">
                <ClubCrest
                  shortCode={userClub.shortCode}
                  accentColor={userClub.accentColor}
                  size="md"
                />
                <div className="min-w-0">
                  <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    Your Active Club
                  </div>
                  <div className="text-base font-black uppercase italic tracking-tight text-white truncate leading-tight mt-0.5">
                    {userClub.name}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 pt-3.5 text-center">
                <div>
                  <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    Budget
                  </div>
                  <div className="font-mono text-sm font-extrabold text-emerald-400 tabular-nums mt-0.5">
                    {formatMoney(userClub.budget)}
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    Squad
                  </div>
                  <div className="font-mono text-sm font-extrabold text-white tabular-nums mt-0.5">
                    {getClubSquadCount(userClub)}/6
                  </div>
                </div>
                <div>
                  <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                    Points
                  </div>
                  <div className="font-mono text-sm font-extrabold text-sky-300 tabular-nums mt-0.5">
                    {userClub.points} pts
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </motion.div>

      {/* 3 Quick Summary KPI Cards */}
      <section aria-label="League leaders" className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Top Club */}
        <SurfaceCard hoverLift delay={0.04} className="p-5 flex items-center justify-between gap-4">
          <div className="space-y-2.5 min-w-0">
            <StatusBadge tone="amber">
              <Trophy className="w-3 h-3" />
              League Leader
            </StatusBadge>
            {topClub && (
              <>
                <div className="flex items-center gap-2.5">
                  <ClubCrest
                    shortCode={topClub.shortCode}
                    accentColor={topClub.accentColor}
                    size="sm"
                  />
                  <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 truncate">
                    {topClub.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  <span className="text-slate-900 dark:text-white font-extrabold">
                    {topClub.points} Pts
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {topClub.won}W-{topClub.drawn}D-{topClub.lost}L
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    GD {topClub.gf - topClub.ga >= 0 ? `+${topClub.gf - topClub.ga}` : topClub.gf - topClub.ga}
                  </span>
                </div>
              </>
            )}
          </div>
          <div className="w-16 h-16 rounded-2xl overflow-hidden nm-inset shrink-0">
            {!trophyImgFailed ? (
              <img
                src={TROPHY_IMG}
                alt="BD FC PRO championship trophy"
                referrerPolicy="no-referrer"
                onError={() => setTrophyImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-amber-500">
                <Trophy className="w-7 h-7" />
              </div>
            )}
          </div>
        </SurfaceCard>

        {/* Highest Market Value Player */}
        <SurfaceCard hoverLift delay={0.08} className="p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge tone="emerald">
              <TrendingUp className="w-3 h-3" />
              Top Market Value
            </StatusBadge>
            {mvpPlayer && (
              <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {mvpPlayer.ovr} OVR
              </span>
            )}
          </div>
          {mvpPlayer ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 truncate">
                  {mvpPlayer.name}
                </h2>
                <span className="font-mono text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                  {formatMoney(mvpPlayer.marketValue)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold truncate">{mvpClub ? mvpClub.name : 'Free Agent'}</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                  ▲ {formatMoney(Math.max(0, mvpPlayer.marketValue - mvpPlayer.baseValue))}
                </span>
              </div>
            </>
          ) : (
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              No players registered yet. Add players from the Control Panel.
            </div>
          )}
        </SurfaceCard>

        {/* Golden Boot Leader */}
        <SurfaceCard hoverLift delay={0.12} className="p-5 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge tone="violet">
              <Award className="w-3 h-3" />
              Golden Boot
            </StatusBadge>
            {goldenBoot && (
              <span className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                {goldenBoot.ovr} OVR
              </span>
            )}
          </div>
          {goldenBoot ? (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 truncate">
                  {goldenBoot.name}
                </h2>
                <span className="font-mono text-lg font-extrabold text-amber-600 dark:text-amber-300 tabular-nums shrink-0">
                  {goldenBoot.goals} {goldenBoot.goals === 1 ? 'Goal' : 'Goals'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold truncate">
                  {goldenBootClub ? goldenBootClub.name : 'Free Agent'}
                </span>
                <span className="font-mono font-bold text-slate-700 dark:text-slate-300 tabular-nums shrink-0">
                  {formatMoney(goldenBoot.marketValue)}
                </span>
              </div>
            </>
          ) : (
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              No goals scored yet this season.
            </div>
          )}
        </SurfaceCard>
      </section>

      {/* Main Split: Recent Results & Next Fixtures + Breaking Arena News */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* Recent Match Results */}
          <SurfaceCard delay={0.14} className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                  Live Ticker
                </span>
                <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                  Recent Match Results
                </h2>
              </div>
              <Button size="xs" variant="secondary" onClick={() => onNavigate('standings')}>
                Full Table
              </Button>
            </div>

            {completedMatches.length === 0 ? (
              <div className="nm-inset rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No completed matches yet. Record a matchday result in the Admin Hub.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80 dark:divide-white/10">
                {completedMatches.map((match) => {
                  const home = getClub(match.homeClubId);
                  const away = getClub(match.awayClubId);
                  if (!home || !away) return null;
                  return (
                    <div
                      key={match.id}
                      className="py-3.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 w-10 shrink-0 tabular-nums">
                          MD {match.matchday}
                        </span>
                        <div className="flex items-center justify-between sm:justify-start gap-2.5 flex-1 min-w-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:w-28 justify-end">
                            <span className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 truncate">
                              {home.shortCode}
                            </span>
                            <ClubCrest
                              shortCode={home.shortCode}
                              accentColor={home.accentColor}
                              size="sm"
                            />
                          </div>

                          <div className="nm-inset px-3 py-1.5 rounded-xl font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums shrink-0">
                            {match.homeScore} - {match.awayScore}
                          </div>

                          <div className="flex items-center gap-2 min-w-0 flex-1 sm:flex-initial sm:w-28">
                            <ClubCrest
                              shortCode={away.shortCode}
                              accentColor={away.accentColor}
                              size="sm"
                            />
                            <span className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-slate-100 truncate">
                              {away.shortCode}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-500 dark:text-slate-400 sm:text-right truncate max-w-full sm:max-w-[190px] font-medium">
                        {match.goalscorers.length > 0
                          ? match.goalscorers
                              .map(
                                (g) =>
                                  `${g.playerName.split(' ').slice(-1)[0]}${
                                    g.wasCaptain ? ' [C]' : ''
                                  }`
                              )
                              .join(', ')
                          : 'Goalless draw'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SurfaceCard>

          {/* Upcoming Matchday Preview */}
          {upcomingMatches.length > 0 && (
            <SurfaceCard delay={0.18} className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-violet-600 dark:text-violet-300">
                    Upcoming Slate
                  </span>
                  <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                    Next Matchday Schedule
                  </h2>
                </div>
                <StatusBadge tone="indigo">MD {upcomingMatches[0].matchday}</StatusBadge>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-white/10">
                {upcomingMatches.map((m) => {
                  const home = getClub(m.homeClubId);
                  const away = getClub(m.awayClubId);
                  if (!home || !away) return null;
                  return (
                    <div
                      key={m.id}
                      className="py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest
                          shortCode={home.shortCode}
                          accentColor={home.accentColor}
                          size="sm"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {home.shortCode}
                        </span>
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                          vs
                        </span>
                        <ClubCrest
                          shortCode={away.shortCode}
                          accentColor={away.accentColor}
                          size="sm"
                        />
                        <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {away.shortCode}
                        </span>
                      </div>
                      {canManageSystem ? (
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => onNavigate('admin', m.id)}
                        >
                          Simulate
                        </Button>
                      ) : (
                        <StatusBadge tone="slate">MD {m.matchday}</StatusBadge>
                      )}
                    </div>
                  );
                })}
              </div>
            </SurfaceCard>
          )}
        </div>

        {/* Right Column: Breaking Transfer & Market News Feed */}
        <SurfaceCard delay={0.16} className="lg:col-span-5 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                Live Wire
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-2">
                <Flame className="w-5 h-5 text-amber-500" />
                Breaking News
              </h2>
            </div>
            <StatusBadge tone="slate">{state.news.length} Updates</StatusBadge>
          </div>

          {state.news.length === 0 ? (
            <div className="nm-inset rounded-2xl p-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              No league news or transfer updates yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
              {state.news.map((item) => {
                const tone: BadgeTone =
                  item.type === 'TRANSFER'
                    ? 'indigo'
                    : item.type === 'MARKET'
                    ? 'emerald'
                    : item.type === 'WINDOW'
                    ? 'amber'
                    : 'violet';

                return (
                  <article
                    key={item.id}
                    className="nm-inset rounded-2xl p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <StatusBadge tone={tone}>{item.type}</StatusBadge>
                        <span className="text-[10px] font-bold text-slate-400">
                          {item.timestamp}
                        </span>
                      </div>
                      {item.highlightValue && (
                        <span className="font-mono text-xs font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {item.highlightValue}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-slate-100 leading-snug">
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
        </SurfaceCard>
      </section>
    </div>
  );
}
