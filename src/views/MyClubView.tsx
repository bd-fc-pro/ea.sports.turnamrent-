import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Check,
  Crown,
  Database,
  Inbox,
  Search,
  ShieldCheck,
  Swords,
  Tag,
  Trash2,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { NavTab, Player } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import {
  formatMoney,
  getClubSquadCount,
  getClubTotalSquadValue,
  MAX_ACTIVE_SIZE,
  MAX_SQUAD_SIZE,
  QUICK_RELEASE_RATE,
} from '../utils/leagueEngine';
import { roundMoney } from '../utils/validation';
import { PlayerCard } from '../components/PlayerCard';
import { ClubCrest } from '../components/ClubCrest';
import { Button, ModalShell, StatusBadge, SurfaceCard } from '../components/ui/Primitives';
import PITCH_IMG from '../assets/images/tactical_pitch_bg_1796960864719.jpg';

interface MyClubViewProps {
  onNavigate: (tab: NavTab) => void;
}

type PodFilterId =
  | 'ALL'
  | 'shard-db2-epl'
  | 'shard-db3-laliga'
  | 'shard-db4-seriea'
  | 'shard-db5-bundes-psg';

const POD_FILTERS: { id: PodFilterId; label: string; dbTag: string }[] = [
  { id: 'ALL', label: 'All 16 Clubs', dbTag: '4 DBs' },
  { id: 'shard-db2-epl', label: 'Pod 1 · EPL', dbTag: 'bdfc-2db' },
  { id: 'shard-db3-laliga', label: 'Pod 2 · La Liga', dbTag: 'bdfc-db3' },
  { id: 'shard-db4-seriea', label: 'Pod 3 · Serie A', dbTag: 'bdfc-db4' },
  { id: 'shard-db5-bundes-psg', label: 'Pod 4 · Bundes & PSG', dbTag: 'bdfc-db5' },
];

export function MyClubView({ onNavigate }: MyClubViewProps) {
  const {
    state,
    userClub,
    authUser,
    userProfile,
    canManageClubOps,
    canDeployLineups,
    canManageSystem,
    setUserClubId,
    buyOrClaimClub,
    delegateClubCaptain,
    setCaptain,
    swapBenchWithActive,
    promoteBenchToActive,
    moveActiveToBench,
    toggleListForSale,
    quickReleasePlayer,
    respondToOffer,
  } = useLeague();

  const [selectedClubId, setSelectedClubId] = useState<string>(userClub.id);
  const [podFilter, setPodFilter] = useState<PodFilterId>('ALL');
  const [clubSearch, setClubSearch] = useState('');
  const [pitchImgFailed, setPitchImgFailed] = useState(false);
  const [swapTargetId, setSwapTargetId] = useState<string>('');
  const [inboxTab, setInboxTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [releaseCandidate, setReleaseCandidate] = useState<Player | null>(null);
  const [listingCandidate, setListingCandidate] = useState<Player | null>(null);
  const [listingPrice, setListingPrice] = useState<string>('');
  const [claimModalOpen, setClaimModalOpen] = useState(false);
  const [captainModeInput, setCaptainModeInput] = useState<'MANAGER' | 'SQUAD_PLAYER'>(
    userClub.captainMode || 'SQUAD_PLAYER'
  );
  const [captainPlayerInput, setCaptainPlayerInput] = useState<string>(
    userClub.captainId || userClub.activePlayerIds[0] || ''
  );

  const displayedClub = useMemo(
    () => state.clubs.find((c) => c.id === selectedClubId) || userClub,
    [selectedClubId, state.clubs, userClub]
  );

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return state.clubs.filter((club) => {
      if (podFilter !== 'ALL' && club.shardId !== podFilter) return false;
      if (!q) return true;
      return (
        club.name.toLowerCase().includes(q) ||
        club.shortCode.toLowerCase().includes(q) ||
        club.city.toLowerCase().includes(q) ||
        (club.databaseProjectId || '').toLowerCase().includes(q)
      );
    });
  }, [clubSearch, podFilter, state.clubs]);

  const handleSelectClub = (clubId: string) => {
    setSelectedClubId(clubId);
    const target = state.clubs.find((c) => c.id === clubId);
    if (target) {
      setCaptainModeInput(target.captainMode || 'SQUAD_PLAYER');
      setCaptainPlayerInput(target.captainId || target.activePlayerIds[0] || '');
    }
    const isLockedToOtherClub = Boolean(
      authUser &&
        userProfile?.assignedClubId &&
        userProfile.assignedClubId !== clubId &&
        !canManageSystem
    );
    if (!isLockedToOtherClub) {
      setUserClubId(clubId);
    }
  };

  const activePlayers = displayedClub.activePlayerIds
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const benchPlayer = displayedClub.benchPlayerId
    ? state.players.find((p) => p.id === displayedClub.benchPlayerId) || null
    : null;

  const squadPlayers = [...activePlayers, ...(benchPlayer ? [benchPlayer] : [])];
  const squadCount = getClubSquadCount(displayedClub);
  const totalSquadValue = getClubTotalSquadValue(displayedClub.id, state.players);

  const incomingOffers = state.offers.filter((o) => o.toClubId === displayedClub.id);
  const outgoingOffers = state.offers.filter((o) => o.fromClubId === displayedClub.id);
  const pendingIncomingCount = incomingOffers.filter((o) => o.status === 'PENDING').length;

  const handleBenchSwap = () => {
    if (!benchPlayer) return;
    if (activePlayers.length < MAX_ACTIVE_SIZE) {
      promoteBenchToActive(displayedClub.id);
      return;
    }
    const targetId = swapTargetId || activePlayers[0]?.id;
    if (targetId) {
      swapBenchWithActive(displayedClub.id, targetId);
      setSwapTargetId('');
    }
  };

  const openListModal = (player: Player) => {
    if (player.listedForSale) {
      toggleListForSale(player.id);
      return;
    }
    setListingCandidate(player);
    setListingPrice(player.marketValue.toFixed(1));
  };

  const confirmListing = () => {
    if (!listingCandidate) return;
    const price = parseFloat(listingPrice);
    toggleListForSale(
      listingCandidate.id,
      Number.isNaN(price) ? listingCandidate.marketValue : price
    );
    setListingCandidate(null);
  };

  return (
    <div className="space-y-7">
      {/* Official 16 Clubs Directory */}
      <SurfaceCard className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                Official Club Registry
              </span>
              <StatusBadge tone="indigo">
                <Database className="w-3 h-3" />
                {state.clubs.length} Clubs · 4 Firestore Pods
              </StatusBadge>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
              Clubs Directory
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select any of the 16 official clubs below to inspect squad slots, ownership, and pod storage.
            </p>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={clubSearch}
              onChange={(e) => setClubSearch(e.target.value)}
              placeholder="Search 16 clubs or pod DB..."
              aria-label="Search clubs"
              className="w-full h-11 pl-10 pr-4 rounded-2xl nm-input text-xs font-semibold"
            />
          </div>
        </div>

        {/* 4-Pod Filter Bar */}
        <div className="nm-inset rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto">
          {POD_FILTERS.map((tab) => {
            const active = podFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setPodFilter(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer active:scale-95 flex items-center gap-1.5 ${
                  active
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`font-mono text-[9px] px-1.5 py-0.5 rounded-md ${
                    active
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-300'
                  }`}
                >
                  {tab.dbTag}
                </span>
              </button>
            );
          })}
        </div>

        {/* 16 Clubs Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {filteredClubs.map((club) => {
            const isSelected = club.id === displayedClub.id;
            const rosterCount = getClubSquadCount(club);
            return (
              <button
                key={club.id}
                type="button"
                onClick={() => handleSelectClub(club.id)}
                className={`text-left rounded-2xl p-3.5 transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? 'nm-flat ring-2 ring-indigo-500/70 dark:ring-[#ff7a45]/80'
                    : 'nm-inset hover:ring-1 hover:ring-indigo-400/40 dark:hover:ring-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClubCrest
                      shortCode={club.shortCode}
                      accentColor={club.accentColor}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                        {club.name}
                      </div>
                      <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 truncate">
                        {club.city} · {club.shortCode}
                      </div>
                    </div>
                  </div>
                  {isSelected && (
                    <span className="shrink-0 w-2.5 h-2.5 rounded-full bg-indigo-600 dark:bg-[#ff7a45]" />
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/70 dark:border-white/10 text-[10px] font-mono">
                  <span className="font-bold text-slate-600 dark:text-slate-300">
                    {club.databaseProjectId || 'primary'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Squad <strong className="text-slate-900 dark:text-white">{rosterCount}/6</strong>
                  </span>
                  <span className="font-black text-emerald-600 dark:text-emerald-400">
                    {formatMoney(club.budget)}
                  </span>
                </div>

                <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
                  <span className="truncate">Mgr: {club.managerName}</span>
                  {club.ownerUid ? (
                    <span className="text-emerald-600 dark:text-emerald-400 font-black uppercase">
                      Claimed
                    </span>
                  ) : (
                    <span className="text-slate-400 font-bold uppercase">Open</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </SurfaceCard>

      {/* Selected Club Header & Financial KPIs */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <ClubCrest
              shortCode={displayedClub.shortCode}
              accentColor={displayedClub.accentColor}
              size="lg"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                  Manager: {displayedClub.managerName} · {displayedClub.city}
                </span>
                {displayedClub.ownerUid && (
                  <StatusBadge tone="emerald">
                    <ShieldCheck className="w-3 h-3" />
                    {authUser && displayedClub.ownerUid === authUser.uid
                      ? 'Owned By You'
                      : 'Managed Club'}
                  </StatusBadge>
                )}
                {displayedClub.databaseProjectId && (
                  <StatusBadge tone="indigo">DB: {displayedClub.databaseProjectId}</StatusBadge>
                )}
              </div>
              <h2 className="text-2xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 leading-tight mt-0.5">
                {displayedClub.name}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-4">
            <div className="nm-inset rounded-2xl px-4 py-3 text-center">
              <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                Budget
              </div>
              <div className="font-mono text-base sm:text-xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {formatMoney(displayedClub.budget)}
              </div>
            </div>
            <div className="nm-inset rounded-2xl px-4 py-3 text-center">
              <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                Roster
              </div>
              <div className="font-mono text-base sm:text-xl font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                {squadCount}/{MAX_SQUAD_SIZE}
              </div>
            </div>
            <div className="nm-inset rounded-2xl px-4 py-3 text-center">
              <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                Squad Value
              </div>
              <div className="font-mono text-base sm:text-xl font-black text-indigo-600 dark:text-sky-300 tabular-nums mt-0.5">
                {formatMoney(totalSquadValue)}
              </div>
            </div>
          </div>
        </div>

        {/* Club Acquisition + Captaincy Delegation Bar */}
        <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 flex flex-wrap items-center gap-2.5">
            {canManageClubOps && (
              <Button size="sm" variant="secondary" onClick={() => setClaimModalOpen(true)}>
                <Building2 className="w-3.5 h-3.5" />
                Buy / Claim Club
              </Button>
            )}
            {canDeployLineups && (
              <Button size="sm" variant="primary" onClick={() => onNavigate('my-matches')}>
                <Swords className="w-3.5 h-3.5" />
                Deploy 5v5 Tie Lineup
              </Button>
            )}
          </div>

          <div className="lg:col-span-7 nm-inset rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <UserCog className="w-4 h-4 text-amber-500 shrink-0" />
              <div className="text-[11px] leading-tight">
                <div className="font-black uppercase tracking-wider text-slate-800 dark:text-white">
                  Club Captain Governance
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  {squadPlayers.length === 0
                    ? 'Add players to this club squad to appoint a Captain'
                    : displayedClub.captainMode === 'MANAGER'
                    ? 'Manager is playing & leading as Captain'
                    : 'Delegated to Squad Player Captain (Manager stays non-playing)'}
                </div>
              </div>
            </div>

            {canManageClubOps && squadPlayers.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <select
                  value={captainModeInput}
                  onChange={(e) => setCaptainModeInput(e.target.value as 'MANAGER' | 'SQUAD_PLAYER')}
                  aria-label="Captain delegation mode"
                  className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer"
                >
                  <option value="MANAGER">Manager Plays [C]</option>
                  <option value="SQUAD_PLAYER">Squad Player [C]</option>
                </select>
                <select
                  value={
                    captainPlayerInput && squadPlayers.some((p) => p.id === captainPlayerInput)
                      ? captainPlayerInput
                      : squadPlayers[0]?.id || ''
                  }
                  onChange={(e) => setCaptainPlayerInput(e.target.value)}
                  aria-label="Select squad player as Captain"
                  className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-bold cursor-pointer max-w-[140px]"
                >
                  {squadPlayers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.shortName} ({p.ovr})
                    </option>
                  ))}
                </select>
                <Button
                  size="xs"
                  variant="premium"
                  onClick={() => {
                    const targetId =
                      captainPlayerInput && squadPlayers.some((p) => p.id === captainPlayerInput)
                        ? captainPlayerInput
                        : squadPlayers[0]?.id;
                    if (targetId) {
                      delegateClubCaptain(displayedClub.id, captainModeInput, targetId);
                    }
                  }}
                >
                  <Crown className="w-3 h-3" />
                  Set
                </Button>
              </div>
            )}
          </div>
        </div>
      </SurfaceCard>

      {/* Active 5 Matchday Tactical Pitch */}
      <section aria-label="Active 5 tactical pitch" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              Matchday Starting Five
            </span>
            <h2 className="text-2xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
              Active 5 Lineup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Assign 1 Captain from the Active 5 for a glowing gold [C] badge and 1.5x goal market value growth.
            </p>
          </div>
          <StatusBadge tone="emerald">
            {activePlayers.length}/{MAX_ACTIVE_SIZE} Active Slots
          </StatusBadge>
        </div>

        <div className="relative rounded-[2.5rem] overflow-hidden border-2 border-white/50 dark:border-white/15 bg-[#12172b] p-5 sm:p-6 shadow-2xl">
          {!pitchImgFailed ? (
            <img
              src={PITCH_IMG}
              alt="Overhead esports tactical football pitch"
              referrerPolicy="no-referrer"
              onError={() => setPitchImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover opacity-40 pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,102,241,0.22)_0%,rgba(18,23,43,0.96)_72%)] pointer-events-none" />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-[#13162b]/70 via-[#13162b]/45 to-[#13162b]/82 pointer-events-none" />

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {activePlayers.map((player) => {
              const isCaptain = displayedClub.captainId === player.id;
              return (
                <PlayerCard
                  key={player.id}
                  player={player}
                  club={displayedClub}
                  isCaptain={isCaptain}
                  compact
                  actions={
                    <div className="w-full space-y-2">
                      <div className="grid grid-cols-2 gap-1.5">
                        <Button
                          size="xs"
                          variant={isCaptain ? 'premium' : 'secondary'}
                          disabled={isCaptain}
                          onClick={() => setCaptain(displayedClub.id, player.id)}
                          className="w-full px-2"
                        >
                          <Crown className="w-3 h-3 shrink-0" />
                          {isCaptain ? 'Captain' : 'Make [C]'}
                        </Button>
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() =>
                            benchPlayer
                              ? swapBenchWithActive(displayedClub.id, player.id)
                              : moveActiveToBench(displayedClub.id, player.id)
                          }
                          className="w-full px-2"
                        >
                          <ArrowLeftRight className="w-3 h-3 shrink-0" />
                          Bench
                        </Button>
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <Button
                          size="xs"
                          variant={player.listedForSale ? 'premium' : 'outline'}
                          disabled={!state.transferWindowOpen}
                          onClick={() => openListModal(player)}
                          className="w-full px-2"
                        >
                          <Tag className="w-3 h-3 shrink-0" />
                          {player.listedForSale ? 'Unlist' : 'List'}
                        </Button>
                        <Button
                          size="xs"
                          variant="danger"
                          disabled={!state.transferWindowOpen}
                          onClick={() => setReleaseCandidate(player)}
                          className="w-full px-2"
                        >
                          <Trash2 className="w-3 h-3 shrink-0" />
                          Release
                        </Button>
                      </div>
                    </div>
                  }
                />
              );
            })}

            {/* Empty Active Slot Placeholders if < 5 */}
            {Array.from({ length: Math.max(0, MAX_ACTIVE_SIZE - activePlayers.length) }).map(
              (_, i) => (
                <div
                  key={`empty-active-${i}`}
                  className="rounded-[2rem] border-2 border-dashed border-white/25 bg-white/[0.05] backdrop-blur-md p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[210px]"
                >
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">
                    Open Active Slot #{activePlayers.length + i + 1}
                  </span>
                  <Button size="sm" variant="primary" onClick={() => onNavigate('market')}>
                    <UserPlus className="w-3.5 h-3.5" />
                    Sign Player
                  </Button>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      {/* Bench Slot (1 Card) + Transfer Offers Inbox */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Dedicated Bench Slot */}
        <SurfaceCard className="lg:col-span-5 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                Reserve Substitution
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Bench Slot ({benchPlayer ? '1/1' : '0/1'})
              </h2>
            </div>
            <StatusBadge tone="slate">No Captaincy</StatusBadge>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Bench players cannot hold the Captain [C] multiplier. Swap directly into your Active 5 below.
          </p>

          {benchPlayer ? (
            <PlayerCard
              player={benchPlayer}
              club={displayedClub}
              isBench
              actions={
                <div className="w-full space-y-2.5">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    {activePlayers.length >= MAX_ACTIVE_SIZE && (
                      <select
                        value={swapTargetId || activePlayers[0]?.id || ''}
                        onChange={(e) => setSwapTargetId(e.target.value)}
                        aria-label="Select Active 5 player to swap out"
                        className="flex-1 h-12 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                      >
                        {activePlayers.map((ap) => (
                          <option key={ap.id} value={ap.id}>
                            Swap with {ap.shortName} ({ap.ovr} {ap.position})
                            {displayedClub.captainId === ap.id ? ' [C]' : ''}
                          </option>
                        ))}
                      </select>
                    )}
                    <Button size="sm" variant="primary" onClick={handleBenchSwap}>
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      Move to Active
                    </Button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="xs"
                      variant={benchPlayer.listedForSale ? 'premium' : 'secondary'}
                      disabled={!state.transferWindowOpen}
                      onClick={() => openListModal(benchPlayer)}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      {benchPlayer.listedForSale ? 'Unlist' : 'List Sale'}
                    </Button>
                    <Button
                      size="xs"
                      variant="danger"
                      disabled={!state.transferWindowOpen}
                      onClick={() => setReleaseCandidate(benchPlayer)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Release ({formatMoney(roundMoney(benchPlayer.marketValue * QUICK_RELEASE_RATE))})
                    </Button>
                  </div>
                </div>
              }
            />
          ) : (
            <div className="nm-inset rounded-[1.75rem] p-8 text-center space-y-3">
              <div className="text-lg font-black uppercase italic text-slate-700 dark:text-slate-200">
                Bench Slot Open ({squadCount}/6)
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                Add registered players to your club from the Transfer Market or Admin Control Panel.
              </p>
              <Button size="sm" variant="primary" onClick={() => onNavigate('market')}>
                <UserPlus className="w-4 h-4" />
                Browse Market
              </Button>
            </div>
          )}
        </SurfaceCard>

        {/* Right: Incoming / Outgoing Transfer Offers Inbox */}
        <SurfaceCard className="lg:col-span-7 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
                <Inbox className="w-4 h-4" />
              </div>
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                  Club Negotiations
                </span>
                <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                  Transfer Inbox
                </h2>
              </div>
            </div>

            <div className="nm-inset rounded-2xl p-1.5 flex items-center gap-1">
              <button
                type="button"
                onClick={() => setInboxTab('incoming')}
                className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                  inboxTab === 'incoming'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Incoming ({pendingIncomingCount})
              </button>
              <button
                type="button"
                onClick={() => setInboxTab('outgoing')}
                className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all cursor-pointer active:scale-95 ${
                  inboxTab === 'outgoing'
                    ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-[#8b5cf6] text-white shadow-md'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Outgoing ({outgoingOffers.length})
              </button>
            </div>
          </div>

          {inboxTab === 'incoming' ? (
            incomingOffers.length === 0 ? (
              <div className="nm-inset rounded-2xl py-10 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                No incoming transfer bids for {displayedClub.name} yet.
              </div>
            ) : (
              <div className="space-y-3">
                {incomingOffers.map((offer) => {
                  const player = state.players.find((p) => p.id === offer.playerId);
                  const fromClub = state.clubs.find((c) => c.id === offer.fromClubId);
                  if (!player || !fromClub) return null;

                  return (
                    <div
                      key={offer.id}
                      className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest
                          shortCode={fromClub.shortCode}
                          accentColor={fromClub.accentColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {fromClub.name} wants{' '}
                            <span className="text-indigo-600 dark:text-[#ff7a45]">
                              {player.name}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                            <span className="text-emerald-600 dark:text-emerald-400 font-black tabular-nums">
                              Offer: {formatMoney(offer.offerAmount)}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Val: {formatMoney(player.marketValue)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{offer.createdAt}</span>
                          </div>
                        </div>
                      </div>

                      {offer.status === 'PENDING' ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="xs"
                            variant="success"
                            disabled={!state.transferWindowOpen}
                            onClick={() => respondToOffer(offer.id, 'ACCEPTED')}
                          >
                            <Check className="w-3.5 h-3.5" />
                            Accept
                          </Button>
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={() => respondToOffer(offer.id, 'REJECTED')}
                          >
                            <X className="w-3.5 h-3.5" />
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <StatusBadge tone={offer.status === 'ACCEPTED' ? 'emerald' : 'rose'}>
                          {offer.status}
                        </StatusBadge>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : outgoingOffers.length === 0 ? (
            <div className="nm-inset rounded-2xl py-10 px-4 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              No outgoing transfer bids from {displayedClub.name} yet.
            </div>
          ) : (
            <div className="space-y-3">
              {outgoingOffers.map((offer) => {
                const player = state.players.find((p) => p.id === offer.playerId);
                const toClub = state.clubs.find((c) => c.id === offer.toClubId);
                if (!player || !toClub) return null;

                return (
                  <div
                    key={offer.id}
                    className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubCrest
                        shortCode={toClub.shortCode}
                        accentColor={toClub.accentColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                          Bid for{' '}
                          <span className="text-indigo-600 dark:text-[#ff7a45]">
                            {player.name}
                          </span>{' '}
                          ({toClub.shortCode})
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          <span className="text-amber-600 dark:text-amber-300 font-black tabular-nums">
                            {formatMoney(offer.offerAmount)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Val: {formatMoney(player.marketValue)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{offer.createdAt}</span>
                        </div>
                      </div>
                    </div>

                    {offer.status === 'PENDING' ? (
                      <StatusBadge tone="amber">Pending Reply</StatusBadge>
                    ) : (
                      <StatusBadge tone={offer.status === 'ACCEPTED' ? 'emerald' : 'rose'}>
                        {offer.status}
                      </StatusBadge>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>
      </section>

      {/* Opaque Solid Modal: Quick Release Confirmation */}
      <ModalShell
        open={Boolean(releaseCandidate)}
        onClose={() => setReleaseCandidate(null)}
        title={releaseCandidate ? `Release ${releaseCandidate.shortName}?` : 'Quick Release'}
        subtitle="Immediate free-agent release with 80% budget refund"
      >
        {releaseCandidate && (
          <div className="space-y-5">
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Releasing{' '}
              <strong className="font-extrabold text-slate-900 dark:text-white">
                {releaseCandidate.name}
              </strong>{' '}
              sends them to the Free Agent pool, frees a roster slot immediately, and refunds 80% of
              their current market value to your budget.
            </p>
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between text-xs font-mono">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                80% Instant Refund
              </span>
              <span className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                +{formatMoney(roundMoney(releaseCandidate.marketValue * QUICK_RELEASE_RATE))}
              </span>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button size="sm" variant="outline" onClick={() => setReleaseCandidate(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => {
                  quickReleasePlayer(releaseCandidate.id);
                  setReleaseCandidate(null);
                }}
              >
                Confirm Release
              </Button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Opaque Solid Modal: List for Sale */}
      <ModalShell
        open={Boolean(listingCandidate)}
        onClose={() => setListingCandidate(null)}
        title={listingCandidate ? `List ${listingCandidate.shortName}` : 'List for Sale'}
        subtitle="Publish on the Transfer Market with your asking valuation"
      >
        {listingCandidate && (
          <div className="space-y-5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Current Market Value:{' '}
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-black">
                {formatMoney(listingCandidate.marketValue)}
              </span>
            </p>
            <div className="space-y-2">
              <label
                htmlFor="asking-price-input"
                className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400"
              >
                Asking Price ($ Millions)
              </label>
              <input
                id="asking-price-input"
                type="number"
                step="0.5"
                min="1"
                max="500"
                value={listingPrice}
                onChange={(e) => setListingPrice(e.target.value)}
                className="w-full h-14 px-4 rounded-2xl nm-input font-mono text-base font-black tabular-nums"
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button size="sm" variant="outline" onClick={() => setListingCandidate(null)}>
                Cancel
              </Button>
              <Button size="sm" variant="premium" onClick={confirmListing}>
                List on Market
              </Button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Buy / Claim Club Modal (Club Manager Ownership) */}
      <ModalShell
        open={claimModalOpen}
        onClose={() => setClaimModalOpen(false)}
        title="Club Acquisition & Ownership"
        subtitle="Club Managers can acquire any of the 16 official clubs ($5.0M franchise fee) to manage transfers and appoint Captains."
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3 max-h-[65vh] overflow-y-auto pr-1">
          {state.clubs.map((club) => {
            const isCurrent = club.id === displayedClub.id;
            const rosterCount = getClubSquadCount(club);
            const takeoverFee = club.ownerUid ? 0 : 5;
            return (
              <div
                key={club.id}
                className={`nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isCurrent ? 'ring-2 ring-indigo-500/50 dark:ring-[#ff7a45]/60' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ClubCrest
                    shortCode={club.shortCode}
                    accentColor={club.accentColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-black uppercase italic text-slate-900 dark:text-white truncate">
                      {club.name} ({club.shortCode})
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      DB: {club.databaseProjectId || 'primary'} · Budget: {formatMoney(club.budget)} · Squad: {rosterCount}/6
                    </div>
                  </div>
                </div>
                <Button
                  size="xs"
                  variant={isCurrent && club.ownerUid ? 'secondary' : 'primary'}
                  onClick={() => {
                    const res = buyOrClaimClub(club.id, takeoverFee);
                    if (res.ok) {
                      setSelectedClubId(club.id);
                      setClaimModalOpen(false);
                    }
                  }}
                >
                  {isCurrent && club.ownerUid
                    ? 'Active Owned'
                    : takeoverFee > 0
                    ? `Buy (${formatMoney(takeoverFee)})`
                    : 'Manage Club'}
                </Button>
              </div>
            );
          })}
        </div>
      </ModalShell>
    </div>
  );
}
