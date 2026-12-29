import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeftRight,
  Award,
  Bell,
  BellOff,
  BellRing,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Search,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sun,
  Swords,
  Trophy,
  UserCog,
  X,
} from 'lucide-react';
import { NavTab } from '../types/league';
import { USER_ROLE_LABELS } from '../types/infrastructure';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { useTheme } from '../context/ThemeContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import {
  getBrowserPushPermission,
  isBrowserPushEnabled,
  requestBrowserPushPermission,
  setBrowserPushPreference,
} from '../utils/browserPush';
import { BrandLogo } from './BrandLogo';
import { ClubCrest } from './ClubCrest';
import { NotificationsDrawer } from './NotificationsDrawer';
import { PWAInstallButton } from './PWAInstallButton';
import { Button, StatusBadge } from './ui/Primitives';

interface TopNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onOpenSearch?: () => void;
  onOpenH2H?: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  arena: 'BD FC PRO · HOME',
  tournaments: 'TOURNAMENTS',
  'my-matches': 'MY MATCHES',
  standings: 'TABLE & FIXTURES',
  market: 'TRANSFER MARKET',
  'my-club': 'CLUB & SQUAD',
  admin: 'CONTROL PANEL',
  profile: 'PLAYER PROFILE',
};

export function TopNav({ activeTab, onSelectTab, onOpenSearch, onOpenH2H }: TopNavProps) {
  const {
    state,
    userClub,
    authUser,
    userProfile,
    userRole,
    canManageSystem,
    canEditOwnProfile,
    activeShard,
    syncLoader,
    cloudSynced,
    cloudBusy,
    setAuthModalOpen,
    setProfileModalOpen,
    signOutAccount,
    saveLeagueToCloudNow,
    forceRefreshFromCloud,
    setUserClubId,
    pushToast,
  } = useLeague();
  const { unreadNotifCount } = useTournaments();
  const { theme, toggleTheme } = useTheme();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [pushPermission, setPushPermission] = useState(() => getBrowserPushPermission());
  const [pushEnabled, setPushEnabled] = useState(() => isBrowserPushEnabled());
  const notifRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);

  const handleToggleBrowserPush = async () => {
    if (pushPermission === 'unsupported') {
      pushToast('info', 'Browser push alerts are not supported on this device/browser.');
      return;
    }
    if (pushEnabled) {
      setBrowserPushPreference(false);
      setPushEnabled(false);
      pushToast('info', 'Browser push alerts paused.');
      return;
    }
    const perm = await requestBrowserPushPermission();
    setPushPermission(perm);
    if (perm === 'granted') {
      setBrowserPushPreference(true);
      setPushEnabled(true);
      pushToast('success', 'Browser push alerts enabled for matches, outbids & offers.');
    } else if (perm === 'denied') {
      setPushEnabled(false);
      pushToast('error', 'Browser notifications are blocked in site settings.');
    }
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    lastScrollYRef.current = Math.max(0, window.scrollY);
    const onScroll = () => {
      const currentY = Math.max(0, window.scrollY);
      if (drawerOpen || notifOpen || currentY <= 24) {
        setHeaderVisible(true);
        lastScrollYRef.current = currentY;
        return;
      }
      const delta = currentY - lastScrollYRef.current;
      if (delta > 6) {
        setHeaderVisible(false);
        lastScrollYRef.current = currentY;
      } else if (delta < -6) {
        setHeaderVisible(true);
        lastScrollYRef.current = currentY;
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [drawerOpen, notifOpen]);

  const pendingIncoming = state.offers.filter(
    (o) => o.toClubId === userClub.id && o.status === 'PENDING'
  );
  const unreadCount = pendingIncoming.length + unreadNotifCount;

  return (
    <>
      <header className="fixed top-3.5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-5xl pointer-events-none">
        <motion.div
          initial={false}
          animate={{
            y: headerVisible ? 0 : -96,
            opacity: headerVisible ? 1 : 0,
            scale: headerVisible ? 1 : 0.94,
          }}
          transition={{
            type: 'spring',
            stiffness: 280,
            damping: 26,
            mass: 0.85,
          }}
          className={`nm-flat rounded-full border-2 border-white/50 dark:border-white/15 px-3 sm:px-4 h-16 flex items-center justify-between gap-3 will-change-transform ${
            headerVisible ? 'pointer-events-auto' : 'pointer-events-none'
          }`}
        >
          {/* Left: Pure White Rounded-Square Brand Icon Badge */}
          <button
            type="button"
            onClick={() => onSelectTab('arena')}
            aria-label="BD FC PRO Arena Home"
            className="flex items-center gap-2.5 shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-indigo-500 rounded-2xl"
          >
            <div className="w-10 h-10 rounded-2xl logo-white-surface p-1 flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <BrandLogo variant="badge" className="w-full h-full" alt="BD FC PRO logo" />
            </div>
            <div className="hidden sm:flex flex-col text-left leading-none">
              <span className="text-[11px] font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                BD FC PRO
              </span>
              <span className="text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45] mt-0.5 tabular-nums">
                {userProfile?.inGameName || userClub.shortCode} · {formatMoney(userClub.budget)}
              </span>
            </div>
          </button>

          {/* Center: Uppercase Italic Title Flanked by Thin Hairline Dividers */}
          <div className="flex-1 min-w-0 flex items-center justify-center gap-2.5 sm:gap-4 px-1">
            <span
              aria-hidden="true"
              className="hidden xs:block h-px flex-1 max-w-12 bg-gradient-to-r from-transparent to-slate-300 dark:to-white/20"
            />
            <span className="text-xs sm:text-sm font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 truncate">
              {TAB_TITLES[activeTab]}
            </span>
            <span
              aria-hidden="true"
              className="hidden xs:block h-px flex-1 max-w-12 bg-gradient-to-l from-transparent to-slate-300 dark:to-white/20"
            />
          </div>

          {/* Right: Rounded-2xl Action Icon Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Global Quick Search Button */}
            {onOpenSearch && (
              <button
                type="button"
                onClick={onOpenSearch}
                aria-label="Global quick search"
                title="Quick Search (Ctrl+K)"
                className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-[#ff7a45] cursor-pointer active:scale-95"
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            {/* Notifications Popover Trigger */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications and transfer bids"
                aria-expanded={notifOpen}
                className="relative w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-[#ff7a45] cursor-pointer active:scale-95"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-gradient-to-r from-rose-500 to-orange-500 text-white text-[9px] font-black flex items-center justify-center shadow-md tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              <NotificationsDrawer
                open={notifOpen}
                onClose={() => setNotifOpen(false)}
                onNavigate={onSelectTab}
              />
            </div>

            {/* Native PWA Install Trigger (only visible when installable / iOS) */}
            <PWAInstallButton variant="icon" />

            {/* Dual Theme Toggle Button */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to Light Neumorphic Mode' : 'Switch to Dark Glass Mode'}
              title={theme === 'dark' ? 'Light Neumorphic Mode' : 'Dark Glass Mode'}
              className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-amber-500 dark:text-amber-300 cursor-pointer active:scale-95"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4 text-indigo-600" />}
            </button>

            {/* Menu Drawer Button */}
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu drawer"
              className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-[#ff7a45] cursor-pointer active:scale-95"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </motion.div>
      </header>

      {/* Solid Opaque Slide-Out Navigation & Role Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation and account controls"
            className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
          >
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 340, damping: 32 }}
              className="w-full max-w-sm h-full solid-modal rounded-l-[2.25rem] p-6 flex flex-col gap-5 overflow-y-auto"
            >
              {/* Drawer Header */}
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 dark:border-white/10">
                <div className="flex items-center gap-3">
                  <ClubCrest
                    shortCode={userClub.shortCode}
                    accentColor={userClub.accentColor}
                    size="md"
                  />
                  <div>
                    <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                      {authUser ? USER_ROLE_LABELS[userRole] : 'Guest Player'}
                    </div>
                    <div className="text-base font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
                      {userClub.name}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close drawer"
                  className="w-9 h-9 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Hub Navigation + Player Profile */}
              <div className="grid grid-cols-2 gap-2">
                <Button
                  size="sm"
                  variant={activeTab === 'standings' ? 'primary' : 'secondary'}
                  onClick={() => {
                    onSelectTab('standings');
                    setDrawerOpen(false);
                  }}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  League Table
                </Button>
                <Button
                  size="sm"
                  variant={activeTab === 'market' ? 'primary' : 'secondary'}
                  onClick={() => {
                    onSelectTab('market');
                    setDrawerOpen(false);
                  }}
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  Market
                </Button>
                <Button
                  size="sm"
                  variant={activeTab === 'tournaments' ? 'primary' : 'secondary'}
                  onClick={() => {
                    onSelectTab('tournaments');
                    setDrawerOpen(false);
                  }}
                >
                  <Award className="w-3.5 h-3.5" />
                  Tournaments
                </Button>
                <Button
                  size="sm"
                  variant={activeTab === 'my-matches' ? 'primary' : 'secondary'}
                  onClick={() => {
                    onSelectTab('my-matches');
                    setDrawerOpen(false);
                  }}
                >
                  <Swords className="w-3.5 h-3.5" />
                  My Matches
                </Button>
              </div>

              {/* H2H Comparator & Browser Push Alerts */}
              <div className="grid grid-cols-2 gap-2">
                {onOpenH2H && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenH2H();
                    }}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    H2H Compare
                  </Button>
                )}
                <Button
                  size="sm"
                  variant={pushEnabled ? 'primary' : 'outline'}
                  onClick={handleToggleBrowserPush}
                >
                  {pushEnabled ? <BellRing className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
                  {pushEnabled ? 'Push On' : 'Push Alerts'}
                </Button>
              </div>

              {authUser && canEditOwnProfile && (
                <Button
                  fullWidth
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setDrawerOpen(false);
                    setProfileModalOpen(true);
                  }}
                >
                  <UserCog className="w-3.5 h-3.5" />
                  {userProfile?.profileCompleted ? 'Edit My Profile' : 'Setup Official Profile'}
                </Button>
              )}

              {authUser && !canEditOwnProfile && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
                  Player profile & card updates are managed exclusively by Master Admin.
                </div>
              )}

              {/* Master Admin Exclusive Control Panel */}
              {canManageSystem && (
                <div className="p-4 rounded-[1.5rem] bg-indigo-50/80 dark:bg-white/[0.04] border border-indigo-200/70 dark:border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-700 dark:text-[#ff7a45]">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Master Admin Panel
                    </span>
                    <StatusBadge tone={state.transferWindowOpen ? 'emerald' : 'rose'}>
                      Window {state.transferWindowOpen ? 'Open' : 'Closed'}
                    </StatusBadge>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Full Master Admin access: Match Engine, Player Pool, Database & Cache, RBAC roles, and global alerts.
                  </p>
                  <Button
                    fullWidth
                    variant={activeTab === 'admin' ? 'premium' : 'primary'}
                    size="sm"
                    onClick={() => {
                      onSelectTab('admin');
                      setDrawerOpen(false);
                    }}
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Open Control Panel
                  </Button>
                </div>
              )}

              {/* Installable PWA App Card */}
              <PWAInstallButton variant="banner" onAfterClick={() => setDrawerOpen(false)} />

              {/* Appearance Switcher */}
              <div className="space-y-2">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Visual Theme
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
              </div>

              {/* Account & Role (Database Cluster & Cache strictly Master Admin only) */}
              <div className="space-y-2.5 p-4 rounded-[1.5rem] bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    {canManageSystem ? 'Cluster & Cache' : 'Account & Role'}
                  </span>
                  {canManageSystem && (
                    <StatusBadge tone={cloudSynced ? 'emerald' : 'slate'}>
                      {cloudSynced ? <Cloud className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
                      {cloudSynced ? 'Push Active' : syncLoader.cacheSource.replace('_', ' ')}
                    </StatusBadge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge
                    tone={
                      userRole === 'SUPER_ADMIN'
                        ? 'amber'
                        : userRole === 'REFEREE'
                        ? 'emerald'
                        : userRole === 'CAPTAIN'
                        ? 'violet'
                        : 'indigo'
                    }
                  >
                    {authUser ? USER_ROLE_LABELS[userRole] : 'Guest Mode'}
                  </StatusBadge>
                  {canManageSystem && (
                    <StatusBadge tone="slate">{activeShard.name}</StatusBadge>
                  )}
                </div>

                {authUser ? (
                  <div className="space-y-2.5">
                    <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      Signed in as{' '}
                      <span className="font-bold text-slate-900 dark:text-white">
                        {authUser.displayName || authUser.email}
                      </span>
                    </div>
                    {canManageSystem ? (
                      <div className="grid grid-cols-3 gap-1.5">
                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={cloudBusy}
                          onClick={() => saveLeagueToCloudNow()}
                        >
                          <RefreshCw className={`w-3 h-3 ${cloudBusy ? 'animate-spin' : ''}`} />
                          Push
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          disabled={cloudBusy}
                          onClick={() => forceRefreshFromCloud()}
                        >
                          Delta
                        </Button>
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => {
                            signOutAccount();
                            setDrawerOpen(false);
                          }}
                        >
                          <LogOut className="w-3 h-3" />
                          Exit
                        </Button>
                      </div>
                    ) : (
                      <Button
                        fullWidth
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          signOutAccount();
                          setDrawerOpen(false);
                        }}
                      >
                        <LogOut className="w-3 h-3" />
                        Sign Out
                      </Button>
                    )}
                  </div>
                ) : (
                  <Button
                    fullWidth
                    size="sm"
                    variant="primary"
                    disabled={cloudBusy}
                    onClick={() => {
                      setDrawerOpen(false);
                      setAuthModalOpen(true);
                    }}
                  >
                    <LogIn className="w-4 h-4" />
                    Sign In with Gmail
                  </Button>
                )}
              </div>

              {/* 16-Club Switcher */}
              <div className="space-y-2.5 flex-1">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Select Favorite Club ({state.clubs.length})
                </div>
                <div className="space-y-2">
                  {state.clubs.map((club) => {
                    const selected = club.id === userClub.id;
                    const count = getClubSquadCount(club);
                    return (
                      <button
                        key={club.id}
                        type="button"
                        onClick={() => {
                          setUserClubId(club.id);
                          setDrawerOpen(false);
                        }}
                        className={`w-full flex items-center justify-between gap-2.5 p-3 rounded-2xl text-left transition-all cursor-pointer border ${
                          selected
                            ? 'bg-indigo-500/10 dark:bg-[#ff7a45]/14 border-indigo-400/50 dark:border-[#ff7a45]/50'
                            : 'bg-slate-100/70 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/8 hover:border-indigo-300 dark:hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest
                            shortCode={club.shortCode}
                            accentColor={club.accentColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-extrabold text-slate-900 dark:text-slate-100 truncate">
                              {club.name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {count}/{MAX_SQUAD_SIZE} squad · {formatMoney(club.budget)}
                            </div>
                          </div>
                        </div>
                        {selected && <StatusBadge tone="indigo">Active</StatusBadge>}
                      </button>
                    );
                  })}
                </div>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
