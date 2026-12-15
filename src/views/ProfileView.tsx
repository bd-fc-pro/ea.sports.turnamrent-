import React from 'react';
import {
  Cloud,
  CloudOff,
  ExternalLink,
  Globe,
  LogIn,
  LogOut,
  MessageCircle,
  Moon,
  RefreshCw,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Swords,
  Trophy,
  UserCheck,
  UserCog,
} from 'lucide-react';
import { NavTab } from '../types/league';
import { USER_ROLE_DESCRIPTIONS, USER_ROLE_LABELS } from '../types/infrastructure';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { useTheme } from '../context/ThemeContext';
import { formatMoney, getClubSquadCount } from '../utils/leagueEngine';
import { ClubCrest } from '../components/ClubCrest';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface ProfileViewProps {
  onNavigate: (tab: NavTab) => void;
}

export function ProfileView({ onNavigate }: ProfileViewProps) {
  const {
    userClub,
    authUser,
    userProfile,
    userRole,
    canManageSystem,
    cloudSynced,
    cloudBusy,
    activeShard,
    syncLoader,
    setAuthModalOpen,
    setProfileModalOpen,
    signOutAccount,
    saveLeagueToCloudNow,
  } = useLeague();
  const { myMatches, allClubTies } = useTournaments();
  const { theme, toggleTheme } = useTheme();

  const isControlRole = canManageSystem;

  const roleTone =
    userRole === 'SUPER_ADMIN'
      ? 'amber'
      : userRole === 'REFEREE'
      ? 'emerald'
      : userRole === 'CAPTAIN'
      ? 'violet'
      : 'indigo';

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            Account & Competitive Identity
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Player Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manage your FC Mobile identity, club assignment, role permissions, and sync settings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={roleTone}>
            {authUser ? USER_ROLE_LABELS[userRole] : 'Guest Mode'}
          </StatusBadge>
          <StatusBadge tone={cloudSynced ? 'emerald' : 'slate'}>
            {cloudSynced ? <Cloud className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
            {cloudSynced ? 'Cloud Synced' : syncLoader.cacheSource.replace('_', ' ')}
          </StatusBadge>
        </div>
      </div>

      {/* Main Identity Card */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-4 min-w-0">
            <ClubCrest
              shortCode={userClub.shortCode}
              accentColor={userClub.accentColor}
              size="lg"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                  {userProfile?.inGameName || authUser?.displayName || 'Arena Guest'}
                </h2>
                {userProfile?.ovr && (
                  <StatusBadge tone="amber">{userProfile.ovr} OVR</StatusBadge>
                )}
                {userProfile?.bdfcLeague && (
                  <StatusBadge tone="indigo">{userProfile.bdfcLeague}</StatusBadge>
                )}
              </div>
              <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {authUser ? authUser.email : 'Sign in to sync your profile across devices'}
                {userProfile?.inGameUID ? ` · UID ${userProfile.inGameUID}` : ''}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">
                {authUser
                  ? USER_ROLE_DESCRIPTIONS[userRole]
                  : 'Sign in with Google or Email to unlock official tournaments, cloud saves, and role controls.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {authUser ? (
              <>
                <Button size="sm" variant="primary" onClick={() => setProfileModalOpen(true)}>
                  <UserCog className="w-4 h-4" />
                  {userProfile?.profileCompleted ? 'Edit Profile' : 'Complete Setup'}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={cloudBusy}
                  onClick={() => saveLeagueToCloudNow()}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
                  Sync
                </Button>
                <Button size="sm" variant="outline" onClick={() => signOutAccount()}>
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </Button>
              </>
            ) : (
              <Button size="md" variant="primary" onClick={() => setAuthModalOpen(true)}>
                <LogIn className="w-4 h-4" />
                Sign In / Register
              </Button>
            )}
          </div>
        </div>

        {/* Profile Stats Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Active Club
            </div>
            <div className="text-sm font-black uppercase italic text-slate-900 dark:text-white mt-1 truncate">
              {userClub.name}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {getClubSquadCount(userClub)}/7 squad · {formatMoney(userClub.budget)}
            </div>
          </div>

          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              FC Mobile UID &amp; League
            </div>
            <div className="text-sm font-mono font-black text-indigo-600 dark:text-[#ff7a45] mt-1 tabular-nums">
              {userProfile?.inGameUID || 'Not Set'}
            </div>
            <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5 truncate">
              {userProfile?.bdfcLeague || (userProfile?.profileCompleted ? 'Verified Card' : 'Select BDFC League')}
            </div>
          </div>

          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              H2H & 5v5 Feed
            </div>
            <div className="text-sm font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              {myMatches.length} Cup · {allClubTies.length} Ties
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Active competitive fixtures
            </div>
          </div>

          <div className="nm-inset rounded-2xl p-4">
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Database Shard
            </div>
            <div className="text-sm font-black uppercase text-slate-900 dark:text-white mt-1 truncate">
              {activeShard.name}
            </div>
            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {activeShard.projectId}
            </div>
          </div>
        </div>

        {/* Contact & Social Details */}
        {authUser && (userProfile?.fbUrl || userProfile?.whatsappNumber || userProfile?.leagueName) && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            {userProfile.fbUrl && (
              <a
                href={userProfile.fbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="nm-inset rounded-2xl px-4 py-3 flex items-center justify-between gap-2 text-xs font-bold text-indigo-600 dark:text-[#ff7a45] hover:underline"
              >
                <span className="inline-flex items-center gap-2 truncate">
                  <Globe className="w-4 h-4 shrink-0" />
                  Facebook / Messenger
                </span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            )}
            {userProfile.whatsappNumber && (
              <div className="nm-inset rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
                <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                <span className="truncate">{userProfile.whatsappNumber}</span>
              </div>
            )}
            {userProfile.leagueName && (
              <div className="nm-inset rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                <UserCheck className="w-4 h-4 text-amber-500 shrink-0" />
                <span className="truncate">{userProfile.leagueName}</span>
              </div>
            )}
          </div>
        )}
      </SurfaceCard>

      {/* Quick Workspace Shortcuts & Visual Theme */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SurfaceCard className="lg:col-span-8 p-6 space-y-4">
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
              Quick Navigation
            </span>
            <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
              League & Match Shortcuts
            </h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Button size="sm" variant="secondary" onClick={() => onNavigate('my-matches')}>
              <Swords className="w-4 h-4" />
              My Matches
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('standings')}>
              <Trophy className="w-4 h-4" />
              League Table
            </Button>
            <Button size="sm" variant="secondary" onClick={() => onNavigate('market')}>
              <ShoppingBag className="w-4 h-4" />
              Market
            </Button>
            <Button
              size="sm"
              variant={isControlRole ? 'primary' : 'secondary'}
              onClick={() => onNavigate(isControlRole ? 'admin' : 'my-club')}
            >
              {isControlRole ? (
                <>
                  <SlidersHorizontal className="w-4 h-4" />
                  Control Panel
                </>
              ) : (
                <>
                  <Shield className="w-4 h-4" />
                  My Club
                </>
              )}
            </Button>
          </div>
        </SurfaceCard>

        <SurfaceCard className="lg:col-span-4 p-6 space-y-4">
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Preferences
            </span>
            <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
              Visual Theme
            </h3>
          </div>

          <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => theme !== 'light' && toggleTheme()}
              className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-indigo-600 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light NM
            </button>
            <button
              type="button"
              onClick={() => theme !== 'dark' && toggleTheme()}
              className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'bg-gradient-to-r from-[#ff7a45] via-[#ec4899] to-[#8b5cf6] text-white shadow-md'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark Glass
            </button>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
