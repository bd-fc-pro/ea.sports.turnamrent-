import React, { useEffect, useState } from 'react';
import { Camera, CheckCircle2, Minus, Plus, ShieldCheck } from 'lucide-react';
import { TournamentMatchRecord } from '../types/tournament';
import { Button, ModalShell, StatusBadge } from './ui/Primitives';

interface ScoreReportModalProps {
  match: TournamentMatchRecord | null;
  mode: 'report' | 'admin_resolve';
  onClose: () => void;
  onSubmit: (
    homeScore: number,
    awayScore: number,
    penaltyWinnerUid: string | null,
    proofSummary: string | null
  ) => Promise<void>;
}

export function ScoreReportModal({ match, mode, onClose, onSubmit }: ScoreReportModalProps) {
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [penaltyWinnerUid, setPenaltyWinnerUid] = useState<string>('');
  const [proofSummary, setProofSummary] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!match) return;
    setHomeScore(match.homeScore ?? 0);
    setAwayScore(match.awayScore ?? 0);
    setPenaltyWinnerUid(match.penaltyWinnerUid || match.homeUid || '');
    setProofSummary(match.proofSummary || null);
    setPreviewUrl(null);
  }, [match]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!match) return null;

  const isKnockoutTie = match.stage !== 'GROUP' && homeScore === awayScore;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return objectUrl;
    });
    const img = new Image();
    img.onload = () => {
      setProofSummary(
        `Proof attached: ${file.name.slice(0, 32)} (${img.width}x${img.height}, ${Math.round(
          file.size / 1024
        )}KB)`
      );
    };
    img.onerror = () => {
      setProofSummary(`Proof attached: ${file.name.slice(0, 40)}`);
    };
    img.src = objectUrl;
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmit(
        homeScore,
        awayScore,
        isKnockoutTie ? penaltyWinnerUid || match.homeUid || null : null,
        proofSummary
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={Boolean(match)}
      onClose={onClose}
      title={mode === 'admin_resolve' ? 'Resolve Match Score' : 'Report H2H Match Score'}
      subtitle={`${match.matchCode} · ${match.stage}${match.groupName ? ` Group ${match.groupName}` : ''}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleFormSubmit} className="space-y-5">
        <div className="nm-inset rounded-[1.5rem] p-5 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Home */}
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white truncate max-w-[115px]">
              {match.homeName}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHomeScore((s) => Math.max(0, s - 1))}
                className="w-8 h-8 rounded-xl nm-chip-btn flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-8 font-mono text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {homeScore}
              </span>
              <button
                type="button"
                onClick={() => setHomeScore((s) => Math.min(30, s + 1))}
                className="w-8 h-8 rounded-xl nm-chip-btn flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="text-lg font-black italic text-slate-400">VS</div>

          {/* Away */}
          <div className="flex flex-col items-center gap-2.5 text-center">
            <span className="text-xs font-black uppercase tracking-tight text-slate-900 dark:text-white truncate max-w-[115px]">
              {match.awayName}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAwayScore((s) => Math.max(0, s - 1))}
                className="w-8 h-8 rounded-xl nm-chip-btn flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-8 font-mono text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {awayScore}
              </span>
              <button
                type="button"
                onClick={() => setAwayScore((s) => Math.min(30, s + 1))}
                className="w-8 h-8 rounded-xl nm-chip-btn flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Knockout Penalty Tiebreaker */}
        {isKnockoutTie && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2">
            <div className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-300">
              Knockout Draw — Select Penalty Shootout Winner
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPenaltyWinnerUid(match.homeUid || 'home')}
                className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer truncate ${
                  penaltyWinnerUid === (match.homeUid || 'home')
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10'
                }`}
              >
                {match.homeName}
              </button>
              <button
                type="button"
                onClick={() => setPenaltyWinnerUid(match.awayUid || 'away')}
                className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer truncate ${
                  penaltyWinnerUid === (match.awayUid || 'away')
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-white/60 dark:bg-white/5 border-slate-200 dark:border-white/10'
                }`}
              >
                {match.awayName}
              </button>
            </div>
          </div>
        )}

        {/* Match Screenshot Verification */}
        {mode === 'report' && (
          <div className="space-y-2">
            <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Result Screenshot Proof (Optional)
            </label>
            <label className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer hover:border-indigo-400 transition-all">
              <div className="flex items-center gap-2.5 min-w-0">
                <Camera className="w-4 h-4 text-indigo-500 dark:text-[#ff7a45] shrink-0" />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                  {proofSummary || 'Attach FC Mobile Final Scoreboard Screenshot'}
                </span>
              </div>
              <StatusBadge tone={proofSummary ? 'emerald' : 'slate'}>
                {proofSummary ? 'Attached' : 'Browse'}
              </StatusBadge>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
            {previewUrl && (
              <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-white/10 max-h-36">
                <img
                  src={previewUrl}
                  alt="Match result proof preview"
                  className="w-full h-36 object-cover"
                />
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={submitting}>
            {mode === 'admin_resolve' ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {mode === 'admin_resolve' ? 'Confirm Official Score' : 'Submit Score'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
