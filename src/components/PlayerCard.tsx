import React from 'react';
import { motion } from 'motion/react';
import { ArrowDownRight, ArrowUpRight, Crown, Shield, Tag } from 'lucide-react';
import { Club, Player } from '../types/league';
import { formatMoney } from '../utils/leagueEngine';
import { BadgeTone, StatusBadge } from './ui/Primitives';

interface PlayerCardProps {
  player: Player;
  club?: Club | null;
  isCaptain?: boolean;
  isBench?: boolean;
  compact?: boolean;
  actions?: React.ReactNode;
}

const POSITION_TONE: Record<Player['position'], BadgeTone> = {
  ATT: 'rose',
  MID: 'indigo',
  DEF: 'emerald',
  GK: 'amber',
};

export function PlayerCard({
  player,
  club,
  isCaptain = false,
  isBench = false,
  compact = false,
  actions,
}: PlayerCardProps) {
  const delta = Math.round((player.marketValue - player.baseValue) * 100) / 100;
  const isUp = delta > 0;
  const isDown = delta < 0;

  return (
    <motion.article
      whileHover={{ y: -4 }}
      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
      className={`relative rounded-[2rem] overflow-hidden flex flex-col justify-between ${
        isCaptain ? 'nm-captain-card' : 'nm-flat'
      } ${compact ? 'p-4' : 'p-5'}`}
    >
      {/* Subtle tier shimmer top bar */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-16 opacity-60 ${
          isCaptain
            ? 'bg-gradient-to-b from-amber-400/25 via-amber-400/5 to-transparent'
            : player.tier === 'ICON'
            ? 'bg-gradient-to-b from-amber-500/15 to-transparent'
            : player.tier === 'TOTY'
            ? 'bg-gradient-to-b from-indigo-500/15 dark:from-[#ff7a45]/18 to-transparent'
            : 'bg-gradient-to-b from-slate-400/10 to-transparent'
        }`}
      />

      <div className="relative z-10 flex flex-col gap-3.5">
        {/* Header Row: OVR + Position + Name + Status Chip */}
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`flex flex-col items-center justify-center rounded-2xl px-2.5 py-1.5 min-w-[52px] shrink-0 ${
                isCaptain
                  ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-[0_8px_18px_-6px_rgba(245,158,11,0.55)]'
                  : 'nm-inset text-slate-900 dark:text-slate-50'
              }`}
            >
              <span className="text-xl font-black italic leading-none tabular-nums tracking-tight">
                {player.ovr}
              </span>
              <span
                className={`text-[9px] font-black uppercase tracking-widest mt-0.5 ${
                  isCaptain ? 'text-slate-950/80' : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {player.position}
              </span>
            </div>

            <div className="min-w-0">
              <h3 className="text-base font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 truncate leading-tight">
                {compact ? player.shortName : player.name}
              </h3>
              <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                <span className="font-mono font-semibold text-[10px]">{player.nationality}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate font-semibold">
                  {club ? club.shortCode : 'Free Agent'}
                </span>
                {player.goals > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono text-[10px] font-bold text-indigo-600 dark:text-[#ff7a45] tabular-nums">
                      {player.goals}G
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-col items-end gap-1 shrink-0">
            {isCaptain && (
              <StatusBadge
                tone="amber"
                title="Team Captain — 1.5x Goal Market Value Growth"
              >
                <Crown className="w-3 h-3" />
                [C]
              </StatusBadge>
            )}
            {isBench && <StatusBadge tone="slate">Bench</StatusBadge>}
            {!isCaptain && !isBench && (
              <StatusBadge tone={POSITION_TONE[player.position]}>
                {player.tier}
              </StatusBadge>
            )}
          </div>
        </div>

        {/* Inset Market Value & Base / Asking Strip */}
        <div className="nm-inset rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div>
            <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
              Market Value
            </div>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="font-mono text-sm font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {formatMoney(player.marketValue)}
              </span>
              {delta !== 0 && (
                <span
                  className={`inline-flex items-center font-mono text-[10px] font-bold tabular-nums ${
                    isUp
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : isDown
                      ? 'text-rose-500 dark:text-rose-400'
                      : 'text-slate-400'
                  }`}
                >
                  {isUp ? (
                    <ArrowUpRight className="w-3 h-3" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3" />
                  )}
                  {formatMoney(Math.abs(delta))}
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
              {player.listedForSale && player.askingPrice ? 'Asking' : 'Base'}
            </div>
            <div className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums flex items-center justify-end gap-1 mt-0.5">
              {player.listedForSale && player.askingPrice ? (
                <>
                  <Tag className="w-3 h-3 text-amber-500" />
                  <span className="text-amber-600 dark:text-amber-300">
                    {formatMoney(player.askingPrice)}
                  </span>
                </>
              ) : (
                <span>{formatMoney(player.baseValue)}</span>
              )}
            </div>
          </div>
        </div>

        {/* Optional Club full name / Captain multiplier row */}
        {!compact && (
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-0.5">
            <span className="inline-flex items-center gap-1.5 truncate font-medium">
              <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{club ? club.name : 'Available Free Agent'}</span>
            </span>
            {isCaptain && (
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300 shrink-0">
                1.5x Bonus
              </span>
            )}
          </div>
        )}

        {/* Actions slot */}
        {actions && <div className="pt-0.5 flex flex-wrap gap-2">{actions}</div>}
      </div>
    </motion.article>
  );
}
