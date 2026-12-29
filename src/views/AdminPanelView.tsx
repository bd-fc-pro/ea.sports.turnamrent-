import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Building2,
  Cloud,
  Database,
  History,
  LayoutDashboard,
  Lock,
  Megaphone,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Unlock,
  Users,
} from 'lucide-react';
import { USER_ROLE_LABELS } from '../types/infrastructure';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import { AnnouncementsPanel } from '../components/AnnouncementsPanel';
import { ClubCrest } from '../components/ClubCrest';
import { DatabaseClusterPanel } from '../components/DatabaseClusterPanel';
import { PlayerManagementPanel } from '../components/PlayerManagementPanel';
import { RbacManagerPanel } from '../components/RbacManagerPanel';
import { Button, SurfaceCard } from '../components/ui/Primitives';

interface AdminPanelViewProps {
  preselectedMatchId?: string | null;
  onClearPreselectedMatch?: () => void;
}

type AdminSubTab = 'overview' | 'rbac' | 'players' | 'alerts' | 'cluster' | 'audit';

interface NavSectionItem {
  id: AdminSubTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'Operations' | 'System';
  badge?: string | number;
}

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
    canToggleWindow,
    canManageSystem,
    setAuthModalOpen,
    signInWithGoogle,
    saveLeagueToCloudNow,
    toggleTransferWindow,
    archiveCurrentSeason,
    auditLogs,
    undoAdminAuditLog,
    resetDemoData,
  } = useLeague();
  const { allTournaments, syncSelectedTournamentStats } = useTournaments();

  const [subTab, setSubTab] = useState<AdminSubTab>('overview');
  const [nextSeasonName, setNextSeasonName] = useState('Season 2 · 2026');
  const [archiving, setArchiving] = useState(false);
  const [confirmNewSeason, setConfirmNewSeason] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  // Clear any legacy preselected match ID silently
  useEffect(() => {
    if (preselectedMatchId) {
      onClearPreselectedMatch?.();
    }
  }, [onClearPreselectedMatch, preselectedMatchId]);

  const leagueMetrics = useMemo(() => {
    const totalPlayers = state.players.length;
    const freeAgents = state.players.filter((p) => p.clubId === null).length;
    const assignedPlayers = totalPlayers - freeAgents;
    const totalClubs = state.clubs.length;
    const totalCapacity = totalClubs * MAX_SQUAD_SIZE;
    const managedClubs = state.clubs.filter((c) => Boolean(c.ownerUid)).length;
    const totalTreasury = state.clubs.reduce((sum, c) => sum + (c.budget || 0), 0);
    const activeTournaments = allTournaments.filter((t) => t.status !== 'COMPLETED').length;

    return {
      totalPlayers,
      freeAgents,
      assignedPlayers,
      totalClubs,
      totalCapacity,
      managedClubs,
      totalTreasury,
      activeTournaments,
    };
  }, [allTournaments, state.clubs, state.players]);

  const navItems: NavSectionItem[] = useMemo(
    () => [
      {
        id: 'overview',
        label: 'Overview',
        description: 'System controls & club status',
        icon: LayoutDashboard,
        group: 'Operations',
      },
      {
        id: 'rbac',
        label: 'Roles & Access',
        description: 'Gmail roles, managers & profiles',
        icon: ShieldCheck,
        group: 'Operations',
      },
      {
        id: 'players',
        label: 'Player Pool',
        description: 'Roster, photos & market pricing',
        icon: Users,
        group: 'Operations',
        badge: leagueMetrics.totalPlayers,
      },
      {
        id: 'alerts',
        label: 'Global Alerts',
        description: 'League-wide announcements',
        icon: Megaphone,
        group: 'Operations',
      },
      {
        id: 'cluster',
        label: 'Database',
        description: 'Shards, sync & cache controls',
        icon: Database,
        group: 'System',
      },
      {
        id: 'audit',
        label: 'Season & Audit',
        description: 'Archives, stat sync & undo log',
        icon: History,
        group: 'System',
        badge: auditLogs.length > 0 ? auditLogs.length : undefined,
      },
    ],
    [auditLogs.length, leagueMetrics.totalPlayers]
  );

  const activeNavItem = navItems.find((item) => item.id === subTab) || navItems[0];

  if (!canManageSystem) {
    return (
      <SurfaceCard className="p-8 sm:p-10 text-center space-y-4 max-w-xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-wide text-amber-600 dark:text-amber-400">
            Restricted Area
          </p>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Master Admin Access Only
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
            Control Panel operations including User Roles, Player Pool, Database management, Global Alerts, and Season Archives are restricted exclusively to Master Admin.
          </p>
        </div>
        <div className="text-xs font-medium text-slate-500 dark:text-slate-400 pt-1">
          Current Role: <span className="font-bold text-slate-800 dark:text-slate-200">{authUser ? USER_ROLE_LABELS[userRole] : 'Guest (Player)'}</span>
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
    <div className="space-y-6">
      {/* Executive Header */}
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-white/10">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <span className="text-indigo-600 dark:text-[#ff7a45] font-bold">Master Admin</span>
            <span aria-hidden="true">/</span>
            <span>{activeNavItem.label}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            League Control Console
          </h1>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
            <span>{state.seasonName}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Matchday {state.currentMatchday}</span>
            <span aria-hidden="true">·</span>
            <span>{activeShard.name}</span>
            <span aria-hidden="true">·</span>
            <span>{syncLoader.cacheSource.replace('_', ' ')}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            size="sm"
            variant={state.transferWindowOpen ? 'outline' : 'success'}
            disabled={!canToggleWindow}
            onClick={toggleTransferWindow}
          >
            {state.transferWindowOpen ? (
              <>
                <Lock className="w-3.5 h-3.5" />
                Close Transfer Window
              </>
            ) : (
              <>
                <Unlock className="w-3.5 h-3.5" />
                Open Transfer Window
              </>
            )}
          </Button>
          {authUser ? (
            <Button
              size="sm"
              variant="primary"
              disabled={cloudBusy}
              onClick={saveLeagueToCloudNow}
            >
              <Cloud className="w-3.5 h-3.5" />
              {cloudBusy ? 'Syncing...' : 'Sync Cloud'}
            </Button>
          ) : (
            <Button size="sm" variant="primary" disabled={cloudBusy} onClick={signInWithGoogle}>
              <Cloud className="w-3.5 h-3.5" />
              Connect Cloud
            </Button>
          )}
        </div>
      </header>

      {/* Mobile & Tablet Horizontal Navigation */}
      <nav
        aria-label="Admin console sections"
        className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = subTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubTab(item.id)}
              className={`px-3.5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white shadow-sm'
                  : 'bg-white/75 dark:bg-white/[0.04] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-white/10 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className={`font-mono text-[10px] tabular-nums ${
                    active ? 'opacity-80' : 'text-slate-400'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Desktop Workspace Canvas: 240px Sidebar + Spacious Main Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
        {/* Left Navigation Rail */}
        <aside
          aria-label="Master Admin navigation"
          className="hidden lg:block sticky top-24 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 backdrop-blur-md p-3 space-y-5"
        >
          {(['Operations', 'System'] as const).map((group) => (
            <div key={group} className="space-y-1">
              <div className="px-3 pb-1 text-[11px] font-bold tracking-wide text-slate-400 dark:text-slate-500">
                {group}
              </div>
              {navItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const Icon = item.icon;
                  const active = subTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSubTab(item.id)}
                      className={`w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-white/[0.06] hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="text-xs font-bold truncate">{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                            active ? 'opacity-80' : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}

          {/* Quiet Session Summary Footer */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 px-3 space-y-1">
            <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
              Signed-in Admin
            </div>
            <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
              {authUser?.email || USER_ROLE_LABELS[userRole]}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">
              {cloudSynced ? 'Cloud Synced' : 'Local Mode'} · {state.transferWindowOpen ? 'Window Open' : 'Window Closed'}
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <div className="min-w-0 space-y-6">
          {subTab === 'overview' && (
            <div className="space-y-6">
              {/* 4-Column Executive KPI Strip */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Registered Players
                  </div>
                  <div className="font-mono text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {leagueMetrics.totalPlayers}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {leagueMetrics.assignedPlayers} in clubs · {leagueMetrics.freeAgents} free agents
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Clubs &amp; Managers
                  </div>
                  <div className="font-mono text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {leagueMetrics.totalClubs}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {leagueMetrics.managedClubs} assigned managers · max {MAX_SQUAD_SIZE}/club
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Transfer Window
                  </div>
                  <div
                    className={`text-2xl font-black tracking-tight ${
                      state.transferWindowOpen
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {state.transferWindowOpen ? 'Open' : 'Closed'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {leagueMetrics.activeTournaments} active tournaments
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-4 space-y-1.5">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    League Treasury
                  </div>
                  <div className="font-mono text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                    {formatMoney(leagueMetrics.totalTreasury)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {cloudSynced ? 'Firebase Synced' : 'Local Backup Mode'}
                  </div>
                </div>
              </div>

              {/* Core Operational Controls */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Transfer Window Governance
                      </h2>
                      <span
                        className={`text-xs font-bold ${
                          state.transferWindowOpen
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {state.transferWindowOpen ? 'Active · Open' : 'Locked · Closed'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      Closing the window immediately locks Free Agent signings, club transfer offers, sale listings, and player releases across the entire league.
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Squad cap enforced at {MAX_SQUAD_SIZE} players per club
                    </span>
                    <Button
                      size="sm"
                      variant={state.transferWindowOpen ? 'danger' : 'success'}
                      disabled={!canToggleWindow}
                      onClick={toggleTransferWindow}
                    >
                      {state.transferWindowOpen ? 'Close Window' : 'Open Window'}
                    </Button>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Cloud Sync &amp; League Reset
                      </h2>
                      <span
                        className={`text-xs font-bold ${
                          cloudSynced
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {cloudSynced ? 'Cloud Connected' : 'Local Only'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {cloudSynced && authUser
                        ? `Synchronized with Firebase Firestore (${authUser.email}) with automatic local backup.`
                        : 'Running on local browser storage. Sign in with your Master Admin Gmail to synchronize with Firebase Cloud Firestore.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200/70 dark:border-white/10">
                    <div className="flex items-center gap-2">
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
                          Push to Cloud
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => syncSelectedTournamentStats()}
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Sync Card Stats
                      </Button>
                    </div>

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
                            setConfirmReset(false);
                          }}
                        >
                          Confirm Reset
                        </Button>
                        <Button size="xs" variant="outline" onClick={() => setConfirmReset(false)}>
                          Cancel
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Workspace Shortcuts */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Administration Modules
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Jump directly to role assignments, player profiles, alerts, or system tools.
                    </p>
                  </div>
                </div>
                <div className="divide-y divide-slate-200/70 dark:divide-white/10">
                  {navItems
                    .filter((item) => item.id !== 'overview')
                    .map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSubTab(item.id)}
                          className="w-full px-5 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Icon className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-slate-900 dark:text-white">
                                {item.label}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {item.description}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-slate-400">
                            {item.badge !== undefined && (
                              <span className="font-mono text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                                {item.badge}
                              </span>
                            )}
                            <ArrowRight className="w-4 h-4" />
                          </div>
                        </button>
                      );
                    })}
                </div>
              </div>

              {/* Club Roster & Budget Directory */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <Building2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Club Capacity &amp; Budget Ledger
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Live roster counts (max {MAX_SQUAD_SIZE} players) and manager assignment status.
                      </p>
                    </div>
                  </div>
                  <Button size="xs" variant="outline" onClick={() => setSubTab('rbac')}>
                    Assign Managers
                  </Button>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/70 dark:border-white/10 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-5">Club</th>
                        <th className="py-3 px-4">Manager</th>
                        <th className="py-3 px-4 text-right">Squad</th>
                        <th className="py-3 px-5 text-right">Budget</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/60 dark:divide-white/5 text-xs">
                      {state.clubs.map((club) => {
                        const count = getClubSquadCount(club);
                        const isFull = count >= MAX_SQUAD_SIZE;
                        return (
                          <tr
                            key={club.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <td className="py-3 px-5">
                              <div className="flex items-center gap-2.5">
                                <ClubCrest
                                  shortCode={club.shortCode}
                                  accentColor={club.accentColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 dark:text-white truncate">
                                    {club.name}
                                  </div>
                                  <div className="text-[11px] text-slate-400 font-mono">
                                    {club.shortCode}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {club.managerName ? (
                                <span className="font-semibold text-slate-800 dark:text-slate-200">
                                  {club.managerName}
                                </span>
                              ) : (
                                <span className="text-slate-400">Unassigned</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              <span
                                className={
                                  isFull
                                    ? 'font-bold text-emerald-600 dark:text-emerald-400'
                                    : 'font-semibold text-slate-700 dark:text-slate-300'
                                }
                              >
                                {count}/{MAX_SQUAD_SIZE}
                              </span>
                            </td>
                            <td className="py-3 px-5 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                              {formatMoney(club.budget)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {subTab === 'rbac' && <RbacManagerPanel />}
          {subTab === 'players' && <PlayerManagementPanel />}
          {subTab === 'alerts' && <AnnouncementsPanel />}
          {subTab === 'cluster' && <DatabaseClusterPanel />}

          {subTab === 'audit' && (
            <div className="space-y-6">
              {/* Season Archive & Live Card Sync */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">
                        Season Archive &amp; Rollover
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        Save a permanent Hall of Fame record of{' '}
                        <strong className="text-slate-900 dark:text-white">{state.seasonName}</strong>{' '}
                        (Champion, Runner-Up, Golden Boot, MVP &amp; standings) or roll over into a fresh season.
                      </p>
                    </div>
                    <Archive className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="next-season-title"
                      className="block text-xs font-semibold text-slate-600 dark:text-slate-300"
                    >
                      Next Season Title
                    </label>
                    <input
                      id="next-season-title"
                      type="text"
                      value={nextSeasonName}
                      onChange={(e) => setNextSeasonName(e.target.value)}
                      placeholder="Season 2 · 2026"
                      className="w-full h-10 px-3.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-950/60 text-xs font-semibold text-slate-900 dark:text-white outline-none focus:border-indigo-500 dark:focus:border-[#ff7a45]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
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
                      Save Snapshot
                    </Button>

                    {!confirmNewSeason ? (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={archiving}
                        onClick={() => setConfirmNewSeason(true)}
                      >
                        Archive &amp; New Season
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
                </div>

                <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-bold text-slate-900 dark:text-white">
                          Live Tournament Stat Sync
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                          Recalculate and push all confirmed tournament leg results directly to Player Cards — updating Win Rate %, Star Rating, Form, and Card Tier automatically.
                        </p>
                      </div>
                      <RefreshCw className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45] shrink-0 mt-0.5" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10">
                    <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {(state.archives || []).length} Archived Seasons
                    </span>
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => syncSelectedTournamentStats()}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Sync Tournament Stats
                    </Button>
                  </div>
                </div>
              </div>

              {/* Admin Audit Log & Safe Undo */}
              <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      Admin Audit Log &amp; Safe Undo
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Accountability history for transfer window toggles, player edits, prize awards, and season archives.
                    </p>
                  </div>
                  <span className="font-mono text-xs font-semibold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                    {auditLogs.length} events
                  </span>
                </div>

                {auditLogs.length === 0 ? (
                  <div className="py-12 px-5 text-center text-xs text-slate-500 dark:text-slate-400">
                    No admin actions recorded yet. Actions taken inside the console will appear here with Safe Undo support.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-white/10 max-h-[460px] overflow-y-auto">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span
                              className={`font-bold ${
                                log.undone
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-indigo-600 dark:text-[#ff7a45]'
                              }`}
                            >
                              {log.action.replace(/_/g, ' ')}
                            </span>
                            {log.undone && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-bold text-amber-600 dark:text-amber-400">
                                  Undone
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {new Date(log.createdAtMs).toLocaleString()}
                            </span>
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white">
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
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
