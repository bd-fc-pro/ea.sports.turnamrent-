import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Cloud,
  Crown,
  Database,
  Dices,
  History,
  Lock,
  Megaphone,
  Minus,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Swords,
  TrendingUp,
  Unlock,
  Users,
} from 'lucide-react';
import { MatchImpactSummary, Player } from '../types/league';
import { USER_ROLE_LABELS } from '../types/infrastructure';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { formatMoney } from '../utils/leagueEngine';
import { AnnouncementsPanel } from '../components/AnnouncementsPanel';
import { ClubCrest } from '../components/ClubCrest';
import { DatabaseClusterPanel } from '../components/DatabaseClusterPanel';
import { PlayerManagementPanel } from '../components/PlayerManagementPanel';
import { RbacManagerPanel } from '../components/RbacManagerPanel';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface AdminPanelViewProps {
  preselectedMatchId?: string | null;
  onClearPreselectedMatch?: () => void;
}

type AdminSubTab = 'engine' | 'players' | 'cluster' | 'rbac' | 'alerts' | 'audit';

export function AdminPanelView({
  preselectedMatchId,
  onClearPreselectedMatch,
}: AdminPanelViewProps) {
  const {
    state,
    authUser,
    userRole,
    cloudSynced,
    cloudBusy,
    activeShard,
    syncLoader,
    canSimulateMatches,
    canToggleWindow,
    canManageSystem,
    setAuthModalOpen,
    signInWithGoogle,
    saveLeagueToCloudNow,
    toggleTransferWindow,
    recordMatchResult,
    archiveCurrentSeason,
    auditLogs,
    undoAdminAuditLog,
    resetDemoData,
  } = useLeague();
  const { syncSelectedTournamentStats } = useTournaments();

  const [subTab, setSubTab] = useState<AdminSubTab>('engine');
  const [nextSeasonName, setNextSeasonName] = useState('Season 2 · 2026');
  const [archiving, setArchiving] = useState(false);
  const [confirmNewSeason, setConfirmNewSeason] = useState(false);

  const upcomingMatches = useMemo(
    () =>
      state.matches
        .filter((m) => m.status === 'UPCOMING')
        .sort((a, b) => a.matchday - b.matchday || a.id.localeCompare(b.id)),
    [state.matches]
  );

  const [selectedFixtureId, setSelectedFixtureId] = useState<string>(
    preselectedMatchId || upcomingMatches[0]?.id || 'CUSTOM'
  );
  const [homeClubId, setHomeClubId] = useState<string>(state.clubs[0]?.id || '');
  const [awayClubId, setAwayClubId] = useState<string>(state.clubs[1]?.id || '');
  const [homeScore, setHomeScore] = useState<number>(2);
  const [awayScore, setAwayScore] = useState<number>(1);
  const [homeScorers, setHomeScorers] = useState<string[]>([]);
  const [awayScorers, setAwayScorers] = useState<string[]>([]);
  const [lastImpact, setLastImpact] = useState<MatchImpactSummary | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Sync preselected fixture from Standings / Arena Home
  useEffect(() => {
    if (preselectedMatchId) {
      const found = upcomingMatches.find((m) => m.id === preselectedMatchId);
      if (found) {
        setSelectedFixtureId(found.id);
        setSubTab('engine');
      }
      onClearPreselectedMatch?.();
    }
  }, [onClearPreselectedMatch, preselectedMatchId, upcomingMatches]);

  // Keep selectedFixtureId valid after a fixture completes
  useEffect(() => {
    if (
      selectedFixtureId !== 'CUSTOM' &&
      !upcomingMatches.some((m) => m.id === selectedFixtureId)
    ) {
      setSelectedFixtureId(upcomingMatches[0]?.id || 'CUSTOM');
    }
  }, [selectedFixtureId, upcomingMatches]);

  // Sync clubs when fixture selection changes
  useEffect(() => {
    if (selectedFixtureId !== 'CUSTOM') {
      const fixture = upcomingMatches.find((m) => m.id === selectedFixtureId);
      if (fixture) {
        setHomeClubId(fixture.homeClubId);
        setAwayClubId(fixture.awayClubId);
      }
    }
  }, [selectedFixtureId, upcomingMatches]);

  const homeClub = state.clubs.find((c) => c.id === homeClubId) || state.clubs[0];
  const awayClub =
    state.clubs.find((c) => c.id === awayClubId && c.id !== homeClub?.id) ||
    state.clubs.find((c) => c.id !== homeClub?.id) ||
    state.clubs[1];

  const homeActivePlayers = useMemo(
    () =>
      (homeClub?.activePlayerIds || [])
        .map((id) => state.players.find((p) => p.id === id))
        .filter((p): p is Player => Boolean(p)),
    [homeClub, state.players]
  );

  const awayActivePlayers = useMemo(
    () =>
      (awayClub?.activePlayerIds || [])
        .map((id) => state.players.find((p) => p.id === id))
        .filter((p): p is Player => Boolean(p)),
    [awayClub, state.players]
  );

  // Resize scorer arrays cleanly when scores or clubs change
  useEffect(() => {
    const defaultHome = homeClub?.captainId || homeActivePlayers[0]?.id || '';
    setHomeScorers((prev) => {
      const next: string[] = [];
      for (let i = 0; i < homeScore; i++) {
        const candidate = prev[i];
        next.push(
          candidate && homeActivePlayers.some((p) => p.id === candidate)
            ? candidate
            : defaultHome
        );
      }
      return next;
    });
  }, [homeActivePlayers, homeClub?.captainId, homeScore]);

  useEffect(() => {
    const defaultAway = awayClub?.captainId || awayActivePlayers[0]?.id || '';
    setAwayScorers((prev) => {
      const next: string[] = [];
      for (let i = 0; i < awayScore; i++) {
        const candidate = prev[i];
        next.push(
          candidate && awayActivePlayers.some((p) => p.id === candidate)
            ? candidate
            : defaultAway
        );
      }
      return next;
    });
  }, [awayActivePlayers, awayClub?.captainId, awayScore]);

  const handleAutoPickScorers = () => {
    const pickWeighted = (players: Player[], count: number): string[] => {
      if (players.length === 0) return [];
      const attackers = players.filter((p) => p.position === 'ATT' || p.position === 'MID');
      const pool = attackers.length > 0 ? attackers : players;
      return Array.from({ length: count }, () => pool[Math.floor(Math.random() * pool.length)].id);
    };
    setHomeScorers(pickWeighted(homeActivePlayers, homeScore));
    setAwayScorers(pickWeighted(awayActivePlayers, awayScore));
  };

  const handleSubmitMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!homeClub || !awayClub || homeClub.id === awayClub.id) return;

    const fixture =
      selectedFixtureId !== 'CUSTOM'
        ? upcomingMatches.find((m) => m.id === selectedFixtureId)
        : undefined;

    const res = recordMatchResult({
      matchId: fixture?.id,
      matchday: fixture ? fixture.matchday : state.currentMatchday,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      homeScore,
      awayScore,
      homeGoalScorerIds: homeScorers,
      awayGoalScorerIds: awayScorers,
    });

    if (res.ok && res.impact) {
      setLastImpact(res.impact);
    }
  };

  const previewHomePrize =
    (homeScore > awayScore ? 5 : homeScore === awayScore ? 2 : 0) + homeScore;
  const previewAwayPrize =
    (awayScore > homeScore ? 5 : homeScore === awayScore ? 2 : 0) + awayScore;

  if (!canManageSystem) {
    return (
      <SurfaceCard className="p-8 sm:p-10 text-center space-y-4 max-w-xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
            Restricted Area
          </span>
          <h1 className="text-2xl sm:text-3xl font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
            Master Admin Access Only
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Website Control Panel tools (Match Engine, Player Pool, Database, User Roles, and Global Alerts) are restricted exclusively to the Master Admin.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <StatusBadge tone="slate">
            Current Role: {authUser ? USER_ROLE_LABELS[userRole] : 'Guest (Player)'}
          </StatusBadge>
        </div>
        {!authUser && (
          <div className="pt-2">
            <Button size="sm" variant="primary" onClick={() => setAuthModalOpen(true)}>
              Sign In as Master Admin
            </Button>
          </div>
        )}
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-7">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            Master Admin Control Console
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Control Panel &amp; RBAC
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Master Admin controls website operations: Match Engine, Player Pool, Database &amp; Cache, User Role Assignments, and Global Alerts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={canManageSystem ? 'amber' : 'indigo'}>
            {authUser ? USER_ROLE_LABELS[userRole] : 'Guest Mode'}
          </StatusBadge>
          <StatusBadge tone="emerald">
            {activeShard.name} · {syncLoader.cacheSource.replace('_', ' ')}
          </StatusBadge>
          <StatusBadge tone="slate">Matchday {state.currentMatchday}</StatusBadge>
        </div>
      </div>

      {/* Console Section Switcher */}
      <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5 max-w-4xl">
        <button
          type="button"
          onClick={() => setSubTab('engine')}
          className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'engine'
              ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Swords className="w-3.5 h-3.5" />
          Match Engine
        </button>
        <button
          type="button"
          onClick={() => setSubTab('players')}
          className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'players'
              ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Player Pool
        </button>
        <button
          type="button"
          onClick={() => setSubTab('cluster')}
          className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'cluster'
              ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          Database
        </button>
        <button
          type="button"
          onClick={() => setSubTab('rbac')}
          className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'rbac'
              ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Master RBAC
        </button>
        <button
          type="button"
          onClick={() => setSubTab('alerts')}
          className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'alerts'
              ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Megaphone className="w-3.5 h-3.5" />
          Alerts
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            subTab === 'audit'
              ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-indigo-600 dark:text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          Audit &amp; Archive
        </button>
      </div>

      {subTab === 'players' && <PlayerManagementPanel />}
      {subTab === 'cluster' && <DatabaseClusterPanel />}
      {subTab === 'rbac' && <RbacManagerPanel />}
      {subTab === 'alerts' && <AnnouncementsPanel />}

      {subTab === 'audit' && (
        <div className="space-y-6">
          {/* Season Archive & Live Card Sync */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <SurfaceCard className="p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-amber-500">
                  <Archive className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                    Hall of Fame &amp; Rollover
                  </span>
                  <h2 className="text-lg font-black uppercase italic text-slate-900 dark:text-white leading-none">
                    Season Archive
                  </h2>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Save a permanent Hall of Fame record of{' '}
                <strong className="text-slate-900 dark:text-white">{state.seasonName}</strong>{' '}
                (Champion, Runner-Up, Golden Boot, MVP &amp; Top Standings). You can save a snapshot without resetting or archive and roll over into a fresh season.
              </p>

              <div className="space-y-2">
                <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Next Season Title (For Rollover)
                </label>
                <input
                  type="text"
                  value={nextSeasonName}
                  onChange={(e) => setNextSeasonName(e.target.value)}
                  placeholder="Season 2 · 2026"
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={archiving}
                  onClick={async () => {
                    setArchiving(true);
                    try {
                      await archiveCurrentSeason(undefined, false);
                    } finally {
                      setArchiving(false);
                    }
                  }}
                >
                  <Archive className="w-3.5 h-3.5" />
                  Save Hall of Fame Snapshot
                </Button>

                {!confirmNewSeason ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={archiving}
                    onClick={() => setConfirmNewSeason(true)}
                  >
                    Archive &amp; Launch New Season
                  </Button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="xs"
                      variant="danger"
                      disabled={archiving}
                      onClick={async () => {
                        setArchiving(true);
                        try {
                          await archiveCurrentSeason(nextSeasonName.trim() || 'New Season', true);
                          setConfirmNewSeason(false);
                        } finally {
                          setArchiving(false);
                        }
                      }}
                    >
                      Confirm Rollover
                    </Button>
                    <Button
                      size="xs"
                      variant="outline"
                      onClick={() => setConfirmNewSeason(false)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
            </SurfaceCard>

            <SurfaceCard className="p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
                  <RefreshCw className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                    Card Progression Engine
                  </span>
                  <h2 className="text-lg font-black uppercase italic text-slate-900 dark:text-white leading-none">
                    Live Tournament Stat Sync
                  </h2>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Synchronize all confirmed tournament player legs straight to Player Cards — recalculating live Win Rate %, Star Rating, Form pills, and Card Tier automatically.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => syncSelectedTournamentStats()}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync All Tournament Stats to Cards
                </Button>
                <StatusBadge tone="slate">
                  {(state.archives || []).length} Archived Seasons
                </StatusBadge>
              </div>
            </SurfaceCard>
          </div>

          {/* Admin Audit Log & Safe Undo */}
          <SurfaceCard className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                    Accountability Trail
                  </span>
                  <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white leading-none">
                    Admin Audit Log &amp; Safe Undo
                  </h2>
                </div>
              </div>
              <StatusBadge tone="indigo">{auditLogs.length} Events</StatusBadge>
            </div>

            {auditLogs.length === 0 ? (
              <div className="nm-inset rounded-2xl py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No admin actions recorded yet. Match updates, transfer window toggles, player edits, prize awards, and archives appear here with Safe Undo.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                {auditLogs.map((log) => (
                  <div
                    key={log.id}
                    className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <StatusBadge tone={log.undone ? 'slate' : 'indigo'}>
                          {log.action.replace(/_/g, ' ')}
                        </StatusBadge>
                        {log.undone && <StatusBadge tone="amber">UNDONE</StatusBadge>}
                        <span className="text-[10.5px] font-mono text-slate-400">
                          {new Date(log.createdAtMs).toLocaleString()}
                        </span>
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {log.summary}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        By {log.actorName}
                      </div>
                    </div>

                    {log.canUndo && !log.undone && (
                      <Button
                        size="xs"
                        variant="outline"
                        className="shrink-0"
                        onClick={() => undoAdminAuditLog(log.id)}
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Safe Undo
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      {subTab === 'engine' && (
        <>
          {/* Top Control Cards: Transfer Window + Cloud Sync & Demo Reset */}
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SurfaceCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                  state.transferWindowOpen
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                }`}
              >
                {state.transferWindowOpen ? (
                  <Unlock className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
              </div>
              <div>
                <h2 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                  Transfer Window
                </h2>
                <div className="mt-1">
                  <StatusBadge tone={state.transferWindowOpen ? 'emerald' : 'rose'}>
                    {state.transferWindowOpen ? 'Open' : 'Closed'}
                  </StatusBadge>
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Closing locks all Free Agent signings, transfer offers, player listings, and quick releases league-wide.
            </p>
          </div>

          <Button
            size="sm"
            variant={state.transferWindowOpen ? 'danger' : 'success'}
            disabled={!canToggleWindow}
            onClick={toggleTransferWindow}
            className="shrink-0"
          >
            {state.transferWindowOpen ? 'Close Window' : 'Open Window'}
          </Button>
        </SurfaceCard>

        <SurfaceCard className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl bg-indigo-500/12 dark:bg-sky-400/15 text-indigo-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                  Cloud Sync & Reset
                </h2>
                <div className="mt-1">
                  <StatusBadge tone={cloudSynced ? 'emerald' : 'slate'}>
                    {cloudSynced ? 'Firebase Synced' : 'Local Mode'}
                  </StatusBadge>
                </div>
              </div>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {cloudSynced && authUser
                ? `Synced to Firebase (${authUser.email}) with localStorage backup.`
                : 'Saved locally in your browser. Sign in with Google to sync to Firebase Cloud Firestore.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!authUser ? (
              <Button size="sm" variant="primary" disabled={cloudBusy} onClick={signInWithGoogle}>
                Sync Cloud
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                disabled={cloudBusy}
                onClick={saveLeagueToCloudNow}
              >
                Push Cloud
              </Button>
            )}

            {!confirmReset ? (
              <Button size="sm" variant="outline" onClick={() => setConfirmReset(true)}>
                <RotateCcw className="w-3.5 h-3.5" />
                Reset League
              </Button>
            ) : (
              <div className="flex items-center gap-1.5">
                <Button
                  size="xs"
                  variant="danger"
                  onClick={async () => {
                    await resetDemoData();
                    setLastImpact(null);
                    setConfirmReset(false);
                  }}
                >
                  Confirm
                </Button>
                <Button size="xs" variant="outline" onClick={() => setConfirmReset(false)}>
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </SurfaceCard>
      </section>

      {/* Main Match Simulator + Engine Impact Report */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <SurfaceCard className="lg:col-span-7 p-6">
          <form onSubmit={handleSubmitMatch} className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/10">
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                  Live Match Simulator
                </span>
                <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                  Record Match Result
                </h2>
              </div>
              <Button size="xs" variant="secondary" onClick={handleAutoPickScorers}>
                <Dices className="w-3.5 h-3.5" />
                Auto-Pick Scorers
              </Button>
            </div>

            {/* Fixture Picker */}
            <div className="space-y-2">
              <label
                htmlFor="fixture-select"
                className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
              >
                Match Fixture
              </label>
              <select
                id="fixture-select"
                value={selectedFixtureId}
                onChange={(e) => setSelectedFixtureId(e.target.value)}
                className="w-full h-14 px-4 rounded-2xl nm-input text-sm font-bold cursor-pointer"
              >
                {upcomingMatches.map((m) => {
                  const h = state.clubs.find((c) => c.id === m.homeClubId);
                  const a = state.clubs.find((c) => c.id === m.awayClubId);
                  return (
                    <option key={m.id} value={m.id}>
                      Matchday {m.matchday}: {h?.name} vs {a?.name}
                    </option>
                  );
                })}
                <option value="CUSTOM">Custom Exhibition / Extra League Match</option>
              </select>
            </div>

            {/* Club Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label
                  htmlFor="home-club-select"
                  className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                >
                  Home Club
                </label>
                <select
                  id="home-club-select"
                  value={homeClub?.id || ''}
                  disabled={selectedFixtureId !== 'CUSTOM'}
                  onChange={(e) => {
                    const nextHome = e.target.value;
                    setHomeClubId(nextHome);
                    if (nextHome === awayClubId) {
                      const alt = state.clubs.find((c) => c.id !== nextHome);
                      if (alt) setAwayClubId(alt.id);
                    }
                  }}
                  className="w-full h-14 px-4 rounded-2xl nm-input text-sm font-bold disabled:opacity-75 cursor-pointer"
                >
                  {state.clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.shortCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="away-club-select"
                  className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                >
                  Away Club
                </label>
                <select
                  id="away-club-select"
                  value={awayClub?.id || ''}
                  disabled={selectedFixtureId !== 'CUSTOM'}
                  onChange={(e) => setAwayClubId(e.target.value)}
                  className="w-full h-14 px-4 rounded-2xl nm-input text-sm font-bold disabled:opacity-75 cursor-pointer"
                >
                  {state.clubs
                    .filter((c) => c.id !== homeClub?.id)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.shortCode})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Inset Scoreboard with Tactile +/- Steppers */}
            {homeClub && awayClub && (
              <div className="nm-inset rounded-[1.75rem] p-5 grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-5">
                {/* Home Score */}
                <div className="flex flex-col items-center gap-3">
                  <div className="flex items-center gap-2">
                    <ClubCrest
                      shortCode={homeClub.shortCode}
                      accentColor={homeClub.accentColor}
                      size="sm"
                    />
                    <span className="text-base font-black uppercase italic text-slate-900 dark:text-white">
                      {homeClub.shortCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease home score"
                      onClick={() => setHomeScore((s) => Math.max(0, s - 1))}
                      className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-100 cursor-pointer active:scale-95"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-12 text-center font-mono text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                      {homeScore}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase home score"
                      onClick={() => setHomeScore((s) => Math.min(12, s + 1))}
                      className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-100 cursor-pointer active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <StatusBadge tone="emerald">
                    Prize +{formatMoney(previewHomePrize)}
                  </StatusBadge>
                </div>

                <div className="text-2xl font-black uppercase italic text-slate-400 text-center">
                  VS
                </div>

                {/* Away Score */}
                <div className="flex flex-col items-center gap-3">
                  <div className="flex items-center gap-2">
                    <ClubCrest
                      shortCode={awayClub.shortCode}
                      accentColor={awayClub.accentColor}
                      size="sm"
                    />
                    <span className="text-base font-black uppercase italic text-slate-900 dark:text-white">
                      {awayClub.shortCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease away score"
                      onClick={() => setAwayScore((s) => Math.max(0, s - 1))}
                      className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-100 cursor-pointer active:scale-95"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-12 text-center font-mono text-3xl font-black text-slate-900 dark:text-white tabular-nums">
                      {awayScore}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase away score"
                      onClick={() => setAwayScore((s) => Math.min(12, s + 1))}
                      className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-100 cursor-pointer active:scale-95"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  <StatusBadge tone="emerald">
                    Prize +{formatMoney(previewAwayPrize)}
                  </StatusBadge>
                </div>
              </div>
            )}

            {/* Goalscorer Pickers (Active 5 Only) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  {homeClub?.shortCode} Goalscorers (Active 5)
                </div>
                {homeScore === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No goals for {homeClub?.shortCode}.</p>
                ) : (
                  <div className="space-y-2">
                    {homeScorers.map((scorerId, idx) => (
                      <div key={`hs-${idx}`} className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-black text-slate-400 w-6">
                          #{idx + 1}
                        </span>
                        <select
                          value={scorerId}
                          onChange={(e) =>
                            setHomeScorers((prev) =>
                              prev.map((id, i) => (i === idx ? e.target.value : id))
                            )
                          }
                          aria-label={`Home goal ${idx + 1} scorer`}
                          className="flex-1 h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                        >
                          {homeActivePlayers.map((p) => {
                            const isCap = homeClub?.captainId === p.id;
                            return (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.ovr} OVR) {isCap ? '[C · +$2.25M]' : '(+$1.5M)'}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  {awayClub?.shortCode} Goalscorers (Active 5)
                </div>
                {awayScore === 0 ? (
                  <p className="text-xs text-slate-400 py-2">No goals for {awayClub?.shortCode}.</p>
                ) : (
                  <div className="space-y-2">
                    {awayScorers.map((scorerId, idx) => (
                      <div key={`as-${idx}`} className="flex items-center gap-2">
                        <span className="font-mono text-[10px] font-black text-slate-400 w-6">
                          #{idx + 1}
                        </span>
                        <select
                          value={scorerId}
                          onChange={(e) =>
                            setAwayScorers((prev) =>
                              prev.map((id, i) => (i === idx ? e.target.value : id))
                            )
                          }
                          aria-label={`Away goal ${idx + 1} scorer`}
                          className="flex-1 h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                        >
                          {awayActivePlayers.map((p) => {
                            const isCap = awayClub?.captainId === p.id;
                            return (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.ovr} OVR) {isCap ? '[C · +$2.25M]' : '(+$1.5M)'}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <Button
              type="submit"
              fullWidth
              size="lg"
              variant="primary"
              disabled={!canSimulateMatches}
            >
              <Play className="w-4 h-4" />
              {canSimulateMatches
                ? 'Submit Match & Run Engine'
                : `Restricted to Admin (${USER_ROLE_LABELS[userRole]})`}
            </Button>
          </form>
        </SurfaceCard>

        {/* Right: Post-Match Impact Report or Engine Rules */}
        <div className="lg:col-span-5 space-y-5">
          {lastImpact ? (
            <SurfaceCard className="p-6 border-emerald-400/45 dark:border-emerald-400/35 space-y-4">
              <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-5 h-5" />
                <h3 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
                  Match Impact Applied
                </h3>
              </div>

              <div className="nm-inset rounded-2xl p-4 space-y-2">
                <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white text-center">
                  {lastImpact.homeClubName} {lastImpact.homeScore} - {lastImpact.awayScore}{' '}
                  {lastImpact.awayClubName}
                </div>
                <div className="flex items-center justify-between text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 pt-2 border-t border-slate-200/80 dark:border-white/10 tabular-nums">
                  <span>Home +{formatMoney(lastImpact.homePrize)}</span>
                  <span>Away +{formatMoney(lastImpact.awayPrize)}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-emerald-500" />
                  Market Value Surges ({lastImpact.valueChanges.length})
                </div>
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {lastImpact.valueChanges.map((vc, idx) => (
                    <div
                      key={idx}
                      className="nm-inset rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                          {vc.isCaptain && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                          <span className="truncate">{vc.playerName}</span>
                          <span className="font-mono text-[10px] text-slate-400">
                            ({vc.clubShortCode})
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {vc.reason}
                        </div>
                      </div>
                      <div className="text-right font-mono shrink-0 tabular-nums">
                        <div className="text-emerald-600 dark:text-emerald-400 font-black">
                          +{formatMoney(vc.delta)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Now {formatMoney(vc.newValue)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </SurfaceCard>
          ) : (
            <SurfaceCard className="p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
                  <ShieldAlert className="w-4 h-4" />
                </div>
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                    Simulation Spec
                  </span>
                  <h3 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                    Engine Rules
                  </h3>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <div className="nm-inset rounded-2xl p-3.5">
                  <div className="font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    1. League Standings Update
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Awards 3 pts for a Win, 1 pt for a Draw, 0 for a Loss, updates GF/GA/GD, and appends Last 5 Form.
                  </p>
                </div>
                <div className="nm-inset rounded-2xl p-3.5">
                  <div className="font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    2. Automated Prize Money
                  </div>
                  <p className="text-emerald-600 dark:text-emerald-400 mt-1 font-mono font-bold">
                    Win: +৳500 · Draw: +৳200 · Goal: +৳100
                  </p>
                </div>
                <div className="nm-inset rounded-2xl p-3.5">
                  <div className="font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    3. Dynamic Market Value Growth
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Goalscorers gain{' '}
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      +৳150
                    </span>{' '}
                    per goal, or{' '}
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-300">
                      +৳225
                    </span>{' '}
                    (1.5x) if Captain [C]. Winning Active 5 players gain{' '}
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      +৳50
                    </span>{' '}
                    each.
                  </p>
                </div>
                <div className="nm-inset rounded-2xl p-3.5">
                  <div className="font-black uppercase tracking-tight text-slate-900 dark:text-white">
                    4. Arena News Feed Log
                  </div>
                  <p className="text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Publishes final scoreline, prize payouts, and top market value riser directly to Arena Home.
                  </p>
                </div>
              </div>
            </SurfaceCard>
          )}
        </div>
      </section>
        </>
      )}
    </div>
  );
}
