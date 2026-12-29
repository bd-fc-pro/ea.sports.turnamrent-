import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Award,
  CheckCircle2,
  Clock,
  Gavel,
  History,
  Images,
  Lock,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Send,
  Tag,
  UserPlus,
  Users,
  XCircle,
  Zap,
} from 'lucide-react';
import { CardTier, NavTab, Player, Position, SigningMode, TransferOfferType } from '../types/league';
import { UserProfileRecord } from '../types/infrastructure';
import { DEMO_PLAYER_IDS } from '../data/seedData';
import { listUserProfiles } from '../services/rbacService';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, getClubRosterIds, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import {
  extractGalleryPhotoId,
  isGalleryPhotoRef,
  resolvePlayerPhotoUrl,
  type PlayerGalleryPhoto,
} from '../data/playerPhotoGallery';
import { PlayerCard } from '../components/PlayerCard';
import { PlayerPhotoGalleryPicker } from '../components/PlayerPhotoGalleryPicker';
import { ClubCrest } from '../components/ClubCrest';
import { Button, ModalShell, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

interface TransferMarketViewProps {
  onNavigate: (tab: NavTab) => void;
}

type StatusFilter = 'ALL' | 'FIXED' | 'AUCTIONS' | 'FREE_AGENTS' | 'LISTED';
type SortMode = 'VALUE_DESC' | 'OVR_DESC';

function formatCountdown(endsAtMs: number | null | undefined, nowMs: number): {
  label: string;
  ended: boolean;
  urgent: boolean;
} {
  if (!endsAtMs) return { label: 'Open Round', ended: false, urgent: false };
  const diff = endsAtMs - nowMs;
  if (diff <= 0) return { label: 'ENDED · READY TO SETTLE', ended: true, urgent: false };
  const totalSec = Math.ceil(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const label = hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
  return { label, ended: false, urgent: totalSec <= 45 };
}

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
    buyNowAuction,
    closePlayerAuction,
    getLockedAuctionBudget,
    getAvailableBudget,
    sendTransferOffer,
    adminAddPlayerToPool,
    loadDemoPlayers,
    pushToast,
  } = useLeague();
  const hasMissingDemoPlayers = DEMO_PLAYER_IDS.some(
    (id) => !state.players.some((p) => p.id === id)
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortMode, setSortMode] = useState<SortMode>('VALUE_DESC');

  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);
  const [offerAmount, setOfferAmount] = useState<string>('');
  const [offerType, setOfferType] = useState<TransferOfferType>('CASH');
  const [swapPlayerId, setSwapPlayerId] = useState<string>('');
  const [loanDurationMatchdays, setLoanDurationMatchdays] = useState<number>(5);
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
  const [auctionDurationMin, setAuctionDurationMin] = useState<number>(30);
  const [auctionBuyNow, setAuctionBuyNow] = useState<string>('');
  const [auctionTimerLabel, setAuctionTimerLabel] = useState<string>('Live Round #1');
  const [bidDraftByAuction, setBidDraftByAuction] = useState<Record<string, string>>({});
  const [expandedHistoryId, setExpandedHistoryId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Master Admin: Add Player directly to Transfer Market (from Signed-In Users or Local Gallery)
  const [addMarketModalOpen, setAddMarketModalOpen] = useState(false);
  const [addSourceTab, setAddSourceTab] = useState<'USERS' | 'GALLERY'>('USERS');
  const [signedInUsers, setSignedInUsers] = useState<UserProfileRecord[]>([]);
  const [loadingSignedInUsers, setLoadingSignedInUsers] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [newPlayerName, setNewPlayerName] = useState('');
  const [newPlayerShortName, setNewPlayerShortName] = useState('');
  const [newPlayerOvr, setNewPlayerOvr] = useState(108);
  const [newPlayerStar, setNewPlayerStar] = useState(25);
  const [newPlayerWinRate, setNewPlayerWinRate] = useState(80);
  const [newPlayerValue, setNewPlayerValue] = useState(500);
  const [newPlayerFixedPrice, setNewPlayerFixedPrice] = useState(600);
  const [newPlayerSigningMode, setNewPlayerSigningMode] = useState<SigningMode>('OPEN');
  const [newPlayerTier, setNewPlayerTier] = useState<CardTier>('TOTY');
  const [newPlayerPos, setNewPlayerPos] = useState<Position>('ATT');
  const [newPlayerLinkedUid, setNewPlayerLinkedUid] = useState<string | null>(null);
  const [newPlayerLinkedEmail, setNewPlayerLinkedEmail] = useState<string | null>(null);
  const [newPlayerPhotoUrl, setNewPlayerPhotoUrl] = useState<string | null>(null);

  const loadSignedInUsersForMarket = async () => {
    setLoadingSignedInUsers(true);
    try {
      const res = await listUserProfiles(null, 60);
      setSignedInUsers(res.items);
    } catch (err) {
      console.error(err);
      pushToast('error', 'Could not load signed-in users right now.');
    } finally {
      setLoadingSignedInUsers(false);
    }
  };

  const openAddMarketPlayerModal = () => {
    setAddMarketModalOpen(true);
    setAddSourceTab('USERS');
    setUserSearchQuery('');
    if (signedInUsers.length === 0) {
      loadSignedInUsersForMarket();
    }
  };

  const handleSelectSignedInUserForMarket = (u: UserProfileRecord) => {
    const derivedName = (u.displayName || u.inGameName || 'Arena Player').trim();
    const derivedShort = (u.inGameName || derivedName.split(/\s+/).slice(-1)[0] || derivedName).slice(0, 18);
    const derivedOvr = Math.max(50, Math.min(130, Math.round(u.ovr ?? 108)));
    const derivedVal = Math.max(50, Math.round(u.playerPrice && u.playerPrice > 0 ? u.playerPrice : 500));
    setNewPlayerName(derivedName);
    setNewPlayerShortName(derivedShort);
    setNewPlayerOvr(derivedOvr);
    setNewPlayerStar(Math.max(0, Math.min(500, Math.round(u.starRating ?? 25))));
    setNewPlayerWinRate(Math.max(0, Math.min(100, Math.round(u.winRate ?? 80))));
    setNewPlayerValue(derivedVal);
    setNewPlayerFixedPrice(derivedVal);
    setNewPlayerTier(derivedOvr >= 112 ? 'ICON' : derivedOvr >= 105 ? 'TOTY' : 'PRO');
    setNewPlayerLinkedUid(u.uid);
    setNewPlayerLinkedEmail(u.email || null);
    setNewPlayerPhotoUrl(u.photoUrl || null);
  };

  const handleSelectGalleryPhotoForMarket = (galleryRef: string, photo: PlayerGalleryPhoto) => {
    setNewPlayerPhotoUrl(galleryRef);
    if (!newPlayerName.trim() && photo?.label) {
      setNewPlayerName(photo.label);
      setNewPlayerShortName(photo.label.split(/\s+/).slice(-1)[0].slice(0, 18));
    }
  };

  const filteredSignedInUsers = useMemo(() => {
    const q = userSearchQuery.trim().toLowerCase();
    return signedInUsers.filter((u) => {
      if (!q) return true;
      return (
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.inGameName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q)
      );
    });
  }, [signedInUsers, userSearchQuery]);

  const existingLinkedPlayerInLeague = useMemo(() => {
    if (!newPlayerLinkedUid) return null;
    return state.players.find((p) => p.linkedUid === newPlayerLinkedUid) || null;
  }, [newPlayerLinkedUid, state.players]);

  const handleAddPlayerToMarketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlayerName.trim()) {
      pushToast('error', 'Enter a player name or pick a signed-in user first.');
      return;
    }
    if (existingLinkedPlayerInLeague) {
      pushToast(
        'error',
        `${existingLinkedPlayerInLeague.name} is already registered in the league (${
          existingLinkedPlayerInLeague.clubId ? 'under club contract' : 'in Transfer Market'
        }).`
      );
      return;
    }
    const cleanShort = (
      newPlayerShortName.trim() ||
      newPlayerName.trim().split(/\s+/).slice(-1)[0] ||
      newPlayerName.trim()
    ).slice(0, 18);

    const res = adminAddPlayerToPool({
      name: newPlayerName.trim(),
      shortName: cleanShort,
      ovr: Number(newPlayerOvr) || 105,
      starRating: Math.max(0, Math.min(500, Number(newPlayerStar) || 0)),
      winRate: Math.max(0, Math.min(100, Number(newPlayerWinRate) || 0)),
      position: newPlayerPos,
      nationality: 'BD',
      marketValue: Math.max(1, Number(newPlayerValue) || 500),
      tier: newPlayerTier,
      clubId: null,
      linkedUid: newPlayerLinkedUid,
      photoUrl: newPlayerPhotoUrl,
      signingMode: newPlayerSigningMode,
      fixedPrice:
        newPlayerSigningMode === 'FIXED'
          ? Math.max(1, Number(newPlayerFixedPrice) || Number(newPlayerValue) || 500)
          : null,
    });
    if (res.ok) {
      setNewPlayerName('');
      setNewPlayerShortName('');
      setNewPlayerLinkedUid(null);
      setNewPlayerLinkedEmail(null);
      setNewPlayerPhotoUrl(null);
      setAddMarketModalOpen(false);
    }
  };

  const canActAsClubManagerInMarket = canManageClubOps && !canManageSystem;
  const squadCount = getClubSquadCount(userClub);
  const squadFull = squadCount >= MAX_SQUAD_SIZE;
  const lockedEscrow = getLockedAuctionBudget(userClub.id);
  const availableBudget = getAvailableBudget(userClub.id);
  const userClubRosterPlayers = useMemo(() => {
    const ids = new Set(getClubRosterIds(userClub));
    return state.players.filter((p) => ids.has(p.id) && !p.loanFromClubId);
  }, [state.players, userClub]);
  const fixedSignedPlayer = userClub.fixedPricePlayerId
    ? state.players.find((p) => p.id === userClub.fixedPricePlayerId) || null
    : null;
  const hasUsedFixedSlot = Boolean(userClub.fixedPricePlayerId);

  const activeAuctions = useMemo(
    () => auctions.filter((a) => a.status === 'ACTIVE'),
    [auctions]
  );

  useEffect(() => {
    if (statusFilter !== 'AUCTIONS' || activeAuctions.length === 0) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeAuctions.length, statusFilter]);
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
    setOfferType('CASH');
    setSwapPlayerId(userClubRosterPlayers[0]?.id || '');
    setLoanDurationMatchdays(5);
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
    const safeCash = Number.isNaN(parsed) ? 0 : parsed;
    if (offerType === 'CASH' && safeCash < 1) {
      setModalError('Enter a valid cash transfer offer of at least ৳1.');
      return;
    }
    if (offerType === 'SWAP' && !swapPlayerId) {
      setModalError('Select a player from your squad to include in the swap deal.');
      return;
    }
    if (safeCash < 0) {
      setModalError('Cash amount cannot be negative.');
      return;
    }

    const res = sendTransferOffer(selectedPlayer.id, safeCash, {
      offerType,
      swapPlayerId: offerType === 'SWAP' ? swapPlayerId : null,
      loanDurationMatchdays: offerType === 'LOAN' ? loanDurationMatchdays : null,
    });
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
    const parsedBuyNow = auctionBuyNow.trim() ? Number(auctionBuyNow) : null;
    const res = await postPlayerAuction({
      playerId: targetId,
      startingPrice: Math.max(50, Number(auctionStartPrice) || 400),
      minIncrement: Math.max(10, Number(auctionMinInc) || 50),
      durationMinutes: auctionDurationMin,
      buyNowPrice: parsedBuyNow && parsedBuyNow > 0 ? parsedBuyNow : null,
      endsAtLabel: auctionTimerLabel.trim() || `${auctionDurationMin}m Live Round`,
    });
    if (res.ok) {
      setAuctionPlayerId('');
      setAuctionBuyNow('');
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

        <div className="flex flex-wrap items-center gap-3 self-start lg:self-auto">
          {canManageSystem && (
            <Button
              size="md"
              variant="primary"
              onClick={openAddMarketPlayerModal}
              className="h-12 px-5 shadow-md"
            >
              <UserPlus className="w-4 h-4" />
              Add Player
            </Button>
          )}
          <SurfaceCard className="px-5 py-3.5 rounded-[1.75rem] flex flex-wrap items-center gap-4 sm:gap-5">
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 block">
              {userClub.shortCode} Available
            </span>
            <span className="font-mono text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {formatMoney(availableBudget)}
            </span>
          </div>
          {lockedEscrow > 0 && (
            <>
              <div className="h-8 w-px bg-slate-300/70 dark:bg-white/12" />
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-500 block">
                  Locked Escrow
                </span>
                <span className="font-mono text-sm font-black text-amber-600 dark:text-amber-300 tabular-nums">
                  {formatMoney(lockedEscrow)}
                </span>
              </div>
            </>
          )}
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
                <form onSubmit={handlePostAuction} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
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
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Buy Now (Opt ৳)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={50000}
                      step={50}
                      value={auctionBuyNow}
                      onChange={(e) => setAuctionBuyNow(e.target.value)}
                      placeholder="Optional"
                      className="w-full h-11 px-3 rounded-2xl nm-input font-mono text-xs font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Timer & Post
                    </label>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={auctionDurationMin}
                        onChange={(e) => setAuctionDurationMin(Number(e.target.value))}
                        aria-label="Auction duration"
                        className="w-20 h-11 px-2 rounded-2xl nm-input text-[11px] font-bold cursor-pointer"
                      >
                        <option value={5}>5m</option>
                        <option value={15}>15m</option>
                        <option value={30}>30m</option>
                        <option value={60}>1h</option>
                        <option value={120}>2h</option>
                      </select>
                      <Button type="submit" size="sm" variant="primary" className="flex-1 h-11">
                        <Plus className="w-3.5 h-3.5" />
                        Post
                      </Button>
                    </div>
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
                Admins can post any Free Agent to Live Auction above with countdown timers, 30s anti-sniping, and Buy Now options.
              </p>
            </SurfaceCard>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {activeAuctions.map((auc) => {
                const nextMinBid =
                  auc.bidCount === 0 ? auc.startingPrice : auc.currentBid + auc.minIncrement;
                const bidVal = Number(bidDraftByAuction[auc.id] ?? nextMinBid);
                const isUserLeading = auc.highestBidderClubId === userClub.id;
                const effectiveAvail = getAvailableBudget(userClub.id, auc.id);
                const countdown = formatCountdown(auc.endsAtMs, nowMs);
                const canAffordNext = effectiveAvail >= nextMinBid && !squadFull && !countdown.ended;
                const canBuyNow = Boolean(
                  auc.buyNowPrice &&
                    auc.buyNowPrice > 0 &&
                    effectiveAvail >= auc.buyNowPrice &&
                    !squadFull &&
                    !countdown.ended
                );
                const historyEntries = auc.bidHistory || [];
                const historyOpen = expandedHistoryId === auc.id;
                const linkedPlayer = state.players.find((p) => p.id === auc.playerId);
                const resolvedAuctionPhoto = resolvePlayerPhotoUrl(
                  auc.playerPhotoUrl || linkedPlayer?.photoUrl
                );

                return (
                  <SurfaceCard key={auc.id} className="p-5 sm:p-6 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {resolvedAuctionPhoto ? (
                          <div className="relative w-14 h-14 rounded-2xl overflow-hidden bg-slate-900 border border-indigo-400/35 shrink-0 shadow-md">
                            <img
                              src={resolvedAuctionPhoto}
                              alt={auc.playerName}
                              className="w-full h-full object-cover object-top"
                              referrerPolicy="no-referrer"
                            />
                            <span className="absolute bottom-0 inset-x-0 bg-slate-950/85 text-white text-[9px] font-mono font-black text-center leading-tight py-0.5 tabular-nums">
                              {auc.playerOvr} OVR
                            </span>
                          </div>
                        ) : (
                          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white flex flex-col items-center justify-center shrink-0">
                            <span className="text-sm font-black leading-none">{auc.playerOvr}</span>
                            <span className="text-[8.5px] font-mono uppercase">OVR</span>
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StatusBadge tone={countdown.ended ? 'rose' : countdown.urgent ? 'amber' : 'emerald'}>
                              <Clock className="w-3 h-3" />
                              {countdown.label}
                            </StatusBadge>
                            {(auc.antiSnipeCount || 0) > 0 && (
                              <StatusBadge tone="violet">
                                +30s Anti-Snipe ×{auc.antiSnipeCount}
                              </StatusBadge>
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
                        {auc.buyNowPrice && (
                          <div className="font-mono text-[10px] font-black text-amber-600 dark:text-amber-300 tabular-nums">
                            Buy Now: {formatMoney(auc.buyNowPrice)}
                          </div>
                        )}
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

                    {canActAsClubManagerInMarket && state.transferWindowOpen && !countdown.ended && (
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
                        {auc.buyNowPrice && (
                          <Button
                            size="xs"
                            variant="premium"
                            disabled={!canBuyNow}
                            onClick={() => buyNowAuction(auc.id)}
                          >
                            <Zap className="w-3 h-3" />
                            Buy Now {formatMoney(auc.buyNowPrice)}
                          </Button>
                        )}
                      </div>
                    )}

                    {/* Expandable Bid History */}
                    {historyEntries.length > 0 && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setExpandedHistoryId(historyOpen ? null : auc.id)}
                          className="inline-flex items-center gap-1.5 text-[10.5px] font-black uppercase tracking-wider text-indigo-600 dark:text-[#ff7a45] cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          {historyOpen ? 'Hide' : 'View'} Bid History ({historyEntries.length})
                        </button>
                        {historyOpen && (
                          <div className="nm-inset rounded-xl p-2.5 max-h-36 overflow-y-auto space-y-1.5">
                            {historyEntries.slice(0, 12).map((entry, idx) => (
                              <div
                                key={`${entry.clubId}-${entry.atMs}-${idx}`}
                                className="flex items-center justify-between gap-2 text-[11px]"
                              >
                                <span className="font-bold text-slate-800 dark:text-slate-100 truncate">
                                  {entry.clubShort} · {entry.clubName}
                                  {entry.wasAntiSnipe && (
                                    <span className="ml-1 text-[9px] font-black uppercase text-violet-500">
                                      +30s
                                    </span>
                                  )}
                                </span>
                                <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                                  {formatMoney(entry.amount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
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
                Past closed or sold player auctions load on demand when opened.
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
                    canActAsClubManagerInMarket ? (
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
                    ) : canManageSystem ? (
                      <Button
                        fullWidth
                        size="sm"
                        variant="outline"
                        onClick={() => onNavigate('admin')}
                      >
                        Master Admin · Manage Roster
                      </Button>
                    ) : (
                      <Button fullWidth size="sm" variant="outline" disabled>
                        Club Manager Action Only
                      </Button>
                    )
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
                  Available Budget {lockedEscrow > 0 ? `(Locked: ${formatMoney(lockedEscrow)})` : ''}
                </span>
                <span className="font-mono font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatMoney(availableBudget)}
                </span>
              </div>
            </div>

            {/* Transfer Bid Input or Post-Signing Budget */}
            {selectedPlayer.clubId !== null ? (
              <div className="space-y-3.5">
                {/* Offer Type Selector: Cash / Swap / Loan */}
                <div className="nm-inset rounded-2xl p-1 grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'CASH', label: 'Cash Bid' },
                      { id: 'SWAP', label: 'Swap Deal' },
                      { id: 'LOAN', label: 'Loan Deal' },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setOfferType(mode.id);
                        if (mode.id === 'SWAP') setOfferAmount('0');
                        if (mode.id === 'LOAN')
                          setOfferAmount(String(Math.round(selectedPlayer.marketValue * 0.25)));
                        if (mode.id === 'CASH')
                          setOfferAmount(
                            String(
                              Math.round(
                                selectedPlayer.listedForSale && selectedPlayer.askingPrice
                                  ? selectedPlayer.askingPrice
                                  : selectedPlayer.marketValue
                              )
                            )
                          );
                      }}
                      className={`py-2 rounded-xl text-[10px] font-black uppercase tracking-wider cursor-pointer transition-all ${
                        offerType === mode.id
                          ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>

                {offerType === 'SWAP' && (
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      <Repeat className="w-3 h-3 inline mr-1" />
                      Player Offered in Exchange
                    </label>
                    <select
                      value={swapPlayerId}
                      onChange={(e) => setSwapPlayerId(e.target.value)}
                      className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                    >
                      {userClubRosterPlayers.length === 0 ? (
                        <option value="">No eligible squad players</option>
                      ) : (
                        userClubRosterPlayers.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name} ({sp.ovr} OVR · {formatMoney(sp.marketValue)})
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                )}

                {offerType === 'LOAN' && (
                  <div className="space-y-1.5">
                    <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Loan Duration
                    </label>
                    <select
                      value={loanDurationMatchdays}
                      onChange={(e) => setLoanDurationMatchdays(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                    >
                      <option value={3}>Short Loan · 3 Matchdays</option>
                      <option value={5}>Standard Loan · 5 Matchdays</option>
                      <option value={8}>Half-Season Loan · 8 Matchdays</option>
                      <option value={15}>Full-Season Loan · 15 Matchdays</option>
                    </select>
                  </div>
                )}

                <div className="space-y-2">
                  <label
                    htmlFor="offer-amount-input"
                    className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
                  >
                    {offerType === 'SWAP'
                      ? 'Additional Cash Adjustment (৳ BDT, 0 for Straight Swap)'
                      : offerType === 'LOAN'
                      ? 'Loan Fee (৳ BDT)'
                      : 'Your Transfer Bid (৳ BDT)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="offer-amount-input"
                      type="number"
                      step="50"
                      min={offerType === 'CASH' ? '50' : '0'}
                      max={availableBudget}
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
              </div>
            ) : (
              <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Budget After Signing
                </span>
                <span className="font-mono font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatMoney(availableBudget - selectedSigningFee)}
                </span>
              </div>
            )}

            {/* Validation Error / Cap Warning */}
            {(modalError || (squadFull && offerType !== 'SWAP') || blockedByFixedLimit) && (
              <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-3.5 text-xs text-rose-700 dark:text-rose-200 space-y-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                  <span>
                    {modalError ||
                      (blockedByFixedLimit
                        ? `${userClub.name} already used its 1 Fixed-Price signing slot (${fixedSignedPlayer?.name || '1/1'}). Use Live Auctions or Transfer Bids.`
                        : `Your club already has ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} players. Use a Swap Deal, accept an incoming bid, or Quick Release a player.`)}
                  </span>
                </div>
                {squadFull && offerType !== 'SWAP' && (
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
                disabled={
                  (squadFull && offerType !== 'SWAP') ||
                  blockedByFixedLimit ||
                  !state.transferWindowOpen
                }
                onClick={handleConfirmAction}
              >
                <CheckCircle2 className="w-4 h-4" />
                {selectedPlayer.clubId === null
                  ? `Sign · ${formatMoney(selectedSigningFee)}`
                  : offerType === 'SWAP'
                  ? 'Send Swap Offer'
                  : offerType === 'LOAN'
                  ? 'Send Loan Offer'
                  : 'Send Cash Offer'}
              </Button>
            </div>
          </div>
        )}
      </ModalShell>
      {/* Master Admin: Add Player to Transfer Market Modal */}
      {canManageSystem && (
        <ModalShell
          open={addMarketModalOpen}
          onClose={() => setAddMarketModalOpen(false)}
          title="Add Player to Transfer Market"
          subtitle="Pick a signed-in user or choose a portrait from the local Photo Gallery to list on the Market"
          maxWidthClass="max-w-2xl"
        >
          <div className="space-y-5">
            {/* Source Switcher: Signed-In Users vs Local Photo Gallery */}
            <div className="nm-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setAddSourceTab('USERS')}
                className={`py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  addSourceTab === 'USERS'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Signed-In Users ({signedInUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setAddSourceTab('GALLERY')}
                className={`py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  addSourceTab === 'GALLERY'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Images className="w-3.5 h-3.5" />
                Player Photo Gallery
              </button>
            </div>

            {addSourceTab === 'USERS' ? (
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearchQuery}
                      onChange={(e) => setUserSearchQuery(e.target.value)}
                      placeholder="Search signed-in users by name, IGN, or Gmail..."
                      className="w-full h-10 pl-9 pr-3 rounded-xl nm-input text-xs font-semibold"
                    />
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="secondary"
                    disabled={loadingSignedInUsers}
                    onClick={loadSignedInUsersForMarket}
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingSignedInUsers ? 'animate-spin' : ''}`} />
                    Refresh
                  </Button>
                </div>

                <div className="nm-inset rounded-2xl p-2.5 max-h-52 overflow-y-auto space-y-1.5">
                  {loadingSignedInUsers ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                      Loading signed-in users...
                    </p>
                  ) : filteredSignedInUsers.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
                      No signed-in users matched your search.
                    </p>
                  ) : (
                    filteredSignedInUsers.map((u) => {
                      const existingPl = state.players.find((p) => p.linkedUid === u.uid);
                      const existingClub = existingPl?.clubId
                        ? state.clubs.find((c) => c.id === existingPl.clubId)
                        : null;
                      const isSelected = newPlayerLinkedUid === u.uid;
                      const resolvedAvatar = resolvePlayerPhotoUrl(u.photoUrl);

                      return (
                        <button
                          key={u.uid}
                          type="button"
                          onClick={() => handleSelectSignedInUserForMarket(u)}
                          className={`w-full p-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all cursor-pointer border ${
                            isSelected
                              ? 'bg-indigo-500/12 dark:bg-[#ff7a45]/15 border-indigo-500/60 dark:border-[#ff7a45]/60'
                              : 'bg-white/70 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/10 hover:border-indigo-300 dark:hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {resolvedAvatar ? (
                              <img
                                src={resolvedAvatar}
                                alt={u.displayName}
                                className="w-10 h-10 rounded-xl object-cover object-top shrink-0 border border-slate-200/70 dark:border-white/15"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-black text-xs flex items-center justify-center shrink-0">
                                {(u.displayName || 'P').slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                                {u.displayName}
                                {u.inGameName && u.inGameName !== u.displayName ? (
                                  <span className="ml-1.5 text-[10px] font-mono text-indigo-600 dark:text-[#ff7a45]">
                                    ({u.inGameName})
                                  </span>
                                ) : null}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                                {u.email || 'Gmail account'} · {u.ovr ?? 108} OVR ·{' '}
                                {formatMoney(u.playerPrice || 500)}
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0">
                            {existingPl ? (
                              <StatusBadge tone={existingClub ? 'indigo' : 'amber'}>
                                {existingClub ? `In ${existingClub.shortCode}` : 'In Market'}
                              </StatusBadge>
                            ) : (
                              <StatusBadge tone={isSelected ? 'emerald' : 'slate'}>
                                {isSelected ? 'Selected' : 'Select'}
                              </StatusBadge>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            ) : (
              <div className="nm-inset rounded-2xl p-3">
                <PlayerPhotoGalleryPicker
                  value={newPlayerPhotoUrl}
                  onSelect={handleSelectGalleryPhotoForMarket}
                  onClear={() => setNewPlayerPhotoUrl(null)}
                  compact
                />
              </div>
            )}

            {/* Market Listing Form */}
            <form onSubmit={handleAddPlayerToMarketSubmit} className="space-y-4 pt-3 border-t border-slate-200/80 dark:border-white/10">
              {/* Selected Portrait & Account Preview */}
              <div className="p-3 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {resolvePlayerPhotoUrl(newPlayerPhotoUrl) ? (
                    <img
                      src={resolvePlayerPhotoUrl(newPlayerPhotoUrl)!}
                      alt={newPlayerName || 'Preview'}
                      className="w-12 h-12 rounded-xl object-cover object-top border border-indigo-400/40 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-xl bg-slate-200 dark:bg-white/10 flex items-center justify-center text-slate-400 shrink-0">
                      <Images className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                      {newPlayerName.trim() || 'Select a signed-in user or enter player details'}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                      {newPlayerLinkedUid
                        ? `Linked Gmail: ${newPlayerLinkedEmail || newPlayerLinkedUid}`
                        : 'Not linked to a Gmail account (optional)'}
                      {newPlayerPhotoUrl && isGalleryPhotoRef(newPlayerPhotoUrl)
                        ? ` · Photo ID: ${extractGalleryPhotoId(newPlayerPhotoUrl)}`
                        : ''}
                    </div>
                  </div>
                </div>
                {newPlayerLinkedUid && (
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      setNewPlayerLinkedUid(null);
                      setNewPlayerLinkedEmail(null);
                    }}
                  >
                    Unlink
                  </Button>
                )}
              </div>

              {existingLinkedPlayerInLeague && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>{existingLinkedPlayerInLeague.name}</strong> is already registered in the league (
                    {existingLinkedPlayerInLeague.clubId
                      ? `signed to ${
                          state.clubs.find((c) => c.id === existingLinkedPlayerInLeague.clubId)?.name || 'a club'
                        }`
                      : 'already listed on the Transfer Market'}
                    ). Pick another user or click Unlink to add a separate card.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Player Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    placeholder="e.g., Md Bashar"
                    value={newPlayerName}
                    onChange={(e) => setNewPlayerName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl nm-input text-xs font-bold"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Short Name / IGN
                  </label>
                  <input
                    type="text"
                    maxLength={18}
                    placeholder="Auto from name"
                    value={newPlayerShortName}
                    onChange={(e) => setNewPlayerShortName(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl nm-input text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    OVR
                  </label>
                  <input
                    type="number"
                    min={50}
                    max={130}
                    value={newPlayerOvr}
                    onChange={(e) => setNewPlayerOvr(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl nm-input font-mono text-xs font-black"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Stars
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={newPlayerStar}
                    onChange={(e) => setNewPlayerStar(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl nm-input font-mono text-xs font-black"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Win Rate %
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newPlayerWinRate}
                    onChange={(e) => setNewPlayerWinRate(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl nm-input font-mono text-xs font-black"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Market Price (৳)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50000}
                    step={50}
                    value={newPlayerValue}
                    onChange={(e) => setNewPlayerValue(Number(e.target.value))}
                    className="w-full h-11 px-3 rounded-xl nm-input font-mono text-xs font-black"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Market Pool
                  </label>
                  <select
                    value={newPlayerSigningMode}
                    onChange={(e) => setNewPlayerSigningMode(e.target.value as SigningMode)}
                    className="w-full h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
                  >
                    <option value="OPEN">Open Free Agent</option>
                    <option value="FIXED">Fixed-Price (1/Club)</option>
                    <option value="AUCTION">Auction Pool</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    Card Tier
                  </label>
                  <select
                    value={newPlayerTier}
                    onChange={(e) => setNewPlayerTier(e.target.value as CardTier)}
                    className="w-full h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
                  >
                    <option value="ICON">ICON</option>
                    <option value="TOTY">TOTY</option>
                    <option value="PRO">PRO</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                    {newPlayerSigningMode === 'FIXED' ? 'Fixed Price (৳)' : 'Position'}
                  </label>
                  {newPlayerSigningMode === 'FIXED' ? (
                    <input
                      type="number"
                      min={1}
                      max={50000}
                      step={50}
                      value={newPlayerFixedPrice}
                      onChange={(e) => setNewPlayerFixedPrice(Number(e.target.value))}
                      className="w-full h-11 px-3 rounded-xl nm-input font-mono text-xs font-black"
                    />
                  ) : (
                    <select
                      value={newPlayerPos}
                      onChange={(e) => setNewPlayerPos(e.target.value as Position)}
                      className="w-full h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
                    >
                      <option value="ATT">ATT (Forward)</option>
                      <option value="MID">MID (Midfielder)</option>
                      <option value="DEF">DEF (Defender)</option>
                      <option value="GK">GK (Goalkeeper)</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setAddMarketModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  disabled={!newPlayerName.trim() || Boolean(existingLinkedPlayerInLeague)}
                >
                  <UserPlus className="w-4 h-4" />
                  Add to Transfer Market
                </Button>
              </div>
            </form>
          </div>
        </ModalShell>
      )}
    </div>
  );
}
