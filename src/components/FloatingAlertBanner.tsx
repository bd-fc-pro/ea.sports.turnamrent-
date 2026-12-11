import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, Megaphone, Radio, Trophy, X } from 'lucide-react';
import { useTournaments } from '../context/TournamentContext';

export function FloatingAlertBanner() {
  const { activeBannerAnnouncement } = useTournaments();
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  if (!activeBannerAnnouncement || dismissedId === activeBannerAnnouncement.id) {
    return null;
  }

  const tone = activeBannerAnnouncement.tone;
  const toneStyles =
    tone === 'warning'
      ? 'bg-amber-500/15 border-amber-400/45 text-amber-900 dark:text-amber-100'
      : tone === 'live'
      ? 'bg-rose-500/15 border-rose-400/45 text-rose-900 dark:text-rose-100'
      : tone === 'trophy'
      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-900 dark:text-emerald-100'
      : 'bg-indigo-500/15 border-indigo-400/45 text-indigo-900 dark:text-indigo-100';

  const Icon =
    tone === 'warning'
      ? AlertTriangle
      : tone === 'live'
      ? Radio
      : tone === 'trophy'
      ? Trophy
      : Megaphone;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        className={`mb-5 rounded-[1.5rem] border px-4 py-3 flex items-center justify-between gap-3 backdrop-blur-md ${toneStyles}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white/25 dark:bg-white/10 flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-black uppercase tracking-wide truncate">
              {activeBannerAnnouncement.title}
            </div>
            <p className="text-[11px] opacity-90 truncate">{activeBannerAnnouncement.body}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDismissedId(activeBannerAnnouncement.id)}
          aria-label="Dismiss announcement"
          className="w-7 h-7 rounded-xl bg-black/10 dark:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer hover:opacity-80"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
