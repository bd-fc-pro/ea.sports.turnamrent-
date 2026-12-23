import React, { useMemo, useState } from 'react';
import { ArrowLeftRight, Crown, Shield, Swords, Trophy, User, X } from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, getClubAverageOvr, getClubTotalSquadValue } from '../utils/leagueEngine';
import { ClubCrest } from './ClubCrest';

interface H2HCompareModalProps {
  open: boolean;
  onClose: () => void;
  initialMode?: 'PLAYERS' | 'CLUBS';
  initialLeftId?: string;
  initialRightId?: string;
}

function CompareBar({
  label,
  leftVal,
  rightVal,
  leftDisplay,
  rightDisplay,
}: {
  label: string;
  leftVal: number;
  rightVal: number;
  leftDisplay: string;
  rightDisplay: string;
}) {
  const maxVal = Math.max(1, Math.abs(leftVal), Math.abs(rightVal));
  const leftPct = Math.max(8, Math.round((Math.max(0, leftVal) / maxVal) * 100));
  const rightPct = Math.max(8, Math.round((Math.max(0, rightVal) / maxVal) * 100));
  const leftLeads = leftVal > rightVal;
  const rightLeads = rightVal > leftVal;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-mono font-black tabular-nums">
        <span className={leftLeads ? 'text-indigo-600 dark:text-[#ff7a45]' : 'text-slate-600 dark:text-slate-300'}>
          {leftDisplay}
        </span>
        <span className="text-[10px] font-sans uppercase tracking-widest text-slate-400 font-black">
          {label}
        </span>
        <span className={rightLeads ? 'text-sky-600 dark:text-sky-400' : 'text-slate-600 dark:text-slate-300'}>
          {rightDisplay}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden flex justify-end">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              leftLeads
                ? 'bg-gradient-to-l from-indigo-600 to-violet-500 dark:from-[#ff7a45] dark:to-[#ec4899]'
                : 'bg-slate-400/70 dark:bg-white/25'
            }`}
            style={{ width: `${leftPct}%` }}
          />
        </div>
        <div className="h-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              rightLeads
                ? 'bg-gradient-to-r from-sky-500 to-cyan-400'
                : 'bg-slate-400/70 dark:bg-white/25'
            }`}
            style={{ width: `${rightPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

export function H2HCompareModal({
  open,
  onClose,
  initialMode = 'PLAYERS',
  initialLeftId,
  initialRightId,
}: H2HCompareModalProps) {
  const { state } = useLeague();
  const [mode, setMode] = useState<'PLAYERS' | 'CLUBS'>(initialMode);

  const sortedPlayers = useMemo(
    () => [...state.players].sort((a, b) => b.ovr - a.ovr || b.marketValue - a.marketValue),
    [state.players]
  );

  const [leftPlayerId, setLeftPlayerId] = useState<string>(
    initialLeftId || sortedPlayers[0]?.id || ''
  );
  const [rightPlayerId, setRightPlayerId] = useState<string>(
    initialRightId || sortedPlayers[1]?.id || sortedPlayers[0]?.id || ''
  );

  const [leftClubId, setLeftClubId] = useState<string>(
    initialLeftId || state.clubs[0]?.id || ''
  );
  const [rightClubId, setRightClubId] = useState<string>(
    initialRightId || state.clubs[1]?.id || ''
  );

  const leftPlayer = sortedPlayers.find((p) => p.id === leftPlayerId) || sortedPlayers[0] || null;
  const rightPlayer = sortedPlayers.find((p) => p.id === rightPlayerId) || sortedPlayers[1] || sortedPlayers[0] || null;
  const leftClub = state.clubs.find((c) => c.id === leftClubId) || state.clubs[0] || null;
  const rightClub = state.clubs.find((c) => c.id === rightClubId) || state.clubs[1] || state.clubs[0] || null;

  const clubH2HStats = useMemo(() => {
    if (!leftClub || !rightClub) return { played: 0, leftWins: 0, draws: 0, rightWins: 0 };
    const headToHead = state.matches.filter(
      (m) =>
        m.status === 'COMPLETED' &&
        ((m.homeClubId === leftClub.id && m.awayClubId === rightClub.id) ||
          (m.homeClubId === rightClub.id && m.awayClubId === leftClub.id))
    );
    let leftWins = 0;
    let rightWins = 0;
    let draws = 0;
    headToHead.forEach((m) => {
      const hs = m.homeScore || 0;
      const as = m.awayScore || 0;
      if (hs === as) draws += 1;
      else if ((m.homeClubId === leftClub.id && hs > as) || (m.awayClubId === leftClub.id && as > hs)) {
        leftWins += 1;
      } else {
        rightWins += 1;
      }
    });
    return { played: headToHead.length, leftWins, draws, rightWins };
  }, [leftClub, rightClub, state.matches]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Head-to-Head Comparison"
    >
      <div
        className="w-full max-w-2xl nm-card rounded-[28px] overflow-hidden shadow-2xl border border-slate-200/80 dark:border-white/12 max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                Scouting & Analytics
              </span>
              <h2 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white leading-none">
                Head-to-Head Comparator
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparator"
            className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 pt-4">
          <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setMode('PLAYERS')}
              className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'PLAYERS'
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Player vs Player
            </button>
            <button
              type="button"
              onClick={() => setMode('CLUBS')}
              className={`py-2.5 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer ${
                mode === 'CLUBS'
                  ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-md'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              Club vs Club
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {mode === 'PLAYERS' ? (
            sortedPlayers.length < 2 ? (
              <div className="py-10 text-center text-sm font-semibold text-slate-500 dark:text-slate-400">
                Add at least 2 players to compare player stats side-by-side.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <select
                    value={leftPlayer?.id || ''}
                    onChange={(e) => setLeftPlayerId(e.target.value)}
                    className="w-full nm-inset rounded-2xl px-3.5 py-2.5 text-xs font-black text-slate-900 dark:text-white bg-transparent focus:outline-none"
                  >
                    {sortedPlayers.map((p) => (
                      <option key={p.id} value={p.id} className="text-slate-900">
                        {p.name} ({p.ovr} OVR)
                      </option>
                    ))}
                  </select>
                  <select
                    value={rightPlayer?.id || ''}
                    onChange={(e) => setRightPlayerId(e.target.value)}
                    className="w-full nm-inset rounded-2xl px-3.5 py-2.5 text-xs font-black text-slate-900 dark:text-white bg-transparent focus:outline-none"
                  >
                    {sortedPlayers.map((p) => (
                      <option key={p.id} value={p.id} className="text-slate-900">
                        {p.name} ({p.ovr} OVR)
                      </option>
                    ))}
                  </select>
                </div>

                {leftPlayer && rightPlayer && (
                  <>
                    {/* Identity Cards */}
                    <div className="grid grid-cols-2 gap-4">
                      {[leftPlayer, rightPlayer].map((p, idx) => {
                        const club = p.clubId ? state.clubs.find((c) => c.id === p.clubId) : null;
                        return (
                          <div
                            key={`${p.id}-${idx}`}
                            className="nm-inset rounded-2xl p-4 text-center space-y-1.5"
                          >
                            <div className="text-2xl font-mono font-black text-indigo-600 dark:text-[#ff7a45] tabular-nums">
                              {p.ovr}
                            </div>
                            <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                              {p.name}
                            </div>
                            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                              {club ? club.name : 'Free Agent'} · {p.tier}
                            </div>
                            {p.form && p.form.length > 0 && (
                              <div className="pt-1 flex items-center justify-center gap-1">
                                {p.form.map((f, i) => (
                                  <span
                                    key={i}
                                    className={`w-5 h-5 rounded-md text-[10px] font-mono font-black flex items-center justify-center ${
                                      f === 'W'
                                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                                        : f === 'D'
                                        ? 'bg-slate-400/20 text-slate-600 dark:text-slate-300'
                                        : 'bg-rose-500/20 text-rose-600 dark:text-rose-300'
                                    }`}
                                  >
                                    {f}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {/* Stat Bars */}
                    <div className="space-y-4">
                      <CompareBar
                        label="Overall Rating"
                        leftVal={leftPlayer.ovr}
                        rightVal={rightPlayer.ovr}
                        leftDisplay={String(leftPlayer.ovr)}
                        rightDisplay={String(rightPlayer.ovr)}
                      />
                      <CompareBar
                        label="Win Rate"
                        leftVal={leftPlayer.winRate ?? 50}
                        rightVal={rightPlayer.winRate ?? 50}
                        leftDisplay={`${leftPlayer.winRate ?? 50}%`}
                        rightDisplay={`${rightPlayer.winRate ?? 50}%`}
                      />
                      <CompareBar
                        label="Market Value"
                        leftVal={leftPlayer.marketValue}
                        rightVal={rightPlayer.marketValue}
                        leftDisplay={formatMoney(leftPlayer.marketValue)}
                        rightDisplay={formatMoney(rightPlayer.marketValue)}
                      />
                      <CompareBar
                        label="Star Rating"
                        leftVal={leftPlayer.starRating ?? 0}
                        rightVal={rightPlayer.starRating ?? 0}
                        leftDisplay={`${leftPlayer.starRating ?? 0} ★`}
                        rightDisplay={`${rightPlayer.starRating ?? 0} ★`}
                      />
                      <CompareBar
                        label="Goals Scored"
                        leftVal={leftPlayer.goals}
                        rightVal={rightPlayer.goals}
                        leftDisplay={String(leftPlayer.goals)}
                        rightDisplay={String(rightPlayer.goals)}
                      />
                      <CompareBar
                        label="Matches Played"
                        leftVal={leftPlayer.matchesPlayed}
                        rightVal={rightPlayer.matchesPlayed}
                        leftDisplay={String(leftPlayer.matchesPlayed)}
                        rightDisplay={String(rightPlayer.matchesPlayed)}
                      />
                    </div>
                  </>
                )}
              </>
            )
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={leftClub?.id || ''}
                  onChange={(e) => setLeftClubId(e.target.value)}
                  className="w-full nm-inset rounded-2xl px-3.5 py-2.5 text-xs font-black text-slate-900 dark:text-white bg-transparent focus:outline-none"
                >
                  {state.clubs.map((c) => (
                    <option key={c.id} value={c.id} className="text-slate-900">
                      {c.name} ({c.shortCode})
                    </option>
                  ))}
                </select>
                <select
                  value={rightClub?.id || ''}
                  onChange={(e) => setRightClubId(e.target.value)}
                  className="w-full nm-inset rounded-2xl px-3.5 py-2.5 text-xs font-black text-slate-900 dark:text-white bg-transparent focus:outline-none"
                >
                  {state.clubs.map((c) => (
                    <option key={c.id} value={c.id} className="text-slate-900">
                      {c.name} ({c.shortCode})
                    </option>
                  ))}
                </select>
              </div>

              {leftClub && rightClub && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    {[leftClub, rightClub].map((c, idx) => (
                      <div
                        key={`${c.id}-${idx}`}
                        className="nm-inset rounded-2xl p-4 flex flex-col items-center text-center gap-2"
                      >
                        <ClubCrest shortCode={c.shortCode} accentColor={c.accentColor} size="md" />
                        <div className="text-sm font-black text-slate-900 dark:text-white truncate max-w-full">
                          {c.name}
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {c.managerName} · {(c.trophies || []).length} Trophies
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Direct H2H Record Strip */}
                  <div className="nm-inset rounded-2xl p-4 flex items-center justify-between gap-2 text-center">
                    <div className="flex-1">
                      <div className="font-mono text-xl font-black text-indigo-600 dark:text-[#ff7a45] tabular-nums">
                        {clubH2HStats.leftWins}
                      </div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        {leftClub.shortCode} Wins
                      </div>
                    </div>
                    <div className="flex-1 border-x border-slate-200/70 dark:border-white/10">
                      <div className="font-mono text-xl font-black text-slate-700 dark:text-slate-200 tabular-nums">
                        {clubH2HStats.draws}
                      </div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        Draws ({clubH2HStats.played} H2H)
                      </div>
                    </div>
                    <div className="flex-1">
                      <div className="font-mono text-xl font-black text-sky-600 dark:text-sky-400 tabular-nums">
                        {clubH2HStats.rightWins}
                      </div>
                      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                        {rightClub.shortCode} Wins
                      </div>
                    </div>
                  </div>

                  <div className="space-y-4">
                    <CompareBar
                      label="League Points"
                      leftVal={leftClub.points}
                      rightVal={rightClub.points}
                      leftDisplay={`${leftClub.points} Pts`}
                      rightDisplay={`${rightClub.points} Pts`}
                    />
                    <CompareBar
                      label="Average Squad OVR"
                      leftVal={getClubAverageOvr(leftClub, state.players)}
                      rightVal={getClubAverageOvr(rightClub, state.players)}
                      leftDisplay={String(getClubAverageOvr(leftClub, state.players))}
                      rightDisplay={String(getClubAverageOvr(rightClub, state.players))}
                    />
                    <CompareBar
                      label="Total Squad Value"
                      leftVal={getClubTotalSquadValue(leftClub.id, state.players)}
                      rightVal={getClubTotalSquadValue(rightClub.id, state.players)}
                      leftDisplay={formatMoney(getClubTotalSquadValue(leftClub.id, state.players))}
                      rightDisplay={formatMoney(getClubTotalSquadValue(rightClub.id, state.players))}
                    />
                    <CompareBar
                      label="Transfer Budget"
                      leftVal={leftClub.budget}
                      rightVal={rightClub.budget}
                      leftDisplay={formatMoney(leftClub.budget)}
                      rightDisplay={formatMoney(rightClub.budget)}
                    />
                    <CompareBar
                      label="Goals Scored (GF)"
                      leftVal={leftClub.gf}
                      rightVal={rightClub.gf}
                      leftDisplay={String(leftClub.gf)}
                      rightDisplay={String(rightClub.gf)}
                    />
                    <CompareBar
                      label="Trophies Won"
                      leftVal={(leftClub.trophies || []).length}
                      rightVal={(rightClub.trophies || []).length}
                      leftDisplay={`${(leftClub.trophies || []).length}`}
                      rightDisplay={`${(rightClub.trophies || []).length}`}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="px-6 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-[10.5px] font-bold text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <Swords className="w-3.5 h-3.5 text-indigo-500 dark:text-[#ff7a45]" />
            Live Arena Telemetry
          </span>
          <span className="inline-flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-amber-500" />
            <Crown className="w-3.5 h-3.5 text-amber-500" />
          </span>
        </div>
      </div>
    </div>
  );
}
