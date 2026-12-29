import React, { useMemo, useState } from 'react';
import {
  Check,
  Crown,
  Edit3,
  Plus,
  Search,
  Swords,
  Trash2,
  Trophy,
} from 'lucide-react';
import { Club, Player } from '../types/league';
import {
  getClubPreset,
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRegistrationRecord,
} from '../types/tournament';
import {
  computeClubTiePoints,
  getClubTieWinnerSide,
  KnockoutSlotClubChoice,
} from '../services/tournamentService';
import { ClubCrest } from './ClubCrest';
import { Button, ModalShell } from './ui/Primitives';

type BracketSlotStage = 'QTR' | 'SEMI' | 'FINAL' | '3RD_PLACE';

interface SlotTarget {
  stage: BracketSlotStage;
  matchIndex: number;
  side: 'home' | 'away';
  label: string;
  currentClubId: string | null;
  opponentClubId: string | null;
}

interface KnockoutBracketTreeProps {
  tournament: TournamentRecord;
  matches: TournamentMatchRecord[];
  approvedRegs: TournamentRegistrationRecord[];
  allClubs: Club[];
  allPlayers: Player[];
  canManageBracket: boolean;
  onAssignSlot: (
    stage: BracketSlotStage,
    matchIndex: number,
    side: 'home' | 'away',
    choice: KnockoutSlotClubChoice | null
  ) => Promise<boolean>;
  onSelectMatch?: (match: TournamentMatchRecord) => void;
}

// Coordinate system: 1000 x 500 symmetrical tree matching the 7-column diagram
const BOX_W = 108;
const BOX_H = 82;
const CENTER_W = 118;
const CENTER_H = 96;

const COL_X = {
  leftQf: 74, // left: 20, right: 128
  leftSf: 206, // left: 152, right: 260
  leftFin: 348, // left: 294, right: 402
  center: 500, // left: 441, right: 559
  rightFin: 652, // left: 598, right: 706
  rightSf: 794, // left: 740, right: 848
  rightQf: 926, // left: 872, right: 980
} as const;

const ROW_Y = {
  qf1Home: 66,
  qf1Away: 194,
  sfTop: 130,
  qf2Home: 306,
  qf2Away: 434,
  sfBot: 370,
  finalRow: 250,
} as const;

export function KnockoutBracketTree({
  tournament,
  matches,
  approvedRegs,
  allClubs,
  allPlayers,
  canManageBracket,
  onAssignSlot,
  onSelectMatch,
}: KnockoutBracketTreeProps) {
  const [pickerTarget, setPickerTarget] = useState<SlotTarget | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  const findMatch = (stage: BracketSlotStage, matchIndex: number): TournamentMatchRecord | null => {
    const exact = matches.find((m) => m.stage === stage && m.matchIndex === matchIndex);
    if (exact) return exact;
    const byStage = matches
      .filter((m) => m.stage === stage)
      .sort((a, b) => a.matchIndex - b.matchIndex);
    return byStage[matchIndex] || null;
  };

  const qf1 = findMatch('QTR', 0);
  const qf2 = findMatch('QTR', 1);
  const qf3 = findMatch('QTR', 2);
  const qf4 = findMatch('QTR', 3);
  const sf1 = findMatch('SEMI', 0);
  const sf2 = findMatch('SEMI', 1);
  const finalMatch = findMatch('FINAL', 0);
  const thirdPlaceMatch = matches.find((m) => m.stage === '3RD_PLACE') || null;

  const finalWinnerSide = finalMatch ? getClubTieWinnerSide(finalMatch) : null;
  const finalPoints = finalMatch ? computeClubTiePoints(finalMatch) : null;
  const championClubId =
    finalWinnerSide === 'home'
      ? finalMatch?.homeClubId || null
      : finalWinnerSide === 'away'
      ? finalMatch?.awayClubId || null
      : null;
  const championName =
    finalWinnerSide === 'home'
      ? finalMatch?.homeName || tournament.championName || null
      : finalWinnerSide === 'away'
      ? finalMatch?.awayName || tournament.championName || null
      : tournament.championName || null;

  const clubChoices = useMemo(() => {
    const regByClubId = new Map<string, TournamentRegistrationRecord>();
    approvedRegs.forEach((r) => {
      if (r.clubId) regByClubId.set(r.clubId, r);
    });

    const avgOvrByClubId = new Map<string, number>();
    const totals = new Map<string, { sum: number; count: number }>();
    allPlayers.forEach((p) => {
      if (!p.clubId) return;
      const cur = totals.get(p.clubId) || { sum: 0, count: 0 };
      cur.sum += p.ovr;
      cur.count += 1;
      totals.set(p.clubId, cur);
    });
    totals.forEach((val, cid) => {
      avgOvrByClubId.set(cid, Math.round(val.sum / val.count));
    });

    const enrolled: Array<{
      choice: KnockoutSlotClubChoice;
      shortCode: string;
      accentColor: string;
      groupName?: string | null;
      enrolled: boolean;
    }> = [];

    approvedRegs.forEach((r) => {
      if (!r.clubId) return;
      const preset = getClubPreset(r.clubId);
      enrolled.push({
        choice: {
          clubId: r.clubId,
          name: r.inGameName,
          uid: r.uid,
          ovr: r.ovr,
        },
        shortCode: preset.shortCode,
        accentColor: preset.accentColor,
        groupName: r.groupName,
        enrolled: true,
      });
    });

    const others: typeof enrolled = [];
    allClubs.forEach((c) => {
      if (regByClubId.has(c.id)) return;
      const preset = getClubPreset(c.id);
      others.push({
        choice: {
          clubId: c.id,
          name: c.name,
          uid: c.ownerUid || c.captainUid || null,
          ovr: avgOvrByClubId.get(c.id) ?? 104,
        },
        shortCode: c.shortCode || preset.shortCode,
        accentColor: c.accentColor || preset.accentColor,
        groupName: null,
        enrolled: false,
      });
    });

    return { enrolled, others };
  }, [allClubs, allPlayers, approvedRegs]);

  const filteredChoices = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const filterFn = (item: (typeof clubChoices.enrolled)[number]) =>
      !q ||
      item.choice.name.toLowerCase().includes(q) ||
      item.shortCode.toLowerCase().includes(q) ||
      (item.groupName && `group ${item.groupName}`.toLowerCase().includes(q));
    return {
      enrolled: clubChoices.enrolled.filter(filterFn),
      others: clubChoices.others.filter(filterFn),
    };
  }, [clubChoices, pickerSearch]);

  const openPicker = (target: SlotTarget) => {
    if (!canManageBracket) return;
    setPickerSearch('');
    setPickerTarget(target);
  };

  const handlePickClub = async (choice: KnockoutSlotClubChoice | null) => {
    if (!pickerTarget) return;
    setSavingSlot(true);
    try {
      const ok = await onAssignSlot(
        pickerTarget.stage,
        pickerTarget.matchIndex,
        pickerTarget.side,
        choice
      );
      if (ok) {
        setPickerTarget(null);
      }
    } finally {
      setSavingSlot(false);
    }
  };

  const renderSlotBox = (params: {
    xCenter: number;
    yCenter: number;
    match: TournamentMatchRecord | null;
    stage: BracketSlotStage;
    matchIndex: number;
    side: 'home' | 'away';
    slotCode: string;
    slotTitle: string;
  }) => {
    const { xCenter, yCenter, match, stage, matchIndex, side, slotCode, slotTitle } = params;
    const clubId = side === 'home' ? match?.homeClubId || null : match?.awayClubId || null;
    const clubName = side === 'home' ? match?.homeName || '' : match?.awayName || '';
    const score = side === 'home' ? match?.homeScore : match?.awayScore;
    const ptsSummary = match ? computeClubTiePoints(match) : null;
    const sidePts =
      ptsSummary && (ptsSummary.completedLegs > 0 || match?.status === 'completed')
        ? side === 'home'
          ? ptsSummary.homePoints
          : ptsSummary.awayPoints
        : null;
    const opponentClubId = side === 'home' ? match?.awayClubId || null : match?.homeClubId || null;
    const winnerSide = match ? getClubTieWinnerSide(match) : null;
    const isWinner = winnerSide === side;
    const isEliminated = winnerSide !== null && winnerSide !== side;
    const preset = clubId ? getClubPreset(clubId) : null;

    const leftPct = ((xCenter - BOX_W / 2) / 1000) * 100;
    const topPct = ((yCenter - BOX_H / 2) / 500) * 100;
    const widthPct = (BOX_W / 1000) * 100;
    const heightPct = (BOX_H / 500) * 100;

    const handleClick = () => {
      if (canManageBracket) {
        openPicker({
          stage,
          matchIndex,
          side,
          label: slotTitle,
          currentClubId: clubId,
          opponentClubId,
        });
      } else if (match && match.homeClubId && match.awayClubId && onSelectMatch) {
        onSelectMatch(match);
      }
    };

    const interactive = canManageBracket || Boolean(match?.homeClubId && match?.awayClubId && onSelectMatch);

    return (
      <button
        key={`${stage}-${matchIndex}-${side}`}
        type="button"
        onClick={handleClick}
        disabled={!interactive}
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: `${widthPct}%`,
          height: `${heightPct}%`,
        }}
        title={
          canManageBracket
            ? clubId
              ? `${clubName} — Click to change or clear slot`
              : `Click to assign club to ${slotTitle}`
            : clubId
            ? clubName
            : slotTitle
        }
        className={`group absolute rounded-2xl border transition-all duration-200 flex flex-col items-center justify-center px-1.5 py-1 text-center select-none ${
          isWinner
            ? 'bg-amber-50/95 dark:bg-amber-500/15 border-amber-400 shadow-[0_6px_18px_-8px_rgba(245,158,11,0.5)]'
            : clubId
            ? 'bg-white dark:bg-slate-900 border-slate-300/90 dark:border-white/20 shadow-sm'
            : 'bg-slate-50/90 dark:bg-slate-900/70 border-dashed border-slate-300 dark:border-white/15'
        } ${
          interactive
            ? 'cursor-pointer hover:-translate-y-0.5 hover:border-indigo-500 dark:hover:border-[#ff7a45] hover:shadow-md'
            : 'cursor-default'
        } ${isEliminated ? 'opacity-65' : ''}`}
      >
        {/* Top corner mini code & points/goals readout */}
        <div className="absolute top-1 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none">
          <span className="text-[8.5px] font-mono font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {slotCode}
          </span>
          {(sidePts != null || score != null) && clubId && (
            <span
              className={`text-[9px] font-mono font-black tabular-nums px-1 rounded ${
                isWinner
                  ? 'bg-amber-400/25 text-amber-800 dark:text-amber-200'
                  : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200'
              }`}
            >
              {sidePts != null ? `${sidePts}p` : score}
            </span>
          )}
        </div>

        {clubId && preset ? (
          <div className="flex flex-col items-center justify-center gap-1 mt-2 w-full">
            <ClubCrest
              clubId={clubId}
              shortCode={preset.shortCode}
              accentColor={preset.accentColor}
              size="sm"
              className="!w-8 !h-8 !rounded-xl shrink-0"
            />
            <span className="text-[10px] font-extrabold tracking-tight text-slate-900 dark:text-white leading-tight line-clamp-1 max-w-full px-0.5">
              {clubName}
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-1 mt-1.5 text-slate-400 dark:text-slate-500">
            {canManageBracket ? (
              <>
                <span className="w-6 h-6 rounded-full bg-indigo-500/10 dark:bg-[#ff7a45]/15 text-indigo-600 dark:text-[#ff7a45] flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Plus className="w-3.5 h-3.5" />
                </span>
                <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400 group-hover:text-indigo-600 dark:group-hover:text-[#ff7a45]">
                  Add Club
                </span>
              </>
            ) : (
              <span className="text-[10px] font-bold uppercase tracking-wider">TBD</span>
            )}
          </div>
        )}

        {/* Hover Edit indicator for Admin/Host */}
        {canManageBracket && clubId && (
          <span className="opacity-0 group-hover:opacity-100 transition-opacity absolute -bottom-1.5 right-1.5 w-5 h-5 rounded-full bg-indigo-600 dark:bg-[#ff7a45] text-white flex items-center justify-center shadow-sm">
            <Edit3 className="w-2.5 h-2.5" />
          </span>
        )}
      </button>
    );
  };

  // Connector geometry helpers (1000 x 500)
  const qfLeftRightEdge = COL_X.leftQf + BOX_W / 2; // 128
  const sfLeftTop = ROW_Y.sfTop - BOX_H / 2; // 89
  const sfLeftBotTop = ROW_Y.sfBot - BOX_H / 2; // 329
  const sfLeftRightEdge = COL_X.leftSf + BOX_W / 2; // 260
  const finTop = ROW_Y.finalRow - BOX_H / 2; // 209
  const finBot = ROW_Y.finalRow + BOX_H / 2; // 291
  const finLeftRightEdge = COL_X.leftFin + BOX_W / 2; // 402
  const centerLeftEdge = COL_X.center - CENTER_W / 2; // 441
  const centerRightEdge = COL_X.center + CENTER_W / 2; // 559
  const finRightLeftEdge = COL_X.rightFin - BOX_W / 2; // 598
  const sfRightLeftEdge = COL_X.rightSf - BOX_W / 2; // 740
  const qfRightLeftEdge = COL_X.rightQf - BOX_W / 2; // 872

  const lineClass = (active: boolean) =>
    active
      ? 'stroke-indigo-500 dark:stroke-[#ff7a45]'
      : 'stroke-slate-400/80 dark:stroke-slate-600';

  const qf1Ready = Boolean(qf1?.homeClubId && qf1?.awayClubId);
  const qf2Ready = Boolean(qf2?.homeClubId && qf2?.awayClubId);
  const qf3Ready = Boolean(qf3?.homeClubId && qf3?.awayClubId);
  const qf4Ready = Boolean(qf4?.homeClubId && qf4?.awayClubId);
  const sf1Ready = Boolean(sf1?.homeClubId && sf1?.awayClubId);
  const sf2Ready = Boolean(sf2?.homeClubId && sf2?.awayClubId);
  const finalReady = Boolean(finalMatch?.homeClubId && finalMatch?.awayClubId);

  const champPreset = championClubId ? getClubPreset(championClubId) : null;

  return (
    <div className="space-y-4">
      {/* Main Symmetrical Tree Card */}
      <div className="nm-flat rounded-[28px] p-4 sm:p-6 space-y-3 overflow-hidden">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
              Knockout Bracket Tree
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {canManageBracket
                ? 'Click any Quarter-Final, Semi-Final, or Final slot to add a club. Adding two rival clubs auto-creates their match below.'
                : 'Quarter-Finals, Semi-Finals, and Grand Final bracket progression.'}
            </p>
          </div>
          {canManageBracket && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-600 dark:text-[#ff7a45] bg-indigo-500/10 dark:bg-[#ff7a45]/15 px-3 py-1.5 rounded-xl">
              <Edit3 className="w-3.5 h-3.5" />
              Admin Interactive Edit Active
            </span>
          )}
        </div>

        {/* Scrollable Symmetrical Canvas */}
        <div className="overflow-x-auto pb-2 -mx-1 px-1">
          <div className="min-w-[820px] w-full">
            {/* 7-Column Stage Header Strip */}
            <div className="grid grid-cols-7 text-center text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 px-1">
              <span>Quarter-Final</span>
              <span>Semi-Final</span>
              <span>Finalist</span>
              <span className="text-amber-600 dark:text-amber-400">Grand Final</span>
              <span>Finalist</span>
              <span>Semi-Final</span>
              <span>Quarter-Final</span>
            </div>

            {/* Exact 1000x500 Aspect Ratio Stage */}
            <div className="relative w-full aspect-[1000/500] min-h-[410px] max-h-[520px] rounded-2xl bg-slate-50/75 dark:bg-slate-950/50 border border-slate-200/80 dark:border-white/10">
              {/* Orthogonal SVG Connector Lines */}
              <svg
                viewBox="0 0 1000 500"
                preserveAspectRatio="none"
                className="absolute inset-0 w-full h-full pointer-events-none"
                aria-hidden="true"
              >
                {/* LEFT QF1 -> LEFT SF1 HOME */}
                <path
                  d={`M ${qfLeftRightEdge} ${ROW_Y.qf1Home} H ${COL_X.leftSf} V ${sfLeftTop}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf1Ready || Boolean(sf1?.homeClubId))}
                />
                <path
                  d={`M ${qfLeftRightEdge} ${ROW_Y.qf1Away} H ${COL_X.leftSf} V ${ROW_Y.sfTop + BOX_H / 2}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf1Ready || Boolean(sf1?.homeClubId))}
                />

                {/* LEFT QF2 -> LEFT SF1 AWAY */}
                <path
                  d={`M ${qfLeftRightEdge} ${ROW_Y.qf2Home} H ${COL_X.leftSf} V ${sfLeftBotTop}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf2Ready || Boolean(sf1?.awayClubId))}
                />
                <path
                  d={`M ${qfLeftRightEdge} ${ROW_Y.qf2Away} H ${COL_X.leftSf} V ${ROW_Y.sfBot + BOX_H / 2}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf2Ready || Boolean(sf1?.awayClubId))}
                />

                {/* LEFT SF1 -> LEFT FINALIST */}
                <path
                  d={`M ${sfLeftRightEdge} ${ROW_Y.sfTop} H ${COL_X.leftFin} V ${finTop}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(sf1Ready || Boolean(finalMatch?.homeClubId))}
                />
                <path
                  d={`M ${sfLeftRightEdge} ${ROW_Y.sfBot} H ${COL_X.leftFin} V ${finBot}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(sf1Ready || Boolean(finalMatch?.homeClubId))}
                />

                {/* LEFT FINALIST -> CENTER GRAND FINAL */}
                <path
                  d={`M ${finLeftRightEdge} ${ROW_Y.finalRow} H ${centerLeftEdge}`}
                  fill="none"
                  strokeWidth={2.2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(finalReady || Boolean(championName))}
                />

                {/* CENTER GRAND FINAL -> RIGHT FINALIST */}
                <path
                  d={`M ${centerRightEdge} ${ROW_Y.finalRow} H ${finRightLeftEdge}`}
                  fill="none"
                  strokeWidth={2.2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(finalReady || Boolean(championName))}
                />

                {/* RIGHT SF2 -> RIGHT FINALIST */}
                <path
                  d={`M ${sfRightLeftEdge} ${ROW_Y.sfTop} H ${COL_X.rightFin} V ${finTop}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(sf2Ready || Boolean(finalMatch?.awayClubId))}
                />
                <path
                  d={`M ${sfRightLeftEdge} ${ROW_Y.sfBot} H ${COL_X.rightFin} V ${finBot}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(sf2Ready || Boolean(finalMatch?.awayClubId))}
                />

                {/* RIGHT QF3 -> RIGHT SF2 HOME */}
                <path
                  d={`M ${qfRightLeftEdge} ${ROW_Y.qf1Home} H ${COL_X.rightSf} V ${sfLeftTop}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf3Ready || Boolean(sf2?.homeClubId))}
                />
                <path
                  d={`M ${qfRightLeftEdge} ${ROW_Y.qf1Away} H ${COL_X.rightSf} V ${ROW_Y.sfTop + BOX_H / 2}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf3Ready || Boolean(sf2?.homeClubId))}
                />

                {/* RIGHT QF4 -> RIGHT SF2 AWAY */}
                <path
                  d={`M ${qfRightLeftEdge} ${ROW_Y.qf2Home} H ${COL_X.rightSf} V ${sfLeftBotTop}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf4Ready || Boolean(sf2?.awayClubId))}
                />
                <path
                  d={`M ${qfRightLeftEdge} ${ROW_Y.qf2Away} H ${COL_X.rightSf} V ${ROW_Y.sfBot + BOX_H / 2}`}
                  fill="none"
                  strokeWidth={2}
                  vectorEffect="non-scaling-stroke"
                  className={lineClass(qf4Ready || Boolean(sf2?.awayClubId))}
                />
              </svg>

              {/* LEFT SIDE: QUARTER-FINALS (QF1 & QF2) */}
              {renderSlotBox({
                xCenter: COL_X.leftQf,
                yCenter: ROW_Y.qf1Home,
                match: qf1,
                stage: 'QTR',
                matchIndex: 0,
                side: 'home',
                slotCode: 'QF1 H',
                slotTitle: 'Quarter-Final 1 · Home Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.leftQf,
                yCenter: ROW_Y.qf1Away,
                match: qf1,
                stage: 'QTR',
                matchIndex: 0,
                side: 'away',
                slotCode: 'QF1 A',
                slotTitle: 'Quarter-Final 1 · Away Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.leftQf,
                yCenter: ROW_Y.qf2Home,
                match: qf2,
                stage: 'QTR',
                matchIndex: 1,
                side: 'home',
                slotCode: 'QF2 H',
                slotTitle: 'Quarter-Final 2 · Home Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.leftQf,
                yCenter: ROW_Y.qf2Away,
                match: qf2,
                stage: 'QTR',
                matchIndex: 1,
                side: 'away',
                slotCode: 'QF2 A',
                slotTitle: 'Quarter-Final 2 · Away Slot',
              })}

              {/* LEFT SIDE: SEMI-FINAL 1 */}
              {renderSlotBox({
                xCenter: COL_X.leftSf,
                yCenter: ROW_Y.sfTop,
                match: sf1,
                stage: 'SEMI',
                matchIndex: 0,
                side: 'home',
                slotCode: 'SF1 H',
                slotTitle: 'Semi-Final 1 · Home Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.leftSf,
                yCenter: ROW_Y.sfBot,
                match: sf1,
                stage: 'SEMI',
                matchIndex: 0,
                side: 'away',
                slotCode: 'SF1 A',
                slotTitle: 'Semi-Final 1 · Away Slot',
              })}

              {/* LEFT FINALIST */}
              {renderSlotBox({
                xCenter: COL_X.leftFin,
                yCenter: ROW_Y.finalRow,
                match: finalMatch,
                stage: 'FINAL',
                matchIndex: 0,
                side: 'home',
                slotCode: 'FIN H',
                slotTitle: 'Grand Final · Left Finalist',
              })}

              {/* CENTER BOX: GRAND FINAL / CHAMPION */}
              <button
                type="button"
                onClick={() => {
                  if (finalMatch && finalReady && onSelectMatch) {
                    onSelectMatch(finalMatch);
                  }
                }}
                disabled={!finalReady || !onSelectMatch}
                style={{
                  left: `${((COL_X.center - CENTER_W / 2) / 1000) * 100}%`,
                  top: `${((ROW_Y.finalRow - CENTER_H / 2) / 500) * 100}%`,
                  width: `${(CENTER_W / 1000) * 100}%`,
                  height: `${(CENTER_H / 500) * 100}%`,
                }}
                className={`absolute rounded-2xl border-2 flex flex-col items-center justify-center px-2 py-1.5 text-center transition-all ${
                  championName
                    ? 'bg-gradient-to-b from-amber-50 to-amber-100/90 dark:from-amber-500/20 dark:to-amber-600/10 border-amber-400 shadow-[0_10px_28px_-10px_rgba(245,158,11,0.55)]'
                    : finalReady
                    ? 'bg-white dark:bg-slate-900 border-indigo-500 dark:border-[#ff7a45] shadow-md cursor-pointer hover:scale-[1.03]'
                    : 'bg-white/95 dark:bg-slate-900/90 border-slate-300 dark:border-white/20'
                }`}
              >
                {championName ? (
                  <>
                    <div className="inline-flex items-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-300">
                      <Crown className="w-3 h-3 text-amber-500" />
                      Champion
                    </div>
                    {championClubId && champPreset ? (
                      <ClubCrest
                        clubId={championClubId}
                        shortCode={champPreset.shortCode}
                        accentColor={champPreset.accentColor}
                        size="sm"
                        className="!w-8 !h-8 !rounded-xl my-0.5"
                      />
                    ) : (
                      <Trophy className="w-6 h-6 text-amber-500 my-0.5" />
                    )}
                    <span className="text-[10px] font-black text-slate-950 dark:text-white line-clamp-1 max-w-full">
                      {championName}
                    </span>
                  </>
                ) : (
                  <>
                    <Trophy className="w-5 h-5 text-amber-500 mb-1" />
                    <span className="text-[9.5px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Grand Final
                    </span>
                    {finalReady ? (
                      <div className="mt-0.5 flex flex-col items-center leading-tight">
                        <span className="font-mono text-[10.5px] font-black tabular-nums text-indigo-600 dark:text-[#ff7a45]">
                          {finalPoints && finalPoints.completedLegs > 0
                            ? `${finalPoints.homePoints}p - ${finalPoints.awayPoints}p`
                            : finalMatch?.homeScore != null && finalMatch?.awayScore != null
                            ? `${finalMatch.homeScore} - ${finalMatch.awayScore}`
                            : 'LIVE TIE'}
                        </span>
                        {finalPoints &&
                          finalPoints.completedLegs > 0 &&
                          finalMatch?.homeScore != null &&
                          finalMatch?.awayScore != null && (
                            <span className="font-mono text-[9px] font-bold tabular-nums text-slate-400 dark:text-slate-500">
                              {finalMatch.homeScore}-{finalMatch.awayScore} G
                            </span>
                          )}
                      </div>
                    ) : (
                      <span className="text-[9px] font-semibold text-slate-400 dark:text-slate-500">
                        Winner Box
                      </span>
                    )}
                  </>
                )}
              </button>

              {/* RIGHT FINALIST */}
              {renderSlotBox({
                xCenter: COL_X.rightFin,
                yCenter: ROW_Y.finalRow,
                match: finalMatch,
                stage: 'FINAL',
                matchIndex: 0,
                side: 'away',
                slotCode: 'FIN A',
                slotTitle: 'Grand Final · Right Finalist',
              })}

              {/* RIGHT SIDE: SEMI-FINAL 2 */}
              {renderSlotBox({
                xCenter: COL_X.rightSf,
                yCenter: ROW_Y.sfTop,
                match: sf2,
                stage: 'SEMI',
                matchIndex: 1,
                side: 'home',
                slotCode: 'SF2 H',
                slotTitle: 'Semi-Final 2 · Home Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.rightSf,
                yCenter: ROW_Y.sfBot,
                match: sf2,
                stage: 'SEMI',
                matchIndex: 1,
                side: 'away',
                slotCode: 'SF2 A',
                slotTitle: 'Semi-Final 2 · Away Slot',
              })}

              {/* RIGHT SIDE: QUARTER-FINALS (QF3 & QF4) */}
              {renderSlotBox({
                xCenter: COL_X.rightQf,
                yCenter: ROW_Y.qf1Home,
                match: qf3,
                stage: 'QTR',
                matchIndex: 2,
                side: 'home',
                slotCode: 'QF3 H',
                slotTitle: 'Quarter-Final 3 · Home Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.rightQf,
                yCenter: ROW_Y.qf1Away,
                match: qf3,
                stage: 'QTR',
                matchIndex: 2,
                side: 'away',
                slotCode: 'QF3 A',
                slotTitle: 'Quarter-Final 3 · Away Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.rightQf,
                yCenter: ROW_Y.qf2Home,
                match: qf4,
                stage: 'QTR',
                matchIndex: 3,
                side: 'home',
                slotCode: 'QF4 H',
                slotTitle: 'Quarter-Final 4 · Home Slot',
              })}
              {renderSlotBox({
                xCenter: COL_X.rightQf,
                yCenter: ROW_Y.qf2Away,
                match: qf4,
                stage: 'QTR',
                matchIndex: 3,
                side: 'away',
                slotCode: 'QF4 A',
                slotTitle: 'Quarter-Final 4 · Away Slot',
              })}
            </div>
          </div>
        </div>

        {/* Optional 3rd Place Bronze Playoff Strip */}
        {(thirdPlaceMatch || canManageBracket) && (
          <div className="pt-3 border-t border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Swords className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>3rd Place Bronze Playoff</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(['home', 'away'] as const).map((side) => {
                const cid =
                  side === 'home'
                    ? thirdPlaceMatch?.homeClubId || null
                    : thirdPlaceMatch?.awayClubId || null;
                const cname =
                  side === 'home'
                    ? thirdPlaceMatch?.homeName || '3rd Place Home'
                    : thirdPlaceMatch?.awayName || '3rd Place Away';
                const preset = cid ? getClubPreset(cid) : null;
                return (
                  <button
                    key={side}
                    type="button"
                    disabled={!canManageBracket}
                    onClick={() =>
                      openPicker({
                        stage: '3RD_PLACE',
                        matchIndex: thirdPlaceMatch?.matchIndex ?? 1,
                        side,
                        label: `3rd Place Bronze · ${side === 'home' ? 'Home' : 'Away'} Slot`,
                        currentClubId: cid,
                        opponentClubId:
                          side === 'home'
                            ? thirdPlaceMatch?.awayClubId || null
                            : thirdPlaceMatch?.homeClubId || null,
                      })
                    }
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors ${
                      cid
                        ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/15 text-slate-800 dark:text-slate-100'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-dashed border-slate-300 dark:border-white/15 text-slate-400 dark:text-slate-500'
                    } ${
                      canManageBracket
                        ? 'cursor-pointer hover:border-indigo-500 dark:hover:border-[#ff7a45]'
                        : 'cursor-default'
                    }`}
                  >
                    {cid && preset ? (
                      <ClubCrest
                        clubId={cid}
                        shortCode={preset.shortCode}
                        accentColor={preset.accentColor}
                        size="sm"
                        className="!w-5 !h-5 !rounded-md"
                      />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{cid ? cname : `Set ${side === 'home' ? 'Home' : 'Away'}`}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Club Picker Modal */}
      <ModalShell
        open={Boolean(pickerTarget)}
        onClose={() => !savingSlot && setPickerTarget(null)}
        title={pickerTarget?.label || 'Assign Bracket Club'}
        subtitle="Select a club for this bracket slot. Once both rival slots are filled, their full Club-vs-Club match is created below."
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4">
          {/* Search + Clear Slot */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Search club name, tag, or group..."
                className="w-full h-10 pl-10 pr-3 rounded-xl nm-input text-xs font-semibold"
              />
            </div>
            {pickerTarget?.currentClubId && (
              <Button
                size="xs"
                variant="danger"
                disabled={savingSlot}
                onClick={() => handlePickClub(null)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </Button>
            )}
          </div>

          <div className="max-h-[340px] overflow-y-auto pr-1 space-y-4">
            {/* Enrolled Clubs */}
            {filteredChoices.enrolled.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10.5px] font-black uppercase tracking-wider text-indigo-600 dark:text-[#ff7a45] px-1">
                  Tournament Clubs ({filteredChoices.enrolled.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredChoices.enrolled.map((item) => {
                    const isCurrent = pickerTarget?.currentClubId === item.choice.clubId;
                    const isOpponent = pickerTarget?.opponentClubId === item.choice.clubId;
                    return (
                      <button
                        key={item.choice.clubId}
                        type="button"
                        disabled={savingSlot || isOpponent}
                        onClick={() => handlePickClub(item.choice)}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border text-left transition-all ${
                          isCurrent
                            ? 'bg-indigo-500/10 dark:bg-[#ff7a45]/15 border-indigo-500 dark:border-[#ff7a45]'
                            : isOpponent
                            ? 'opacity-45 bg-slate-100 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 cursor-not-allowed'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 hover:border-indigo-400 dark:hover:border-[#ff7a45] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest
                            clubId={item.choice.clubId}
                            shortCode={item.shortCode}
                            accentColor={item.accentColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.choice.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {item.groupName ? `Grp ${item.groupName} · ` : ''}
                              OVR {item.choice.ovr ?? 104}
                            </div>
                          </div>
                        </div>
                        {isCurrent && (
                          <Check className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
                        )}
                        {isOpponent && (
                          <span className="text-[9.5px] font-bold uppercase text-rose-500 shrink-0">
                            Rival
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Other League Clubs */}
            {filteredChoices.others.length > 0 && (
              <div className="space-y-2">
                <div className="text-[10.5px] font-black uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
                  All League Clubs ({filteredChoices.others.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {filteredChoices.others.map((item) => {
                    const isCurrent = pickerTarget?.currentClubId === item.choice.clubId;
                    const isOpponent = pickerTarget?.opponentClubId === item.choice.clubId;
                    return (
                      <button
                        key={item.choice.clubId}
                        type="button"
                        disabled={savingSlot || isOpponent}
                        onClick={() => handlePickClub(item.choice)}
                        className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border text-left transition-all ${
                          isCurrent
                            ? 'bg-indigo-500/10 dark:bg-[#ff7a45]/15 border-indigo-500 dark:border-[#ff7a45]'
                            : isOpponent
                            ? 'opacity-45 bg-slate-100 dark:bg-white/[0.03] border-slate-200 dark:border-white/10 cursor-not-allowed'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10 hover:border-indigo-400 dark:hover:border-[#ff7a45] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <ClubCrest
                            clubId={item.choice.clubId}
                            shortCode={item.shortCode}
                            accentColor={item.accentColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.choice.name}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                              {item.shortCode} · OVR {item.choice.ovr ?? 104}
                            </div>
                          </div>
                        </div>
                        {isCurrent && (
                          <Check className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
                        )}
                        {isOpponent && (
                          <span className="text-[9.5px] font-bold uppercase text-rose-500 shrink-0">
                            Rival
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {filteredChoices.enrolled.length === 0 && filteredChoices.others.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No clubs matched your search.
              </div>
            )}
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
