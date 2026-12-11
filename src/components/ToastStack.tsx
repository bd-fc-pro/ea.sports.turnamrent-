import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useLeague } from '../context/LeagueContext';

export function ToastStack() {
  const { toasts, dismissToast } = useLeague();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-24 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)]"
    >
      <AnimatePresence>
        {toasts.map((toast) => {
          const borderAccent =
            toast.tone === 'success'
              ? 'border-l-4 border-l-emerald-500'
              : toast.tone === 'error'
              ? 'border-l-4 border-l-rose-500'
              : 'border-l-4 border-l-indigo-500 dark:border-l-[#ff7a45]';

          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: 12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className={`solid-modal rounded-2xl px-4 py-3.5 flex items-start gap-3 text-xs ${borderAccent}`}
            >
              {toast.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              ) : toast.tone === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-indigo-500 dark:text-[#ff7a45] shrink-0 mt-0.5" />
              )}
              <span className="flex-1 leading-relaxed font-medium text-slate-800 dark:text-slate-100">
                {toast.message}
              </span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
