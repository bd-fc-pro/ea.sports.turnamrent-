import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  Cloud,
  CloudOff,
  LogIn,
  LogOut,
  Menu,
  Moon,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { NavTab } from '../types/league';
import { USER_ROLE_LABELS } from '../types/infrastructure';
import { useLeague } from '../context/LeagueContext';
import { useTheme } from '../context/ThemeContext';
import { formatMoney, getClubSquadCount } from '../utils/leagueEngine';
import { ClubCrest } from './ClubCrest';
import { Button, StatusBadge } from './ui/Primitives';

interface TopNavProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  arena: 'BD FC PRO · ARENA',
  standings: 'TABLE & FIXTURES',
  market: 'TRANSFER MARKET',
  'my-club': 'MY CLUB SQUAD',
  admin: 'ADMIN MATCH HUB',
};

export function TopNav({ activeTab, onSelectTab }: TopNavProps) {
  const {
    state,
    userClub,
    authUser,
    userRole,
    activeShard,
    syncLoader,
    cloudSynced,
    cloudBusy,
    signInWithGoogle,
    signOutAccount,
    saveLeagueToCloudNow,
    forceRefreshFromCloud,
    setUserClubId,
  } = useLeague();
  const { theme, toggleTheme } = useTheme();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const pendingIncoming = state.offers.filter(
    (o) => o.toClubId === userClub.id && o.status === 'PENDING'
  );
  const unreadCount = pendingIncoming.length;

  return (
    <>
      <header className="fixed top-3.5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-1.5rem)] max-w-5xl">
        <div className="nm-flat rounded-full border-2 border-white/50 dark:border-white/15 px-3 sm:px-4 h-16 flex items-center justify-between gap-3">
          {/* Left: Pure White Rounded-Square Brand Icon Badge */}
          <button
            type="button"
            onClick={() => onSelectTab('arena')}
            aria-label="BD FC PRO Arena Home"
            className="flex items-center gap-2.5 shrink-0 cursor-pointer group focus-visible:outline-2 focus-visible:outline-indigo-500 rounded-2xl"
          >
            <div className="w-10 h-10 rounded-2xl logo-white-surface flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:scale-105 group-active:scale-95">
              <svg viewBox="0 0 36 38" className="w-6 h-6" aria-hidden="true">
                <path
                  d="M18 2 L33 7.5 V19 C33 28 26.5 33.8 18 36.5 C9.5 33.8 3 28 3 19 V7.5 Z"
                  fill="#0f172a"
                />
                <path
                  d="M18 5.5 L29.5 9.8 V18.8 C29.5 25.8 24.4 30.4 18 32.6 C11.6 30.4 6.5 25.8 6.5 18.8 V9.8 Z"
                  fill="url(#bdLogoGrad)"
                />
                <defs>
                  <linearGradient id="bdLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#ff7a45" />
                    <stop offset="52%" stopColor="#ec4899" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                </defs>
                <text
                  x="18"
                  y="22"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="11.5"
                  fontWeight="900"
                  fontStyle="italic"
                  fontFamily="Inter, sans-serif"
                >
                  BD
                </text>
              </svg>
            </div>
            <div className="hidden sm:flex flex-col text-left leading-none">
              <span className="text-[11px] font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                BD FC PRO
              </span>
              <span className="text-[9px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45] mt-0.5 tabular-nums">
                {userClub.shortCode} · {formatMoney(userClub.budget)}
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
          <div className="flex items-center gap-2 shrink-0">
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

              <AnimatePresence>
                {notifOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                    className="absolute right-0 mt-3 w-80 sm:w-96 solid-modal rounded-[2rem] p-5 z-50 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                          Arena Alerts
                        </h3>
                        <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                          {userClub.name}
                        </p>
                      </div>
                      <StatusBadge tone={unreadCount > 0 ? 'amber' : 'emerald'}>
                        {unreadCount > 0 ? `${unreadCount} Pending` : 'All Clear'}
                      </StatusBadge>
                    </div>

                    {pendingIncoming.length > 0 ? (
                      <div className="space-y-2">
                        {pendingIncoming.slice(0, 3).map((offer) => {
                          const player = state.players.find((p) => p.id === offer.playerId);
                          const fromClub = state.clubs.find((c) => c.id === offer.fromClubId);
                          if (!player || !fromClub) return null;
                          return (
                            <div
                              key={offer.id}
                              className="p-3 rounded-2xl bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                  {fromClub.shortCode} bid for {player.shortName}
                                </div>
                                <div className="text-[11px] font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                                  {formatMoney(offer.offerAmount)}
                                </div>
                              </div>
                              <Button
                                size="xs"
                                variant="primary"
                                onClick={() => {
                                  setNotifOpen(false);
                                  onSelectTab('my-club');
                                }}
                              >
                                Review
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {state.news.slice(0, 3).map((item) => (
                          <div
                            key={item.id}
                            className="p-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/8"
                          >
                            <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1">
                              <span>{item.type}</span>
                              <span>{item.timestamp}</span>
                            </div>
                            <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                              {item.headline}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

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
              aria-label="Open manager menu drawer"
              className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-[#ff7a45] cursor-pointer active:scale-95"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Solid Opaque Slide-Out Manager & Admin Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Club manager and league controls"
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
                      Active Manager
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

              {/* Admin Match Engine Quick Access */}
              <div className="p-4 rounded-[1.5rem] bg-indigo-50/80 dark:bg-white/[0.04] border border-indigo-200/70 dark:border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-700 dark:text-[#ff7a45]">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    League Admin Hub
                  </span>
                  <StatusBadge tone={state.transferWindowOpen ? 'emerald' : 'rose'}>
                    Window {state.transferWindowOpen ? 'Open' : 'Closed'}
                  </StatusBadge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Simulate Matchday {state.currentMatchday} fixtures, award prize payouts, and lock or open the Transfer Window.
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
                  Open Admin Panel
                </Button>
              </div>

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

              {/* Firebase Cloud Sync, Multi-DB Shard & Role */}
              <div className="space-y-2.5 p-4 rounded-[1.5rem] bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Cluster & Cache
                  </span>
                  <StatusBadge tone={cloudSynced ? 'emerald' : 'slate'}>
                    {cloudSynced ? <Cloud className="w-3 h-3" /> : <CloudOff className="w-3 h-3" />}
                    {cloudSynced ? 'Push Active' : syncLoader.cacheSource.replace('_', ' ')}
                  </StatusBadge>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge tone={userRole === 'SUPER_ADMIN' ? 'amber' : 'indigo'}>
                    {authUser ? USER_ROLE_LABELS[userRole] : 'Local Manager'}
                  </StatusBadge>
                  <StatusBadge tone="slate">{activeShard.name}</StatusBadge>
                </div>

                {authUser ? (
                  <div className="space-y-2.5">
                    <div className="text-xs text-slate-600 dark:text-slate-300 truncate">
                      Signed in as{' '}
                      <span className="font-bold text-slate-900 dark:text-white">
                        {authUser.displayName || authUser.email}
                      </span>
                    </div>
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
                  </div>
                ) : (
                  <Button
                    fullWidth
                    size="sm"
                    variant="primary"
                    disabled={cloudBusy}
                    onClick={() => {
                      signInWithGoogle();
                      setDrawerOpen(false);
                    }}
                  >
                    <LogIn className="w-4 h-4" />
                    Sign in with Google
                  </Button>
                )}
              </div>

              {/* 6-Club Switcher */}
              <div className="space-y-2.5 flex-1">
                <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Switch Club Manager ({state.clubs.length})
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
                              {count}/6 squad · {formatMoney(club.budget)}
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
