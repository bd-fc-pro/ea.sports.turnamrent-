import React from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'premium'
  | 'secondary'
  | 'outline'
  | 'success'
  | 'danger';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-500 text-white shadow-[0_10px_24px_-8px_rgba(79,70,229,0.55)] hover:brightness-110 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] dark:shadow-[0_10px_28px_-6px_rgba(236,72,153,0.55)]',
  premium:
    'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-slate-950 shadow-[0_10px_24px_-8px_rgba(245,158,11,0.55)] hover:brightness-105',
  secondary:
    'nm-chip-btn text-slate-800 dark:text-slate-100 hover:text-indigo-600 dark:hover:text-[#ff7a45]',
  outline:
    'border border-slate-300/90 dark:border-white/15 bg-white/50 dark:bg-white/[0.04] text-slate-700 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-[#ff7a45]/60 hover:text-indigo-600 dark:hover:text-white',
  success:
    'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-[0_10px_24px_-8px_rgba(16,185,129,0.5)] hover:brightness-110',
  danger:
    'bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-[0_10px_24px_-8px_rgba(244,63,94,0.48)] hover:brightness-110',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: 'px-3 py-1.5 text-[10px] tracking-widest rounded-xl gap-1.5',
  sm: 'px-3.5 py-2 text-[11px] tracking-wider rounded-2xl gap-1.5',
  md: 'px-5 py-2.5 text-xs tracking-wider rounded-2xl gap-2',
  lg: 'px-6 py-3.5 text-xs tracking-widest rounded-2xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-black uppercase whitespace-nowrap transition-all duration-150 active:scale-95 cursor-pointer disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:focus-visible:outline-[#ff7a45] ${
        VARIANT_CLASSES[variant]
      } ${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export type BadgeTone = 'indigo' | 'violet' | 'emerald' | 'amber' | 'rose' | 'slate';

const BADGE_CLASSES: Record<BadgeTone, string> = {
  indigo:
    'bg-indigo-500/12 text-indigo-700 border-indigo-500/25 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30',
  violet:
    'bg-violet-500/12 text-violet-700 border-violet-500/25 dark:bg-violet-500/18 dark:text-violet-300 dark:border-violet-400/30',
  emerald:
    'bg-emerald-500/12 text-emerald-700 border-emerald-500/30 dark:bg-emerald-500/18 dark:text-emerald-300 dark:border-emerald-400/30',
  amber:
    'bg-amber-500/15 text-amber-700 border-amber-500/35 dark:bg-amber-400/18 dark:text-amber-300 dark:border-amber-400/35',
  rose:
    'bg-rose-500/12 text-rose-700 border-rose-500/30 dark:bg-rose-500/18 dark:text-rose-300 dark:border-rose-400/35',
  slate:
    'bg-slate-500/10 text-slate-600 border-slate-400/25 dark:bg-white/[0.08] dark:text-slate-300 dark:border-white/15',
};

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
  title?: string;
}

export function StatusBadge({
  tone = 'slate',
  children,
  className = '',
  title,
}: StatusBadgeProps) {
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[9.5px] font-black uppercase tracking-widest leading-none whitespace-nowrap ${BADGE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

interface SurfaceCardProps {
  children: React.ReactNode;
  className?: string;
  hoverLift?: boolean;
  delay?: number;
  ariaLabel?: string;
}

export function SurfaceCard({
  children,
  className = '',
  hoverLift = false,
  delay = 0,
  ariaLabel,
}: SurfaceCardProps) {
  return (
    <motion.section
      aria-label={ariaLabel}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        type: 'spring',
        stiffness: 320,
        damping: 28,
        delay,
      }}
      whileHover={hoverLift ? { y: -4 } : undefined}
      className={`nm-flat rounded-[2rem] ${className}`}
    >
      {children}
    </motion.section>
  );
}

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidthClass = 'max-w-md',
}: ModalShellProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 8 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className={`w-full ${maxWidthClass} solid-modal rounded-[2.25rem] overflow-hidden`}
      >
        <div className="px-6 py-5 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-9 h-9 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-500 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6">{children}</div>
      </motion.div>
    </div>
  );
}
