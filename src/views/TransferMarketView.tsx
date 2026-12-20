import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Award,
  CheckCircle2,
  Gavel,
  Lock,
  Plus,
  Search,
  Send,
  Tag,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { NavTab, Player } from '../types/league';
import { DEMO_PLAYER_IDS } from '../data/seedData';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import { PlayerCard } from '../components/PlayerCard';
import { ClubCrest } from '../components/ClubCrest';
import { Button, ModalShell, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface TransferMarketViewProps {
  onNavigate: (tab: NavTab) => void;
}

type StatusFilter = 'ALL' | 'FIXED' | 'AUCTIONS' | 'FREE_AGENTS' | 'LISTED';
type SortMode = 'VALUE_DESC' | 'OVR_DESC';

export function TransferMarketView({ onNavigate }: TransferMarketViewProps) {
  const {
    state,
    userClub,
    canManageSystem,
    canManageTournaments,
    canManageClubOps,
    signFreeAgent,
    auctions,
    pastAuctions,
    hasMorePastAuctions,
    loadingPastAuctions,
    loadPastAuctions,
    postPlayerAuction,
    placeAuctionBid,
    closePlayerAuction,
    sendTransferOffer,
    loadDemoPlayers,
  } = useLeague();
  const hasMissingDemoPlayers = DEMO_PLAYER_IDS.some(
    (id) => !state.players.some((p) => p.id === id)
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('VALUE_DESC');

  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [offerAmount, setOfferAmount] = useState<string>('');
  const [modalError, setModalError] = useState<string | null>(null);

  // Admin Live Auction creation state
  const freeAgentsForAuction = useMemo(
    () =>
      state.players.filter(
        (p) =>
          p.clubId === null &&
          !auctions.some((a) => a.playerId === p.id && a.status === 'ACTIVE')
      ),
    [auctions, state.players]
  );
  const [auctionPlayerId, setAuctionPlayerId] = useState<string>('');
  const [auctionStartPrice, setAuctionStartPrice] = useState<string>('400');
  const [auctionMinInc, setAuctionMinInc] = useState<string>('50');
  const [auctionTimerLabel, setAuctionTimerLabel] = useState<string>('Live Round #1');
  const [bidDraftByAuction, setBidDraftByAuction] = useState<Record<string, string>>({});

  const squadCount = getClubSquadCount(userClub);
  const squadFull = squadCount >= MAX_SQUAD_SIZE;
  const fixedSignedPlayer = userClub.fixedPricePlayerId
    ? state.players.find((p) => p.id === userClub.fixedPricePlayerId) || null
    : null;
  const hasUsedFixedSlot = Boolean(userClub.fixedPricePlayerId);

  const activeAuctions = useMemo(
    () => auctions.filter((a) => a.status === 'ACTIVE'),
    [auctions]
  );
  const completedAuctions = useMemo(() => {
    const localPast = auctions.filter((a) => a.status !== 'ACTIVE');
    const mergedMap = new Map<string, (typeof auctions)[number]>();
    [...pastAuctions, ...localPast].forEach((a) => mergedMap.set(a.id, a));
    return Array.from(mergedMap.values()).sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
  }, [auctions, pastAuctions]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.players
      .filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.shortName.toLowerCase().includes(q)) {
          return false;
        }
        if (statusFilter === 'FIXED' && !(p.clubId === null && p.signingMode === 'FIXED')) {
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
  }, [searchQuery, sortMode, state.players, statusFilter]);

  const openActionModal = (player: Player) => {
    if (player.clubId === null && player.signingMode === 'AUCTION') {
      setStatusFilter('AUCTIONS');
      return;
    }
    setSelectedPlayer(player);
    setModalError(null);
    const suggested =
      player.clubId === null && player.signingMode === 'FIXED' && player.fixedPrice
        ? player.fixedPrice
        : player.listedForSale && player.askingPrice
        ? player.askingPrice
        : player.marketValue;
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

  const handlePostAuction = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = auctionPlayerId || freeAgentsForAuction[0]?.id;
    if (!targetId) return;
    const res = await postPlayerAuction({
      playerId: targetId,
      startingPrice: Math.max(50, Number(auctionStartPrice) || 400),
      minIncrement: Math.max(10, Number(auctionMinInc) || 50),
      endsAtLabel: auctionTimerLabel.trim() || 'Live Round',
    });
    if (res.ok) {
      setAuctionPlayerId('');
    }
  };

  const freeAgentCount = state.players.filter((p) => p.clubId === null).length;
  const fixedPoolCount = state.players.filter(
    (p) => p.clubId === null && p.signingMode === 'FIXED'
  ).length;
  const listedCount = state.players.filter((p) => p.clubId !== null && p.listedForSale).length;

  const selectedSigningFee =
    selectedPlayer?.signingMode === 'FIXED' && selectedPlayer.fixedPrice
      ? selectedPlayer.fixedPrice
      : selectedPlayer?.marketValue || 0;
  const blockedByFixedLimit = Boolean(
    selectedPlayer?.clubId === null && selectedPlayer?.signingMode === 'FIXED' && hasUsedFixedSlot
  );

  return (
    <div className="space-y-6">
      {/* Header & Club Buying Power Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            Fixed-Price & Live Player Auctions
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Transfer Market
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {fixedPoolCount} Fixed-Price · {activeAuctions.length} Live Auctions · {freeAgentCount} Free Agents · {listedCount} Club-Listed
          </p>
        </div>

        <SurfaceCard className="px-5 py-3.5 rounded-[1.75rem] flex flex-wrap items-center gap-5 self-start lg:self-auto">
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
          <div className="h-8 w-px bg-slate-300/70 dark:bg-white/12" />
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 block">
              Fixed-Price Slot
            </span>
            <span
              className={`font-mono text-xs font-black ${
                hasUsedFixedSlot
                  ? 'text-amber-600 dark:text-amber-300'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {hasUsedFixedSlot
                ? `Used (${fixedSignedPlayer?.shortName || '1/1'})`
                : '1 Available (0/1)'}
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
                Scouting remains active, but Free Agent signings, auctions, and club bids are locked until reopened in the Control Panel.
              </p>
            </div>
          </div>
          {canManageSystem ? (
            <Button size="sm" variant="danger" onClick={() => onNavigate('admin')}>
              Open Control Panel
            </Button>
          ) : (
            <StatusBadge tone="rose">Master Admin Locked</StatusBadge>
          )}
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
          <div className="lg:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search player (e.g. Yamal, Van Dijk)..."
              aria-label="Search players by name"
              className="w-full h-14 pl-11 pr-4 rounded-2xl nm-input text-sm font-medium"
            />
          </div>

          <div className="lg:col-span-5 nm-inset rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'ALL', label: 'All Stars' },
                { id: 'FIXED', label: `Fixed (${fixedPoolCount})` },
                { id: 'AUCTIONS', label: `Auctions (${activeAuctions.length})` },
                { id: 'FREE_AGENTS', label: 'Free Agents' },
                { id: 'LISTED', label: 'Listed' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`flex-1 h-11 px-2.5 rounded-xl text-[9.5px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                  statusFilter === opt.id
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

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

        {statusFilter !== 'AUCTIONS' && (
          <div className="flex items-center justify-end pt-3 border-t border-slate-200/80 dark:border-white/10">
            <StatusBadge tone="slate">
              {filteredPlayers.length} {filteredPlayers.length === 1 ? 'Player' : 'Players'}
            </StatusBadge>
          </div>
        )}
      </SurfaceCard>

      {/* LIVE PLAYER AUCTIONS VIEW */}
      {statusFilter === 'AUCTIONS' ? (
        <div className="space-y-6">
          {/* Admin / Master Admin Post Auction Panel */}
          {canManageTournaments && (
            <SurfaceCard className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-white/10">
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                    Admin & Master Admin Auctioneer
                  </span>
                  <h2 className="text-lg font-black uppercase italic text-slate-900 dark:text-white flex items-center gap-2">
                    <Gavel className="w-4 h-4 text-amber-500" />
                    Post Player to Live Auction
                  </h2>
                </div>
                <StatusBadge tone="amber">{freeAgentsForAuction.length} Eligible Free Agents</StatusBadge>
              </div>

              {freeAgentsForAuction.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No unassigned Free Agents available to auction. Add players in Control Panel or Free Agent Pool first.
                </p>
              ) : (
                <form onSubmit={handlePostAuction} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end">
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Select Player
                    </label>
                    <select
                      value={auctionPlayerId || freeAgentsForAuction[0]?.id || ''}
                      onChange={(e) => setAuctionPlayerId(e.target.value)}
                      className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                    >
                      {freeAgentsForAuction.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.ovr} OVR · {formatMoney(p.marketValue)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Start Bid (৳)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={50000}
                      step={50}
                      value={auctionStartPrice}
                      onChange={(e) => setAuctionStartPrice(e.target.value)}
                      className="w-full h-11 px-3 rounded-2xl nm-input font-mono text-xs font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Min Step (৳)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={5000}
                      step={10}
                      value={auctionMinInc}
                      onChange={(e) => setAuctionMinInc(e.target.value)}
                      className="w-full h-11 px-3 rounded-2xl nm-input font-mono text-xs font-bold"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={35}
                      value={auctionTimerLabel}
                      onChange={(e) => setAuctionTimerLabel(e.target.value)}
                      aria-label="Auction round label"
                      placeholder="Round #1"
                      className="w-24 h-11 px-2.5 rounded-2xl nm-input text-[11px] font-bold"
                    />
                    <Button type="submit" size="sm" variant="primary" className="flex-1">
                      <Plus className="w-3.5 h-3.5" />
                      Post
                    </Button>
                  </div>
                </form>
              )}
            </SurfaceCard>
          )}

          {/* Active Auctions List */}
          {activeAuctions.length === 0 ? (
            <SurfaceCard className="p-10 text-center space-y-2.5">
              <Gavel className="w-9 h-9 text-amber-500 mx-auto" />
              <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
                No Active Player Auctions Right Now
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Admins can post any Free Agent to Live Auction above so the 16 Club Managers can bid competitively using their club budgets.
              </p>
            </SurfaceCard>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeAuctions.map((auc) => {
                const nextMinBid =
                  auc.bidCount === 0 ? auc.startingPrice : auc.currentBid + auc.minIncrement;
                const bidVal = Number(bidDraftByAuction[auc.id] ?? nextMinBid);
                const isUserLeading = auc.highestBidderClubId === userClub.id;
                const canAffordNext = userClub.budget >= nextMinBid && !squadFull;

                return (
                  <SurfaceCard key={auc.id} className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white flex flex-col items-center justify-center shrink-0">
                          <span className="text-sm font-black leading-none">{auc.playerOvr}</span>
                          <span className="text-[8.5px] font-mono uppercase">OVR</span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StatusBadge tone="amber">LIVE AUCTION</StatusBadge>
                            {auc.endsAtLabel && (
                              <StatusBadge tone="slate">{auc.endsAtLabel}</StatusBadge>
                            )}
                          </div>
                          <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white truncate mt-1">
                            {auc.playerName}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Tier: {auc.playerTier} · Posted by {auc.postedByName}
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                          {auc.bidCount === 0 ? 'Starting Bid' : `Current Bid (${auc.bidCount})`}
                        </div>
                        <div className="font-mono text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {formatMoney(auc.currentBid)}
                        </div>
                      </div>
                    </div>

                    <div className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-500 dark:text-slate-400 font-semibold">
                        Highest Bidder
                      </span>
                      {auc.highestBidderClubName ? (
                        <span
                          className={`font-black inline-flex items-center gap-1.5 ${
                            isUserLeading
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          <Award className="w-3.5 h-3.5 text-amber-500" />
                          {auc.highestBidderClubName} ({auc.highestBidderClubShort})
                          {isUserLeading ? ' · YOUR CLUB' : ''}
                        </span>
                      ) : (
                        <span className="font-semibold text-slate-400">No bids placed yet</span>
                      )}
                    </div>

                    {canManageClubOps && state.transferWindowOpen && (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={nextMinBid}
                          step={auc.minIncrement}
                          value={bidDraftByAuction[auc.id] ?? String(nextMinBid)}
                          onChange={(e) =>
                            setBidDraftByAuction((prev) => ({
                              ...prev,
                              [auc.id]: e.target.value,
                            }))
                          }
                          aria-label={`Bid amount for ${auc.playerName}`}
                          className="w-28 h-10 px-3 rounded-xl nm-input font-mono text-xs font-black"
                        />
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={!canAffordNext}
                          onClick={() => placeAuctionBid(auc.id, bidVal || nextMinBid)}
                        >
                          <Gavel className="w-3.5 h-3.5" />
                          Bid {formatMoney(bidVal || nextMinBid)}
                        </Button>
                        <Button
                          size="xs"
                          variant="secondary"
                          disabled={!canAffordNext}
                          onClick={() => placeAuctionBid(auc.id, nextMinBid)}
                        >
                          Quick +{formatMoney(auc.bidCount === 0 ? 0 : auc.minIncrement)}
                        </Button>
                      </div>
                    )}

                    {canManageTournaments && (
                      <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-end gap-2">
                        <Button
                          size="xs"
                          variant="success"
                          disabled={!auc.highestBidderClubId}
                          onClick={() => closePlayerAuction(auc.id, 'SOLD')}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Award Winner (Sold)
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          onClick={() => closePlayerAuction(auc.id, 'CANCELLED')}
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel Auction
                        </Button>
                      </div>
                    )}
                  </SurfaceCard>
                );
              })}
            </div>
          )}

          <SurfaceCard className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Completed Auction History {completedAuctions.length > 0 ? `(${completedAuctions.length})` : ''}
              </h3>
              {(completedAuctions.length === 0 || hasMorePastAuctions) && (
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={loadingPastAuctions}
                  onClick={() => loadPastAuctions(completedAuctions.length === 0)}
                >
                  {loadingPastAuctions
                    ? 'Loading...'
                    : completedAuctions.length === 0
                    ? 'Load Auction History'
                    : 'Load More History'}
                </Button>
              )}
            </div>
            {completedAuctions.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {completedAuctions.map((auc) => (
                  <div
                    key={auc.id}
                    className="nm-inset rounded-xl p-3 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 dark:text-white truncate">
                        {auc.playerName} ({auc.playerOvr} OVR)
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {auc.status === 'SOLD'
                          ? `Sold to ${auc.highestBidderClubName}`
                          : 'Closed without sale'}
                      </div>
                    </div>
                    <StatusBadge tone={auc.status === 'SOLD' ? 'emerald' : 'slate'}>
                      {auc.status === 'SOLD' ? formatMoney(auc.currentBid) : 'CANCELLED'}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Past closed or sold player auctions are loaded on demand to minimize database reads.
              </p>
            )}
          </SurfaceCard>
        </div>
      ) : filteredPlayers.length === 0 ? (
        <SurfaceCard className="p-12 text-center space-y-3">
          <p className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
            No Players Match Your Filters
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Clear your search query or switch status filters.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                setSearchQuery('');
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredPlayers.map((player) => {
            const ownerClub = player.clubId
              ? state.clubs.find((c) => c.id === player.clubId) || null
              : null;
            const isOwnedByUser = player.clubId === userClub.id;
            const isCaptain = ownerClub?.captainId === player.id;
            const isFixedFreeAgent = player.clubId === null && player.signingMode === 'FIXED';
            const isAuctionFreeAgent = player.clubId === null && player.signingMode === 'AUCTION';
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
                  ) : isAuctionFreeAgent ? (
                    <Button
                      fullWidth
                      size="sm"
                      variant="premium"
                      onClick={() => setStatusFilter('AUCTIONS')}
                    >
                      <Gavel className="w-3.5 h-3.5" />
                      Bid in Live Auction
                    </Button>
                  ) : (
                    <Button
                      fullWidth
                      size="sm"
                      variant={player.clubId === null ? 'primary' : 'secondary'}
                      disabled={
                        !state.transferWindowOpen ||
                        (isFixedFreeAgent && hasUsedFixedSlot)
                      }
                      onClick={() => openActionModal(player)}
                    >
                      {player.clubId === null ? (
                        isFixedFreeAgent ? (
                          hasUsedFixedSlot ? (
                            'Fixed-Price Slot Used (1/1)'
                          ) : (
                            <>
                              <Tag className="w-3.5 h-3.5" />
                              Sign Fixed-Price · {formatMoney(player.fixedPrice || player.marketValue)}
                            </>
                          )
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            Sign Free Agent
                          </>
                        )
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
            ? selectedPlayer.signingMode === 'FIXED'
              ? 'Confirm Fixed-Price Signing (1/Club)'
              : 'Confirm Free Agent Signing'
            : 'Submit Transfer Offer'
        }
        subtitle={
          selectedPlayer?.clubId === null
            ? selectedPlayer.signingMode === 'FIXED'
              ? 'Each club may complete max 1 Fixed-Price signing per season'
              : 'Instant roster addition with direct market valuation fee'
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
                    OVR
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-base font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                    {selectedPlayer.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedPlayer.clubId
                      ? `Club: ${state.clubs.find((c) => c.id === selectedPlayer.clubId)?.name}`
                      : selectedPlayer.signingMode === 'FIXED'
                      ? 'Fixed-Price Pool (Max 1 per Club)'
                      : 'Free Agent · Immediate Transfer'}
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                  {selectedPlayer.signingMode === 'FIXED' ? 'Fixed Price' : 'Value'}
                </div>
                <div className="font-mono text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatMoney(selectedSigningFee)}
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
                  {formatMoney(userClub.budget - selectedSigningFee)}
                </span>
              </div>
            )}

            {/* Validation Error / Cap Warning */}
            {(modalError || squadFull || blockedByFixedLimit) && (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>
                    {modalError ||
                      (blockedByFixedLimit
                        ? `${userClub.name} already used its 1 Fixed-Price signing slot (${fixedSignedPlayer?.name || '1/1'}). Use Live Auctions or Transfer Bids.`
                        : `Your club already has ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} players. Sell or Quick Release a player in Club before signing another.`)}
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
                disabled={squadFull || blockedByFixedLimit || !state.transferWindowOpen}
                onClick={handleConfirmAction}
              >
                <CheckCircle2 className="w-4 h-4" />
                {selectedPlayer.clubId === null
                  ? `Sign · ${formatMoney(selectedSigningFee)}`
                  : 'Send Offer'}
              </Button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
