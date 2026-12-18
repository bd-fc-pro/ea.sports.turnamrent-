import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Gavel,
  Send,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import {
  getClubPreset,
  ResultUploadAuthority,
  TournamentMatchRecord,
  TournamentPlayerLeg,
} from '../types/tournament';
import { ClubCrest } from './ClubCrest';
import { Button, StatusBadge } from './ui/Primitives';

interface ClubTieMatchCardProps {
  match: TournamentMatchRecord;
  tournamentTitle?: string;
  resultUploadAuthority?: ResultUploadAuthority;
  currentUid?: string | null;
  canActAsAdminOrRef: boolean;
  defaultExpanded?: boolean;
  onCopyMatchCode?: (code: string) => void;
  onReportLeg: (
    match: TournamentMatchRecord,
    legId: string,
    homeScore: number,
    awayScore: number,
    proofSummary: string | null
  ) => Promise<boolean>;
  onConfirmOrDisputeLeg: (
    match: TournamentMatchRecord,
    legId: string,
    action: 'confirm' | 'dispute',
    reason?: string
  ) => Promise<boolean>;
  onResolveLegAsAdmin: (
    match: TournamentMatchRecord,
    legId: string,
    homeScore: number,
    awayScore: number
  ) => Promise<boolean>;
  onOpenAggregateModal?: (match: TournamentMatchRecord, mode: 'report' | 'resolve') => void;
}

interface LegEditorState {
  legId: string;
  mode: 'report' | 'resolve' | 'dispute';
  homeScore: number;
  awayScore: number;
  note: string;
}

export function ClubTieMatchCard({
  match,
  tournamentTitle,
  resultUploadAuthority = 'PLAYER',
  currentUid,
  canActAsAdminOrRef,
  defaultExpanded = false,
  onCopyMatchCode,
  onReportLeg,
  onConfirmOrDisputeLeg,
  onResolveLegAsAdmin,
  onOpenAggregateModal,
}: ClubTieMatchCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [editor, setEditor] = useState<LegEditorState | null>(null);
  const [busyLegId, setBusyLegId] = useState<string | null>(null);

  const homePreset = getClubPreset(match.homeClubId);
  const awayPreset = getClubPreset(match.awayClubId);

  const legs = match.playerLegs || [];
  const completedLegs = legs.filter((l) => l.status === 'completed').length;
  const totalLegs = legs.length;

  const groupedPairs = useMemo(() => {
    const map = new Map<number, TournamentPlayerLeg[]>();
    legs.forEach((leg) => {
      const list = map.get(leg.pairNumber) || [];
      list.push(leg);
      map.set(leg.pairNumber, list);
    });
    return Array.from(map.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([pairNumber, pairLegs]) => {
        const sortedLegs = [...pairLegs].sort((a, b) => a.legNumber - b.legNumber);
        let pairHomeGoals = 0;
        let pairAwayGoals = 0;
        let doneCount = 0;
        sortedLegs.forEach((l) => {
          if (l.status === 'completed') {
            doneCount += 1;
            pairHomeGoals += l.homeScore ?? 0;
            pairAwayGoals += l.awayScore ?? 0;
          }
        });
        return {
          pairNumber,
          legs: sortedLegs,
          homePlayerName: sortedLegs[0]?.homePlayerName || 'Home Player',
          awayPlayerName: sortedLegs[0]?.awayPlayerName || 'Away Player',
          pairHomeGoals,
          pairAwayGoals,
          doneCount,
          allDone: sortedLegs.length > 0 && doneCount === sortedLegs.length,
        };
      });
  }, [legs]);

  const homeKey = match.homeClubId || match.homeUid;
  const awayKey = match.awayClubId || match.awayUid;
  const homeWon =
    match.status === 'completed' &&
    Boolean(
      match.winnerUid === homeKey ||
        match.winnerUid === match.homeUid ||
        (match.homeScore ?? 0) > (match.awayScore ?? 0)
    );
  const awayWon =
    match.status === 'completed' &&
    Boolean(
      match.winnerUid === awayKey ||
        match.winnerUid === match.awayUid ||
        (match.awayScore ?? 0) > (match.homeScore ?? 0)
    );

  const stageLabel =
    match.stage === 'GROUP'
      ? `GROUP STAGE · GROUP ${match.groupName || 'A'}`
      : match.stage === '3RD_PLACE'
      ? 'KNOCKOUT · 3RD PLACE BRONZE'
      : match.stage === 'QTR'
      ? 'KNOCKOUT · QUARTER FINAL'
      : match.stage === 'SEMI'
      ? 'KNOCKOUT · SEMI FINAL'
      : match.stage === 'FINAL'
      ? 'KNOCKOUT · GRAND FINAL'
      : `KNOCKOUT · ${match.stage}`;

  const statusPill =
    match.status === 'completed'
      ? { label: 'RESULT FINAL', cls: 'bg-slate-900 text-white dark:bg-emerald-500/20 dark:text-emerald-300 border-slate-800 dark:border-emerald-500/30' }
      : match.status === 'disputed'
      ? { label: 'DISPUTED', cls: 'bg-rose-600 text-white border-rose-500' }
      : match.status === 'reported'
      ? { label: `LIVE · ${completedLegs}/${totalLegs || 1} LEGS`, cls: 'bg-amber-500 text-slate-950 border-amber-400' }
      : { label: 'SCHEDULED', cls: 'bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-white/10' };

  const canParticipantUpload =
    resultUploadAuthority !== 'PUBLISHER_ONLY' || canActAsAdminOrRef || Boolean(match.isSandbox);

  const isLegParticipant = (leg: TournamentPlayerLeg) => {
    if (match.isSandbox) return true;
    if (!currentUid) return false;
    return (
      leg.homePlayerUid === currentUid ||
      leg.awayPlayerUid === currentUid ||
      match.homeUid === currentUid ||
      match.awayUid === currentUid
    );
  };

  const handleSaveEditor = async (leg: TournamentPlayerLeg) => {
    if (!editor) return;
    setBusyLegId(leg.id);
    try {
      let ok = false;
      if (editor.mode === 'report') {
        ok = await onReportLeg(
          match,
          leg.id,
          editor.homeScore,
          editor.awayScore,
          editor.note.trim() || null
        );
      } else if (editor.mode === 'resolve') {
        ok = await onResolveLegAsAdmin(match, leg.id, editor.homeScore, editor.awayScore);
      } else {
        ok = await onConfirmOrDisputeLeg(
          match,
          leg.id,
          'dispute',
          editor.note.trim() || 'Score mismatch reported.'
        );
      }
      if (ok) setEditor(null);
    } finally {
      setBusyLegId(null);
    }
  };

  return (
    <div className="nm-flat rounded-[26px] p-4 sm:p-5 space-y-4">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-600 dark:text-slate-300">
            <span>{stageLabel}</span>
            {tournamentTitle && (
              <span className="text-indigo-600 dark:text-[#ff7a45] truncate max-w-[180px]">
                · {tournamentTitle}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onCopyMatchCode?.(match.matchCode)}
            className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-[#ff7a45] cursor-pointer"
          >
            ID: {match.matchCode}
            <Copy className="w-3 h-3" />
          </button>
        </div>

        <span
          className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border ${statusPill.cls}`}
        >
          {statusPill.label}
        </span>
      </div>

      {/* Main Club vs Club Scoreboard */}
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1">
        {/* Home Club */}
        <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
          <span
            className={`text-[10px] font-black uppercase tracking-widest ${
              homeWon ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
            }`}
          >
            HOME
          </span>
          {homeWon && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow-sm">
              <Trophy className="w-2.5 h-2.5" />
              WIN
            </span>
          )}
          <div
            className={`p-1.5 rounded-2xl transition-all ${
              homeWon
                ? 'ring-2 ring-amber-400 bg-amber-500/10 shadow-md shadow-amber-500/15'
                : 'bg-slate-100/80 dark:bg-white/[0.05]'
            }`}
          >
            <ClubCrest
              clubId={match.homeClubId || homePreset.id}
              shortCode={homePreset.shortCode}
              accentColor={homePreset.accentColor}
              size="md"
            />
          </div>
          <div
            className={`text-xs sm:text-sm font-black uppercase italic tracking-tight truncate max-w-full ${
              homeWon
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {match.homeName}
          </div>
        </div>

        {/* Center Aggregate Score */}
        <div className="flex flex-col items-center justify-center gap-1.5 px-2">
          <div className="flex items-center gap-2 font-mono text-2xl sm:text-3xl font-black tracking-tight">
            <span
              className={
                homeWon
                  ? 'text-amber-500'
                  : match.homeScore != null
                  ? 'text-slate-800 dark:text-slate-100'
                  : 'text-slate-400'
              }
            >
              {match.homeScore ?? '-'}
            </span>
            <span className="text-slate-300 dark:text-slate-600 text-lg">-</span>
            <span
              className={
                awayWon
                  ? 'text-amber-500'
                  : match.awayScore != null
                  ? 'text-slate-800 dark:text-slate-100'
                  : 'text-slate-400'
              }
            >
              {match.awayScore ?? '-'}
            </span>
          </div>
          <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06] text-[9px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            {totalLegs > 0
              ? `AGG · ${completedLegs}/${totalLegs} LEGS`
              : match.status === 'completed'
              ? 'ARCHIVED'
              : 'CLUB TIE'}
          </span>
          {totalLegs > 0 && ((match.homeLegWins ?? 0) > 0 || (match.awayLegWins ?? 0) > 0) && (
            <span className="text-[9px] font-mono font-bold text-slate-400">
              Legs Won: {match.homeLegWins ?? 0} - {match.awayLegWins ?? 0}
            </span>
          )}
        </div>

        {/* Away Club */}
        <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
          <span
            className={`text-[10px] font-black uppercase tracking-widest ${
              awayWon ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'
            }`}
          >
            AWAY
          </span>
          {awayWon && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black uppercase tracking-wider shadow-sm">
              <Trophy className="w-2.5 h-2.5" />
              WIN
            </span>
          )}
          <div
            className={`p-1.5 rounded-2xl transition-all ${
              awayWon
                ? 'ring-2 ring-amber-400 bg-amber-500/10 shadow-md shadow-amber-500/15'
                : 'bg-slate-100/80 dark:bg-white/[0.05]'
            }`}
          >
            <ClubCrest
              clubId={match.awayClubId || awayPreset.id}
              shortCode={awayPreset.shortCode}
              accentColor={awayPreset.accentColor}
              size="md"
            />
          </div>
          <div
            className={`text-xs sm:text-sm font-black uppercase italic tracking-tight truncate max-w-full ${
              awayWon
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {match.awayName}
          </div>
        </div>
      </div>

      {/* Footer Toggle Bar */}
      <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
        {totalLegs > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45] hover:opacity-80 cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {expanded ? 'Hide' : 'View'} {groupedPairs.length} Player Pairings ({totalLegs}{' '}
            {match.legsPerPairing === 1 ? 'Matches' : 'Home & Away Matches'})
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        ) : (
          <span className="text-[10px] font-bold text-slate-400">
            Awaiting club pairings or direct aggregate score
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {canActAsAdminOrRef && onOpenAggregateModal && (
            <Button
              size="xs"
              variant="secondary"
              onClick={() => onOpenAggregateModal(match, 'resolve')}
            >
              <Gavel className="w-3 h-3" />
              Admin Override
            </Button>
          )}
          {totalLegs === 0 &&
            canParticipantUpload &&
            onOpenAggregateModal &&
            match.status === 'scheduled' && (
              <Button
                size="xs"
                variant="primary"
                onClick={() => onOpenAggregateModal(match, 'report')}
              >
                <Send className="w-3 h-3" />
                Report Score
              </Button>
            )}
        </div>
      </div>

      {/* Expandable 2-Leg Home & Away Player Pairings */}
      {expanded && groupedPairs.length > 0 && (
        <div className="space-y-3 pt-1">
          {groupedPairs.map((pair) => {
            const pairHomeWon = pair.allDone && pair.pairHomeGoals > pair.pairAwayGoals;
            const pairAwayWon = pair.allDone && pair.pairAwayGoals > pair.pairHomeGoals;

            return (
              <div
                key={pair.pairNumber}
                className="rounded-2xl nm-inset p-3.5 space-y-3 border border-slate-200/70 dark:border-white/5"
              >
                {/* Pair Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/10">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-900 dark:bg-[#ff7a45] text-white text-[9px] font-black uppercase tracking-widest">
                      PAIR #{pair.pairNumber} · {pair.legs.length}{' '}
                      {pair.legs.length === 1 ? 'MATCH' : 'MATCHES'}
                    </span>
                    <span className="text-xs font-black text-slate-800 dark:text-slate-100 truncate">
                      {pair.homePlayerName}{' '}
                      <span className="text-indigo-500 dark:text-[#ff7a45] mx-1">⇄</span>{' '}
                      {pair.awayPlayerName}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-lg bg-slate-200/80 dark:bg-white/10 font-mono text-[10px] font-black text-slate-800 dark:text-slate-100">
                      AGG: {pair.doneCount > 0 ? `${pair.pairHomeGoals} - ${pair.pairAwayGoals}` : '-'}
                    </span>
                    {pairHomeWon && (
                      <StatusBadge tone="amber">
                        <Trophy className="w-2.5 h-2.5" />
                        {pair.homePlayerName}
                      </StatusBadge>
                    )}
                    {pairAwayWon && (
                      <StatusBadge tone="amber">
                        <Trophy className="w-2.5 h-2.5" />
                        {pair.awayPlayerName}
                      </StatusBadge>
                    )}
                  </div>
                </div>

                {/* Leg 1 (Home) & Leg 2 (Away) Side-by-Side */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {pair.legs.map((leg) => {
                    const isHomeLeg = leg.legNumber === 1;
                    const isEditing = editor?.legId === leg.id;
                    const participant = isLegParticipant(leg);
                    const isReporter = Boolean(currentUid && leg.reportedByUid === currentUid);
                    const canReport =
                      leg.status === 'scheduled' &&
                      ((canParticipantUpload && participant) || canActAsAdminOrRef);
                    const canConfirmOrDispute =
                      leg.status === 'reported' &&
                      ((participant && !isReporter) || canActAsAdminOrRef || Boolean(match.isSandbox));

                    // In Leg 2 (Away), visually display Away Player first (Home at Away's stadium) while keeping data math consistent!
                    const leftName = isHomeLeg ? leg.homePlayerName : leg.awayPlayerName;
                    const rightName = isHomeLeg ? leg.awayPlayerName : leg.homePlayerName;
                    const leftScore = isHomeLeg ? leg.homeScore : leg.awayScore;
                    const rightScore = isHomeLeg ? leg.awayScore : leg.homeScore;

                    return (
                      <div
                        key={leg.id}
                        className="rounded-xl bg-white/80 dark:bg-slate-900/60 border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded-md ${
                              isHomeLeg
                                ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                : 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300'
                            }`}
                          >
                            LEG {leg.legNumber} ({isHomeLeg ? 'HOME' : 'AWAY'})
                          </span>
                          <StatusBadge
                            tone={
                              leg.status === 'completed'
                                ? 'emerald'
                                : leg.status === 'disputed'
                                ? 'rose'
                                : leg.status === 'reported'
                                ? 'amber'
                                : 'slate'
                            }
                          >
                            {leg.status === 'completed'
                              ? 'FINAL'
                              : leg.status === 'reported'
                              ? 'VERIFY'
                              : leg.status.toUpperCase()}
                          </StatusBadge>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="truncate flex-1 text-slate-800 dark:text-slate-100">
                            {leftName}
                          </span>
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-white/[0.08] font-mono font-black text-slate-900 dark:text-white shrink-0">
                            {leftScore != null && rightScore != null
                              ? `${leftScore} - ${rightScore}`
                              : 'VS'}
                          </span>
                          <span className="truncate flex-1 text-right text-slate-800 dark:text-slate-100">
                            {rightName}
                          </span>
                        </div>

                        {leg.disputeReason && (
                          <div className="text-[10px] font-semibold text-rose-600 dark:text-rose-300 bg-rose-500/10 rounded-lg px-2 py-1 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3 shrink-0" />
                            <span className="truncate">{leg.disputeReason}</span>
                          </div>
                        )}

                        {leg.proofSummary && leg.status !== 'scheduled' && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            Note: {leg.proofSummary}
                          </div>
                        )}

                        {/* Inline Editor for Report / Resolve / Dispute */}
                        {isEditing ? (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                            {editor.mode !== 'dispute' ? (
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-0.5">
                                  <label className="text-[9px] font-black uppercase text-slate-400 truncate block">
                                    {leg.homePlayerName} ({homePreset.shortCode})
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={30}
                                    value={editor.homeScore}
                                    onChange={(e) =>
                                      setEditor({
                                        ...editor,
                                        homeScore: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                                      })
                                    }
                                    className="w-full h-9 px-2.5 rounded-lg nm-input text-xs font-mono font-black text-center"
                                  />
                                </div>
                                <div className="space-y-0.5">
                                  <label className="text-[9px] font-black uppercase text-slate-400 truncate block">
                                    {leg.awayPlayerName} ({awayPreset.shortCode})
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={30}
                                    value={editor.awayScore}
                                    onChange={(e) =>
                                      setEditor({
                                        ...editor,
                                        awayScore: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                                      })
                                    }
                                    className="w-full h-9 px-2.5 rounded-lg nm-input text-xs font-mono font-black text-center"
                                  />
                                </div>
                              </div>
                            ) : null}

                            {editor.mode !== 'resolve' && (
                              <input
                                type="text"
                                maxLength={160}
                                value={editor.note}
                                onChange={(e) => setEditor({ ...editor, note: e.target.value })}
                                placeholder={
                                  editor.mode === 'dispute'
                                    ? 'Reason for dispute...'
                                    : 'Match note / screenshot ref (optional)'
                                }
                                className="w-full h-8 px-2.5 rounded-lg nm-input text-[11px]"
                              />
                            )}

                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                size="xs"
                                variant="outline"
                                onClick={() => setEditor(null)}
                                disabled={busyLegId === leg.id}
                              >
                                Cancel
                              </Button>
                              <Button
                                size="xs"
                                variant={editor.mode === 'dispute' ? 'danger' : 'primary'}
                                disabled={busyLegId === leg.id}
                                onClick={() => handleSaveEditor(leg)}
                              >
                                {editor.mode === 'resolve'
                                  ? 'Lock Final'
                                  : editor.mode === 'dispute'
                                  ? 'Flag Dispute'
                                  : 'Submit Score'}
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                            {canReport && (
                              <Button
                                size="xs"
                                variant="primary"
                                onClick={() =>
                                  setEditor({
                                    legId: leg.id,
                                    mode: canActAsAdminOrRef && resultUploadAuthority === 'PUBLISHER_ONLY' ? 'resolve' : 'report',
                                    homeScore: leg.homeScore ?? 0,
                                    awayScore: leg.awayScore ?? 0,
                                    note: '',
                                  })
                                }
                              >
                                <Send className="w-3 h-3" />
                                {canActAsAdminOrRef && resultUploadAuthority === 'PUBLISHER_ONLY'
                                  ? 'Post Final'
                                  : 'Report'}
                              </Button>
                            )}
                            {canConfirmOrDispute && (
                              <>
                                <Button
                                  size="xs"
                                  variant="primary"
                                  disabled={busyLegId === leg.id}
                                  onClick={async () => {
                                    setBusyLegId(leg.id);
                                    try {
                                      await onConfirmOrDisputeLeg(match, leg.id, 'confirm');
                                    } finally {
                                      setBusyLegId(null);
                                    }
                                  }}
                                >
                                  <Check className="w-3 h-3" />
                                  Confirm
                                </Button>
                                <Button
                                  size="xs"
                                  variant="danger"
                                  onClick={() =>
                                    setEditor({
                                      legId: leg.id,
                                      mode: 'dispute',
                                      homeScore: leg.homeScore ?? 0,
                                      awayScore: leg.awayScore ?? 0,
                                      note: '',
                                    })
                                  }
                                >
                                  <ShieldAlert className="w-3 h-3" />
                                  Dispute
                                </Button>
                              </>
                            )}
                            {canActAsAdminOrRef && (
                              <Button
                                size="xs"
                                variant="secondary"
                                onClick={() =>
                                  setEditor({
                                    legId: leg.id,
                                    mode: 'resolve',
                                    homeScore: leg.homeScore ?? 0,
                                    awayScore: leg.awayScore ?? 0,
                                    note: '',
                                  })
                                }
                              >
                                <Gavel className="w-3 h-3" />
                                {leg.status === 'completed' ? 'Edit' : 'Ref Lock'}
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
