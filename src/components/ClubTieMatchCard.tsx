import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Gavel,
  Minus,
  Pencil,
  Plus,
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
import { useLeague } from '../context/LeagueContext';
import { resolvePlayerPhotoUrl } from '../data/playerPhotoGallery';
import { ClubCrest } from './ClubCrest';
import { Button } from './ui/Primitives';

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

interface MiniPlayerAvatarProps {
  name: string;
  photoUrl: string | null;
  accentColor: string;
  highlight?: boolean;
}

function MiniPlayerAvatar({
  name,
  photoUrl,
  accentColor,
  highlight = false,
}: MiniPlayerAvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = useMemo(() => {
    const cleaned = name.replace(/[_-]+/g, ' ').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return cleaned.slice(0, 2).toUpperCase() || 'PL';
  }, [name]);

  return (
    <div
      className={`w-9 h-9 rounded-full overflow-hidden shrink-0 flex items-center justify-center relative select-none ${
        highlight
          ? 'ring-2 ring-amber-400 shadow-sm'
          : 'ring-1 ring-slate-200 dark:ring-white/15'
      }`}
      style={{
        background:
          !photoUrl || failed
            ? `linear-gradient(135deg, ${accentColor}26, ${accentColor}52)`
            : undefined,
      }}
    >
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span
          className="text-[11px] font-black tracking-tight"
          style={{ color: accentColor }}
        >
          {initials}
        </span>
      )}
    </div>
  );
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
  const { state } = useLeague();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [editor, setEditor] = useState<LegEditorState | null>(null);
  const [busyLegId, setBusyLegId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const homePreset = getClubPreset(match.homeClubId);
  const awayPreset = getClubPreset(match.awayClubId);

  const playerLookup = useMemo(() => {
    const byId = new Map<string, (typeof state.players)[number]>();
    const byUid = new Map<string, (typeof state.players)[number]>();
    const byName = new Map<string, (typeof state.players)[number]>();
    state.players.forEach((p) => {
      byId.set(p.id, p);
      if (p.linkedUid) byUid.set(p.linkedUid, p);
      byName.set(p.name.trim().toLowerCase(), p);
      byName.set(p.shortName.trim().toLowerCase(), p);
    });
    return { byId, byUid, byName };
  }, [state.players]);

  const resolvePlayerMeta = (
    playerId?: string | null,
    playerUid?: string | null,
    playerName?: string | null
  ) => {
    const found =
      (playerId && playerLookup.byId.get(playerId)) ||
      (playerUid && playerLookup.byUid.get(playerUid)) ||
      (playerName && playerLookup.byName.get(playerName.trim().toLowerCase())) ||
      null;
    return {
      photoUrl: found ? resolvePlayerPhotoUrl(found.photoUrl) : null,
      ovr: found?.ovr ?? null,
    };
  };

  const legs = match.playerLegs || [];
  const completedLegs = legs.filter((l) => l.status === 'completed').length;
  const totalLegs = legs.length;
  const completionPct = totalLegs > 0 ? Math.round((completedLegs / totalLegs) * 100) : 0;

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
        const firstLeg = sortedLegs[0];
        return {
          pairNumber,
          legs: sortedLegs,
          homePlayerId: firstLeg?.homePlayerId,
          homePlayerUid: firstLeg?.homePlayerUid,
          homePlayerName: firstLeg?.homePlayerName || 'Home Player',
          awayPlayerId: firstLeg?.awayPlayerId,
          awayPlayerUid: firstLeg?.awayPlayerUid,
          awayPlayerName: firstLeg?.awayPlayerName || 'Away Player',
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
      ? `Group Stage · Group ${match.groupName || 'A'}`
      : match.stage === '3RD_PLACE'
      ? 'Knockout · 3rd Place Match'
      : match.stage === 'QTR'
      ? 'Knockout · Quarter Final'
      : match.stage === 'SEMI'
      ? 'Knockout · Semi Final'
      : match.stage === 'FINAL'
      ? 'Knockout · Grand Final'
      : `Knockout · ${match.stage}`;

  const statusMeta =
    match.status === 'completed'
      ? {
          label: 'Full Time',
          textClass: 'text-emerald-700 dark:text-emerald-400',
        }
      : match.status === 'disputed'
      ? {
          label: 'Disputed',
          textClass: 'text-rose-600 dark:text-rose-400',
        }
      : match.status === 'reported'
      ? {
          label: `In Progress · ${completedLegs}/${totalLegs || 1}`,
          textClass: 'text-amber-600 dark:text-amber-400',
        }
      : {
          label: 'Scheduled',
          textClass: 'text-slate-500 dark:text-slate-400',
        };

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

  const handleCopyCode = () => {
    onCopyMatchCode?.(match.matchCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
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
    <div className="match-tie-rgb-border transition-shadow duration-200 hover:shadow-[0_14px_34px_-16px_rgba(79,70,229,0.28)]">
      <article className="rounded-[24px] bg-white dark:bg-slate-900 overflow-hidden">
      {/* Subtle Club Clash Top Hairline */}
      <div
        className="h-[3px] w-full opacity-85"
        style={{
          background: `linear-gradient(90deg, ${homePreset.accentColor}, transparent 50%, ${awayPreset.accentColor})`,
        }}
        aria-hidden="true"
      />

      {/* Top Match Meta Bar */}
      <div className="px-4 sm:px-5 pt-3.5 pb-2.5 border-b border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 min-w-0">
          <span className="font-bold text-slate-700 dark:text-slate-200">{stageLabel}</span>
          {tournamentTitle && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-indigo-600 dark:text-[#ff7a45] truncate max-w-[180px]">
                {tournamentTitle}
              </span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <button
            type="button"
            onClick={handleCopyCode}
            title="Copy match ID"
            className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-[#ff7a45] transition-colors cursor-pointer"
          >
            <span>{match.matchCode}</span>
            {copiedCode ? (
              <Check className="w-3 h-3 text-emerald-500" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
          </button>
        </div>

        <span
          className={`text-[11px] font-extrabold tracking-wide whitespace-nowrap shrink-0 ${statusMeta.textClass}`}
        >
          {statusMeta.label}
        </span>
      </div>

      {/* Main Broadcast Club Scoreboard */}
      <div className="px-4 sm:px-6 py-5">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5">
          {/* Home Club */}
          <div className="flex flex-col items-center text-center gap-2 min-w-0">
            <div
              className={`p-2 rounded-2xl transition-all ${
                homeWon
                  ? 'ring-2 ring-amber-400 bg-amber-500/10 shadow-sm shadow-amber-500/20'
                  : 'bg-slate-100/80 dark:bg-white/[0.04]'
              }`}
            >
              <ClubCrest
                clubId={match.homeClubId || homePreset.id}
                shortCode={homePreset.shortCode}
                accentColor={homePreset.accentColor}
                size="md"
              />
            </div>
            <div className="space-y-0.5 max-w-full">
              <div
                className={`text-xs sm:text-sm font-black tracking-tight truncate ${
                  homeWon
                    ? 'text-slate-950 dark:text-white'
                    : awayWon
                    ? 'text-slate-500 dark:text-slate-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {match.homeName}
              </div>
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold">
                <span className="text-slate-400 dark:text-slate-500">Home</span>
                {homeWon && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                      <Trophy className="w-3 h-3" />
                      Winner
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Center Aggregate Readout */}
          <div className="flex flex-col items-center justify-center gap-2 px-1 sm:px-3">
            <div className="flex items-center gap-2 sm:gap-2.5 font-mono text-3xl sm:text-4xl font-black tracking-tight tabular-nums leading-none">
              <span
                className={
                  homeWon
                    ? 'text-slate-950 dark:text-white'
                    : awayWon
                    ? 'text-slate-400 dark:text-slate-500'
                    : match.homeScore != null
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-slate-300 dark:text-slate-600'
                }
              >
                {match.homeScore ?? '-'}
              </span>
              <span className="text-slate-300 dark:text-slate-600 text-xl font-bold">:</span>
              <span
                className={
                  awayWon
                    ? 'text-slate-950 dark:text-white'
                    : homeWon
                    ? 'text-slate-400 dark:text-slate-500'
                    : match.awayScore != null
                    ? 'text-slate-900 dark:text-slate-100'
                    : 'text-slate-300 dark:text-slate-600'
                }
              >
                {match.awayScore ?? '-'}
              </span>
            </div>

            {totalLegs > 0 && (
              <div className="w-24 sm:w-28 h-1 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-indigo-600 dark:bg-[#ff7a45] transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            )}

            <div className="text-center space-y-0.5">
              <div className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {totalLegs > 0
                  ? `AGG · ${completedLegs}/${totalLegs} Legs`
                  : match.status === 'completed'
                  ? 'Final Aggregate'
                  : 'Club Tie'}
              </div>
              {totalLegs > 0 &&
                ((match.homeLegWins ?? 0) > 0 || (match.awayLegWins ?? 0) > 0) && (
                  <div className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap">
                    Legs Won {match.homeLegWins ?? 0}–{match.awayLegWins ?? 0}
                  </div>
                )}
            </div>
          </div>

          {/* Away Club */}
          <div className="flex flex-col items-center text-center gap-2 min-w-0">
            <div
              className={`p-2 rounded-2xl transition-all ${
                awayWon
                  ? 'ring-2 ring-amber-400 bg-amber-500/10 shadow-sm shadow-amber-500/20'
                  : 'bg-slate-100/80 dark:bg-white/[0.04]'
              }`}
            >
              <ClubCrest
                clubId={match.awayClubId || awayPreset.id}
                shortCode={awayPreset.shortCode}
                accentColor={awayPreset.accentColor}
                size="md"
              />
            </div>
            <div className="space-y-0.5 max-w-full">
              <div
                className={`text-xs sm:text-sm font-black tracking-tight truncate ${
                  awayWon
                    ? 'text-slate-950 dark:text-white'
                    : homeWon
                    ? 'text-slate-500 dark:text-slate-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {match.awayName}
              </div>
              <div className="flex items-center justify-center gap-1 text-[11px] font-semibold">
                <span className="text-slate-400 dark:text-slate-500">Away</span>
                {awayWon && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                      <Trophy className="w-3 h-3" />
                      Winner
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Control Bar */}
      <div className="px-4 sm:px-5 py-2.5 border-t border-slate-100 dark:border-white/[0.06] bg-slate-50/75 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-2">
        {totalLegs > 0 ? (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="min-h-[40px] px-2 -ml-2 rounded-xl inline-flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-[#ff7a45] hover:bg-indigo-500/8 dark:hover:bg-white/[0.05] transition-colors cursor-pointer"
          >
            <span>
              {expanded ? 'Hide' : 'View'} Player Matchups ({groupedPairs.length} Pairings ·{' '}
              {totalLegs} {match.legsPerPairing === 1 ? 'Matches' : 'Legs'})
            </span>
            <ChevronDown
              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        ) : (
          <span className="text-xs text-slate-400 dark:text-slate-500 py-1.5">
            Awaiting club pairings or direct aggregate result
          </span>
        )}

        <div className="flex items-center gap-2">
          {canActAsAdminOrRef && onOpenAggregateModal && (
            <Button
              size="xs"
              variant="outline"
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

      {/* Expandable Player-vs-Player Matchup Cards */}
      <AnimatePresence initial={false}>
        {expanded && groupedPairs.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="border-t border-slate-200/80 dark:border-white/10 bg-slate-100/60 dark:bg-slate-950/55 px-3 sm:px-5 py-4 space-y-3.5"
          >
            {/* Sub-section Header */}
            <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                Player-vs-Player Fixtures
              </span>
              <span className="font-mono text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                {completedLegs}/{totalLegs} Legs Completed
              </span>
            </div>

            {groupedPairs.map((pair) => {
              const pairHomeWon = pair.allDone && pair.pairHomeGoals > pair.pairAwayGoals;
              const pairAwayWon = pair.allDone && pair.pairAwayGoals > pair.pairHomeGoals;
              const pairDrawn = pair.allDone && pair.pairHomeGoals === pair.pairAwayGoals;

              const homeMeta = resolvePlayerMeta(
                pair.homePlayerId,
                pair.homePlayerUid,
                pair.homePlayerName
              );
              const awayMeta = resolvePlayerMeta(
                pair.awayPlayerId,
                pair.awayPlayerUid,
                pair.awayPlayerName
              );

              return (
                <div
                  key={pair.pairNumber}
                  className="match-pair-rgb-border"
                  style={{ animationDelay: `${-((pair.pairNumber - 1) * 2.4)}s` }}
                >
                  <div className="rounded-[16px] bg-white dark:bg-slate-900 overflow-hidden">
                  {/* Pair Head-to-Head Summary Banner */}
                  <div className="px-3.5 sm:px-4 py-3 bg-slate-50/90 dark:bg-white/[0.03] border-b border-slate-200/75 dark:border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2 font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="text-slate-900 dark:text-white">
                          Pair {String(pair.pairNumber).padStart(2, '0')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {pair.legs.length} {pair.legs.length === 1 ? 'Match' : 'Legs'}
                        </span>
                      </div>

                      <div className="font-semibold truncate">
                        {pairHomeWon ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                            <Trophy className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[160px]">{pair.homePlayerName}</span>
                          </span>
                        ) : pairAwayWon ? (
                          <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                            <Trophy className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[160px]">{pair.awayPlayerName}</span>
                          </span>
                        ) : pairDrawn ? (
                          <span className="text-slate-500 dark:text-slate-400">Aggregate Draw</span>
                        ) : (
                          <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            {pair.doneCount}/{pair.legs.length} Played
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Player vs Player Scoreboard Row */}
                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2.5 sm:gap-4">
                      {/* Home Player */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MiniPlayerAvatar
                          name={pair.homePlayerName}
                          photoUrl={homeMeta.photoUrl}
                          accentColor={homePreset.accentColor}
                          highlight={pairHomeWon}
                        />
                        <div className="min-w-0">
                          <div
                            className={`text-xs sm:text-[13px] font-bold truncate ${
                              pairHomeWon
                                ? 'text-slate-950 dark:text-white'
                                : pairAwayWon
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {pair.homePlayerName}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 truncate tabular-nums">
                            {homePreset.shortCode}
                            {homeMeta.ovr ? ` · ${homeMeta.ovr} OVR` : ''}
                          </div>
                        </div>
                      </div>

                      {/* Center Pair Aggregate */}
                      <div className="flex flex-col items-center shrink-0">
                        <div className="px-2.5 py-1 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-mono text-xs sm:text-sm font-black tabular-nums tracking-tight min-w-[60px] text-center">
                          {pair.doneCount > 0
                            ? `${pair.pairHomeGoals} - ${pair.pairAwayGoals}`
                            : 'VS'}
                        </div>
                        <span className="text-[9.5px] font-mono font-semibold text-slate-400 dark:text-slate-500 mt-0.5">
                          AGG
                        </span>
                      </div>

                      {/* Away Player */}
                      <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
                        <div className="min-w-0">
                          <div
                            className={`text-xs sm:text-[13px] font-bold truncate ${
                              pairAwayWon
                                ? 'text-slate-950 dark:text-white'
                                : pairHomeWon
                                ? 'text-slate-500 dark:text-slate-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {pair.awayPlayerName}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 truncate tabular-nums">
                            {awayMeta.ovr ? `${awayMeta.ovr} OVR · ` : ''}
                            {awayPreset.shortCode}
                          </div>
                        </div>
                        <MiniPlayerAvatar
                          name={pair.awayPlayerName}
                          photoUrl={awayMeta.photoUrl}
                          accentColor={awayPreset.accentColor}
                          highlight={pairAwayWon}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Leg 1 (Home) & Leg 2 (Away) Match Rows */}
                  <div
                    className={`grid grid-cols-1 ${
                      pair.legs.length > 1
                        ? 'md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200/75 dark:divide-white/10'
                        : ''
                    }`}
                  >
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
                        ((participant && !isReporter) ||
                          canActAsAdminOrRef ||
                          Boolean(match.isSandbox));

                      // Visually display the leg's stadium host on the left while preserving underlying home/away math
                      const leftName = isHomeLeg ? leg.homePlayerName : leg.awayPlayerName;
                      const rightName = isHomeLeg ? leg.awayPlayerName : leg.homePlayerName;
                      const leftScore = isHomeLeg ? leg.homeScore : leg.awayScore;
                      const rightScore = isHomeLeg ? leg.awayScore : leg.homeScore;
                      const leftClub = isHomeLeg ? homePreset : awayPreset;
                      const rightClub = isHomeLeg ? awayPreset : homePreset;
                      const leftClubId = isHomeLeg ? match.homeClubId : match.awayClubId;
                      const rightClubId = isHomeLeg ? match.awayClubId : match.homeClubId;

                      const hasScore = leftScore != null && rightScore != null;
                      const leftWonLeg =
                        leg.status === 'completed' && hasScore && leftScore > rightScore;
                      const rightWonLeg =
                        leg.status === 'completed' && hasScore && rightScore > leftScore;

                      const legStatusLabel =
                        leg.status === 'completed'
                          ? 'Full Time'
                          : leg.status === 'reported'
                          ? 'Pending Verify'
                          : leg.status === 'disputed'
                          ? 'Disputed'
                          : 'Scheduled';
                      const legStatusClass =
                        leg.status === 'completed'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : leg.status === 'disputed'
                          ? 'text-rose-600 dark:text-rose-400'
                          : leg.status === 'reported'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-slate-400 dark:text-slate-500';

                      const hasFooterActions = canReport || canConfirmOrDispute;

                      return (
                        <div
                          key={leg.id}
                          className="p-3.5 sm:px-4 space-y-2.5 bg-white/60 dark:bg-transparent hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                        >
                          {/* Leg Top Line: Leg Label + Status + Inline Admin Edit */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold">
                              <span
                                className={
                                  isHomeLeg
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-violet-600 dark:text-violet-400'
                                }
                              >
                                Leg {leg.legNumber} · {isHomeLeg ? 'Home' : 'Away'}
                              </span>
                              <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                ·
                              </span>
                              <span className="font-mono text-[10.5px] font-semibold text-slate-400 dark:text-slate-500">
                                at {leftClub.shortCode}
                              </span>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`text-[11px] font-bold ${legStatusClass}`}>
                                {legStatusLabel}
                              </span>
                              {canActAsAdminOrRef && !isEditing && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditor({
                                      legId: leg.id,
                                      mode: 'resolve',
                                      homeScore: leg.homeScore ?? 0,
                                      awayScore: leg.awayScore ?? 0,
                                      note: '',
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] text-[10.5px] font-bold text-slate-600 dark:text-slate-200 hover:border-indigo-400 dark:hover:border-[#ff7a45] hover:text-indigo-600 dark:hover:text-white transition-colors cursor-pointer"
                                >
                                  {leg.status === 'completed' ? (
                                    <>
                                      <Pencil className="w-3 h-3" />
                                      <span>Edit</span>
                                    </>
                                  ) : (
                                    <>
                                      <Gavel className="w-3 h-3" />
                                      <span>Ref Lock</span>
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Leg Scoreline Row */}
                          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <ClubCrest
                                clubId={leftClubId || leftClub.id}
                                shortCode={leftClub.shortCode}
                                accentColor={leftClub.accentColor}
                                size="sm"
                                className="!w-5 !h-5 !p-0.5 !rounded-md"
                              />
                              <span
                                className={`text-xs truncate ${
                                  leftWonLeg
                                    ? 'font-black text-slate-950 dark:text-white'
                                    : rightWonLeg
                                    ? 'font-medium text-slate-500 dark:text-slate-400'
                                    : 'font-semibold text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                {leftName}
                              </span>
                            </div>

                            <div
                              className={`min-w-[54px] px-2.5 py-1 rounded-lg font-mono text-xs sm:text-[13px] font-black tabular-nums text-center border ${
                                hasScore
                                  ? 'bg-slate-100/90 dark:bg-white/[0.07] border-slate-200/80 dark:border-white/10 text-slate-900 dark:text-white'
                                  : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200/60 dark:border-white/5 text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {hasScore ? (
                                <span className="inline-flex items-center gap-1">
                                  <span
                                    className={
                                      leftWonLeg
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : ''
                                    }
                                  >
                                    {leftScore}
                                  </span>
                                  <span className="text-slate-400 dark:text-slate-500 font-normal">
                                    -
                                  </span>
                                  <span
                                    className={
                                      rightWonLeg
                                        ? 'text-emerald-600 dark:text-emerald-400'
                                        : ''
                                    }
                                  >
                                    {rightScore}
                                  </span>
                                </span>
                              ) : (
                                'vs'
                              )}
                            </div>

                            <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                              <span
                                className={`text-xs truncate ${
                                  rightWonLeg
                                    ? 'font-black text-slate-950 dark:text-white'
                                    : leftWonLeg
                                    ? 'font-medium text-slate-500 dark:text-slate-400'
                                    : 'font-semibold text-slate-800 dark:text-slate-100'
                                }`}
                              >
                                {rightName}
                              </span>
                              <ClubCrest
                                clubId={rightClubId || rightClub.id}
                                shortCode={rightClub.shortCode}
                                accentColor={rightClub.accentColor}
                                size="sm"
                                className="!w-5 !h-5 !p-0.5 !rounded-md"
                              />
                            </div>
                          </div>

                          {/* Optional Dispute / Proof Note */}
                          {leg.disputeReason && (
                            <div className="text-[11px] font-medium text-rose-600 dark:text-rose-300 bg-rose-500/10 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">{leg.disputeReason}</span>
                            </div>
                          )}

                          {leg.proofSummary && leg.status !== 'scheduled' && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              Note: {leg.proofSummary}
                            </div>
                          )}

                          {/* Inline Editor for Report / Resolve / Dispute */}
                          {isEditing ? (
                            <div className="pt-2.5 border-t border-slate-200/75 dark:border-white/10 space-y-2.5">
                              {editor.mode !== 'dispute' && (
                                <div className="grid grid-cols-2 gap-2.5">
                                  <div className="space-y-1">
                                    <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate block">
                                      {leg.homePlayerName} ({homePreset.shortCode})
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label="Decrease home player score"
                                        onClick={() =>
                                          setEditor({
                                            ...editor,
                                            homeScore: Math.max(0, editor.homeScore - 1),
                                          })
                                        }
                                        className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer active:scale-95 shrink-0"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <input
                                        type="number"
                                        min={0}
                                        max={30}
                                        value={editor.homeScore}
                                        onChange={(e) =>
                                          setEditor({
                                            ...editor,
                                            homeScore: Math.max(
                                              0,
                                              Math.min(30, Number(e.target.value) || 0)
                                            ),
                                          })
                                        }
                                        className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-950/60 text-xs font-mono font-black text-center text-slate-900 dark:text-white tabular-nums outline-none focus:border-indigo-500"
                                      />
                                      <button
                                        type="button"
                                        aria-label="Increase home player score"
                                        onClick={() =>
                                          setEditor({
                                            ...editor,
                                            homeScore: Math.min(30, editor.homeScore + 1),
                                          })
                                        }
                                        className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer active:scale-95 shrink-0"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate block">
                                      {leg.awayPlayerName} ({awayPreset.shortCode})
                                    </label>
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        aria-label="Decrease away player score"
                                        onClick={() =>
                                          setEditor({
                                            ...editor,
                                            awayScore: Math.max(0, editor.awayScore - 1),
                                          })
                                        }
                                        className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer active:scale-95 shrink-0"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <input
                                        type="number"
                                        min={0}
                                        max={30}
                                        value={editor.awayScore}
                                        onChange={(e) =>
                                          setEditor({
                                            ...editor,
                                            awayScore: Math.max(
                                              0,
                                              Math.min(30, Number(e.target.value) || 0)
                                            ),
                                          })
                                        }
                                        className="w-full h-9 px-2 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-950/60 text-xs font-mono font-black text-center text-slate-900 dark:text-white tabular-nums outline-none focus:border-indigo-500"
                                      />
                                      <button
                                        type="button"
                                        aria-label="Increase away player score"
                                        onClick={() =>
                                          setEditor({
                                            ...editor,
                                            awayScore: Math.min(30, editor.awayScore + 1),
                                          })
                                        }
                                        className="w-9 h-9 rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-white/[0.05] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer active:scale-95 shrink-0"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}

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
                                  className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-950/60 text-xs text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                                />
                              )}

                              <div className="flex items-center justify-end gap-2">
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
                                    ? 'Save Final'
                                    : editor.mode === 'dispute'
                                    ? 'Flag Dispute'
                                    : 'Submit Score'}
                                </Button>
                              </div>
                            </div>
                          ) : hasFooterActions ? (
                            <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.06]">
                              {canReport && (
                                <Button
                                  size="xs"
                                  variant="primary"
                                  onClick={() =>
                                    setEditor({
                                      legId: leg.id,
                                      mode:
                                        canActAsAdminOrRef &&
                                        resultUploadAuthority === 'PUBLISHER_ONLY'
                                          ? 'resolve'
                                          : 'report',
                                      homeScore: leg.homeScore ?? 0,
                                      awayScore: leg.awayScore ?? 0,
                                      note: '',
                                    })
                                  }
                                >
                                  <Send className="w-3 h-3" />
                                  {canActAsAdminOrRef && resultUploadAuthority === 'PUBLISHER_ONLY'
                                    ? 'Post Final'
                                    : 'Report Score'}
                                </Button>
                              )}
                              {canConfirmOrDispute && (
                                <>
                                  <Button
                                    size="xs"
                                    variant="success"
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
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                  </div>
                </div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
      </article>
    </div>
  );
}
