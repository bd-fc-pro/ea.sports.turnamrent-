import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bell, BellRing, CheckCheck, Trophy } from 'lucide-react';
import { NavTab } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { formatMoney } from '../utils/leagueEngine';
import { Button, StatusBadge } from './ui/Primitives';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function NotificationsDrawer({ open, onClose, onNavigate }: NotificationsDrawerProps) {
  const { state, userClub, pushToast } = useLeague();
  const {
    notifications,
    unreadNotifCount,
    hasMoreNotifications,
    loadingMoreNotifications,
    loadMoreNotifications,
    markNotificationRead,
    markAllNotificationsRead,
    openTournamentHub,
  } = useTournaments();

  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [browserPerm, setBrowserPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'default'
  );

  const pendingIncoming = state.offers.filter(
    (o) => o.toClubId === userClub.id && o.status === 'PENDING'
  );

  const visibleNotifs =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  const requestPushPerm = async () => {
    if (typeof Notification === 'undefined') {
      pushToast('info', 'Browser notifications are not supported in this view.');
      return;
    }
    try {
      const res = await Notification.requestPermission();
      setBrowserPerm(res);
      pushToast(
        res === 'granted' ? 'success' : 'info',
        res === 'granted' ? 'Desktop match alerts enabled!' : 'Notification permission unchanged.'
      );
    } catch {
      pushToast('info', 'Could not request browser notifications.');
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: 10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          className="absolute right-0 mt-3 w-[calc(100vw-2rem)] sm:w-96 solid-modal rounded-[2rem] p-5 z-50 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-indigo-500 dark:text-[#ff7a45]" />
                Arena Notifications
              </h3>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                {userClub.name} · H2H & Transfers
              </p>
            </div>
            <StatusBadge tone={unreadNotifCount + pendingIncoming.length > 0 ? 'amber' : 'emerald'}>
              {unreadNotifCount + pendingIncoming.length} Active
            </StatusBadge>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="nm-inset rounded-xl p-1 grid grid-cols-2 gap-1 flex-1">
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer ${
                  filter === 'all'
                    ? 'bg-white dark:bg-white/15 text-indigo-600 dark:text-white shadow-sm'
                    : 'text-slate-400'
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('unread')}
                className={`py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer ${
                  filter === 'unread'
                    ? 'bg-white dark:bg-white/15 text-indigo-600 dark:text-white shadow-sm'
                    : 'text-slate-400'
                }`}
              >
                Unread ({unreadNotifCount})
              </button>
            </div>

            {unreadNotifCount > 0 && (
              <Button size="xs" variant="outline" onClick={markAllNotificationsRead}>
                <CheckCheck className="w-3 h-3" />
                Clear
              </Button>
            )}
          </div>

          {/* Pending Club Transfer Bids */}
          {pendingIncoming.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                Incoming Transfer Bids ({pendingIncoming.length})
              </div>
              {pendingIncoming.slice(0, 2).map((offer) => {
                const player = state.players.find((p) => p.id === offer.playerId);
                const fromClub = state.clubs.find((c) => c.id === offer.fromClubId);
                if (!player || !fromClub) return null;
                return (
                  <div
                    key={offer.id}
                    className="p-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {fromClub.shortCode} bid for {player.shortName}
                      </div>
                      <div className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatMoney(offer.offerAmount)}
                      </div>
                    </div>
                    <Button
                      size="xs"
                      variant="primary"
                      onClick={() => {
                        onClose();
                        onNavigate('my-club');
                      }}
                    >
                      Review
                    </Button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Tournament & Match Notifications */}
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {visibleNotifs.length === 0 ? (
              <div className="nm-inset rounded-2xl p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                No match or tournament notifications right now.
              </div>
            ) : (
              visibleNotifs.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={async () => {
                    if (!n.read) await markNotificationRead(n.id);
                    onClose();
                    if (n.tournamentId) {
                      await openTournamentHub(n.tournamentId);
                    } else {
                      onNavigate('my-matches');
                    }
                  }}
                  className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                    n.read
                      ? 'bg-slate-100/70 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/10 opacity-80'
                      : 'bg-indigo-500/10 dark:bg-[#ff7a45]/12 border-indigo-400/40 dark:border-[#ff7a45]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <span className="inline-flex items-center gap-1 text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                      <Trophy className="w-3 h-3" />
                      {n.type.replace('_', ' ')}
                    </span>
                    {!n.read && (
                      <span className="w-2 h-2 rounded-full bg-rose-500" aria-label="Unread" />
                    )}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white leading-snug">
                    {n.title}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">
                    {n.message}
                  </div>
                </button>
              ))
            )}
            {hasMoreNotifications && (
              <Button
                size="xs"
                variant="secondary"
                fullWidth
                disabled={loadingMoreNotifications}
                onClick={loadMoreNotifications}
              >
                {loadingMoreNotifications ? 'Loading...' : 'Load Older Alerts'}
              </Button>
            )}
          </div>

          {browserPerm !== 'granted' && (
            <button
              type="button"
              onClick={requestPushPerm}
              className="w-full py-2 px-3 rounded-xl nm-chip-btn text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-500" />
              Enable Browser Push Alerts
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
