import React, { useMemo } from 'react';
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
import { CLUB_CREST_PRESETS } from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { useTheme } from '../context/ThemeContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import { EsportsPlayerCard } from '../components/PlayerCard';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface ProfileViewProps {
  onNavigate: (tab: NavTab) => void;
}

export function ProfileView({ onNavigate }: ProfileViewProps) {
  const {
    state,
    userClub,
    authUser,
    userProfile,
    userRole,
    canManageSystem,
    canEditOwnProfile,
    cloudSynced,
    cloudBusy,
    activeShard,
    syncLoader,
    setAuthModalOpen,
    setProfileModalOpen,
    signOutAccount,
    saveLeagueToCloudNow,
  } = useLeague();
  const { myMatches, allClubTies, playerTournamentStatsMap } = useTournaments();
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

  // Resolve the user's official card data (merging UserProfile + any linked club player + live tournament stats)
  const profileCardData = useMemo(() => {
    const linkedPlayer = authUser
      ? state.players.find((p) => p.linkedUid === authUser.uid) || null
      : null;

    const preferredClubId =
      linkedPlayer?.clubId || userProfile?.clubId || userProfile?.selectedClubId || userClub.id;
    const clubObj = state.clubs.find((c) => c.id === preferredClubId) || null;
    const crestPreset =
      CLUB_CREST_PRESETS.find((c) => c.id === preferredClubId) || CLUB_CREST_PRESETS[0];

    const tStats = linkedPlayer ? playerTournamentStatsMap[linkedPlayer.id] : undefined;

    const ovr = userProfile?.ovr ?? linkedPlayer?.ovr ?? 108;
    const starRating =
      typeof userProfile?.starRating === 'number'
        ? userProfile.starRating
        : typeof linkedPlayer?.starRating === 'number'
        ? linkedPlayer.starRating
        : Math.max(10, Math.min(99, (tStats?.points ?? 0) + Math.max(0, ovr - 90)));

    const winRate =
      typeof userProfile?.winRate === 'number'
        ? userProfile.winRate
        : typeof linkedPlayer?.winRate === 'number'
        ? linkedPlayer.winRate
        : tStats && tStats.played > 0
        ? Math.round((tStats.won / tStats.played) * 100)
        : 85;

    const price =
      typeof userProfile?.playerPrice === 'number'
        ? userProfile.playerPrice
        : linkedPlayer?.marketValue ?? 500;

    return {
      fullName:
        userProfile?.displayName ||
        linkedPlayer?.name ||
        authUser?.displayName ||
        'BD FC PRO PLAYER',
      idName:
        userProfile?.inGameName ||
        linkedPlayer?.shortName ||
        authUser?.displayName ||
        'Arena_Guest',
      ovr,
      starRating,
      price,
      winRate,
      photoUrl: userProfile?.photoUrl || linkedPlayer?.photoUrl || null,
      clubId: clubObj?.id || crestPreset.id,
      clubShortCode: clubObj?.shortCode || crestPreset.shortCode,
      clubAccentColor: clubObj?.accentColor || crestPreset.accentColor,
      clubName: clubObj?.name || crestPreset.name,
      isCaptain: Boolean(clubObj && linkedPlayer && clubObj.captainId === linkedPlayer.id),
    };
  }, [authUser, playerTournamentStatsMap, state.clubs, state.players, userClub.id, userProfile]);

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            Official Player Card &amp; Identity
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Player Profile
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {canManageSystem
              ? 'Manage your official BD FC PRO identity, club assignment, role permissions, and sync status.'
              : 'View your official BD FC PRO trading card, club assignment, and arena role.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge tone={roleTone}>
            {authUser ? USER_ROLE_LABELS[userRole] : 'Guest Mode'}
          </StatusBadge>
          {canManageSystem && (
            <StatusBadge tone={cloudSynced ? 'emerald' : 'slate'}>
              {cloudSynced ? <Cloud className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
              {cloudSynced ? 'Cloud Synced' : syncLoader.cacheSource.replace('_', ' ')}
            </StatusBadge>
          )}
        </div>
      </div>

      {/* Main Identity Showcase: Official Esports Player Card + Account Controls */}
      <SurfaceCard className="p-5 sm:p-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Official Custom Esports Player Card */}
          <div className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[350px]">
              <EsportsPlayerCard
                fullName={profileCardData.fullName}
                idName={profileCardData.idName}
                ovr={profileCardData.ovr}
                starRating={profileCardData.starRating}
                price={profileCardData.price}
                winRate={profileCardData.winRate}
                photoUrl={profileCardData.photoUrl}
                clubId={profileCardData.clubId}
                clubShortCode={profileCardData.clubShortCode}
                clubAccentColor={profileCardData.clubAccentColor}
                clubName={profileCardData.clubName}
                isCaptain={profileCardData.isCaptain}
                canEditPhoto={canEditOwnProfile}
                onEditPhoto={canEditOwnProfile ? () => setProfileModalOpen(true) : undefined}
              />
            </div>
          </div>

          {/* Right: Account Summary, Actions, Stats & Social Links */}
          <div className="lg:col-span-7 space-y-5 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-slate-200/80 dark:border-white/10">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-2xl font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                    {profileCardData.fullName}
                  </h2>
                  {userProfile?.bdfcLeague && (
                    <StatusBadge tone="indigo">{userProfile.bdfcLeague}</StatusBadge>
                  )}
                </div>
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {authUser ? authUser.email : 'Sign in with Gmail to view your official player card & role'}
                  {userProfile?.inGameUID ? ` · UID ${userProfile.inGameUID}` : ''}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                  {authUser
                    ? USER_ROLE_DESCRIPTIONS[userRole]
                    : 'Sign in with your Gmail account. Master Admin assigns your role and manages official Player cards.'}
                </p>
              </div>
            </div>

            {authUser && !canEditOwnProfile && (
              <div className="px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs font-semibold text-amber-800 dark:text-amber-300 leading-snug">
                Your Player profile &amp; trading card stats are managed exclusively by Master Admin. You can view and download your official card at any time.
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              {authUser ? (
                <>
                  {canEditOwnProfile && (
                    <Button size="sm" variant="primary" onClick={() => setProfileModalOpen(true)}>
                      <UserCog className="w-4 h-4" />
                      {userProfile?.profileCompleted ? 'Edit My Profile' : 'Setup My Profile'}
                    </Button>
                  )}
                  {canManageSystem && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={cloudBusy}
                      onClick={() => saveLeagueToCloudNow()}
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${cloudBusy ? 'animate-spin' : ''}`} />
                      Sync Cloud
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => signOutAccount()}>
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </Button>
                </>
              ) : (
                <Button size="md" variant="primary" onClick={() => setAuthModalOpen(true)}>
                  <LogIn className="w-4 h-4" />
                  Sign In with Gmail
                </Button>
              )}
            </div>

            {/* Profile Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="nm-inset rounded-2xl p-3.5">
                <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                  Active Club
                </div>
                <div className="text-sm font-black uppercase italic text-slate-900 dark:text-white mt-1 truncate">
                  {userClub.name}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {getClubSquadCount(userClub)}/{MAX_SQUAD_SIZE} squad · {formatMoney(userClub.budget)}
                </div>
              </div>

              <div className="nm-inset rounded-2xl p-3.5">
                <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                  FC Mobile UID &amp; League
                </div>
                <div className="text-sm font-mono font-black text-indigo-600 dark:text-[#ff7a45] mt-1 tabular-nums truncate">
                  {userProfile?.inGameUID || 'Not Set'}
                </div>
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mt-0.5 truncate">
                  {userProfile?.bdfcLeague ||
                    (userProfile?.profileCompleted ? 'Verified Card' : 'Select BDFC League')}
                </div>
              </div>

              <div className="nm-inset rounded-2xl p-3.5">
                <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                  Tournament Feed
                </div>
                <div className="text-sm font-mono font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                  {myMatches.length} Matches · {allClubTies.length} Ties
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Active competitive fixtures
                </div>
              </div>

              {canManageSystem ? (
                <div className="nm-inset rounded-2xl p-3.5">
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
              ) : (
                <div className="nm-inset rounded-2xl p-3.5">
                  <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                    Account Access
                  </div>
                  <div className="text-sm font-black uppercase text-slate-900 dark:text-white mt-1 truncate">
                    {authUser ? USER_ROLE_LABELS[userRole] : 'Guest Mode'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {authUser
                      ? canEditOwnProfile
                        ? 'Profile self-edit enabled'
                        : 'Card managed by Master Admin'
                      : 'Sign in with Gmail'}
                  </div>
                </div>
              )}
            </div>

            {/* Contact & Social Details */}
            {authUser &&
              (userProfile?.fbUrl || userProfile?.whatsappNumber || userProfile?.leagueName) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {userProfile.fbUrl && (
                    <a
                      href={userProfile.fbUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nm-inset rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-indigo-600 dark:text-[#ff7a45] hover:underline"
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Globe className="w-4 h-4 shrink-0" />
                        Facebook
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  )}
                  {userProfile.whatsappNumber && (
                    <div className="nm-inset rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-xs font-mono font-bold text-slate-700 dark:text-slate-200">
                      <MessageCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                      <span className="truncate">{userProfile.whatsappNumber}</span>
                    </div>
                  )}
                  {userProfile.leagueName && (
                    <div className="nm-inset rounded-2xl px-3.5 py-2.5 flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <UserCheck className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="truncate">{userProfile.leagueName}</span>
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      </SurfaceCard>

      {/* Quick Workspace Shortcuts & Visual Theme */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SurfaceCard className="lg:col-span-8 p-6 space-y-4">
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
              Quick Navigation
            </span>
            <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
              League &amp; Match Shortcuts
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
