import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  Lock,
  Search,
  Send,
  UserPlus,
} from 'lucide-react';
import { NavTab, Player, Position } from '../types/league';
import { DEMO_PLAYER_IDS } from '../data/seedData';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import { PlayerCard } from '../components/PlayerCard';
import { ClubCrest } from '../components/ClubCrest';
import { Button, ModalShell, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface TransferMarketViewProps {
  onNavigate: (tab: NavTab) => void;
}

type StatusFilter = 'ALL' | 'FREE_AGENTS' | 'LISTED';
type SortMode = 'VALUE_DESC' | 'OVR_DESC';

export function TransferMarketView({ onNavigate }: TransferMarketViewProps) {
  const { state, userClub, signFreeAgent, sendTransferOffer, loadDemoPlayers } = useLeague();
  const hasMissingDemoPlayers = DEMO_PLAYER_IDS.some(
    (id) => !state.players.some((p) => p.id === id)
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [positionFilter, setPositionFilter] = useState<'ALL' | Position>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('VALUE_DESC');

  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [offerAmount, setOfferAmount] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  const squadCount = getClubSquadCount(userClub);
  const squadFull = squadCount >= MAX_SQUAD_SIZE;

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.players
      .filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.shortName.toLowerCase().includes(q)) {
          return false;
        }
        if (positionFilter !== 'ALL' && p.position !== positionFilter) {
          return false;
        }
        if (statusFilter === 'FREE_AGENTS' && p.clubId !== null) {
          return false;
        }
        if (statusFilter === 'LISTED' && !(p.clubId !== null && p.listedForSale)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortMode === 'VALUE_DESC') {
          if (b.marketValue !== a.marketValue) return b.marketValue - a.marketValue;
          return b.ovr - a.ovr;
        }
        if (b.ovr !== a.ovr) return b.ovr - a.ovr;
        return b.marketValue - a.marketValue;
      });
  }, [positionFilter, searchQuery, sortMode, state.players, statusFilter]);

  const openActionModal = (player: Player) => {
    setSelectedPlayer(player);
    setModalError(null);
    const suggested =
      player.listedForSale && player.askingPrice ? player.askingPrice : player.marketValue;
    setOfferAmount(suggested.toFixed(1));
  };

  const closeModal = () => {
    setSelectedPlayer(null);
    setModalError(null);
  };

  const handleConfirmAction = () => {
    if (!selectedPlayer) return;
    setModalError(null);

    if (selectedPlayer.clubId === null) {
      const res = signFreeAgent(selectedPlayer.id);
      if (res.ok) {
        closeModal();
      } else {
        setModalError(res.message);
      }
      return;
    }

    const parsed = parseFloat(offerAmount);
    if (Number.isNaN(parsed) || parsed < 1) {
      setModalError('Enter a valid transfer offer of at least ৳1.');
      return;
    }

    const res = sendTransferOffer(selectedPlayer.id, parsed);
    if (res.ok) {
      closeModal();
    } else {
      setModalError(res.message);
    }
  };

  const freeAgentCount = state.players.filter((p) => p.clubId === null).length;
  const listedCount = state.players.filter((p) => p.clubId !== null && p.listedForSale).length;

  return (
    <div className="space-y-6">
      {/* Header & Club Buying Power Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            Live Scouting Hub
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Transfer Market
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {freeAgentCount} Free Agents · {listedCount} Club-Listed · {state.players.length} Total Stars
          </p>
        </div>

        <SurfaceCard className="px-5 py-3.5 rounded-[1.75rem] flex items-center gap-5 self-start lg:self-auto">
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 block">
              {userClub.shortCode} Budget
            </span>
            <span className="font-mono text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatMoney(userClub.budget)}
            </span>
          </div>
          <div className="h-8 w-px bg-slate-300/70 dark:bg-white/12" />
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 block">
              Squad Cap
            </span>
            <span
              className={`font-mono text-base font-black tabular-nums ${
                squadFull
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {squadCount}/{MAX_SQUAD_SIZE}
            </span>
          </div>
        </SurfaceCard>
      </div>

      {/* Closed Window Warning */}
      {!state.transferWindowOpen && (
        <SurfaceCard className="p-5 border-rose-400/45 dark:border-rose-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
                Transfer Window is Currently Closed
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                Scouting remains active, but Free Agent signings and club bids are locked until reopened in the Admin Hub.
              </p>
            </div>
          </div>
          <Button size="sm" variant="danger" onClick={() => onNavigate('admin')}>
            Open Admin Hub
          </Button>
        </SurfaceCard>
      )}

      {/* Squad Cap Full Notice */}
      {state.transferWindowOpen && squadFull && (
        <SurfaceCard className="p-5 border-amber-400/45 dark:border-amber-400/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              <strong className="font-black text-amber-600 dark:text-amber-300">
                {userClub.name}
              </strong>{' '}
              is at the {MAX_SQUAD_SIZE}-player roster cap ({MAX_SQUAD_SIZE}/{MAX_SQUAD_SIZE}). Accept an incoming bid or Quick Release a player in Club to free a slot.
            </p>
          </div>
          <Button size="sm" variant="premium" onClick={() => onNavigate('my-club')}>
            Manage Squad
          </Button>
        </SurfaceCard>
      )}

      {/* Filter & Sort Controls */}
      <SurfaceCard ariaLabel="Transfer market filters" className="p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-center">
          {/* Tall h-14 Inset Search Input */}
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search player (e.g. Mbappé, Rodri)..."
              aria-label="Search players by name"
              className="w-full h-14 pl-11 pr-4 rounded-2xl nm-input text-sm font-medium"
            />
          </div>

          {/* Inset Segmented Status Filter */}
          <div className="lg:col-span-5 nm-inset rounded-2xl p-1.5 flex items-center gap-1">
            {(
              [
                { id: 'ALL', label: 'All Stars' },
                { id: 'FREE_AGENTS', label: 'Free Agents' },
                { id: 'LISTED', label: 'Club Listed' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`flex-1 h-11 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                  statusFilter === opt.id
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Tall h-14 Inset Sort Select */}
          <div className="lg:col-span-3 relative flex items-center">
            <ArrowUpDown className="w-4 h-4 text-slate-400 absolute left-4 pointer-events-none" />
            <select
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              aria-label="Sort players"
              className="w-full h-14 pl-10 pr-4 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="VALUE_DESC">Market Value: High → Low</option>
              <option value="OVR_DESC">OVR Rating: High → Low</option>
            </select>
          </div>
        </div>

        {/* Position Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 dark:border-white/10">
          <div className="nm-inset rounded-2xl p-1 flex items-center gap-1 flex-wrap">
            {(['ALL', 'ATT', 'MID', 'DEF', 'GK'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => setPositionFilter(pos)}
                className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest font-mono transition-all cursor-pointer active:scale-95 ${
                  positionFilter === pos
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {pos}
              </button>
            ))}
          </div>
          <StatusBadge tone="slate">
            {filteredPlayers.length} {filteredPlayers.length === 1 ? 'Player' : 'Players'}
          </StatusBadge>
        </div>
      </SurfaceCard>

      {/* Player Cards Grid */}
      {filteredPlayers.length === 0 ? (
        <SurfaceCard className="p-12 text-center space-y-3">
          <p className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
            No Players Match Your Filters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clear your search query or switch position and status filters.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSearchQuery('');
                setPositionFilter('ALL');
                setStatusFilter('ALL');
              }}
            >
              Reset Filters
            </Button>
            {hasMissingDemoPlayers && (
              <Button variant="secondary" size="sm" onClick={loadDemoPlayers}>
                <UserPlus className="w-3.5 h-3.5" />
                Load Demo Players
              </Button>
            )}
          </div>
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredPlayers.map((player) => {
            const ownerClub = player.clubId
              ? state.clubs.find((c) => c.id === player.clubId) || null
              : null;
            const isOwnedByUser = player.clubId === userClub.id;
            const isCaptain = ownerClub?.captainId === player.id;
            const hasPendingBid = state.offers.some(
              (o) =>
                o.playerId === player.id &&
                o.fromClubId === userClub.id &&
                o.status === 'PENDING'
            );

            return (
              <PlayerCard
                key={player.id}
                player={player}
                club={ownerClub}
                isCaptain={isCaptain}
                actions={
                  isOwnedByUser ? (
                    <Button
                      fullWidth
                      size="sm"
                      variant="secondary"
                      onClick={() => onNavigate('my-club')}
                    >
                      In Your Squad · Manage
                    </Button>
                  ) : hasPendingBid ? (
                    <Button
                      fullWidth
                      size="sm"
                      variant="premium"
                      onClick={() => onNavigate('my-club')}
                    >
                      Offer Pending · Inbox
                    </Button>
                  ) : (
                    <Button
                      fullWidth
                      size="sm"
                      variant={player.clubId === null ? 'primary' : 'secondary'}
                      disabled={!state.transferWindowOpen}
                      onClick={() => openActionModal(player)}
                    >
                      {player.clubId === null ? (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          Sign Free Agent
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          Make Offer
                        </>
                      )}
                    </Button>
                  )
                }
              />
            );
          })}
        </div>
      )}

      {/* Opaque Solid Modal for Signing / Transfer Offers */}
      <ModalShell
        open={Boolean(selectedPlayer)}
        onClose={closeModal}
        title={
          selectedPlayer?.clubId === null
            ? 'Confirm Free Agent Signing'
            : 'Submit Transfer Offer'
        }
        subtitle={
          selectedPlayer?.clubId === null
            ? 'Instant roster addition with direct market valuation fee'
            : 'Send an official club-to-club transfer bid'
        }
      >
        {selectedPlayer && (
          <div className="space-y-5">
            {/* Target Player Summary */}
            <div className="p-4 rounded-2xl bg-slate-100/90 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#141628] border border-slate-200 dark:border-white/12 text-center shrink-0">
                  <div className="text-lg font-black italic text-slate-900 dark:text-white leading-none tabular-nums">
                    {selectedPlayer.ovr}
                  </div>
                  <div className="font-mono text-[9px] font-black uppercase text-slate-400 mt-0.5">
                    {selectedPlayer.position}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-base font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                    {selectedPlayer.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedPlayer.clubId
                      ? `Club: ${state.clubs.find((c) => c.id === selectedPlayer.clubId)?.name}`
                      : 'Free Agent · Immediate Transfer'}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                  Value
                </div>
                <div className="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatMoney(selectedPlayer.marketValue)}
                </div>
              </div>
            </div>

            {/* Financial & Roster Preview */}
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">
                  Signing Club
                </span>
                <span className="inline-flex items-center gap-2 font-extrabold text-slate-900 dark:text-white">
                  <ClubCrest
                    shortCode={userClub.shortCode}
                    accentColor={userClub.accentColor}
                    size="sm"
                  />
                  {userClub.name}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">
                  Roster Capacity
                </span>
                <StatusBadge tone={squadFull ? 'rose' : 'emerald'}>
                  {squadCount}/{MAX_SQUAD_SIZE} {squadFull ? 'Cap Reached' : 'Slot Open'}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">
                  Available Budget
                </span>
                <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatMoney(userClub.budget)}
                </span>
              </div>
            </div>

            {/* Transfer Bid Input or Post-Signing Budget */}
            {selectedPlayer.clubId !== null ? (
              <div className="space-y-2">
                <label
                  htmlFor="offer-amount-input"
                  className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                >
                  Your Transfer Bid (৳ BDT)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="offer-amount-input"
                    type="number"
                    step="50"
                    min="50"
                    max={userClub.budget}
                    value={offerAmount}
                    onChange={(e) => setOfferAmount(e.target.value)}
                    className="flex-1 h-14 px-4 rounded-2xl nm-input font-mono text-base font-black tabular-nums"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setOfferAmount(String(Math.round(selectedPlayer.marketValue)))}
                  >
                    Val
                  </Button>
                  {selectedPlayer.askingPrice && (
                    <Button
                      size="sm"
                      variant="premium"
                      onClick={() => setOfferAmount(String(Math.round(selectedPlayer.askingPrice!)))}
                    >
                      Ask
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Budget After Signing
                </span>
                <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatMoney(userClub.budget - selectedPlayer.marketValue)}
                </span>
              </div>
            )}

            {/* Validation Error / Cap Warning */}
            {(modalError || squadFull) && (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>
                    {modalError ||
                      `Your club already has ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} players. Sell or Quick Release a player in Club before signing another.`}
                  </span>
                </div>
                {squadFull && (
                  <button
                    type="button"
                    onClick={() => {
                      closeModal();
                      onNavigate('my-club');
                    }}
                    className="inline-flex items-center gap-1.5 text-indigo-600 dark:text-[#ff7a45] font-black uppercase text-[10px] tracking-widest hover:underline cursor-pointer"
                  >
                    Go to My Club to free a slot →
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button size="sm" variant="outline" onClick={closeModal}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={squadFull || !state.transferWindowOpen}
                onClick={handleConfirmAction}
              >
                <CheckCircle2 className="w-4 h-4" />
                {selectedPlayer.clubId === null
                  ? `Sign · ${formatMoney(selectedPlayer.marketValue)}`
                  : 'Send Offer'}
              </Button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
