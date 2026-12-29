import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Building2,
  Check,
  Crown,
  Download,
  Inbox,
  LogIn,
  Receipt,
  RotateCcw,
  Search,
  Share2,
  ShoppingBag,
  Swords,
  Tag,
  Trash2,
  Trophy,
  UserCheck,
  UserCog,
  UserPlus,
  X,
} from 'lucide-react';
import { NavTab, Player } from '../types/league';
import { UserProfileRecord } from '../types/infrastructure';
import { listAssignableUsers } from '../services/rbacService';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import {
  formatMoney,
  getClubBenchIds,
  getClubSquadCount,
  getClubTotalSquadValue,
  getFormatLineupSplit,
  MatchdayFormatSize,
  MAX_ACTIVE_SIZE,
  MAX_BENCH_SIZE,
  MAX_SQUAD_SIZE,
  QUICK_RELEASE_RATE,
  STARTING_BUDGET,
} from '../utils/leagueEngine';
import { roundMoney } from '../utils/validation';
import { buildDeepLinkUrl, copyShareUrl } from '../utils/deepLinks';
import { downloadClubSquadSheetPng } from '../utils/broadcastGraphicsExport';
import { PlayerCard } from '../components/PlayerCard';
import { ClubCrest } from '../components/ClubCrest';
import { Button, ModalShell, StatusBadge, SurfaceCard } from '../components/ui/Primitives';
import { ClubBrandAsset, getClubBrandAsset } from '../data/clubBranding';
import PITCH_IMG from '../assets/images/tactical_pitch_bg_1796960864719.jpg';

function ClubBannerBackdrop({
  brand,
  animated = false,
}: {
  brand: ClubBrandAsset | null;
  animated?: boolean;
}) {
  const stripeClass = brand?.bannerStripeClass || 'bg-white/15';
  const patternType = brand?.patternType || 'diagonal';

  return (
    <>
      {patternType === 'stripes' ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 grid grid-cols-6 gap-3 px-4 opacity-90 pointer-events-none"
        >
          <div className={`h-full ${stripeClass}`} />
          <div />
          <div className={`h-full ${stripeClass}`} />
          <div />
          <div className={`h-full ${stripeClass}`} />
          <div />
        </div>
      ) : patternType === 'spotlight' ? (
        <div
          aria-hidden="true"
          className="absolute -left-10 -top-12 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none"
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className={`absolute -left-8 -top-12 w-24 h-64 rotate-12 ${stripeClass} pointer-events-none`}
          />
          <div
            aria-hidden="true"
            className={`absolute left-12 -top-12 w-5 h-64 rotate-12 ${stripeClass} pointer-events-none`}
          />
        </>
      )}

      {animated && (
        <>
          <div
            aria-hidden="true"
            className="club-banner-aura absolute -inset-4 pointer-events-none"
          />
          <div
            aria-hidden="true"
            className="club-banner-sheen absolute inset-y-0 -left-1/3 w-1/2 pointer-events-none"
          />
        </>
      )}

      {brand?.logoUrl && (
        <img
          src={brand.logoUrl}
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          loading="lazy"
          className={`absolute -right-5 -bottom-6 w-32 h-32 object-contain opacity-[0.16] group-hover:opacity-30 group-hover:scale-110 transition-all duration-300 pointer-events-none select-none ${
            animated ? 'club-banner-crest-float' : ''
          }`}
        />
      )}

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-black/15 pointer-events-none"
      />
    </>
  );
}

interface MyClubViewProps {
  onNavigate: (tab: NavTab) => void;
}

type LeagueGroupId = 'ALL' | 'ENGLAND' | 'SPAIN' | 'ITALY' | 'GERMANY_FRANCE';

const CLUB_GROUP_MAP: Record<string, { group: LeagueGroupId; leagueLabel: string }> = {
  'manchester-united': { group: 'ENGLAND', leagueLabel: 'England · EPL' },
  arsenal: { group: 'ENGLAND', leagueLabel: 'England · EPL' },
  liverpool: { group: 'ENGLAND', leagueLabel: 'England · EPL' },
  'manchester-city': { group: 'ENGLAND', leagueLabel: 'England · EPL' },
  'real-madrid': { group: 'SPAIN', leagueLabel: 'Spain · La Liga' },
  'fc-barcelona': { group: 'SPAIN', leagueLabel: 'Spain · La Liga' },
  'atletico-madrid': { group: 'SPAIN', leagueLabel: 'Spain · La Liga' },
  'sevilla-fc': { group: 'SPAIN', leagueLabel: 'Spain · La Liga' },
  juventus: { group: 'ITALY', leagueLabel: 'Italy · Serie A' },
  'ac-milan': { group: 'ITALY', leagueLabel: 'Italy · Serie A' },
  'inter-milan': { group: 'ITALY', leagueLabel: 'Italy · Serie A' },
  'ssc-napoli': { group: 'ITALY', leagueLabel: 'Italy · Serie A' },
  'bayern-munich': { group: 'GERMANY_FRANCE', leagueLabel: 'Germany · Bundesliga' },
  'borussia-dortmund': { group: 'GERMANY_FRANCE', leagueLabel: 'Germany · Bundesliga' },
  'bayer-leverkusen': { group: 'GERMANY_FRANCE', leagueLabel: 'Germany · Bundesliga' },
  psg: { group: 'GERMANY_FRANCE', leagueLabel: 'France · Ligue 1' },
};

const LEAGUE_FILTERS: { id: LeagueGroupId; label: string; count: number }[] = [
  { id: 'ALL', label: 'All 16 Clubs', count: 16 },
  { id: 'ENGLAND', label: 'England · EPL', count: 4 },
  { id: 'SPAIN', label: 'Spain · La Liga', count: 4 },
  { id: 'ITALY', label: 'Italy · Serie A', count: 4 },
  { id: 'GERMANY_FRANCE', label: 'Germany & France', count: 4 },
];

export function MyClubView({ onNavigate }: MyClubViewProps) {
  const {
    state,
    userClub,
    authUser,
    userProfile,
    canManageClubOps,
    canBeClubManager,
    canDeployLineups,
    canManageSystem,
    setAuthModalOpen,
    setUserClubId,
    buyOrClaimClub,
    adminAssignClubManager,
    signIntoClubAsPlayer,
    delegateClubCaptain,
    setCaptain,
    swapBenchWithActive,
    promoteBenchToActive,
    moveActiveToBench,
    setClubMatchdaySplit,
    toggleListForSale,
    quickReleasePlayer,
    respondToOffer,
    returnLoanedPlayer,
    pushToast,
  } = useLeague();
  const { playerTournamentStatsMap } = useTournaments();

  const [enteredClubId, setEnteredClubId] = useState<string | null>(null);
  const [selectedClubId, setSelectedClubId] = useState<string>(userClub.id);
  const [assignableUsers, setAssignableUsers] = useState<UserProfileRecord[]>([]);
  const [selectedManagerUid, setSelectedManagerUid] = useState<string>('');
  const [assigningManager, setAssigningManager] = useState(false);

  useEffect(() => {
    if (!canManageSystem || !enteredClubId) return;
    let cancelled = false;
    listAssignableUsers(100)
      .then((list) => {
        if (cancelled) return;
        const eligible = list.filter((u) => u.role !== 'SUPER_ADMIN' && u.uid !== authUser?.uid);
        setAssignableUsers(eligible);
      })
      .catch(console.error);
    return () => {
      cancelled = true;
    };
  }, [authUser?.uid, canManageSystem, enteredClubId]);
  const [leagueFilter, setLeagueFilter] = useState<LeagueGroupId>('ALL');
  const [clubSearch, setClubSearch] = useState('');
  const [pitchImgFailed, setPitchImgFailed] = useState(false);
  const [swapTargets, setSwapTargets] = useState<Record<string, string>>({});
  const [inboxTab, setInboxTab] = useState<'incoming' | 'outgoing'>('incoming');
  const [releaseCandidate, setReleaseCandidate] = useState<Player | null>(null);
  const [listingCandidate, setListingCandidate] = useState<Player | null>(null);
  const [listingPrice, setListingPrice] = useState<string>('');
  const [captainModeInput, setCaptainModeInput] = useState<'MANAGER' | 'SQUAD_PLAYER'>(
    userClub.captainMode || 'SQUAD_PLAYER'
  );
  const [captainPlayerInput, setCaptainPlayerInput] = useState<string>(
    userClub.captainId || userClub.activePlayerIds[0] || ''
  );

  // Club Sign-In (Player Registration into Club's 7-Player Squad)
  const [signInName, setSignInName] = useState<string>(
    userProfile?.inGameName || authUser?.displayName || ''
  );
  const [signInOvr, setSignInOvr] = useState<number>(userProfile?.ovr || 104);
  const [signInSlot, setSignInSlot] = useState<'AUTO' | 'ACTIVE' | 'BENCH'>('AUTO');

  useEffect(() => {
    const preferredName = userProfile?.inGameName || authUser?.displayName;
    if (preferredName && !signInName) {
      setSignInName(preferredName);
    }
    if (userProfile?.ovr) {
      setSignInOvr(userProfile.ovr);
    }
  }, [authUser?.displayName, signInName, userProfile?.inGameName, userProfile?.ovr]);

  const displayedClub = useMemo(
    () => state.clubs.find((c) => c.id === (enteredClubId || selectedClubId)) || userClub,
    [enteredClubId, selectedClubId, state.clubs, userClub]
  );

  const canManageDisplayedClub = Boolean(
    canManageSystem ||
      (canManageClubOps &&
        (!userProfile?.assignedClubId || userProfile.assignedClubId === displayedClub.id))
  );

  const filteredClubs = useMemo(() => {
    const q = clubSearch.trim().toLowerCase();
    return state.clubs.filter((club) => {
      const meta = CLUB_GROUP_MAP[club.id];
      if (leagueFilter !== 'ALL' && meta?.group !== leagueFilter) return false;
      if (!q) return true;
      return (
        club.name.toLowerCase().includes(q) ||
        club.shortCode.toLowerCase().includes(q) ||
        club.city.toLowerCase().includes(q) ||
        club.managerName.toLowerCase().includes(q)
      );
    });
  }, [clubSearch, leagueFilter, state.clubs]);

  const claimedClubsCount = useMemo(
    () => state.clubs.filter((c) => Boolean(c.ownerUid)).length,
    [state.clubs]
  );

  const signedPlayersCount = useMemo(
    () => state.players.filter((p) => Boolean(p.clubId)).length,
    [state.players]
  );

  const enterClubSection = (clubId: string) => {
    setSelectedClubId(clubId);
    setEnteredClubId(clubId);
    const target = state.clubs.find((c) => c.id === clubId);
    if (target) {
      const benchIds = getClubBenchIds(target);
      setCaptainModeInput(target.captainMode || 'SQUAD_PLAYER');
      setCaptainPlayerInput(target.captainId || target.activePlayerIds[0] || benchIds[0] || '');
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBuyClubDirect = (clubId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const res = buyOrClaimClub(clubId, 0);
    if (res.ok) {
      setSelectedClubId(clubId);
      setEnteredClubId(clubId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const [matchdayFormat, setMatchdayFormat] = useState<MatchdayFormatSize>(() =>
    displayedClub.activePlayerIds.length >= 7
      ? 7
      : displayedClub.activePlayerIds.length === 6
      ? 6
      : 5
  );

  useEffect(() => {
    const inferred: MatchdayFormatSize =
      displayedClub.activePlayerIds.length >= 7
        ? 7
        : displayedClub.activePlayerIds.length === 6
        ? 6
        : 5;
    setMatchdayFormat(inferred);
  }, [displayedClub.id, displayedClub.activePlayerIds.length]);

  const formatSplit = getFormatLineupSplit(matchdayFormat);

  const rawActivePlayers = displayedClub.activePlayerIds
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const benchIds = getClubBenchIds(displayedClub);
  const rawBenchPlayers = benchIds
    .map((id) => state.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const squadPlayers = [...rawActivePlayers, ...rawBenchPlayers].slice(0, MAX_SQUAD_SIZE);
  const activePlayers = squadPlayers.slice(0, formatSplit.active);
  const benchPlayers =
    formatSplit.bench > 0
      ? squadPlayers.slice(formatSplit.active, formatSplit.active + formatSplit.bench)
      : [];
  const squadCount = getClubSquadCount(displayedClub);
  const totalSquadValue = getClubTotalSquadValue(displayedClub.id, state.players);
  const currentCaptain = displayedClub.captainId
    ? state.players.find((p) => p.id === displayedClub.captainId) || null
    : null;

  const userSignedInThisClub = useMemo(() => {
    if (!authUser) return null;
    return (
      squadPlayers.find((p) => p.linkedUid === authUser.uid) || null
    );
  }, [authUser, squadPlayers]);

  const handleClubSignInSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    signIntoClubAsPlayer({
      clubId: displayedClub.id,
      name: signInName,
      position: 'ATT',
      ovr: signInOvr,
      nationality: 'BD',
      slotPreference: signInSlot,
    });
  };

  const incomingOffers = state.offers.filter((o) => o.toClubId === displayedClub.id);
  const outgoingOffers = state.offers.filter((o) => o.fromClubId === displayedClub.id);
  const pendingIncomingCount = incomingOffers.filter((o) => o.status === 'PENDING').length;

  const handleSelectMatchdayFormat = (nextFormat: MatchdayFormatSize) => {
    setMatchdayFormat(nextFormat);
    if (canManageDisplayedClub) {
      setClubMatchdaySplit(displayedClub.id, nextFormat);
    }
  };

  const handleBenchSwap = (benchPlayerId: string) => {
    if (displayedClub.activePlayerIds.length < formatSplit.active) {
      promoteBenchToActive(displayedClub.id, benchPlayerId, formatSplit.active);
      return;
    }
    const targetId = swapTargets[benchPlayerId] || activePlayers[0]?.id;
    if (targetId) {
      swapBenchWithActive(displayedClub.id, targetId, benchPlayerId);
      setSwapTargets((prev) => ({ ...prev, [benchPlayerId]: '' }));
    }
  };

  const openListModal = (player: Player) => {
    if (player.listedForSale) {
      toggleListForSale(player.id);
      return;
    }
    setListingCandidate(player);
    setListingPrice(String(Math.round(player.marketValue)));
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

  const isOwnedByCurrentUser = Boolean(
    displayedClub.ownerUid &&
      ((authUser && displayedClub.ownerUid === authUser.uid) ||
        (!authUser && displayedClub.ownerUid === 'local-manager'))
  );

  return (
    <div className="space-y-7">
      <AnimatePresence mode="wait">
        {!enteredClubId ? (
          /* ================================================================
             DIRECTORY VIEW: 16 Official Clubs Cards (Click any card to enter)
             ================================================================ */
          <motion.div
            key="clubs-directory"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
          >
            <SurfaceCard className="p-5 sm:p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                      Official Franchise Registry
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                      · {claimedClubsCount}/16 Owned · {signedPlayersCount} Signed Players Saved in Cloud
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50">
                    16 Official Clubs
                  </h1>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-2xl">
                    Click any club card to enter its dedicated club section—sign into the{' '}
                    <strong>{MAX_SQUAD_SIZE}-player squad</strong> (5 Active + 2 Bench), manage lineups, or buy the club with{' '}
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                      {formatMoney(STARTING_BUDGET)}
                    </strong>
                    .
                  </p>
                </div>

                <div className="relative w-full lg:w-72 shrink-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={clubSearch}
                    onChange={(e) => setClubSearch(e.target.value)}
                    placeholder="Search club, city, or manager..."
                    aria-label="Search clubs"
                    className="w-full h-11 pl-10 pr-4 rounded-2xl nm-input text-xs font-semibold"
                  />
                </div>
              </div>

              {/* League Filter Bar */}
              <div className="nm-inset rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto">
                {LEAGUE_FILTERS.map((tab) => {
                  const active = leagueFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setLeagueFilter(tab.id)}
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
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 16 Club Section Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {filteredClubs.map((club, cardIdx) => {
                  const isActiveUserClub = club.id === userClub.id;
                  const rosterCount = getClubSquadCount(club);
                  const activeCount = club.activePlayerIds.length;
                  const clubBenchCount = getClubBenchIds(club).length;
                  const winRate =
                    club.played > 0 ? Math.round((club.won / club.played) * 100) : 0;
                  const goalDiff = club.gf - club.ga;
                  const brand = getClubBrandAsset(club.id);
                  const clubCaptain = club.captainId
                    ? state.players.find((p) => p.id === club.captainId)
                    : null;
                  const isMine = Boolean(
                    club.ownerUid &&
                      ((authUser && club.ownerUid === authUser.uid) ||
                        (!authUser && club.ownerUid === 'local-manager'))
                  );
                  const entranceDelay = Math.min(cardIdx * 0.04, 0.44);

                  return (
                    <motion.article
                      key={club.id}
                      layout="position"
                      initial={{ opacity: 0, y: 20, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      whileHover={{ y: -6, scale: 1.012 }}
                      whileTap={{ scale: 0.982 }}
                      transition={{
                        opacity: { duration: 0.32, delay: entranceDelay },
                        y: { type: 'spring', stiffness: 320, damping: 24, delay: entranceDelay },
                        scale: { type: 'spring', stiffness: 360, damping: 26 },
                        layout: { type: 'spring', stiffness: 340, damping: 30 },
                      }}
                      role="button"
                      tabIndex={0}
                      onClick={() => enterClubSection(club.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          enterClubSection(club.id);
                        }
                      }}
                      className={`group rounded-3xl overflow-hidden bg-white dark:bg-[#171b30] transition-[box-shadow,border-color] duration-300 cursor-pointer flex flex-col justify-between border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                        isActiveUserClub
                          ? `${brand?.selectedBorderClass || 'border-indigo-500/80 ring-2 ring-indigo-500/20'} shadow-xl`
                          : 'border-slate-200/90 dark:border-white/10 shadow-[0_6px_22px_-8px_rgba(15,23,42,0.12)] dark:shadow-[0_12px_28px_-10px_rgba(0,0,0,0.6)] hover:shadow-2xl hover:border-slate-300 dark:hover:border-white/25'
                      }`}
                    >
                      {/* Top Official Club Broadcast Banner */}
                      <div>
                        <div
                          className={`club-banner-animated relative h-36 w-full bg-gradient-to-br ${
                            brand?.bannerGradient || 'from-slate-800 via-indigo-900 to-slate-950'
                          } overflow-hidden px-4 pt-3.5 pb-4 flex flex-col justify-between`}
                        >
                          <ClubBannerBackdrop brand={brand} animated />
                          <span
                            aria-hidden="true"
                            className="club-card-hover-sweep pointer-events-none absolute inset-0 z-[5]"
                          />

                          {/* Unboxed Broadcast Kicker & Ownership Status */}
                          <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] leading-none">
                            <span className="font-bold uppercase tracking-[0.14em] text-white/90 truncate drop-shadow-sm">
                              BD FC
                            </span>
                            <span
                              className={`shrink-0 font-black uppercase tracking-[0.14em] drop-shadow-sm transition-transform duration-300 group-hover:scale-105 ${
                                isMine
                                  ? 'text-emerald-300'
                                  : club.ownerUid
                                  ? 'text-sky-200'
                                  : 'text-amber-300'
                              }`}
                            >
                              {isMine ? 'Your Club' : club.ownerUid ? 'Managed' : 'Open'}
                            </span>
                          </div>

                          {/* Official Crest + Club Name Lockup */}
                          <div className="relative z-10 flex items-center gap-3.5 min-w-0">
                            <div
                              className="club-card-crest-idle shrink-0"
                              style={{ animationDelay: `${(cardIdx % 6) * 0.45}s` }}
                            >
                              <ClubCrest
                                clubId={club.id}
                                shortCode={club.shortCode}
                                accentColor={club.accentColor}
                                size="lg"
                                className="shadow-[0_10px_24px_rgba(0,0,0,0.42)] ring-1 ring-white/80 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300 ease-out"
                              />
                            </div>
                            <div className="min-w-0 flex-1 transition-transform duration-300 ease-out group-hover:translate-x-0.5">
                              <h3 className="text-[15px] sm:text-base font-black uppercase italic tracking-tight text-white truncate leading-snug drop-shadow-sm">
                                {club.name}
                              </h3>
                              <p className="text-[11px] font-medium text-white/80 truncate mt-0.5">
                                Manager: {club.managerName || 'Unassigned'}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Flat, Airy Card Body */}
                        <div className="px-4 pt-4 pb-3 space-y-3.5">
                          <div className="grid grid-cols-2 pb-3.5 border-b border-slate-100 dark:border-white/[0.08]">
                            <div className="pr-3">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Win Rate
                              </div>
                              <div className="flex items-baseline gap-1.5 mt-0.5">
                                <span className="font-mono text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight transition-transform duration-300 origin-left group-hover:scale-105">
                                  {winRate}%
                                </span>
                                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                                  {club.played} MP
                                </span>
                              </div>
                            </div>
                            <div className="pl-3 border-l border-slate-100 dark:border-white/[0.08]">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                Squad Roster
                              </div>
                              <div className="flex items-baseline gap-1.5 mt-0.5">
                                <span className="font-mono text-lg font-black text-slate-900 dark:text-white tabular-nums leading-tight transition-transform duration-300 origin-left group-hover:scale-105">
                                  {rosterCount}/{MAX_SQUAD_SIZE}
                                </span>
                                <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 tabular-nums">
                                  {activeCount}A · {clubBenchCount}B
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-2">
                            <div className="grid grid-cols-3 gap-2 text-center">
                              <div className="rounded-xl bg-slate-50 dark:bg-white/[0.04] py-1.5 px-1 border border-slate-100 dark:border-white/[0.06] transition-transform duration-300 group-hover:-translate-y-0.5">
                                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                  Goals
                                </div>
                                <div className="font-mono text-sm font-black text-slate-900 dark:text-white tabular-nums">
                                  {club.gf}
                                </div>
                              </div>
                              <div className="rounded-xl bg-slate-50 dark:bg-white/[0.04] py-1.5 px-1 border border-slate-100 dark:border-white/[0.06] transition-transform duration-300 delay-75 group-hover:-translate-y-0.5">
                                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                  GD
                                </div>
                                <div
                                  className={`font-mono text-sm font-black tabular-nums ${
                                    goalDiff > 0
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : goalDiff < 0
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : 'text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  {goalDiff > 0 ? `+${goalDiff}` : goalDiff}
                                </div>
                              </div>
                              <div className="rounded-xl bg-slate-50 dark:bg-white/[0.04] py-1.5 px-1 border border-slate-100 dark:border-white/[0.06] transition-transform duration-300 delay-150 group-hover:-translate-y-0.5">
                                <div className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                                  Points
                                </div>
                                <div className="font-mono text-sm font-black text-indigo-600 dark:text-amber-300 tabular-nums">
                                  {club.points}
                                </div>
                              </div>
                            </div>
                            <div
                              className="grid grid-cols-10 gap-1"
                              aria-label={`Win rate ${winRate}%`}
                            >
                              {Array.from({ length: 10 }).map((_, segIdx) => {
                                const filled = segIdx < Math.round(winRate / 10);
                                return (
                                  <span
                                    key={segIdx}
                                    style={
                                      filled
                                        ? {
                                            animationDelay: `${
                                              Math.round(entranceDelay * 1000) + segIdx * 40
                                            }ms`,
                                          }
                                        : undefined
                                    }
                                    className={`h-1.5 rounded-full transition-all duration-300 ${
                                      filled
                                        ? 'club-card-win-seg bg-emerald-500 dark:bg-emerald-400 group-hover:brightness-110'
                                        : 'bg-slate-200/90 dark:bg-white/10'
                                    }`}
                                  />
                                );
                              })}
                            </div>
                          </div>

                          <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.08] space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
                                Record
                              </span>
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                                  {club.won}W · {club.drawn}D · {club.lost}L
                                </span>
                                {club.form.length > 0 && (
                                  <span className="inline-flex items-center gap-0.5 shrink-0">
                                    {club.form.slice(-3).map((res, idx) => (
                                      <span
                                        key={idx}
                                        className={`w-4 h-4 rounded text-[9px] font-black inline-flex items-center justify-center transition-transform duration-200 group-hover:scale-110 ${
                                          res === 'W'
                                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                            : res === 'D'
                                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                        }`}
                                      >
                                        {res}
                                      </span>
                                    ))}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-slate-500 dark:text-slate-400 font-medium shrink-0">
                                Captain
                              </span>
                              <span
                                className={`font-bold truncate ${
                                  clubCaptain
                                    ? 'text-amber-600 dark:text-amber-300'
                                    : 'text-slate-400 dark:text-slate-500'
                                }`}
                              >
                                {clubCaptain ? clubCaptain.shortName : 'Not Assigned'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Card Footer: Enter Club Section */}
                      <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                        {!club.ownerUid &&
                        canBeClubManager &&
                        (!userProfile?.assignedClubId || userProfile.assignedClubId === club.id) ? (
                          <>
                            <button
                              type="button"
                              onClick={(e) => handleBuyClubDirect(club.id, e)}
                              className={`flex-1 h-11 px-3 rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap ${
                                brand?.ctaClass || 'bg-slate-900 hover:bg-slate-800 text-white'
                              }`}
                            >
                              <Building2 className="w-4 h-4 shrink-0" />
                              <span>Buy Club</span>
                            </button>
                            <span className="h-11 px-3 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-slate-200 text-xs font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-1 shrink-0">
                              <span>Enter</span>
                              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
                            </span>
                          </>
                        ) : (
                          <div
                            className={`w-full h-11 px-4 rounded-xl text-xs font-extrabold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors ${
                              isActiveUserClub
                                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                                : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200/80 dark:bg-white/[0.06] dark:text-slate-200 dark:group-hover:bg-white/10'
                            }`}
                          >
                            <span>Enter Club</span>
                            <ArrowRight className="w-3.5 h-3.5 shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                          </div>
                        )}
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            </SurfaceCard>
          </motion.div>
        ) : (
          /* ================================================================
             DEDICATED CLUB SECTION: Entered when clicking any Club Card
             Contains Club Sign-In, Manager/Captain Controls, Active 5 Lineup,
             Bench Reserves (2), and Transfer Inbox
             ================================================================ */
          <motion.section
            key={`club-section-${displayedClub.id}`}
            aria-label={`${displayedClub.name} club section`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 28 }}
            className="space-y-7"
          >
            {/* Club Section Top Navigation Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setEnteredClubId(null)}
                  className="h-11 px-4 rounded-2xl nm-chip-btn text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-100 inline-flex items-center gap-2 cursor-pointer active:scale-95 transition-transform shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                  All 16 Clubs
                </button>
                <div className="hidden sm:flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 truncate">
                  <span>Clubs</span>
                  <span aria-hidden="true">/</span>
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {displayedClub.name}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={async () => {
                    const url = buildDeepLinkUrl({ tab: 'my-club', clubId: displayedClub.id });
                    const ok = await copyShareUrl(url);
                    pushToast(
                      ok ? 'success' : 'error',
                      ok ? `Shareable link copied for ${displayedClub.name}.` : 'Could not copy link.'
                    );
                  }}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </Button>
                <Button
                  size="xs"
                  variant="premium"
                  onClick={() => {
                    downloadClubSquadSheetPng({
                      club: displayedClub,
                      players: squadPlayers,
                      seasonName: state.seasonName,
                    });
                    pushToast('success', `${displayedClub.shortCode} HD Squad Sheet PNG downloaded.`);
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Squad PNG
                </Button>
                <select
                  value={displayedClub.id}
                  onChange={(e) => enterClubSection(e.target.value)}
                  aria-label="Switch club section"
                  className="h-10 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer max-w-[200px]"
                >
                  {state.clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.shortCode})
                    </option>
                  ))}
                </select>
              </div>
            </div>

      {/* Selected Club Command Center & Financial KPIs */}
      {(() => {
        const selectedBrand = getClubBrandAsset(displayedClub.id);
        return (
          <SurfaceCard className="overflow-hidden">
            {/* Matching Club-Branded Hero Banner */}
            <div
              className={`group relative bg-gradient-to-br ${
                selectedBrand?.bannerGradient || 'from-slate-800 via-indigo-900 to-slate-950'
              } px-5 sm:px-6 py-6 overflow-hidden`}
            >
              <ClubBannerBackdrop brand={selectedBrand} />

              <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div className="flex items-center gap-4 min-w-0">
                  <ClubCrest
                    clubId={displayedClub.id}
                    shortCode={displayedClub.shortCode}
                    accentColor={displayedClub.accentColor}
                    size="lg"
                    className="w-16 h-16 shadow-[0_12px_28px_rgba(0,0,0,0.45)] ring-2 ring-white/85"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white/85">
                      <span>{selectedBrand?.leagueShort || displayedClub.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {displayedClub.ownerUid
                          ? `Manager: ${displayedClub.managerName}`
                          : 'Open Franchise'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          isOwnedByCurrentUser
                            ? 'text-emerald-300'
                            : displayedClub.ownerUid
                            ? 'text-sky-200'
                            : 'text-amber-300'
                        }
                      >
                        {isOwnedByCurrentUser
                          ? 'Owned By You'
                          : displayedClub.ownerUid
                          ? 'Managed Club'
                          : 'Available'}
                      </span>
                    </div>
                    <h2 className="text-2xl sm:text-4xl font-black uppercase italic tracking-tighter text-white leading-tight mt-1 drop-shadow-sm truncate">
                      {displayedClub.name}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/80 mt-1">
                      <span>
                        {selectedBrand?.stadium || displayedClub.city} · {selectedBrand?.nickname || displayedClub.shortCode}
                      </span>
                      {currentCaptain && (
                        <span className="inline-flex items-center gap-1 font-bold text-amber-300">
                          <Crown className="w-3.5 h-3.5" />
                          Captain: {currentCaptain.name} ({currentCaptain.ovr} OVR)
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5 sm:gap-3 shrink-0">
                  <div className="rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 px-3.5 sm:px-4 py-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                      Club Budget
                    </div>
                    <div className="font-mono text-base sm:text-xl font-black text-emerald-300 tabular-nums mt-0.5">
                      {formatMoney(displayedClub.budget)}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 px-3.5 sm:px-4 py-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                      Squad Cap
                    </div>
                    <div className="font-mono text-base sm:text-xl font-black text-white tabular-nums mt-0.5">
                      {squadCount}/{MAX_SQUAD_SIZE}
                    </div>
                  </div>
                  <div className="rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 px-3.5 sm:px-4 py-3 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-white/75">
                      Squad Value
                    </div>
                    <div className="font-mono text-base sm:text-xl font-black text-sky-300 tabular-nums mt-0.5">
                      {formatMoney(totalSquadValue)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Master Admin Club Manager Assignment Bar */}
              {canManageSystem && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-[10px] font-black uppercase tracking-widest text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      Master Admin · Appoint Club Manager
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Current Manager:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {displayedClub.ownerUid ? displayedClub.managerName : 'Unassigned'}
                      </strong>{' '}
                      · Master Admin assigns managers and does not hold a Club Manager seat.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      value={selectedManagerUid}
                      onChange={(e) => setSelectedManagerUid(e.target.value)}
                      aria-label="Select registered Gmail user to appoint as Club Manager"
                      className="h-9 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer min-w-[200px] max-w-[250px]"
                    >
                      <option value="">Select Registered User...</option>
                      {assignableUsers.map((u) => (
                        <option key={u.uid} value={u.uid}>
                          {u.displayName} {u.email ? `(${u.email})` : ''}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="xs"
                      variant="primary"
                      disabled={!selectedManagerUid || assigningManager}
                      onClick={async () => {
                        const targetUser = assignableUsers.find((u) => u.uid === selectedManagerUid);
                        if (!targetUser) return;
                        setAssigningManager(true);
                        try {
                          await adminAssignClubManager(displayedClub.id, {
                            uid: targetUser.uid,
                            displayName: targetUser.inGameName || targetUser.displayName,
                            email: targetUser.email,
                            role: targetUser.role,
                          });
                          setSelectedManagerUid('');
                        } finally {
                          setAssigningManager(false);
                        }
                      }}
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      {assigningManager ? 'Assigning...' : 'Assign Manager'}
                    </Button>
                  </div>
                </div>
              )}

              {/* Club Ownership + Action Strip + Captain Selection */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-5 flex flex-wrap items-center gap-2.5">
                  {canBeClubManager &&
                    !displayedClub.ownerUid &&
                    (!userProfile?.assignedClubId || userProfile.assignedClubId === displayedClub.id) && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handleBuyClubDirect(displayedClub.id)}
                      >
                        <Building2 className="w-3.5 h-3.5" />
                        Buy Club ({formatMoney(displayedClub.budget)} Budget)
                      </Button>
                    )}
                  <Button size="sm" variant="premium" onClick={() => onNavigate('market')}>
                    <ShoppingBag className="w-3.5 h-3.5" />
                    Transfer Market
                  </Button>
                  {canDeployLineups && (
                    <Button size="sm" variant="outline" onClick={() => onNavigate('my-matches')}>
                      <Swords className="w-3.5 h-3.5" />
                      5v5 Tie
                    </Button>
                  )}
                </div>

                <div className="lg:col-span-7 nm-inset rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCog className="w-4 h-4 text-amber-500 shrink-0" />
                    <div className="text-[11px] leading-tight">
                      <div className="font-black uppercase tracking-wider text-slate-800 dark:text-white">
                        Captain Selection (1 of {MAX_SQUAD_SIZE} Players)
                      </div>
                      <div className="text-slate-500 dark:text-slate-400">
                        {squadPlayers.length === 0
                          ? `Sign players below or buy with ${formatMoney(displayedClub.budget)} to appoint a Captain`
                          : displayedClub.captainMode === 'MANAGER'
                          ? 'Club Manager leads on-pitch as Playing Captain [C]'
                          : 'Club Manager appointed a Squad Player as Captain [C]'}
                      </div>
                    </div>
                  </div>

                  {canManageDisplayedClub && squadPlayers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <select
                        value={captainModeInput}
                        onChange={(e) => setCaptainModeInput(e.target.value as 'MANAGER' | 'SQUAD_PLAYER')}
                        aria-label="Captain delegation mode"
                        className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer"
                      >
                        <option value="SQUAD_PLAYER">Squad Player [C]</option>
                        <option value="MANAGER">Manager Plays [C]</option>
                      </select>
                      <select
                        value={
                          captainPlayerInput && squadPlayers.some((p) => p.id === captainPlayerInput)
                            ? captainPlayerInput
                            : squadPlayers[0]?.id || ''
                        }
                        onChange={(e) => setCaptainPlayerInput(e.target.value)}
                        aria-label={`Select 1 of ${MAX_SQUAD_SIZE} squad players as Captain`}
                        className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-bold cursor-pointer max-w-[155px]"
                      >
                        {squadPlayers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.shortName} ({p.ovr} OVR)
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
                        Appoint
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              {/* Club Sign-In Panel (Inside This Club Section) */}
              <div className="pt-4 border-t border-slate-200/80 dark:border-white/10">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-3">
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                      Club Sign-In · {squadCount}/{MAX_SQUAD_SIZE} Squad Slots
                    </div>
                    <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
                      Sign Into {displayedClub.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Each club holds up to {MAX_SQUAD_SIZE} players total — 5v5 (5 Active + 2 Bench), 6v6 (6 Active + 1 Bench), or 7v7 (7 Active + 0 Bench).
                    </p>
                  </div>

                  {!authUser && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAuthModalOpen(true)}
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Sign In Google / Email
                    </Button>
                  )}
                </div>

                {userSignedInThisClub ? (
                  <div className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <UserCheck className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-sm font-black text-slate-900 dark:text-white">
                          Signed In: {userSignedInThisClub.name} ({userSignedInThisClub.ovr} OVR)
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Active in {displayedClub.name}’s {MAX_SQUAD_SIZE}-player squad.
                        </div>
                      </div>
                    </div>
                    <StatusBadge tone="emerald">Club Member</StatusBadge>
                  </div>
                ) : squadCount >= MAX_SQUAD_SIZE ? (
                  <div className="nm-inset rounded-2xl p-4 text-xs font-semibold text-amber-600 dark:text-amber-300">
                    {displayedClub.name}’s {MAX_SQUAD_SIZE}-player roster is currently full ({MAX_SQUAD_SIZE}/{MAX_SQUAD_SIZE}). Release or transfer a player to open a sign-in slot.
                  </div>
                ) : (
                  <form
                    onSubmit={handleClubSignInSubmit}
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="lg:col-span-5 space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Player In-Game Name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={50}
                        value={signInName}
                        onChange={(e) => setSignInName(e.target.value)}
                        placeholder="e.g., BD_Striker"
                        className="w-full h-11 px-3.5 rounded-xl nm-input text-xs font-bold"
                      />
                    </div>
                    <div className="lg:col-span-2 space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Team OVR
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={130}
                        value={signInOvr}
                        onChange={(e) => setSignInOvr(Number(e.target.value))}
                        className="w-full h-11 px-3 rounded-xl nm-input text-xs font-mono font-bold"
                      />
                    </div>
                    <div className="lg:col-span-3 space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Squad Role
                      </label>
                      <select
                        value={signInSlot}
                        onChange={(e) => setSignInSlot(e.target.value as 'AUTO' | 'ACTIVE' | 'BENCH')}
                        className="w-full h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
                      >
                        <option value="AUTO">Auto Slot</option>
                        <option value="ACTIVE">Active {MAX_ACTIVE_SIZE}</option>
                        <option value="BENCH">Bench {MAX_BENCH_SIZE}</option>
                      </select>
                    </div>
                    <div className="lg:col-span-2">
                      <Button type="submit" fullWidth size="md" variant="primary" className="h-11">
                        <UserPlus className="w-4 h-4" />
                        Sign In
                      </Button>
                    </div>
                  </form>
                )}
              </div>

              {/* Club Trophy Cabinet */}
              {(displayedClub.trophies || []).length > 0 && (
                <div className="pt-4 border-t border-slate-200/80 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                      <Trophy className="w-3.5 h-3.5" />
                      Club Trophy Cabinet ({(displayedClub.trophies || []).length})
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {(displayedClub.trophies || []).map((trophy) => (
                      <div
                        key={trophy.id}
                        className="nm-inset rounded-2xl p-3 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              trophy.rank === 1
                                ? 'bg-amber-500/20 text-amber-500'
                                : trophy.rank === 2
                                ? 'bg-slate-400/20 text-slate-500 dark:text-slate-300'
                                : 'bg-orange-500/20 text-orange-500'
                            }`}
                          >
                            <Trophy className="w-4 h-4" />
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {trophy.title}
                            </div>
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                              {trophy.rank === 1 ? 'CHAMPION' : trophy.rank === 2 ? 'RUNNER-UP' : '3RD PLACE'} · {trophy.seasonLabel}
                            </div>
                          </div>
                        </div>
                        <span className="font-mono text-[10px] font-black text-amber-600 dark:text-amber-300 shrink-0 tabular-nums">
                          #{trophy.rank}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </SurfaceCard>
        );
      })()}

      {/* Dynamic Matchday Tactical Pitch (5v5 / 6v6 / 7v7 from 7-player squad) */}
      <section aria-label={`Active ${formatSplit.active} tactical pitch`} className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
              {formatSplit.label} Matchday Format · {formatSplit.active} Active + {formatSplit.bench} Bench
            </span>
            <h2 className="text-2xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
              Active {formatSplit.active} Lineup
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Strict {MAX_SQUAD_SIZE}-player club roster: 5v5 uses 2 bench, 6v6 uses 1 bench, and 7v7 starts all 7 players (0 bench).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="nm-inset rounded-xl p-1 inline-flex items-center gap-1" role="group" aria-label="Tournament matchday format">
              {([5, 6, 7] as const).map((fmt) => {
                const split = getFormatLineupSplit(fmt);
                const selected = matchdayFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => handleSelectMatchdayFormat(fmt)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      selected
                        ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {split.label} ({split.active}+{split.bench})
                  </button>
                );
              })}
            </div>
            <StatusBadge tone="amber">
              {squadPlayers.reduce(
                (sum, p) => sum + (playerTournamentStatsMap[p.id]?.points ?? 0),
                0
              )}{' '}
              Squad Cup Pts
            </StatusBadge>
            <StatusBadge tone="emerald">
              {activePlayers.length}/{formatSplit.active} Active Starters
            </StatusBadge>
          </div>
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

          <div className="relative z-10 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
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
                    canManageDisplayedClub ? (
                    <div className="w-full space-y-2">
                      <div className={`grid ${formatSplit.bench > 0 ? 'grid-cols-2' : 'grid-cols-1'} gap-1.5`}>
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
                        {formatSplit.bench > 0 && (
                          <Button
                            size="xs"
                            variant="secondary"
                            onClick={() =>
                              benchPlayers.length >= formatSplit.bench && benchPlayers[0]
                                ? swapBenchWithActive(displayedClub.id, player.id, benchPlayers[0].id)
                                : moveActiveToBench(displayedClub.id, player.id)
                            }
                            className="w-full px-2"
                          >
                            <ArrowLeftRight className="w-3 h-3 shrink-0" />
                            Bench
                          </Button>
                        )}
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
                        {player.loanFromClubId ? (
                          <Button
                            size="xs"
                            variant="secondary"
                            onClick={() => returnLoanedPlayer(player.id)}
                            className="w-full px-2"
                          >
                            <RotateCcw className="w-3 h-3 shrink-0" />
                            Return Loan
                          </Button>
                        ) : (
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
                        )}
                      </div>
                    </div>
                    ) : undefined
                  }
                />
              );
            })}

            {/* Empty Active Slot Placeholders */}
            {Array.from({ length: Math.max(0, formatSplit.active - activePlayers.length) }).map(
              (_, i) => (
                <div
                  key={`empty-active-${i}`}
                  className="rounded-[2rem] border-2 border-dashed border-white/25 bg-white/[0.05] backdrop-blur-md p-5 flex flex-col items-center justify-center text-center gap-3 min-h-[210px]"
                >
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-300">
                    Open Starter Slot #{activePlayers.length + i + 1}
                  </span>
                  <Button size="sm" variant="primary" onClick={() => onNavigate('market')}>
                    <UserPlus className="w-3.5 h-3.5" />
                    Buy Player
                  </Button>
                </div>
              )
            )}
          </div>
        </div>
      </section>

      {/* Bench Reserves (Dynamic: 2 in 5v5, 1 in 6v6, 0 in 7v7) + Transfer Offers Inbox */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Reserve Bench Slots */}
        <SurfaceCard className="lg:col-span-12 p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                Reserve Substitutions · {formatSplit.label} Mode
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Bench Slots ({benchPlayers.length}/{formatSplit.bench})
              </h2>
            </div>
            <StatusBadge tone="indigo">
              Total Squad {squadCount}/{MAX_SQUAD_SIZE}
            </StatusBadge>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Strict {MAX_SQUAD_SIZE}-player club cap: <strong>5v5</strong> has 2 bench players, <strong>6v6</strong> has 1 bench player, and <strong>7v7</strong> has 0 bench players (all {MAX_SQUAD_SIZE} start active).
          </p>

          {formatSplit.bench === 0 ? (
            <div className="nm-inset rounded-2xl p-5 text-center space-y-1.5">
              <div className="text-sm font-black uppercase italic text-emerald-600 dark:text-emerald-400">
                No Bench in 7v7 Format (7 Active · 0 Bench)
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All {MAX_SQUAD_SIZE} club squad members start on the pitch in 7v7 tournaments. Switch to 5v5 or 6v6 above to assign bench reserves.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {benchPlayers.map((benchPlayer) => {
                const isCaptain = displayedClub.captainId === benchPlayer.id;
                return (
                  <PlayerCard
                    key={benchPlayer.id}
                    player={benchPlayer}
                    club={displayedClub}
                    isCaptain={isCaptain}
                    isBench
                    compact
                    actions={
                      canManageDisplayedClub ? (
                      <div className="w-full space-y-2">
                        {activePlayers.length >= formatSplit.active && (
                          <select
                            value={swapTargets[benchPlayer.id] || activePlayers[0]?.id || ''}
                            onChange={(e) =>
                              setSwapTargets((prev) => ({
                                ...prev,
                                [benchPlayer.id]: e.target.value,
                              }))
                            }
                            aria-label={`Select Active ${formatSplit.active} player to swap with ${benchPlayer.shortName}`}
                            className="w-full h-9 px-2.5 rounded-xl nm-input text-[10px] font-bold cursor-pointer"
                          >
                            {activePlayers.map((ap) => (
                              <option key={ap.id} value={ap.id}>
                                Swap {ap.shortName} ({ap.ovr})
                              </option>
                            ))}
                          </select>
                        )}

                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            size="xs"
                            variant={isCaptain ? 'premium' : 'secondary'}
                            disabled={isCaptain}
                            onClick={() => setCaptain(displayedClub.id, benchPlayer.id)}
                            className="w-full px-2"
                          >
                            <Crown className="w-3 h-3 shrink-0" />
                            {isCaptain ? 'Captain' : 'Make [C]'}
                          </Button>
                          <Button
                            size="xs"
                            variant="primary"
                            onClick={() => handleBenchSwap(benchPlayer.id)}
                            className="w-full px-2"
                          >
                            <ArrowLeftRight className="w-3 h-3 shrink-0" />
                            Active
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <Button
                            size="xs"
                            variant={benchPlayer.listedForSale ? 'premium' : 'outline'}
                            disabled={!state.transferWindowOpen}
                            onClick={() => openListModal(benchPlayer)}
                            className="w-full px-2"
                          >
                            <Tag className="w-3 h-3 shrink-0" />
                            {benchPlayer.listedForSale ? 'Unlist' : 'List'}
                          </Button>
                          {benchPlayer.loanFromClubId ? (
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => returnLoanedPlayer(benchPlayer.id)}
                              className="w-full px-2"
                            >
                              <RotateCcw className="w-3 h-3 shrink-0" />
                              Return Loan
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              variant="danger"
                              disabled={!state.transferWindowOpen}
                              onClick={() => setReleaseCandidate(benchPlayer)}
                              className="w-full px-2"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              Release
                            </Button>
                          )}
                        </div>
                      </div>
                      ) : undefined
                    }
                  />
                );
              })}

              {Array.from({ length: Math.max(0, formatSplit.bench - benchPlayers.length) }).map((_, i) => (
                <div
                  key={`empty-bench-${i}`}
                  className="nm-inset rounded-[1.75rem] p-6 text-center flex flex-col items-center justify-center gap-3 min-h-[210px]"
                >
                  <div className="text-sm font-black uppercase italic text-slate-700 dark:text-slate-200">
                    Bench Slot #{benchPlayers.length + i + 1} Open
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Buy players from the Market using your {formatMoney(displayedClub.budget)} club treasury.
                  </p>
                  <Button size="xs" variant="primary" onClick={() => onNavigate('market')}>
                    <UserPlus className="w-3.5 h-3.5" />
                    Open Market
                  </Button>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>

        {/* Incoming / Outgoing Transfer Offers Inbox */}
        <SurfaceCard className="lg:col-span-12 p-5 sm:p-6 space-y-4">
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
                  const swapPlayer = offer.swapPlayerId
                    ? state.players.find((p) => p.id === offer.swapPlayerId)
                    : null;
                  const dealType = offer.offerType || 'CASH';
                  if (!player || !fromClub) return null;

                  return (
                    <div
                      key={offer.id}
                      className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest
                          clubId={fromClub.id}
                          shortCode={fromClub.shortCode}
                          accentColor={fromClub.accentColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StatusBadge
                              tone={
                                dealType === 'SWAP'
                                  ? 'violet'
                                  : dealType === 'LOAN'
                                  ? 'amber'
                                  : 'emerald'
                              }
                            >
                              {dealType}
                            </StatusBadge>
                            <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {fromClub.name} wants{' '}
                              <span className="text-indigo-600 dark:text-[#ff7a45]">
                                {player.name}
                              </span>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
                            <span className="text-emerald-600 dark:text-emerald-400 font-black tabular-nums">
                              {dealType === 'SWAP' && swapPlayer
                                ? `${swapPlayer.shortName} (${swapPlayer.ovr}) + ${formatMoney(offer.offerAmount)}`
                                : dealType === 'LOAN'
                                ? `${formatMoney(offer.offerAmount)} (${offer.loanDurationMatchdays || 5} MDs)`
                                : `Offer: ${formatMoney(offer.offerAmount)}`}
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
                const swapPlayer = offer.swapPlayerId
                  ? state.players.find((p) => p.id === offer.swapPlayerId)
                  : null;
                const dealType = offer.offerType || 'CASH';
                if (!player || !toClub) return null;

                return (
                  <div
                    key={offer.id}
                    className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <ClubCrest
                        clubId={toClub.id}
                        shortCode={toClub.shortCode}
                        accentColor={toClub.accentColor}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <StatusBadge
                            tone={
                              dealType === 'SWAP'
                                ? 'violet'
                                : dealType === 'LOAN'
                                ? 'amber'
                                : 'indigo'
                            }
                          >
                            {dealType}
                          </StatusBadge>
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {player.name} ({toClub.shortCode})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
                          <span className="text-amber-600 dark:text-amber-300 font-black tabular-nums">
                            {dealType === 'SWAP' && swapPlayer
                              ? `${swapPlayer.shortName} + ${formatMoney(offer.offerAmount)}`
                              : dealType === 'LOAN'
                              ? `${formatMoney(offer.offerAmount)} (${offer.loanDurationMatchdays || 5} MDs)`
                              : formatMoney(offer.offerAmount)}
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

        {/* Club Financial Ledger */}
        {(() => {
          const clubLedger = (state.ledger || []).filter((tx) => tx.clubId === displayedClub.id);
          return (
            <SurfaceCard className="lg:col-span-12 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                    <Receipt className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
                      Club Treasury Audit
                    </span>
                    <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50 leading-none">
                      Financial Ledger
                    </h2>
                  </div>
                </div>
                <StatusBadge tone="slate">{clubLedger.length} Entries</StatusBadge>
              </div>

              {clubLedger.length === 0 ? (
                <div className="nm-inset rounded-2xl py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  No treasury transactions recorded for {displayedClub.name} yet. Signings, auctions, match prizes, and releases appear here automatically.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {clubLedger.slice(0, 30).map((tx) => {
                    const isCredit = tx.amount >= 0;
                    return (
                      <div
                        key={tx.id}
                        className="nm-inset rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <StatusBadge tone={isCredit ? 'emerald' : 'rose'}>
                              {tx.type.replace(/_/g, ' ')}
                            </StatusBadge>
                            <span className="font-bold text-slate-900 dark:text-white truncate">
                              {tx.description}
                            </span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                            Balance After: {formatMoney(tx.balanceAfter)} ·{' '}
                            {new Date(tx.createdAtMs).toLocaleDateString()}
                          </div>
                        </div>
                        <span
                          className={`font-mono text-sm font-black tabular-nums shrink-0 ${
                            isCredit
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isCredit ? '+' : ''}
                          {formatMoney(tx.amount)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>
          );
        })()}
      </section>
          </motion.section>
        )}
      </AnimatePresence>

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
              their current market value to your club treasury.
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
        subtitle="Publish on the Transfer Market with your asking valuation in BDT"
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
                Asking Price (৳ BDT)
              </label>
              <input
                id="asking-price-input"
                type="number"
                step="50"
                min="50"
                max="50000"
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
    </div>
  );
}
