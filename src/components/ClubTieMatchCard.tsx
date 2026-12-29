import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Copy,
  Gavel,
  Lock,
  Minus,
  Pencil,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Shuffle,
  Trophy,
} from 'lucide-react';
import {
  getClubPreset,
  ResultUploadAuthority,
  TournamentMatchRecord,
  TournamentPlayerLeg,
} from '../types/tournament';
import {
  computeClubTiePoints,
  getClubTieWinnerSide,
  PlayerLegPairingUpdate,
} from '../services/tournamentService';
import { useLeague } from '../context/LeagueContext';
import { resolvePlayerPhotoUrl } from '../data/playerPhotoGallery';
import { ClubCrest } from './ClubCrest';
import { Button, ModalShell } from './ui/Primitives';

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
  onSavePlayerPairings?: (
    match: TournamentMatchRecord,
    legUpdates: PlayerLegPairingUpdate[]
  ) => Promise<boolean>;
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
  onSavePlayerPairings,
}: ClubTieMatchCardProps) {
  const { state, userRole, userProfile } = useLeague();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [editor, setEditor] = useState<LegEditorState | null>(null);
  const [busyLegId, setBusyLegId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Home/Away Player Pairing Modal State
  const [pairingModalOpen, setPairingModalOpen] = useState(false);
  const [pairingTab, setPairingTab] = useState<'leg1' | 'leg2'>('leg1');
  const [pairingDraft, setPairingDraft] = useState<
    Record<
      string,
      {
        homePlayerId: string;
        homePlayerName: string;
        homePlayerUid: string | null;
        awayPlayerId: string;
        awayPlayerName: string;
        awayPlayerUid: string | null;
      }
    >
  >({});
  const [savingPairings, setSavingPairings] = useState(false);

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
        const secondLeg = sortedLegs[1];
        const hasCustomSplitPairings = Boolean(
          firstLeg &&
            secondLeg &&
            (firstLeg.homePlayerId !== secondLeg.homePlayerId ||
              firstLeg.awayPlayerId !== secondLeg.awayPlayerId)
        );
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
          hasCustomSplitPairings,
        };
      });
  }, [legs]);

  // Squad rosters for Home & Away pairing dropdowns (up to 7 club players + any existing leg players)
  const { homeSquadOptions, awaySquadOptions } = useMemo(() => {
    type SquadOption = { id: string; name: string; uid: string | null; ovr: number | null };

    const buildClubOptions = (
      clubId: string | null | undefined,
      side: 'home' | 'away'
    ): SquadOption[] => {
      const map = new Map<string, SquadOption>();
      if (clubId) {
        state.players
          .filter((p) => p.clubId === clubId)
          .sort((a, b) => b.ovr - a.ovr)
          .slice(0, 7)
          .forEach((p) => {
            map.set(p.id, {
              id: p.id,
              name: p.name,
              uid: p.linkedUid || null,
              ovr: p.ovr,
            });
          });
      }
      legs.forEach((leg) => {
        const pid = side === 'home' ? leg.homePlayerId : leg.awayPlayerId;
        const pname = side === 'home' ? leg.homePlayerName : leg.awayPlayerName;
        const puid = side === 'home' ? leg.homePlayerUid || null : leg.awayPlayerUid || null;
        if (pid && !map.has(pid)) {
          map.set(pid, { id: pid, name: pname, uid: puid, ovr: null });
        }
      });
      return Array.from(map.values());
    };

    return {
      homeSquadOptions: buildClubOptions(match.homeClubId, 'home'),
      awaySquadOptions: buildClubOptions(match.awayClubId, 'away'),
    };
  }, [legs, match.awayClubId, match.homeClubId, state.players]);

  const homeClubRecord = useMemo(
    () => state.clubs.find((c) => c.id === match.homeClubId) || null,
    [match.homeClubId, state.clubs]
  );
  const awayClubRecord = useMemo(
    () => state.clubs.find((c) => c.id === match.awayClubId) || null,
    [match.awayClubId, state.clubs]
  );

  const isHomeClubLeader = Boolean(
    currentUid &&
      (match.homeUid === currentUid ||
        homeClubRecord?.ownerUid === currentUid ||
        homeClubRecord?.captainUid === currentUid ||
        ((userRole === 'CLUB_MANAGER' || userRole === 'CAPTAIN') &&
          Boolean(match.homeClubId) &&
          userProfile?.assignedClubId === match.homeClubId))
  );
  const isAwayClubLeader = Boolean(
    currentUid &&
      (match.awayUid === currentUid ||
        awayClubRecord?.ownerUid === currentUid ||
        awayClubRecord?.captainUid === currentUid ||
        ((userRole === 'CLUB_MANAGER' || userRole === 'CAPTAIN') &&
          Boolean(match.awayClubId) &&
          userProfile?.assignedClubId === match.awayClubId))
  );

  const canEditLeg1 = Boolean(canActAsAdminOrRef || isHomeClubLeader || match.isSandbox);
  const canEditLeg2 = Boolean(canActAsAdminOrRef || isAwayClubLeader || match.isSandbox);
  const leg1Items = useMemo(
    () => legs.filter((l) => l.legNumber === 1).sort((a, b) => a.pairNumber - b.pairNumber),
    [legs]
  );
  const leg2Items = useMemo(
    () => legs.filter((l) => l.legNumber === 2).sort((a, b) => a.pairNumber - b.pairNumber),
    [legs]
  );
  const hasEditableLeg1 = canEditLeg1 && leg1Items.some((l) => l.status === 'scheduled');
  const hasEditableLeg2 = canEditLeg2 && leg2Items.some((l) => l.status === 'scheduled');
  const canOpenPairingModal = Boolean(
    onSavePlayerPairings &&
      totalLegs > 0 &&
      match.status !== 'completed' &&
      (hasEditableLeg1 || hasEditableLeg2)
  );

  const openPairingModal = () => {
    const initial: typeof pairingDraft = {};
    legs.forEach((leg) => {
      initial[leg.id] = {
        homePlayerId: leg.homePlayerId,
        homePlayerName: leg.homePlayerName,
        homePlayerUid: leg.homePlayerUid || null,
        awayPlayerId: leg.awayPlayerId,
        awayPlayerName: leg.awayPlayerName,
        awayPlayerUid: leg.awayPlayerUid || null,
      };
    });
    setPairingDraft(initial);
    setPairingTab(hasEditableLeg1 ? 'leg1' : 'leg2');
    setPairingModalOpen(true);
  };

  const handlePairingSelect = (
    targetLegId: string,
    legNumber: 1 | 2,
    side: 'home' | 'away',
    selectedPlayerId: string
  ) => {
    const pool = side === 'home' ? homeSquadOptions : awaySquadOptions;
    const chosen = pool.find((p) => p.id === selectedPlayerId);
    if (!chosen) return;

    setPairingDraft((prev) => {
      const next = { ...prev };
      const currentEntry = next[targetLegId];
      if (!currentEntry) return prev;

      const prevPlayer =
        side === 'home'
          ? {
              id: currentEntry.homePlayerId,
              name: currentEntry.homePlayerName,
              uid: currentEntry.homePlayerUid,
            }
          : {
              id: currentEntry.awayPlayerId,
              name: currentEntry.awayPlayerName,
              uid: currentEntry.awayPlayerUid,
            };

      // Auto-swap if chosen player is already assigned to another scheduled leg in the same round
      const sameRoundScheduled = (legNumber === 1 ? leg1Items : leg2Items).filter(
        (l) => l.id !== targetLegId && l.status === 'scheduled'
      );
      const duplicateLeg = sameRoundScheduled.find((l) => {
        const entry = next[l.id];
        if (!entry) return false;
        return (side === 'home' ? entry.homePlayerId : entry.awayPlayerId) === chosen.id;
      });

      if (duplicateLeg && next[duplicateLeg.id]) {
        next[duplicateLeg.id] = {
          ...next[duplicateLeg.id],
          ...(side === 'home'
            ? {
                homePlayerId: prevPlayer.id,
                homePlayerName: prevPlayer.name,
                homePlayerUid: prevPlayer.uid,
              }
            : {
                awayPlayerId: prevPlayer.id,
                awayPlayerName: prevPlayer.name,
                awayPlayerUid: prevPlayer.uid,
              }),
        };
      }

      next[targetLegId] = {
        ...currentEntry,
        ...(side === 'home'
          ? {
              homePlayerId: chosen.id,
              homePlayerName: chosen.name,
              homePlayerUid: chosen.uid,
            }
          : {
              awayPlayerId: chosen.id,
              awayPlayerName: chosen.name,
              awayPlayerUid: chosen.uid,
            }),
      };

      return next;
    });
  };

  const handleAutoPairActiveTab = () => {
    const activeItems = pairingTab === 'leg1' ? leg1Items : leg2Items;
    const isEditableTab = pairingTab === 'leg1' ? canEditLeg1 : canEditLeg2;
    if (!isEditableTab) return;

    const lockedHomeIds = new Set(
      activeItems
        .filter((l) => l.status !== 'scheduled')
        .map((l) => pairingDraft[l.id]?.homePlayerId || l.homePlayerId)
    );
    const lockedAwayIds = new Set(
      activeItems
        .filter((l) => l.status !== 'scheduled')
        .map((l) => pairingDraft[l.id]?.awayPlayerId || l.awayPlayerId)
    );

    const freeHome = homeSquadOptions.filter((p) => !lockedHomeIds.has(p.id));
    const freeAway = awaySquadOptions.filter((p) => !lockedAwayIds.has(p.id));
    const scheduledItems = activeItems.filter((l) => l.status === 'scheduled');

    setPairingDraft((prev) => {
      const next = { ...prev };
      scheduledItems.forEach((leg, idx) => {
        const hp = freeHome[idx] || homeSquadOptions[idx % Math.max(1, homeSquadOptions.length)];
        const ap = freeAway[idx] || awaySquadOptions[idx % Math.max(1, awaySquadOptions.length)];
        if (hp && ap) {
          next[leg.id] = {
            homePlayerId: hp.id,
            homePlayerName: hp.name,
            homePlayerUid: hp.uid,
            awayPlayerId: ap.id,
            awayPlayerName: ap.name,
            awayPlayerUid: ap.uid,
          };
        }
      });
      return next;
    });
  };

  const handleSubmitPairings = async () => {
    if (!onSavePlayerPairings) return;
    const updates: PlayerLegPairingUpdate[] = [];
    legs.forEach((leg) => {
      if (leg.status !== 'scheduled') return;
      const canEditThisLeg = leg.legNumber === 1 ? canEditLeg1 : canEditLeg2;
      if (!canEditThisLeg) return;
      const draft = pairingDraft[leg.id];
      if (!draft) return;
      updates.push({
        legId: leg.id,
        homePlayerId: draft.homePlayerId,
        homePlayerName: draft.homePlayerName,
        homePlayerUid: draft.homePlayerUid,
        awayPlayerId: draft.awayPlayerId,
        awayPlayerName: draft.awayPlayerName,
        awayPlayerUid: draft.awayPlayerUid,
      });
    });

    if (updates.length === 0) {
      setPairingModalOpen(false);
      return;
    }

    setSavingPairings(true);
    try {
      const ok = await onSavePlayerPairings(match, updates);
      if (ok) {
        setPairingModalOpen(false);
      }
    } finally {
      setSavingPairings(false);
    }
  };

  const tiePoints = useMemo(() => computeClubTiePoints(match), [match]);
  const winnerSide = getClubTieWinnerSide(match);
  const homeWon = winnerSide === 'home';
  const awayWon = winnerSide === 'away';
  const hasPointsScore = tiePoints.completedLegs > 0 || match.status === 'completed';
  const homeLeadsPts = hasPointsScore && tiePoints.homePoints > tiePoints.awayPoints;
  const awayLeadsPts = hasPointsScore && tiePoints.awayPoints > tiePoints.homePoints;
  const isKnockout = match.stage !== 'GROUP';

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
              <div className="flex flex-wrap items-center justify-center gap-1 text-[11px] font-semibold">
                <span className="text-slate-400 dark:text-slate-500">Home</span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`font-mono tabular-nums font-extrabold ${
                    homeLeadsPts
                      ? 'text-indigo-600 dark:text-[#ff7a45]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tiePoints.homePoints} pts
                </span>
                {homeWon && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                      <Trophy className="w-3 h-3" />
                      {isKnockout ? 'Advances' : 'Winner'}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Center Broadcast Readout: Goals + Earned Points */}
          <div className="flex flex-col items-center justify-center gap-1.5 px-1 sm:px-3">
            {/* Aggregate Goals */}
            <div className="flex flex-col items-center">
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
              <span className="text-[9.5px] font-mono font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500 mt-0.5">
                Goals
              </span>
            </div>

            {/* Earned Club Points Readout */}
            <div className="flex items-center gap-1.5 font-mono text-xs sm:text-[13px] font-black tabular-nums leading-none pt-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                PTS
              </span>
              <span
                className={
                  homeLeadsPts
                    ? 'text-indigo-600 dark:text-[#ff7a45]'
                    : hasPointsScore
                    ? 'text-slate-700 dark:text-slate-200'
                    : 'text-slate-300 dark:text-slate-600'
                }
              >
                {hasPointsScore ? tiePoints.homePoints : '-'}
              </span>
              <span className="text-slate-300 dark:text-slate-600 font-bold">:</span>
              <span
                className={
                  awayLeadsPts
                    ? 'text-indigo-600 dark:text-[#ff7a45]'
                    : hasPointsScore
                    ? 'text-slate-700 dark:text-slate-200'
                    : 'text-slate-300 dark:text-slate-600'
                }
              >
                {hasPointsScore ? tiePoints.awayPoints : '-'}
              </span>
            </div>

            {totalLegs > 0 && (
              <div className="w-24 sm:w-28 h-1 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden mt-0.5">
                <div
                  className="h-full rounded-full bg-indigo-600 dark:bg-[#ff7a45] transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            )}

            <div className="text-center space-y-0.5">
              <div className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {totalLegs > 0
                  ? `${completedLegs}/${totalLegs} Legs`
                  : match.status === 'completed'
                  ? 'Final Score'
                  : 'Club Tie'}
              </div>
              {totalLegs > 0 && tiePoints.completedLegs > 0 && (
                <div className="text-[10.5px] font-mono text-slate-400 dark:text-slate-500 tabular-nums whitespace-nowrap">
                  W {tiePoints.homeLegWins}–{tiePoints.awayLegWins}
                  {tiePoints.draws > 0 ? ` · D ${tiePoints.draws}` : ''}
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
              <div className="flex flex-wrap items-center justify-center gap-1 text-[11px] font-semibold">
                <span className="text-slate-400 dark:text-slate-500">Away</span>
                <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`font-mono tabular-nums font-extrabold ${
                    awayLeadsPts
                      ? 'text-indigo-600 dark:text-[#ff7a45]'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tiePoints.awayPoints} pts
                </span>
                {awayWon && (
                  <>
                    <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-bold">
                      <Trophy className="w-3 h-3" />
                      {isKnockout ? 'Advances' : 'Winner'}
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

        <div className="flex flex-wrap items-center gap-2">
          {canOpenPairingModal && (
            <Button size="xs" variant="outline" onClick={openPairingModal}>
              <ArrowLeftRight className="w-3 h-3" />
              Set Pairings
            </Button>
          )}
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
                          {pair.hasCustomSplitPairings
                            ? `Board ${String(pair.pairNumber).padStart(2, '0')}`
                            : `Pair ${String(pair.pairNumber).padStart(2, '0')}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {pair.hasCustomSplitPairings
                            ? 'Custom Home/Away Pairings'
                            : `${pair.legs.length} ${pair.legs.length === 1 ? 'Match' : 'Legs'}`}
                        </span>
                      </div>

                      <div className="font-semibold truncate">
                        {pair.hasCustomSplitPairings ? (
                          <span className="font-mono tabular-nums text-slate-400 dark:text-slate-500">
                            {pair.doneCount}/{pair.legs.length} Played
                          </span>
                        ) : pairHomeWon ? (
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

                    {/* Player vs Player Scoreboard Row (hidden when Leg 1 & Leg 2 use independent custom opponents) */}
                    {!pair.hasCustomSplitPairings && (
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
                    )}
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

      {/* Match Home/Away Player Pairings Modal */}
      <ModalShell
        open={pairingModalOpen}
        onClose={() => !savingPairings && setPairingModalOpen(false)}
        title="Home & Away Player Pairings"
        subtitle={`${match.homeName} vs ${match.awayName} · Choose which squad player faces which opponent in each club's home matches.`}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {/* Home Leg 1 vs Away Leg 2 Switcher */}
          {leg2Items.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPairingTab('leg1')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  pairingTab === 'leg1'
                    ? 'bg-indigo-600/10 dark:bg-[#ff7a45]/15 border-indigo-500 dark:border-[#ff7a45]'
                    : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubCrest
                    clubId={match.homeClubId || homePreset.id}
                    shortCode={homePreset.shortCode}
                    accentColor={homePreset.accentColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {match.homeName} Home (Leg 1)
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {canEditLeg1 ? 'You can edit these pairings' : 'Managed by Home Captain/Manager'}
                    </div>
                  </div>
                </div>
                {!canEditLeg1 && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
              </button>

              <button
                type="button"
                onClick={() => setPairingTab('leg2')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                  pairingTab === 'leg2'
                    ? 'bg-violet-600/10 dark:bg-[#ec4899]/15 border-violet-500 dark:border-[#ec4899]'
                    : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubCrest
                    clubId={match.awayClubId || awayPreset.id}
                    shortCode={awayPreset.shortCode}
                    accentColor={awayPreset.accentColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {match.awayName} Home (Leg 2)
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {canEditLeg2 ? 'You can edit these pairings' : 'Managed by Away Captain/Manager'}
                    </div>
                  </div>
                </div>
                {!canEditLeg2 && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
              </button>
            </div>
          )}

          {/* Active Leg Tab Rows */}
          {(() => {
            const isLeg1 = pairingTab === 'leg1';
            const activeItems = isLeg1 ? leg1Items : leg2Items;
            const canEditActive = isLeg1 ? canEditLeg1 : canEditLeg2;
            const hostClubName = isLeg1 ? match.homeName : match.awayName;
            const visitorClubName = isLeg1 ? match.awayName : match.homeName;
            const hostOptions = isLeg1 ? homeSquadOptions : awaySquadOptions;
            const visitorOptions = isLeg1 ? awaySquadOptions : homeSquadOptions;
            const hostSide: 'home' | 'away' = isLeg1 ? 'home' : 'away';
            const visitorSide: 'home' | 'away' = isLeg1 ? 'away' : 'home';

            return (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    {hostClubName} Home Matches vs {visitorClubName}
                  </div>
                  {canEditActive && activeItems.some((l) => l.status === 'scheduled') && (
                    <Button size="xs" variant="outline" onClick={handleAutoPairActiveTab}>
                      <Shuffle className="w-3 h-3" />
                      Auto-Match by OVR
                    </Button>
                  )}
                </div>

                <div className="max-h-[340px] overflow-y-auto pr-1 space-y-2.5">
                  {activeItems.map((leg) => {
                    const draft = pairingDraft[leg.id] || {
                      homePlayerId: leg.homePlayerId,
                      homePlayerName: leg.homePlayerName,
                      homePlayerUid: leg.homePlayerUid || null,
                      awayPlayerId: leg.awayPlayerId,
                      awayPlayerName: leg.awayPlayerName,
                      awayPlayerUid: leg.awayPlayerUid || null,
                    };
                    const isLocked = leg.status !== 'scheduled' || !canEditActive;
                    const hostSelectedId = isLeg1 ? draft.homePlayerId : draft.awayPlayerId;
                    const visitorSelectedId = isLeg1 ? draft.awayPlayerId : draft.homePlayerId;

                    return (
                      <div
                        key={leg.id}
                        className="p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.025] space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-bold text-slate-500 dark:text-slate-400">
                            Match #{String(leg.pairNumber).padStart(2, '0')} · {isLeg1 ? 'Leg 1' : 'Leg 2'}
                          </span>
                          {leg.status !== 'scheduled' ? (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                              <Lock className="w-3 h-3" />
                              Locked ({leg.status})
                            </span>
                          ) : !canEditActive ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-400">
                              <Lock className="w-3 h-3" />
                              View Only
                            </span>
                          ) : (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              Editable
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2">
                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-[#ff7a45] block truncate">
                              {hostClubName} (Host)
                            </label>
                            <select
                              disabled={isLocked}
                              value={hostSelectedId}
                              onChange={(e) =>
                                handlePairingSelect(leg.id, leg.legNumber, hostSide, e.target.value)
                              }
                              className="w-full h-10 px-2.5 rounded-xl nm-input text-xs font-bold disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {hostOptions.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                  {p.ovr ? ` (${p.ovr} OVR)` : ''}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="text-center font-mono text-[11px] font-black text-slate-400 dark:text-slate-500 pt-3 hidden sm:block">
                            VS
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block truncate">
                              {visitorClubName} (Opponent)
                            </label>
                            <select
                              disabled={isLocked}
                              value={visitorSelectedId}
                              onChange={(e) =>
                                handlePairingSelect(
                                  leg.id,
                                  leg.legNumber,
                                  visitorSide,
                                  e.target.value
                                )
                              }
                              className="w-full h-10 px-2.5 rounded-xl nm-input text-xs font-bold disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {visitorOptions.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                  {p.ovr ? ` (${p.ovr} OVR)` : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Footer Save / Cancel */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Selecting a player already used in this round automatically swaps slots.
            </span>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={savingPairings}
                onClick={() => setPairingModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={savingPairings}
                onClick={handleSubmitPairings}
              >
                <Save className="w-3.5 h-3.5" />
                {savingPairings ? 'Saving...' : 'Save Pairings'}
              </Button>
            </div>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
