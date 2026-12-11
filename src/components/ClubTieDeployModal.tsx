import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Crown, Shield, Swords, Users } from 'lucide-react';
import { Player } from '../types/league';
import { ClubTieRecord } from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { ClubCrest } from './ClubCrest';
import { Button, ModalShell, StatusBadge } from './ui/Primitives';

interface ClubTieDeployModalProps {
  tie: ClubTieRecord | null;
  onClose: () => void;
  onDeploy: (
    tie: ClubTieRecord,
    side: 'home' | 'away',
    input: {
      activePlayerIds: string[];
      benchPlayerId: string | null;
      pairingOrderAwayIds: string[];
    }
  ) => Promise<void>;
}

export function ClubTieDeployModal({
  tie,
  onClose,
  onDeploy,
}: ClubTieDeployModalProps) {
  const { state, userClub } = useLeague();
  const [side, setSide] = useState<'home' | 'away'>('home');
  const [activeOrder, setActiveOrder] = useState<string[]>([]);
  const [benchId, setBenchId] = useState<string | null>(null);
  const [awayPairingOrder, setAwayPairingOrder] = useState<string[]>([]);
  const [deploying, setDeploying] = useState(false);

  const homeClub = useMemo(
    () => state.clubs.find((c) => c.id === tie?.homeClubId) || null,
    [state.clubs, tie?.homeClubId]
  );
  const awayClub = useMemo(
    () => state.clubs.find((c) => c.id === tie?.awayClubId) || null,
    [state.clubs, tie?.awayClubId]
  );

  useEffect(() => {
    if (!tie) return;
    const defaultSide: 'home' | 'away' =
      userClub.id === tie.awayClubId ? 'away' : 'home';
    setSide(defaultSide);
  }, [tie, userClub.id]);

  const myClub = side === 'home' ? homeClub : awayClub;
  const oppClub = side === 'home' ? awayClub : homeClub;

  const myRoster = useMemo(
    () =>
      state.players.filter((p) => p.clubId === myClub?.id),
    [myClub?.id, state.players]
  );
  const oppRoster = useMemo(
    () =>
      state.players.filter((p) => p.clubId === oppClub?.id),
    [oppClub?.id, state.players]
  );

  useEffect(() => {
    if (!tie || !myClub || !oppClub) return;
    const initialActive =
      side === 'home'
        ? tie.homeActiveIds.length === 5
          ? tie.homeActiveIds
          : myClub.activePlayerIds.slice(0, 5)
        : tie.awayActiveIds.length === 5
        ? tie.awayActiveIds
        : myClub.activePlayerIds.slice(0, 5);
    const fallbackActive =
      initialActive.length === 5
        ? initialActive
        : myRoster.slice(0, 5).map((p) => p.id);
    setActiveOrder(fallbackActive);

    const remainingBench =
      myRoster.find((p) => !fallbackActive.includes(p.id))?.id || null;
    setBenchId(remainingBench);

    const oppActive =
      tie.pairingOrderAwayIds.length === 5
        ? tie.pairingOrderAwayIds
        : oppClub.activePlayerIds.length === 5
        ? oppClub.activePlayerIds
        : oppRoster.slice(0, 5).map((p) => p.id);
    setAwayPairingOrder(oppActive);
  }, [myClub, myRoster, oppClub, oppRoster, side, tie]);

  if (!tie || !homeClub || !awayClub || !myClub || !oppClub) return null;

  const swapWithBench = (activeIdx: number) => {
    if (!benchId) return;
    const outId = activeOrder[activeIdx];
    const next = activeOrder.map((id, i) => (i === activeIdx ? benchId : id));
    setActiveOrder(next);
    setBenchId(outId);
  };

  const moveSlot = (list: string[], setter: (next: string[]) => void, idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const copy = [...list];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setter(copy);
  };

  const getPlayer = (id?: string | null): Player | undefined =>
    state.players.find((p) => p.id === id);

  const benchPlayer = getPlayer(benchId);

  const handleDeploy = async () => {
    if (activeOrder.length < 5 || awayPairingOrder.length < 5) return;
    setDeploying(true);
    try {
      let computedPairingAway = awayPairingOrder.slice(0, 5);
      if (side === 'away') {
        const baseHome =
          tie.homeActiveIds.length === 5
            ? tie.homeActiveIds
            : awayPairingOrder.slice(0, 5);
        computedPairingAway = baseHome.map((hid, idx) => {
          const matchedIdx = awayPairingOrder.indexOf(hid);
          return matchedIdx >= 0 ? activeOrder[matchedIdx] : activeOrder[idx];
        });
      }
      await onDeploy(tie, side, {
        activePlayerIds: activeOrder.slice(0, 5),
        benchPlayerId: benchId,
        pairingOrderAwayIds: computedPairingAway,
      });
      onClose();
    } finally {
      setDeploying(false);
    }
  };

  return (
    <ModalShell
      open={Boolean(tie)}
      onClose={onClose}
      title="Captain Matchday Deployment"
      subtitle={`${tie.tieCode} · Select Active 5 + 1 Sub & map 1v1 H2H opponent boards`}
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5 max-h-[78vh] overflow-y-auto pr-1">
        {/* Side Switcher */}
        <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setSide('home')}
            className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              side === 'home'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ClubCrest shortCode={homeClub.shortCode} accentColor={homeClub.accentColor} size="sm" />
            {homeClub.shortCode} (Home Captain)
          </button>
          <button
            type="button"
            onClick={() => setSide('away')}
            className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-2 cursor-pointer transition-all ${
              side === 'away'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <ClubCrest shortCode={awayClub.shortCode} accentColor={awayClub.accentColor} size="sm" />
            {awayClub.shortCode} (Away Captain)
          </button>
        </div>

        {/* Bench / Sub Slot Indicator */}
        <div className="nm-inset rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-white">
              Matchday Sub (1 Bench):
            </span>
            <span className="text-xs font-bold text-indigo-600 dark:text-[#ff7a45]">
              {benchPlayer ? `${benchPlayer.name} (${benchPlayer.ovr} ${benchPlayer.position})` : 'None'}
            </span>
          </div>
          <StatusBadge tone="indigo">Active 5 + 1 Sub</StatusBadge>
        </div>

        {/* 5v5 H2H Board Matrix */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 px-1">
            <span>Board # & {myClub.shortCode} Starter</span>
            <span>vs {oppClub.shortCode} Opponent Pairing</span>
          </div>

          {[0, 1, 2, 3, 4].map((idx) => {
            const myPlayer = getPlayer(activeOrder[idx]);
            const oppPlayer = getPlayer(awayPairingOrder[idx]);
            const isCap = myClub.captainId === myPlayer?.id;

            return (
              <div
                key={`board-slot-${idx}`}
                className="nm-inset rounded-2xl p-3 grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3"
              >
                {/* My Active Player + Reorder / Bench Swap */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-7 h-7 rounded-xl bg-indigo-600/12 dark:bg-[#ff7a45]/18 text-indigo-600 dark:text-[#ff7a45] font-mono text-[11px] font-black flex items-center justify-center shrink-0">
                      B{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                        {isCap && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                        <span className="truncate">{myPlayer?.name || 'Select Starter'}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {myPlayer ? `${myPlayer.ovr} OVR · ${myPlayer.position}` : '—'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSlot(activeOrder, setActiveOrder, idx, -1)}
                      aria-label={`Move board ${idx + 1} starter up`}
                      className="w-7 h-7 rounded-lg nm-chip-btn flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 4}
                      onClick={() => moveSlot(activeOrder, setActiveOrder, idx, 1)}
                      aria-label={`Move board ${idx + 1} starter down`}
                      className="w-7 h-7 rounded-lg nm-chip-btn flex items-center justify-center disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    {benchPlayer && (
                      <button
                        type="button"
                        onClick={() => swapWithBench(idx)}
                        className="px-2 h-7 rounded-lg nm-chip-btn text-[9px] font-black uppercase text-amber-600 dark:text-amber-300 cursor-pointer"
                      >
                        Sub
                      </button>
                    )}
                  </div>
                </div>

                <div className="text-center font-black italic text-xs text-slate-400">VS</div>

                {/* Opponent Matchup Picker */}
                <div className="flex items-center justify-between gap-2">
                  <select
                    value={awayPairingOrder[idx] || ''}
                    aria-label={`Opponent for Board ${idx + 1}`}
                    onChange={(e) => {
                      const chosenId = e.target.value;
                      const currentIdx = awayPairingOrder.indexOf(chosenId);
                      const next = [...awayPairingOrder];
                      if (currentIdx >= 0) {
                        [next[idx], next[currentIdx]] = [next[currentIdx], next[idx]];
                      } else {
                        next[idx] = chosenId;
                      }
                      setAwayPairingOrder(next);
                    }}
                    className="flex-1 h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
                  >
                    {oppRoster.map((op) => (
                      <option key={op.id} value={op.id}>
                        {op.shortName} ({op.ovr} {op.position})
                      </option>
                    ))}
                  </select>
                  {oppPlayer && (
                    <span className="font-mono text-[10px] font-black text-slate-400 shrink-0">
                      {oppPlayer.ovr}
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-white/10">
          <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-500" />
            Deploying spawns 5 live 1v1 H2H fixtures in My Matches for all assigned players.
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={deploying || activeOrder.length < 5}
              onClick={handleDeploy}
            >
              <Swords className="w-4 h-4" />
              {deploying ? 'Deploying...' : 'Deploy Match Lineup'}
            </Button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
