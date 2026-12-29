import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { DocumentSnapshot } from 'firebase/firestore';
import {
  AnnouncementItemRecord,
  AnnouncementTone,
  ClubTieBoardRecord,
  ClubTieRecord,
  CompetitionCategory,
  getCompetitionLabel,
  NotificationItemRecord,
  PlayerTournamentStanding,
  RegistrationStatus,
  ResultUploadAuthority,
  RewardSplit,
  TeamFormatSize,
  TournamentEntryType,
  TournamentFormat,
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRegistrationRecord,
  TournamentStage,
} from '../types/tournament';
import { Club } from '../types/league';
import {
  assignRefereeToClubTie,
  confirmOrDisputeClubTieBoard,
  createClubTieRecord,
  createClubTiesBatchRecord,
  deployCaptainTieLineup,
  fetchClubTieBoards,
  fetchMoreClubTies,
  loadLocalTieStore,
  reportClubTieBoardScore,
  resolveClubTieBoardAsReferee,
  subscribeCloudClubTies,
} from '../services/clubTieService';
import {
  adminApproveAllPendingRegistrations,
  adminEnrollClubsInTournament,
  adminRemoveClubRegistration,
  adminResolveTournamentMatch,
  assignKnockoutSlot,
  autoAssignTournamentGroups,
  autoProgressTournamentStage,
  batchMarkNotificationsAsRead,
  computePlayerTournamentStandings,
  confirmOrDisputeTournamentMatch,
  createManualClubFixture,
  createTournamentRecord,
  deleteTournamentMatch,
  deleteTournamentRecord,
  deployGroupFixturesWithPlayerLegs,
  emergencyResetTournament,
  fetchDisputedTournamentMatches,
  fetchMoreNotifications,
  fetchMoreTournaments,
  fetchPendingRegistrationsForTournaments,
  fetchTournamentDetails,
  fetchUserTournamentMatches,
  generateGroupStageFixtures,
  generateKnockoutBracketMatches,
  getClubTieWinnerSide,
  launchFreshDemoTournament,
  loadSandboxStore,
  markNotificationAsRead,
  publishGlobalAnnouncement,
  readCachedCloudTournaments,
  registerPlayerInTournament,
  reportTournamentMatchScore,
  restoreDemoTournamentToFreshSeed,
  sendUserNotification,
  setAnnouncementActiveState,
  setRegistrationGroupManual,
  simulateSandboxCurrentStageMatches,
  subscribeCloudTournaments,
  subscribeGlobalAnnouncements,
  subscribeUserNotifications,
  TournamentSettingsPatch,
  updateMatchPlayerPairings,
  updatePlayerLegResult,
  updateRegistrationDecision,
  updateTournamentSettings,
  upsertKnockoutSlotClub,
  type KnockoutSlotClubChoice,
  type PlayerLegPairingUpdate,
} from '../services/tournamentService';
import { getDemoRosterForClub } from '../data/demoTournamentSeed';
import { db as primaryDb } from '../lib/firebase';
import { dispatchBrowserNotification } from '../utils/browserPush';
import { useLeague } from './LeagueContext';

interface TournamentContextValue {
  tournaments: TournamentRecord[];
  sandboxTournaments: TournamentRecord[];
  allTournaments: TournamentRecord[];
  hasMoreTournaments: boolean;
  loadingMoreTournaments: boolean;
  loadMoreTournaments: () => Promise<void>;
  selectedTournamentId: string | null;
  selectedTournament: TournamentRecord | null;
  selectedRegistrations: TournamentRegistrationRecord[];
  selectedMatches: TournamentMatchRecord[];
  detailLoading: boolean;
  myMatches: TournamentMatchRecord[];
  pendingApprovalsQueue: Array<{ tournament: TournamentRecord; registration: TournamentRegistrationRecord }>;
  disputedMatchesQueue: TournamentMatchRecord[];
  notifications: NotificationItemRecord[];
  unreadNotifCount: number;
  hasMoreNotifications: boolean;
  loadingMoreNotifications: boolean;
  loadMoreNotifications: () => Promise<void>;
  announcements: AnnouncementItemRecord[];
  activeBannerAnnouncement: AnnouncementItemRecord | null;
  createModalOpen: boolean;
  setCreateModalOpen: (open: boolean) => void;
  openTournamentHub: (tournamentId: string, initialMatchCode?: string) => Promise<void>;
  closeTournamentHub: () => void;
  preselectedMatchCode: string | null;
  clearPreselectedMatchCode: () => void;
  createTournament: (input: {
    title: string;
    seasonLabel?: string;
    description?: string;
    organizerName: string;
    format: TournamentFormat;
    competitionType?: CompetitionCategory;
    teamSize?: TeamFormatSize;
    legsPerPairing?: 1 | 2;
    maxSlots: 8 | 16 | 32;
    entryType: TournamentEntryType;
    prizePool?: string;
    rewardSplit: RewardSplit;
    resultUploadAuthority?: ResultUploadAuthority;
    rules?: string[];
    messengerLink?: string;
    whatsappLink?: string;
    discordLink?: string;
    telegramLink?: string;
    otherSocialLink?: string;
    supportNotice?: string;
    isSandbox?: boolean;
  }) => Promise<TournamentRecord | null>;
  joinTournament: (
    tournament: TournamentRecord,
    inviteKeyInput?: string,
    targetClubId?: string
  ) => Promise<boolean>;
  decideRegistration: (
    tournament: TournamentRecord,
    reg: TournamentRegistrationRecord,
    decision: RegistrationStatus
  ) => Promise<void>;
  startGroupStage: (tournament: TournamentRecord) => Promise<void>;
  autoSetupGroups: (tournament: TournamentRecord) => Promise<void>;
  deployGroupMatches: (tournament: TournamentRecord) => Promise<void>;
  assignClubGroupManual: (
    tournament: TournamentRecord,
    regId: string,
    groupName: string | null
  ) => Promise<void>;
  deployManualClubMatch: (
    tournament: TournamentRecord,
    input: {
      stage: TournamentStage;
      groupName?: string | null;
      homeReg: TournamentRegistrationRecord;
      awayReg: TournamentRegistrationRecord;
    }
  ) => Promise<void>;
  autoProgressStage: (tournament: TournamentRecord) => Promise<void>;
  startKnockoutStage: (tournament: TournamentRecord) => Promise<void>;
  assignPlayerToBracketSlot: (
    tournament: TournamentRecord,
    match: TournamentMatchRecord,
    side: 'home' | 'away',
    reg: TournamentRegistrationRecord
  ) => Promise<void>;
  assignKnockoutBracketSlot: (
    tournament: TournamentRecord,
    stage: 'QTR' | 'SEMI' | 'FINAL' | '3RD_PLACE',
    matchIndex: number,
    side: 'home' | 'away',
    clubChoice: KnockoutSlotClubChoice | null
  ) => Promise<boolean>;
  saveMatchPlayerPairings: (
    match: TournamentMatchRecord,
    legUpdates: PlayerLegPairingUpdate[]
  ) => Promise<boolean>;
  reportPlayerLeg: (
    match: TournamentMatchRecord,
    legId: string,
    homeScore: number,
    awayScore: number,
    proofSummary: string | null
  ) => Promise<boolean>;
  confirmOrDisputePlayerLeg: (
    match: TournamentMatchRecord,
    legId: string,
    action: 'confirm' | 'dispute',
    reason?: string
  ) => Promise<boolean>;
  resolvePlayerLegAsAdmin: (
    match: TournamentMatchRecord,
    legId: string,
    homeScore: number,
    awayScore: number,
    penaltyWinnerUid?: string | null
  ) => Promise<boolean>;
  updateTournamentConfig: (
    tournament: TournamentRecord,
    patch: TournamentSettingsPatch
  ) => Promise<boolean>;
  adminEnrollClubs: (tournament: TournamentRecord, clubIds: string[]) => Promise<number>;
  adminApproveAllPending: (tournament: TournamentRecord) => Promise<number>;
  adminRemoveClub: (tournament: TournamentRecord, regId: string) => Promise<boolean>;
  deleteMatchFromTournament: (tournament: TournamentRecord, matchId: string) => Promise<boolean>;
  createDemoTournament: () => Promise<TournamentRecord | null>;
  restoreDemoTournament: (tournament: TournamentRecord) => Promise<boolean>;
  simulateDemoStage: (tournament: TournamentRecord) => Promise<boolean>;
  resetTournamentEmergency: (tournament: TournamentRecord) => Promise<boolean>;
  distributeTournamentPrizes: (tournament: TournamentRecord, matchesOverride?: TournamentMatchRecord[]) => Promise<boolean>;
  syncSelectedTournamentStats: () => number;
  playerTournamentStatsMap: Record<string, PlayerTournamentStanding>;
  submitMatchReport: (
    match: TournamentMatchRecord,
    homeScore: number,
    awayScore: number,
    penaltyWinnerUid: string | null,
    proofSummary: string | null
  ) => Promise<boolean>;
  confirmOrDisputeMatch: (
    match: TournamentMatchRecord,
    action: 'confirm' | 'dispute',
    reason?: string
  ) => Promise<boolean>;
  resolveDisputeAsHost: (
    match: TournamentMatchRecord,
    homeScore: number,
    awayScore: number,
    penaltyWinnerUid: string | null
  ) => Promise<boolean>;
  removeTournament: (tournament: TournamentRecord) => Promise<void>;
  markNotificationRead: (notifId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  postAnnouncement: (title: string, body: string, tone: AnnouncementTone) => Promise<void>;
  toggleAnnouncement: (annId: string, active: boolean) => Promise<void>;
  refreshAllDetails: () => Promise<void>;
  loadMyMatchesFeed: () => Promise<void>;
  loadClubTieBoards: (tieIds: string[]) => Promise<void>;
  allClubTies: ClubTieRecord[];
  hasMoreClubTies: boolean;
  loadingMoreClubTies: boolean;
  loadMoreClubTies: () => Promise<void>;
  tieBoardsById: Record<string, ClubTieBoardRecord[]>;
  createClubTie: (params: {
    title: string;
    matchday: number;
    teamSize?: TeamFormatSize;
    competitionType?: CompetitionCategory;
    refereeUid?: string | null;
    refereeName?: string | null;
    homeClub: Club;
    awayClub: Club;
    isSandbox?: boolean;
  }) => Promise<ClubTieRecord | null>;
  generateLeagueMatchdayTies: (params: {
    matchday: number;
    teamSize: TeamFormatSize;
    competitionType: CompetitionCategory;
    refereeUid?: string | null;
    refereeName?: string | null;
  }) => Promise<number>;
  assignTieReferee: (
    tie: ClubTieRecord,
    refereeUid: string | null,
    refereeName: string | null
  ) => Promise<void>;
  deployClubTieLineup: (
    tie: ClubTieRecord,
    side: 'home' | 'away',
    input: {
      activePlayerIds: string[];
      benchPlayerId: string | null;
      benchPlayerIds?: string[];
      pairingOrderAwayIds: string[];
    }
  ) => Promise<void>;
  reportTieBoard: (
    tie: ClubTieRecord,
    board: ClubTieBoardRecord,
    homeScore: number,
    awayScore: number,
    proofSummary: string | null
  ) => Promise<void>;
  confirmOrDisputeTieBoard: (
    tie: ClubTieRecord,
    board: ClubTieBoardRecord,
    action: 'confirm' | 'dispute',
    reason?: string
  ) => Promise<void>;
  resolveTieBoardAsReferee: (
    tie: ClubTieRecord,
    board: ClubTieBoardRecord,
    homeScore: number,
    awayScore: number
  ) => Promise<void>;
}

const TournamentContext = createContext<TournamentContextValue | null>(null);

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  items.forEach((item) => map.set(item.id, item));
  return Array.from(map.values());
}

export function TournamentProvider({ children }: { children: React.ReactNode }) {
  const {
    state: leagueState,
    userClub,
    authUser,
    userProfile,
    canManageSystem,
    canManageTournaments,
    canManageClubOps,
    canActAsReferee,
    canDeployLineups,
    pushToast,
    setAuthModalOpen,
    syncStatsFromTournamentMatches,
    awardTournamentPrizesAndTrophies,
  } = useLeague();

  const isPrivilegedAdmin = canManageSystem || canManageTournaments;

  const [cloudTournaments, setCloudTournaments] = useState<TournamentRecord[]>(readCachedCloudTournaments);
  const [extraCloudTournaments, setExtraCloudTournaments] = useState<TournamentRecord[]>([]);
  const [tournamentsCursor, setTournamentsCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreTournaments, setHasMoreTournaments] = useState(false);
  const [loadingMoreTournaments, setLoadingMoreTournaments] = useState(false);

  const [sandboxStoreTick, setSandboxStoreTick] = useState(0);
  const [localTieTick, setLocalTieTick] = useState(0);

  const [cloudClubTies, setCloudClubTies] = useState<ClubTieRecord[]>([]);
  const [extraCloudTies, setExtraCloudTies] = useState<ClubTieRecord[]>([]);
  const [tiesCursor, setTiesCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreClubTies, setHasMoreClubTies] = useState(false);
  const [loadingMoreClubTies, setLoadingMoreClubTies] = useState(false);

  const [tieBoardsById, setTieBoardsById] = useState<Record<string, ClubTieBoardRecord[]>>({});
  const loadedTieBoardsRef = useRef<Set<string>>(new Set());

  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [selectedRegistrations, setSelectedRegistrations] = useState<TournamentRegistrationRecord[]>([]);
  const [selectedMatches, setSelectedMatches] = useState<TournamentMatchRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [createModalOpen, setCreateModalOpenState] = useState(false);
  const setCreateModalOpen = useCallback(
    (open: boolean) => {
      if (open && !canManageTournaments) {
        pushToast('error', 'Only Admin and Master Admin can create tournaments.');
        return;
      }
      setCreateModalOpenState(open);
    },
    [canManageTournaments, pushToast]
  );
  const [preselectedMatchCode, setPreselectedMatchCode] = useState<string | null>(null);

  const [allMatchesIndex, setAllMatchesIndex] = useState<TournamentMatchRecord[]>([]);
  const [allRegsIndex, setAllRegsIndex] = useState<
    Array<{ tournament: TournamentRecord; registration: TournamentRegistrationRecord }>
  >([]);
  const myMatchesFeedLoadedRef = useRef(false);

  const [liveNotifications, setLiveNotifications] = useState<NotificationItemRecord[]>([]);
  const [olderNotifications, setOlderNotifications] = useState<NotificationItemRecord[]>([]);
  const [notifsCursor, setNotifsCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreNotifications, setHasMoreNotifications] = useState(false);
  const [loadingMoreNotifications, setLoadingMoreNotifications] = useState(false);

  const [announcements, setAnnouncements] = useState<AnnouncementItemRecord[]>([]);

  const sandboxStore = useMemo(() => {
    void sandboxStoreTick;
    return loadSandboxStore();
  }, [sandboxStoreTick]);

  const sandboxTournaments = sandboxStore.tournaments;

  const localTieStore = useMemo(() => {
    void localTieTick;
    return loadLocalTieStore();
  }, [localTieTick]);

  const combinedCloudTournaments = useMemo(
    () => dedupeById([...cloudTournaments, ...extraCloudTournaments]),
    [cloudTournaments, extraCloudTournaments]
  );

  const allTournaments = useMemo(
    () =>
      [...combinedCloudTournaments, ...sandboxTournaments].sort(
        (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
      ),
    [combinedCloudTournaments, sandboxTournaments]
  );

  const allClubTies = useMemo(
    () =>
      [...dedupeById([...cloudClubTies, ...extraCloudTies]), ...localTieStore.ties].sort(
        (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
      ),
    [cloudClubTies, extraCloudTies, localTieStore.ties]
  );

  const notifications = useMemo(
    () =>
      dedupeById([...liveNotifications, ...olderNotifications]).sort(
        (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
      ),
    [liveNotifications, olderNotifications]
  );

  const selectedTournament = useMemo(
    () => allTournaments.find((t) => t.id === selectedTournamentId) || null,
    [allTournaments, selectedTournamentId]
  );

  // Subscribe to Official Cloud Tournaments, Club Ties, Notifications & Announcements
  useEffect(() => {
    if (!authUser) {
      setCloudTournaments([]);
      setExtraCloudTournaments([]);
      setTournamentsCursor(null);
      setHasMoreTournaments(false);
      setCloudClubTies([]);
      setExtraCloudTies([]);
      setTiesCursor(null);
      setHasMoreClubTies(false);
      setLiveNotifications([]);
      setOlderNotifications([]);
      setNotifsCursor(null);
      setHasMoreNotifications(false);
      setAnnouncements([]);
      loadedTieBoardsRef.current.clear();
      myMatchesFeedLoadedRef.current = false;
      return;
    }

    const unsubCups = subscribeCloudTournaments(
      primaryDb,
      authUser.uid,
      isPrivilegedAdmin,
      ({ items, lastDoc, hasMore }) => {
        setCloudTournaments(items);
        setTournamentsCursor((prev) => (extraCloudTournaments.length === 0 ? lastDoc : prev));
        if (extraCloudTournaments.length === 0) {
          setHasMoreTournaments(hasMore);
        }
      }
    );

    const unsubTies = subscribeCloudClubTies(primaryDb, ({ items, lastDoc, hasMore }) => {
      setCloudClubTies(items);
      setTiesCursor((prev) => (extraCloudTies.length === 0 ? lastDoc : prev));
      if (extraCloudTies.length === 0) {
        setHasMoreClubTies(hasMore);
      }
    });

    const unsubNotifs = subscribeUserNotifications(
      authUser.uid,
      ({ items, lastDoc, hasMore }) => {
        setLiveNotifications(items);
        setNotifsCursor((prev) => (olderNotifications.length === 0 ? lastDoc : prev));
        if (olderNotifications.length === 0) {
          setHasMoreNotifications(hasMore);
        }
        // Dispatch native browser push for fresh unread notifications (last 2 minutes)
        const freshnessCutoff = Date.now() - 120_000;
        items
          .filter((n) => !n.read && n.createdAtMs >= freshnessCutoff)
          .slice(0, 3)
          .forEach((n) => {
            dispatchBrowserNotification({
              id: n.id,
              title: `BD FC PRO · ${n.title}`,
              body: n.message,
              tag: n.tournamentId || n.matchId || n.id,
            });
          });
      }
    );

    const unsubAnns = subscribeGlobalAnnouncements(canManageSystem, setAnnouncements);

    return () => {
      unsubCups();
      unsubTies();
      unsubNotifs();
      unsubAnns();
    };
  }, [
    authUser,
    canManageSystem,
    extraCloudTies.length,
    extraCloudTournaments.length,
    isPrivilegedAdmin,
    olderNotifications.length,
  ]);

  const loadMoreTournaments = useCallback(async () => {
    if (!authUser || !tournamentsCursor || loadingMoreTournaments || !hasMoreTournaments) return;
    setLoadingMoreTournaments(true);
    try {
      const page = await fetchMoreTournaments(primaryDb, tournamentsCursor, isPrivilegedAdmin);
      setExtraCloudTournaments((prev) => dedupeById([...prev, ...page.items]));
      setTournamentsCursor(page.lastDoc);
      setHasMoreTournaments(page.hasMore);
    } catch (err) {
      console.error(err);
      pushToast('error', 'Could not load more tournaments.');
    } finally {
      setLoadingMoreTournaments(false);
    }
  }, [authUser, hasMoreTournaments, isPrivilegedAdmin, loadingMoreTournaments, pushToast, tournamentsCursor]);

  const loadMoreClubTies = useCallback(async () => {
    if (!authUser || !tiesCursor || loadingMoreClubTies || !hasMoreClubTies) return;
    setLoadingMoreClubTies(true);
    try {
      const page = await fetchMoreClubTies(primaryDb, tiesCursor);
      setExtraCloudTies((prev) => dedupeById([...prev, ...page.items]));
      setTiesCursor(page.lastDoc);
      setHasMoreClubTies(page.hasMore);
    } catch (err) {
      console.error(err);
      pushToast('error', 'Could not load more club ties.');
    } finally {
      setLoadingMoreClubTies(false);
    }
  }, [authUser, hasMoreClubTies, loadingMoreClubTies, pushToast, tiesCursor]);

  const loadMoreNotifications = useCallback(async () => {
    if (!authUser || !notifsCursor || loadingMoreNotifications || !hasMoreNotifications) return;
    setLoadingMoreNotifications(true);
    try {
      const page = await fetchMoreNotifications(authUser.uid, notifsCursor);
      setOlderNotifications((prev) => dedupeById([...prev, ...page.items]));
      setNotifsCursor(page.lastDoc);
      setHasMoreNotifications(page.hasMore);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMoreNotifications(false);
    }
  }, [authUser, hasMoreNotifications, loadingMoreNotifications, notifsCursor]);

  // Sync local sandbox matches & boards without touching cloud (ZERO startup Firestore N+1 reads)
  const syncLocalSandboxState = useCallback(() => {
    const store = loadSandboxStore();
    const localMatches: TournamentMatchRecord[] = [];
    const localPending: Array<{
      tournament: TournamentRecord;
      registration: TournamentRegistrationRecord;
    }> = [];

    sandboxTournaments.forEach((t) => {
      const mList = (store.matches[t.id] || []).map((m) => ({
        ...m,
        tournamentTitle: t.title,
        isSandbox: true,
      }));
      localMatches.push(...mList);
      (store.registrations[t.id] || [])
        .filter((r) => r.status === 'PENDING')
        .forEach((r) => localPending.push({ tournament: t, registration: r }));
    });

    setAllMatchesIndex((prev) => {
      const cloudOnly = prev.filter((m) => !m.isSandbox);
      return [...cloudOnly, ...localMatches];
    });
    setAllRegsIndex((prev) => {
      const cloudOnly = prev.filter((item) => !item.tournament.isSandbox);
      return [...cloudOnly, ...localPending];
    });

    setTieBoardsById((prev) => {
      const next = { ...prev };
      localTieStore.ties.forEach((tie) => {
        next[tie.id] = [...(localTieStore.boards[tie.id] || [])].sort(
          (a, b) => a.boardNumber - b.boardNumber
        );
      });
      return next;
    });
  }, [localTieStore.boards, localTieStore.ties, sandboxTournaments]);

  useEffect(() => {
    syncLocalSandboxState();
  }, [syncLocalSandboxState]);

  // On-demand targeted feeder for MyMatchesView using collectionGroup queries (zero N+1 scans)
  const loadMyMatchesFeed = useCallback(async () => {
    myMatchesFeedLoadedRef.current = true;
    syncLocalSandboxState();
    if (!authUser) return;

    const tournamentTitleById = new Map<string, string>();
    combinedCloudTournaments.forEach((t) => tournamentTitleById.set(t.id, t.title));

    try {
      const hostedCups = combinedCloudTournaments.filter(
        (t) =>
          isPrivilegedAdmin ||
          t.creatorUid === authUser.uid ||
          Boolean(t.tournamentAdminUids?.includes(authUser.uid))
      );
      const isAssignedRefereeAnywhere = combinedCloudTournaments.some((t) =>
        Boolean(t.refereeUids?.includes(authUser.uid))
      );
      const isOfficial = canActAsReferee || isPrivilegedAdmin || isAssignedRefereeAnywhere;

      const [myCupMatches, disputedMatches, pendingRegs] = await Promise.all([
        fetchUserTournamentMatches(primaryDb, authUser.uid).catch(() => []),
        isOfficial ? fetchDisputedTournamentMatches(primaryDb).catch(() => []) : Promise.resolve([]),
        hostedCups.length > 0
          ? fetchPendingRegistrationsForTournaments(primaryDb, hostedCups).catch(() => [])
          : Promise.resolve([]),
      ]);

      const mergedCloudMatchesMap = new Map<string, TournamentMatchRecord>();
      [...myCupMatches, ...disputedMatches].forEach((m) => {
        mergedCloudMatchesMap.set(`${m.tournamentId}:${m.id}`, {
          ...m,
          tournamentTitle: tournamentTitleById.get(m.tournamentId) || m.tournamentTitle,
          isSandbox: false,
        });
      });

      setAllMatchesIndex((prev) => {
        const sandboxOnly = prev.filter((m) => m.isSandbox);
        return [...Array.from(mergedCloudMatchesMap.values()), ...sandboxOnly];
      });

      setAllRegsIndex((prev) => {
        const sandboxOnly = prev.filter((item) => item.tournament.isSandbox);
        return [...pendingRegs, ...sandboxOnly];
      });
    } catch (err) {
      console.warn('Could not load matchday H2H feed:', err);
    }
  }, [authUser, canActAsReferee, canManageSystem, combinedCloudTournaments, isPrivilegedAdmin, syncLocalSandboxState]);

  // On-demand lazy Club Tie boards loader (skips undeployed ties & already-fetched ties)
  const loadClubTieBoards = useCallback(
    async (tieIds: string[]) => {
      if (!authUser || tieIds.length === 0) return;
      const toFetch = tieIds.filter((id) => {
        if (loadedTieBoardsRef.current.has(id)) return false;
        const tie = cloudClubTies.find((t) => t.id === id) || extraCloudTies.find((t) => t.id === id);
        if (!tie || tie.isSandbox) return false;
        return tie.status !== 'LINEUP_OPEN' || tie.homeDeployed || tie.awayDeployed;
      });
      if (toFetch.length === 0) return;

      toFetch.forEach((id) => loadedTieBoardsRef.current.add(id));
      const entries = await Promise.all(
        toFetch.slice(0, 12).map(async (id) => {
          try {
            const boards = await fetchClubTieBoards(primaryDb, id, false);
            return [id, boards] as const;
          } catch {
            return [id, [] as ClubTieBoardRecord[]] as const;
          }
        })
      );

      setTieBoardsById((prev) => {
        const next = { ...prev };
        entries.forEach(([id, boards]) => {
          next[id] = boards;
        });
        return next;
      });
    },
    [authUser, cloudClubTies, extraCloudTies]
  );

  const refreshAllDetails = useCallback(async () => {
    syncLocalSandboxState();
    if (myMatchesFeedLoadedRef.current) {
      await loadMyMatchesFeed();
    }
  }, [loadMyMatchesFeed, syncLocalSandboxState]);

  const openTournamentHub = useCallback(
    async (tournamentId: string, initialMatchCode?: string) => {
      const target = allTournaments.find((t) => t.id === tournamentId);
      setSelectedTournamentId(tournamentId);
      if (initialMatchCode) {
        setPreselectedMatchCode(initialMatchCode);
      }
      if (!target) return;
      const viewerIsHostOrAdmin = Boolean(
        isPrivilegedAdmin ||
          target.isSandbox ||
          (authUser &&
            (target.creatorUid === authUser.uid ||
              target.tournamentAdminUids?.includes(authUser.uid)))
      );
      try {
        setDetailLoading(true);
        const det = await fetchTournamentDetails(primaryDb, target.id, target.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: viewerIsHostOrAdmin,
        });
        setSelectedRegistrations(det.registrations);
        setSelectedMatches(det.matches);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not load tournament details.');
      } finally {
        setDetailLoading(false);
      }
    },
    [allTournaments, authUser, isPrivilegedAdmin, pushToast]
  );

  const closeTournamentHub = useCallback(() => {
    setSelectedTournamentId(null);
    setPreselectedMatchCode(null);
  }, []);

  const clearPreselectedMatchCode = useCallback(() => setPreselectedMatchCode(null), []);

  const createTournament = useCallback(
    async (input: {
      title: string;
      seasonLabel?: string;
      description?: string;
      organizerName: string;
      format: TournamentFormat;
      competitionType?: CompetitionCategory;
      teamSize?: TeamFormatSize;
      legsPerPairing?: 1 | 2;
      maxSlots: 8 | 16 | 32;
      entryType: TournamentEntryType;
      prizePool?: string;
      rewardSplit: RewardSplit;
      resultUploadAuthority?: ResultUploadAuthority;
      rules?: string[];
      messengerLink?: string;
      whatsappLink?: string;
      discordLink?: string;
      telegramLink?: string;
      otherSocialLink?: string;
      supportNotice?: string;
      isSandbox?: boolean;
    }): Promise<TournamentRecord | null> => {
      if (!canManageTournaments) {
        pushToast('error', 'Only Admin and Master Admin can create tournaments.');
        return null;
      }
      const useSandbox = Boolean(input.isSandbox || !authUser);
      const creatorUid = authUser?.uid || 'sandbox-host';
      try {
        const created = await createTournamentRecord(primaryDb, creatorUid, {
          ...input,
          isSandbox: useSandbox,
        });
        if (useSandbox) {
          setSandboxStoreTick((n) => n + 1);
        }
        setCreateModalOpenState(false);
        pushToast(
          'success',
          `${useSandbox ? 'Sandbox' : 'Official'} cup "${created.title}" launched (${created.shortCode})!`
        );
        await openTournamentHub(created.id);
        return created;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not create tournament.');
        return null;
      }
    },
    [authUser, canManageTournaments, openTournamentHub, pushToast]
  );

  const joinTournament = useCallback(
    async (
      tournament: TournamentRecord,
      inviteKeyInput?: string,
      targetClubId?: string
    ): Promise<boolean> => {
      if (!tournament.isSandbox && !authUser) {
        setAuthModalOpen(true);
        pushToast('info', 'Please sign in as a Club Manager to enroll your club.');
        return false;
      }

      if (!canManageClubOps) {
        pushToast(
          'error',
          'Individual players cannot join tournaments. Only Club Managers can enroll their club.'
        );
        return false;
      }

      if (tournament.entryType === 'invited' && tournament.inviteKey) {
        const cleaned = (inviteKeyInput || '').trim().toUpperCase();
        if (cleaned !== tournament.inviteKey.toUpperCase()) {
          pushToast('error', 'Invalid Invite Key. Check with the tournament organizer.');
          return false;
        }
      }

      const lockedClubId =
        !isPrivilegedAdmin && userProfile?.assignedClubId ? userProfile.assignedClubId : null;
      const resolvedClubId = lockedClubId || targetClubId || userProfile?.assignedClubId || userClub.id;
      const targetClub =
        leagueState.clubs.find((c) => c.id === resolvedClubId) || userClub;

      if (!targetClub) {
        pushToast('error', 'Select a valid club to register for this tournament.');
        return false;
      }

      const clubRoster = leagueState.players.filter((p) => p.clubId === targetClub.id);
      const clubAvgOvr =
        clubRoster.length > 0
          ? Math.round(clubRoster.reduce((sum, p) => sum + p.ovr, 0) / clubRoster.length)
          : Math.max(50, Math.min(130, Math.round(userProfile?.ovr || 105)));

      const managerUid = authUser?.uid || `manager-${targetClub.id}`;
      try {
        await registerPlayerInTournament(primaryDb, tournament, {
          uid: managerUid,
          inGameName: targetClub.name,
          inGameUID: targetClub.shortCode,
          ovr: clubAvgOvr,
          clubId: targetClub.id,
          fbUrl: userProfile?.fbUrl,
          whatsappNumber: userProfile?.whatsappNumber,
        });
        if (tournament.isSandbox) {
          setSandboxStoreTick((n) => n + 1);
        } else if (authUser && tournament.creatorUid !== authUser.uid) {
          await sendUserNotification({
            recipientUid: tournament.creatorUid,
            senderUid: authUser.uid,
            type: 'TOURNAMENT_JOIN',
            title: 'New Club Tournament Entry',
            message: `${targetClub.name} (${targetClub.shortCode}) requested to join ${tournament.title}.`,
            tournamentId: tournament.id,
          });
        }
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast(
          'success',
          tournament.isSandbox
            ? `${targetClub.name} enrolled in "${tournament.title}"!`
            : `${targetClub.name} registration submitted! Waiting for admin approval.`
        );
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not register club for tournament.');
        return false;
      }
    },
    [
      authUser,
      canManageClubOps,
      isPrivilegedAdmin,
      leagueState.clubs,
      leagueState.players,
      openTournamentHub,
      pushToast,
      refreshAllDetails,
      setAuthModalOpen,
      userClub,
      userProfile,
    ]
  );

  const decideRegistration = useCallback(
    async (
      tournament: TournamentRecord,
      reg: TournamentRegistrationRecord,
      decision: RegistrationStatus
    ) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const approvedOthers = det.registrations.filter(
          (r) => r.id !== reg.id && r.status === 'APPROVED'
        ).length;
        const nextCount = approvedOthers + (decision === 'APPROVED' ? 1 : 0);

        await updateRegistrationDecision(primaryDb, tournament, reg.id, decision, nextCount);
        if (tournament.isSandbox) {
          setSandboxStoreTick((n) => n + 1);
        } else if (authUser) {
          await sendUserNotification({
            recipientUid: reg.uid,
            senderUid: authUser.uid,
            type: 'TOURNAMENT_JOIN',
            title: decision === 'APPROVED' ? 'Registration Approved' : 'Registration Declined',
            message: `Your entry for ${tournament.title} was ${decision.toLowerCase()}.`,
            tournamentId: tournament.id,
          });
        }
        if (selectedTournamentId === tournament.id) {
          await openTournamentHub(tournament.id);
        }
        await refreshAllDetails();
        pushToast('success', `${reg.inGameName} marked as ${decision}.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to update registration.');
      }
    },
    [authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const startGroupStage = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        if (approved.length < 4) {
          pushToast('error', 'Need at least 4 approved clubs to launch Group Stage.');
          return;
        }
        await generateGroupStageFixtures(
          primaryDb,
          tournament,
          approved,
          leagueState.players,
          det.matches
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        const size = tournament.teamSize || 6;
        const legs = tournament.legsPerPairing === 1 ? 1 : 2;
        pushToast(
          'success',
          `Group Stage deployed! ${size}v${size} Home & Away (${size * legs} matches per club tie).`
        );
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not generate Group Stage.');
      }
    },
    [authUser?.uid, leagueState.players, openTournamentHub, pushToast, refreshAllDetails]
  );

  const autoSetupGroups = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        if (approved.length < 4) {
          pushToast('error', 'Need at least 4 approved clubs to distribute groups.');
          return;
        }
        await autoAssignTournamentGroups(primaryDb, tournament, approved);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        pushToast('success', `Auto-seeded ${approved.length} clubs across tournament groups!`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not distribute clubs into groups.');
      }
    },
    [authUser?.uid, openTournamentHub, pushToast]
  );

  const deployGroupMatches = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        if (approved.length < 4) {
          pushToast('error', 'Need at least 4 approved clubs to deploy club fixtures.');
          return;
        }
        const { newMatches } = await deployGroupFixturesWithPlayerLegs(
          primaryDb,
          tournament,
          approved,
          leagueState.players,
          det.matches
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', `Deployed ${newMatches.length} Club-vs-Club ties with 2-leg player matchups!`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not deploy group fixtures.');
      }
    },
    [authUser?.uid, leagueState.players, openTournamentHub, pushToast, refreshAllDetails]
  );

  const assignClubGroupManual = useCallback(
    async (tournament: TournamentRecord, regId: string, groupName: string | null) => {
      try {
        await setRegistrationGroupManual(primaryDb, tournament, regId, groupName);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        pushToast('success', groupName ? `Club moved to Group ${groupName}.` : 'Club group cleared.');
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to update club group.');
      }
    },
    [openTournamentHub, pushToast]
  );

  const deployManualClubMatch = useCallback(
    async (
      tournament: TournamentRecord,
      input: {
        stage: TournamentStage;
        groupName?: string | null;
        homeReg: TournamentRegistrationRecord;
        awayReg: TournamentRegistrationRecord;
      }
    ) => {
      if (input.homeReg.clubId === input.awayReg.clubId) {
        pushToast('error', 'Select two different clubs for a manual fixture.');
        return;
      }
      try {
        const created = await createManualClubFixture(
          primaryDb,
          tournament,
          {
            ...input,
            existingCount: selectedMatches.length,
          },
          leagueState.players
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast(
          'success',
          `Deployed manual tie ${created.homeName} vs ${created.awayName} (${created.playerLegs?.length || 0} legs)!`
        );
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not deploy manual club match.');
      }
    },
    [leagueState.players, openTournamentHub, pushToast, refreshAllDetails, selectedMatches.length]
  );

  const distributeTournamentPrizes = useCallback(
    async (
      tournament: TournamentRecord,
      matchesOverride?: TournamentMatchRecord[]
    ): Promise<boolean> => {
      const sourceMatches = matchesOverride || selectedMatches;
      const finalMatch = sourceMatches.find((m) => m.stage === 'FINAL' && m.status === 'completed');
      const bronzeMatch = sourceMatches.find((m) => m.stage === '3RD_PLACE' && m.status === 'completed');

      const rankedClubIds: string[] = [];
      if (finalMatch) {
        const winnerIsHome = getClubTieWinnerSide(finalMatch) !== 'away';
        const champClubId = winnerIsHome ? finalMatch.homeClubId : finalMatch.awayClubId;
        const runnerClubId = winnerIsHome ? finalMatch.awayClubId : finalMatch.homeClubId;
        if (champClubId) rankedClubIds.push(champClubId);
        if (runnerClubId) rankedClubIds.push(runnerClubId);
      } else if (tournament.championName) {
        const matched = leagueState.clubs.find((c) => c.name === tournament.championName);
        if (matched) rankedClubIds.push(matched.id);
      }

      if (bronzeMatch) {
        const thirdIsHome = getClubTieWinnerSide(bronzeMatch) !== 'away';
        const thirdClubId = thirdIsHome ? bronzeMatch.homeClubId : bronzeMatch.awayClubId;
        if (thirdClubId) rankedClubIds.push(thirdClubId);
      }

      if (rankedClubIds.length === 0) {
        pushToast('info', 'Complete the Grand Final to identify the Champion before awarding prizes.');
        return false;
      }

      const res = awardTournamentPrizesAndTrophies({
        tournamentId: tournament.id,
        tournamentTitle: tournament.title,
        seasonLabel: tournament.seasonLabel || 'Official Cup',
        competitionType: tournament.competitionType,
        prizePool: tournament.prizePool,
        rewardSplit: tournament.rewardSplit,
        rankedClubIds,
      });

      if (res.ok) {
        await updateTournamentSettings(primaryDb, tournament, {
          status: 'COMPLETED',
          prizesDistributed: true,
        }).catch(() => {});
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
      }
      return res.ok;
    },
    [awardTournamentPrizesAndTrophies, leagueState.clubs, pushToast, selectedMatches]
  );

  const syncSelectedTournamentStats = useCallback((): number => {
    const merged = new Map<string, TournamentMatchRecord>();
    [...allMatchesIndex, ...selectedMatches].forEach((m) => merged.set(`${m.tournamentId}:${m.id}`, m));
    return syncStatsFromTournamentMatches(Array.from(merged.values()), false);
  }, [allMatchesIndex, selectedMatches, syncStatsFromTournamentMatches]);

  const autoProgressStage = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        const res = await autoProgressTournamentStage(
          primaryDb,
          tournament,
          approved,
          det.matches,
          leagueState.players
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        // Auto-sync stats across all tournament matches & auto-distribute prizes if tournament just crowned a Champion!
        const mergedForSync = new Map<string, TournamentMatchRecord>();
        [...allMatchesIndex, ...selectedMatches, ...det.matches].forEach((m) =>
          mergedForSync.set(`${m.tournamentId}:${m.id}`, m)
        );
        syncStatsFromTournamentMatches(Array.from(mergedForSync.values()), true);
        if (res.summary.toLowerCase().includes('champion')) {
          await distributeTournamentPrizes(tournament, det.matches);
        }
        pushToast('success', res.summary);
      } catch (err) {
        console.error(err);
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not auto-progress tournament stage.'
        );
      }
    },
    [allMatchesIndex, authUser?.uid, distributeTournamentPrizes, leagueState.players, openTournamentHub, pushToast, refreshAllDetails, selectedMatches, syncStatsFromTournamentMatches]
  );

  const startKnockoutStage = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        if (approved.length < 2) {
          pushToast('error', 'Need at least 2 approved clubs to seed Knockout Bracket.');
          return;
        }
        await generateKnockoutBracketMatches(
          primaryDb,
          tournament,
          approved,
          det.matches,
          leagueState.players
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', 'Knockout Bracket generated with 2-leg club fixtures!');
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not initialize Knockout Bracket.');
      }
    },
    [authUser?.uid, leagueState.players, openTournamentHub, pushToast, refreshAllDetails]
  );

  const assignPlayerToBracketSlot = useCallback(
    async (
      tournament: TournamentRecord,
      match: TournamentMatchRecord,
      side: 'home' | 'away',
      reg: TournamentRegistrationRecord
    ) => {
      try {
        await assignKnockoutSlot(primaryDb, tournament, match, side, reg, leagueState.players);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', `Assigned ${reg.inGameName} to ${side.toUpperCase()} slot.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not assign bracket slot.');
      }
    },
    [leagueState.players, openTournamentHub, pushToast, refreshAllDetails]
  );

  const assignKnockoutBracketSlot = useCallback(
    async (
      tournament: TournamentRecord,
      stage: 'QTR' | 'SEMI' | 'FINAL' | '3RD_PLACE',
      matchIndex: number,
      side: 'home' | 'away',
      clubChoice: KnockoutSlotClubChoice | null
    ): Promise<boolean> => {
      const canManage = Boolean(
        isPrivilegedAdmin ||
          tournament.isSandbox ||
          (authUser &&
            (tournament.creatorUid === authUser.uid ||
              tournament.tournamentAdminUids?.includes(authUser.uid)))
      );
      if (!canManage) {
        pushToast('error', 'Only Admin, Master Admin, or the Tournament Host can edit bracket slots.');
        return false;
      }
      try {
        const result = await upsertKnockoutSlotClub(
          primaryDb,
          tournament,
          selectedMatches,
          stage,
          matchIndex,
          side,
          clubChoice,
          leagueState.players
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        if (!clubChoice) {
          pushToast('info', 'Bracket slot cleared.');
        } else if (result?.homeClubId && result?.awayClubId) {
          pushToast(
            'success',
            `${result.homeName} vs ${result.awayName} match created below with ${result.playerLegs?.length || 0} player legs!`
          );
        } else {
          pushToast('success', `Placed ${clubChoice.name} in ${stage} bracket slot.`);
        }
        return true;
      } catch (err) {
        console.error(err);
        pushToast(
          'error',
          err instanceof Error ? err.message : 'Could not update knockout bracket slot.'
        );
        return false;
      }
    },
    [
      authUser,
      isPrivilegedAdmin,
      leagueState.players,
      openTournamentHub,
      pushToast,
      refreshAllDetails,
      selectedMatches,
    ]
  );

  const saveMatchPlayerPairings = useCallback(
    async (
      match: TournamentMatchRecord,
      legUpdates: PlayerLegPairingUpdate[]
    ): Promise<boolean> => {
      if (legUpdates.length === 0) return true;
      try {
        const updated = await updateMatchPlayerPairings(primaryDb, match, legUpdates);
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        setSelectedMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setAllMatchesIndex((prev) =>
          prev.map((m) =>
            m.id === updated.id && m.tournamentId === updated.tournamentId ? updated : m
          )
        );
        pushToast('success', 'Match player pairings saved!');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not save match player pairings.');
        return false;
      }
    },
    [pushToast]
  );

  const reportPlayerLeg = useCallback(
    async (
      match: TournamentMatchRecord,
      legId: string,
      homeScore: number,
      awayScore: number,
      proofSummary: string | null
    ): Promise<boolean> => {
      const tournament = allTournaments.find((t) => t.id === match.tournamentId);
      const matchRefSlot =
        match.stage === 'GROUP' ? ((match.groupName || 'A') as 'A' | 'B' | 'C' | 'D') : 'KNOCKOUT';
      const isAssignedGroupRef = Boolean(
        authUser && tournament?.groupReferees?.[matchRefSlot]?.uid === authUser.uid
      );
      const isHostOrOfficial = Boolean(
        isPrivilegedAdmin ||
          canActAsReferee ||
          isAssignedGroupRef ||
          (authUser &&
            (tournament?.creatorUid === authUser.uid ||
              tournament?.tournamentAdminUids?.includes(authUser.uid)))
      );
      if (tournament?.resultUploadAuthority === 'PUBLISHER_ONLY' && !isHostOrOfficial && !match.isSandbox) {
        pushToast(
          'error',
          'Only Tournament Admins or the assigned Group Referee can upload scores for this cup.'
        );
        return false;
      }
      const actingUid = authUser?.uid || 'guest-player';
      try {
        const updated = await updatePlayerLegResult(primaryDb, match, legId, 'report', {
          actingUid,
          homeScore,
          awayScore,
          proofSummary,
        });
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        setSelectedMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setAllMatchesIndex((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        pushToast('success', `Leg score ${homeScore}-${awayScore} submitted!`);
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to report player leg score.');
        return false;
      }
    },
    [allTournaments, authUser, isPrivilegedAdmin, pushToast]
  );

  const confirmOrDisputePlayerLeg = useCallback(
    async (
      match: TournamentMatchRecord,
      legId: string,
      action: 'confirm' | 'dispute',
      reason?: string
    ): Promise<boolean> => {
      const actingUid = authUser?.uid || 'guest-player';
      try {
        const updated = await updatePlayerLegResult(primaryDb, match, legId, action, {
          actingUid,
          disputeReason: reason,
        });
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        setSelectedMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setAllMatchesIndex((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        if (action === 'confirm') {
          const mergedForSync = new Map<string, TournamentMatchRecord>();
          [...allMatchesIndex, ...selectedMatches, updated].forEach((m) =>
            mergedForSync.set(`${m.tournamentId}:${m.id}`, m)
          );
          syncStatsFromTournamentMatches(Array.from(mergedForSync.values()), true);
        }
        pushToast(
          action === 'confirm' ? 'success' : 'info',
          action === 'confirm'
            ? 'Leg result confirmed & club/player card stats updated!'
            : 'Leg flagged for Referee / Admin review.'
        );
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to update leg result.');
        return false;
      }
    },
    [allMatchesIndex, authUser?.uid, pushToast, selectedMatches, syncStatsFromTournamentMatches]
  );

  const resolvePlayerLegAsAdmin = useCallback(
    async (
      match: TournamentMatchRecord,
      legId: string,
      homeScore: number,
      awayScore: number,
      penaltyWinnerUid?: string | null
    ): Promise<boolean> => {
      const actingUid = authUser?.uid || 'admin-referee';
      try {
        const updated = await updatePlayerLegResult(primaryDb, match, legId, 'adminResolve', {
          actingUid,
          homeScore,
          awayScore,
          penaltyWinnerUid,
        });
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        setSelectedMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setAllMatchesIndex((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        const mergedForSync = new Map<string, TournamentMatchRecord>();
        [...allMatchesIndex, ...selectedMatches, updated].forEach((m) =>
          mergedForSync.set(`${m.tournamentId}:${m.id}`, m)
        );
        syncStatsFromTournamentMatches(Array.from(mergedForSync.values()), true);
        pushToast('success', `Official leg score locked (${homeScore}-${awayScore}) & player stats synced!`);
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not finalize leg score.');
        return false;
      }
    },
    [allMatchesIndex, authUser?.uid, pushToast, selectedMatches, syncStatsFromTournamentMatches]
  );

  const updateTournamentConfig = useCallback(
    async (
      tournament: TournamentRecord,
      patch: TournamentSettingsPatch
    ): Promise<boolean> => {
      try {
        await updateTournamentSettings(primaryDb, tournament, patch);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        pushToast('success', 'Tournament settings updated!');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to update tournament settings.');
        return false;
      }
    },
    [pushToast]
  );

  const adminEnrollClubs = useCallback(
    async (tournament: TournamentRecord, clubIds: string[]): Promise<number> => {
      const isAssignedCupAdmin = Boolean(
        authUser &&
          (tournament.creatorUid === authUser.uid ||
            tournament.tournamentAdminUids?.includes(authUser.uid))
      );
      if (!canManageTournaments && !isAssignedCupAdmin && !tournament.isSandbox) {
        pushToast('error', 'Only Tournament Admins and Master Admin can directly enroll clubs.');
        return 0;
      }
      const adminUid = authUser?.uid || 'sandbox-host';
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const payload = clubIds
          .map((id) => leagueState.clubs.find((c) => c.id === id))
          .filter((c): c is Club => Boolean(c))
          .map((c) => {
            const leagueRoster = leagueState.players.filter((p) => p.clubId === c.id);
            const fallbackRoster = getDemoRosterForClub(c.id, c.name, tournament.teamSize || 6);
            const avgOvr =
              leagueRoster.length > 0
                ? Math.round(leagueRoster.reduce((sum, p) => sum + p.ovr, 0) / leagueRoster.length)
                : Math.round(
                    fallbackRoster.reduce((sum, p) => sum + p.ovr, 0) / fallbackRoster.length
                  );
            return {
              clubId: c.id,
              name: c.name,
              shortCode: c.shortCode,
              ovr: avgOvr,
            };
          });

        const addedCount = await adminEnrollClubsInTournament(
          primaryDb,
          tournament,
          adminUid,
          payload,
          det.registrations
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (selectedTournamentId === tournament.id) {
          await openTournamentHub(tournament.id);
        }
        await refreshAllDetails();
        if (addedCount > 0) {
          pushToast('success', `Enrolled & approved ${addedCount} club(s) into "${tournament.title}"!`);
        } else {
          pushToast('info', 'All selected clubs are already enrolled or tournament slots are full.');
        }
        return addedCount;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not enroll clubs into tournament.');
        return 0;
      }
    },
    [
      authUser?.uid,
      canManageTournaments,
      leagueState.clubs,
      leagueState.players,
      openTournamentHub,
      pushToast,
      refreshAllDetails,
      selectedTournamentId,
    ]
  );

  const adminApproveAllPending = useCallback(
    async (tournament: TournamentRecord): Promise<number> => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const count = await adminApproveAllPendingRegistrations(
          primaryDb,
          tournament,
          det.registrations
        );
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (selectedTournamentId === tournament.id) {
          await openTournamentHub(tournament.id);
        }
        await refreshAllDetails();
        pushToast(
          count > 0 ? 'success' : 'info',
          count > 0 ? `Approved ${count} pending club request(s)!` : 'No pending club requests to approve.'
        );
        return count;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to bulk-approve club requests.');
        return 0;
      }
    },
    [authUser?.uid, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const adminRemoveClub = useCallback(
    async (tournament: TournamentRecord, regId: string): Promise<boolean> => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        await adminRemoveClubRegistration(primaryDb, tournament, regId, det.registrations);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (selectedTournamentId === tournament.id) {
          await openTournamentHub(tournament.id);
        }
        await refreshAllDetails();
        pushToast('info', 'Club removed from tournament roster.');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not remove club registration.');
        return false;
      }
    },
    [authUser?.uid, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const deleteMatchFromTournament = useCallback(
    async (tournament: TournamentRecord, matchId: string): Promise<boolean> => {
      try {
        await deleteTournamentMatch(primaryDb, tournament, matchId);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        setSelectedMatches((prev) => prev.filter((m) => m.id !== matchId));
        setAllMatchesIndex((prev) => prev.filter((m) => m.id !== matchId));
        pushToast('info', 'Fixture deleted from tournament.');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not delete tournament fixture.');
        return false;
      }
    },
    [pushToast]
  );

  const createDemoTournament = useCallback(async (): Promise<TournamentRecord | null> => {
    try {
      const organizerName =
        userProfile?.displayName || authUser?.displayName || 'BD FC Official Admin';
      const created = launchFreshDemoTournament(authUser?.uid || 'sandbox-host', organizerName);
      setSandboxStoreTick((n) => n + 1);
      setSelectedTournamentId(created.id);
      const det = await fetchTournamentDetails(primaryDb, created.id, true, {
        uid: authUser?.uid || null,
        isHostOrAdmin: true,
      });
      setSelectedRegistrations(det.registrations);
      setSelectedMatches(det.matches);
      pushToast(
        'success',
        `Launched 16-Club Demo Cup "${created.title}" (96 players · 4 Groups · 2-Leg ties)!`
      );
      return created;
    } catch (err) {
      console.error(err);
      pushToast('error', 'Could not create 16-club demo tournament.');
      return null;
    }
  }, [authUser, pushToast, userProfile?.displayName]);

  const restoreDemoTournament = useCallback(
    async (tournament: TournamentRecord): Promise<boolean> => {
      if (!tournament.isSandbox) return false;
      try {
        const organizerName =
          userProfile?.displayName || authUser?.displayName || tournament.organizerName;
        restoreDemoTournamentToFreshSeed(
          tournament.id,
          authUser?.uid || 'sandbox-host',
          organizerName
        );
        setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', 'Restored 16-Club Demo Tournament to fresh Group Stage seed!');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not restore demo tournament.');
        return false;
      }
    },
    [authUser?.displayName, authUser?.uid, openTournamentHub, pushToast, refreshAllDetails, userProfile?.displayName]
  );

  const simulateDemoStage = useCallback(
    async (tournament: TournamentRecord): Promise<boolean> => {
      if (!tournament.isSandbox) {
        pushToast('error', 'Quick simulation is only available on Demo tournaments.');
        return false;
      }
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, true, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        const res = simulateSandboxCurrentStageMatches(tournament, det.matches);
        setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        if (res.simulatedTies === 0) {
          pushToast('info', 'All playable ties in the current stage are already completed. Click Advance Stage!');
        } else {
          pushToast(
            'success',
            `Simulated ${res.simulatedTies} ${res.stageLabel} club tie(s). Ready to review or Advance Stage!`
          );
        }
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', err instanceof Error ? err.message : 'Simulation failed.');
        return false;
      }
    },
    [authUser?.uid, openTournamentHub, pushToast, refreshAllDetails]
  );

  const resetTournamentEmergency = useCallback(
    async (tournament: TournamentRecord): Promise<boolean> => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox, {
          uid: authUser?.uid || null,
          isHostOrAdmin: true,
        });
        await emergencyResetTournament(primaryDb, tournament, det.matches, det.registrations);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('info', 'Emergency Reset completed. Matches cleared; club registrations kept.');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Emergency reset failed.');
        return false;
      }
    },
    [authUser?.uid, openTournamentHub, pushToast, refreshAllDetails]
  );

  const submitMatchReport = useCallback(
    async (
      match: TournamentMatchRecord,
      homeScore: number,
      awayScore: number,
      penaltyWinnerUid: string | null,
      proofSummary: string | null
    ): Promise<boolean> => {
      const reporterUid = authUser?.uid || 'guest-player';
      try {
        await reportTournamentMatchScore(
          primaryDb,
          match,
          reporterUid,
          homeScore,
          awayScore,
          penaltyWinnerUid,
          proofSummary
        );
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (!match.isSandbox && authUser) {
          const oppUid = match.homeUid === authUser.uid ? match.awayUid : match.homeUid;
          if (oppUid) {
            await sendUserNotification({
              recipientUid: oppUid,
              senderUid: authUser.uid,
              type: 'SCORE_REPORTED',
              title: `Score Reported (${match.matchCode})`,
              message: `${match.homeName} ${homeScore} - ${awayScore} ${match.awayName}. Please confirm or dispute.`,
              tournamentId: match.tournamentId,
              matchId: match.id,
            });
          }
        }
        if (selectedTournamentId === match.tournamentId) {
          await openTournamentHub(match.tournamentId);
        }
        await refreshAllDetails();
        pushToast('success', `Score ${homeScore}-${awayScore} submitted for ${match.matchCode}.`);
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to report score.');
        return false;
      }
    },
    [authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const confirmOrDisputeMatch = useCallback(
    async (
      match: TournamentMatchRecord,
      action: 'confirm' | 'dispute',
      reason?: string
    ): Promise<boolean> => {
      const actingUid = authUser?.uid || 'guest-player';
      try {
        await confirmOrDisputeTournamentMatch(primaryDb, match, actingUid, action, reason);
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (!match.isSandbox && authUser) {
          const otherUid = match.homeUid === authUser.uid ? match.awayUid : match.homeUid;
          if (otherUid) {
            await sendUserNotification({
              recipientUid: otherUid,
              senderUid: authUser.uid,
              type: action === 'confirm' ? 'RESULT_CONFIRMED' : 'DISPUTE',
              title: action === 'confirm' ? `Match Confirmed (${match.matchCode})` : `Match Disputed (${match.matchCode})`,
              message:
                action === 'confirm'
                  ? `Official score ${match.homeScore}-${match.awayScore} confirmed.`
                  : `Opponent flagged a dispute: ${reason || 'Score mismatch'}`,
              tournamentId: match.tournamentId,
              matchId: match.id,
            });
          }
        }
        if (selectedTournamentId === match.tournamentId) {
          await openTournamentHub(match.tournamentId);
        }
        await refreshAllDetails();
        pushToast(
          action === 'confirm' ? 'success' : 'info',
          action === 'confirm'
            ? `Match ${match.matchCode} confirmed!`
            : `Match ${match.matchCode} flagged for Admin/Host review.`
        );
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to update match status.');
        return false;
      }
    },
    [authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const resolveDisputeAsHost = useCallback(
    async (
      match: TournamentMatchRecord,
      homeScore: number,
      awayScore: number,
      penaltyWinnerUid: string | null
    ): Promise<boolean> => {
      try {
        await adminResolveTournamentMatch(primaryDb, match, homeScore, awayScore, penaltyWinnerUid);
        if (match.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (!match.isSandbox && authUser) {
          const targets = [match.homeUid, match.awayUid].filter(Boolean) as string[];
          await Promise.all(
            targets.map((uid) =>
              sendUserNotification({
                recipientUid: uid,
                senderUid: authUser.uid,
                type: 'RESULT_CONFIRMED',
                title: `Dispute Resolved (${match.matchCode})`,
                message: `Official Admin score set: ${match.homeName} ${homeScore} - ${awayScore} ${match.awayName}.`,
                tournamentId: match.tournamentId,
                matchId: match.id,
              })
            )
          );
        }
        if (selectedTournamentId === match.tournamentId) {
          await openTournamentHub(match.tournamentId);
        }
        await refreshAllDetails();
        pushToast('success', `Dispute resolved for ${match.matchCode}.`);
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not resolve dispute.');
        return false;
      }
    },
    [authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const removeTournament = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        await deleteTournamentRecord(primaryDb, tournament);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        if (selectedTournamentId === tournament.id) setSelectedTournamentId(null);
        await refreshAllDetails();
        pushToast('info', `Deleted tournament "${tournament.title}".`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to delete tournament.');
      }
    },
    [pushToast, refreshAllDetails, selectedTournamentId]
  );

  const markNotificationRead = useCallback(async (notifId: string) => {
    setOlderNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, read: true } : n))
    );
    await markNotificationAsRead(notifId);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    if (unread.length === 0) return;
    setOlderNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await batchMarkNotificationsAsRead(unread.map((n) => n.id));
  }, [notifications]);

  const postAnnouncement = useCallback(
    async (title: string, body: string, tone: AnnouncementTone) => {
      if (!authUser || !canManageSystem) {
        pushToast('error', 'Only verified Admins can publish platform announcements.');
        return;
      }
      try {
        await publishGlobalAnnouncement({
          authorUid: authUser.uid,
          authorName: userProfile?.displayName || authUser.displayName || 'League Admin',
          title,
          body,
          tone,
        });
        pushToast('success', 'Global arena announcement published!');
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not publish announcement.');
      }
    },
    [authUser, canManageSystem, pushToast, userProfile?.displayName]
  );

  const toggleAnnouncement = useCallback(
    async (annId: string, active: boolean) => {
      if (!canManageSystem) return;
      try {
        await setAnnouncementActiveState(annId, active);
        pushToast('info', active ? 'Banner activated.' : 'Banner archived.');
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not update announcement.');
      }
    },
    [canManageSystem, pushToast]
  );

  const createClubTie = useCallback(
    async (params: {
      title: string;
      matchday: number;
      teamSize?: TeamFormatSize;
      competitionType?: CompetitionCategory;
      refereeUid?: string | null;
      refereeName?: string | null;
      homeClub: Club;
      awayClub: Club;
      isSandbox?: boolean;
    }): Promise<ClubTieRecord | null> => {
      const useSandbox = Boolean(params.isSandbox || !authUser);
      const size = params.teamSize || 5;
      try {
        const tie = await createClubTieRecord(primaryDb, authUser?.uid || 'local-admin', {
          title: params.title,
          matchday: params.matchday,
          teamSize: size,
          competitionType: params.competitionType,
          refereeUid: params.refereeUid,
          refereeName: params.refereeName,
          homeClub: params.homeClub,
          awayClub: params.awayClub,
          allPlayers: leagueState.players,
          isSandbox: useSandbox,
        });
        if (useSandbox) {
          setLocalTieTick((v) => v + 1);
        }
        pushToast('success', `${size}v${size} Tie scheduled: ${tie.homeShortCode} vs ${tie.awayShortCode} (${tie.tieCode})`);
        return tie;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not create Club Tie.');
        return null;
      }
    },
    [authUser, leagueState.players, pushToast]
  );

  const generateLeagueMatchdayTies = useCallback(
    async (params: {
      matchday: number;
      teamSize: TeamFormatSize;
      competitionType: CompetitionCategory;
      refereeUid?: string | null;
      refereeName?: string | null;
    }): Promise<number> => {
      if (leagueState.clubs.length < 2) return 0;
      const clubsList = [...leagueState.clubs];
      const n = clubsList.length;
      const mdIndex = Math.max(0, (Math.round(params.matchday) - 1) % Math.max(1, n - 1));
      const fixed = clubsList[0];
      const rotating = clubsList.slice(1);
      const shifted = [
        ...rotating.slice(mdIndex % rotating.length),
        ...rotating.slice(0, mdIndex % rotating.length),
      ];
      const ordered = [fixed, ...shifted];
      const pairCount = Math.floor(ordered.length / 2);
      const compLabel = getCompetitionLabel(params.competitionType);
      const useSandbox = !authUser;

      const batchItems: Array<{
        title: string;
        matchday: number;
        teamSize?: TeamFormatSize;
        competitionType?: CompetitionCategory;
        refereeUid?: string | null;
        refereeName?: string | null;
        homeClub: Club;
        awayClub: Club;
      }> = [];

      for (let i = 0; i < pairCount; i += 1) {
        const c1 = ordered[i];
        const c2 = ordered[ordered.length - 1 - i];
        if (!c1 || !c2 || c1.id === c2.id) continue;
        const swapHome = (mdIndex + i) % 2 === 1;
        const homeClub = swapHome ? c2 : c1;
        const awayClub = swapHome ? c1 : c2;
        batchItems.push({
          title: `${compLabel} · MD${params.matchday} (${homeClub.shortCode} vs ${awayClub.shortCode})`,
          matchday: params.matchday,
          teamSize: params.teamSize,
          competitionType: params.competitionType,
          refereeUid: params.refereeUid,
          refereeName: params.refereeName,
          homeClub,
          awayClub,
        });
      }

      const created = await createClubTiesBatchRecord(
        primaryDb,
        authUser?.uid || 'local-admin',
        batchItems,
        leagueState.players,
        useSandbox
      );

      if (useSandbox) {
        setLocalTieTick((v) => v + 1);
      }
      pushToast(
        'success',
        `Scheduled ${created.length} ${params.teamSize}v${params.teamSize} club ties across ${compLabel} Matchday ${params.matchday}!`
      );
      return created.length;
    },
    [authUser, leagueState.clubs, leagueState.players, pushToast]
  );

  const assignTieReferee = useCallback(
    async (tie: ClubTieRecord, refereeUid: string | null, refereeName: string | null) => {
      if (!canManageTournaments && !canManageSystem && !tie.isSandbox) {
        pushToast('error', 'Only Admin or Master Admin can assign tie Referees.');
        return;
      }
      try {
        await assignRefereeToClubTie(primaryDb, tie, refereeUid, refereeName);
        if (tie.isSandbox) {
          setLocalTieTick((v) => v + 1);
        }
        pushToast(
          'success',
          refereeName
            ? `Referee ${refereeName} assigned to ${tie.tieCode}.`
            : `Cleared Referee assignment for ${tie.tieCode}.`
        );
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not update tie Referee.');
      }
    },
    [canManageSystem, canManageTournaments, pushToast]
  );

  const deployClubTieLineup = useCallback(
    async (
      tie: ClubTieRecord,
      side: 'home' | 'away',
      input: {
        activePlayerIds: string[];
        benchPlayerId: string | null;
        benchPlayerIds?: string[];
        pairingOrderAwayIds: string[];
      }
    ) => {
      if (!canDeployLineups && !tie.isSandbox) {
        pushToast('error', 'Only Club Captains, Managers, or Admins can deploy match lineups.');
        return;
      }
      const size = tie.teamSize || 5;
      try {
        const { boards } = await deployCaptainTieLineup(
          primaryDb,
          tie,
          side,
          input,
          leagueState.players
        );
        if (tie.isSandbox) {
          setLocalTieTick((v) => v + 1);
        } else {
          loadedTieBoardsRef.current.add(tie.id);
          setTieBoardsById((prev) => ({ ...prev, [tie.id]: boards }));
        }
        if (authUser && !tie.isSandbox) {
          boards.forEach((b) => {
            if (b.homePlayerUid && b.homePlayerUid !== authUser.uid) {
              sendUserNotification({
                recipientUid: b.homePlayerUid,
                senderUid: authUser.uid,
                type: 'MATCH_ASSIGNED',
                title: `Board ${b.boardNumber} Deployed (${tie.tieCode})`,
                message: `Captain deployed you vs ${b.awayPlayerName}. Play and report your H2H score.`,
              }).catch(() => {});
            }
            if (b.awayPlayerUid && b.awayPlayerUid !== authUser.uid) {
              sendUserNotification({
                recipientUid: b.awayPlayerUid,
                senderUid: authUser.uid,
                type: 'MATCH_ASSIGNED',
                title: `Board ${b.boardNumber} Deployed (${tie.tieCode})`,
                message: `Matchup vs ${b.homePlayerName} is live. Report your H2H result in My Matches.`,
              }).catch(() => {});
            }
          });
        }
        pushToast('success', `Lineup & ${size}v${size} H2H boards deployed for ${tie.tieCode}!`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not deploy match lineup.');
      }
    },
    [authUser, canDeployLineups, leagueState.players, pushToast]
  );

  const reportTieBoard = useCallback(
    async (
      tie: ClubTieRecord,
      board: ClubTieBoardRecord,
      homeScore: number,
      awayScore: number,
      proofSummary: string | null
    ) => {
      try {
        const updatedBoard = await reportClubTieBoardScore(
          primaryDb,
          tie,
          board,
          homeScore,
          awayScore,
          proofSummary,
          authUser?.uid || 'local-player'
        );
        if (tie.isSandbox) {
          setLocalTieTick((v) => v + 1);
        } else {
          setTieBoardsById((prev) => ({
            ...prev,
            [tie.id]: (prev[tie.id] || []).map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
          }));
        }
        pushToast('success', `Board ${board.boardNumber} score reported (${homeScore}-${awayScore}).`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to report board score.');
      }
    },
    [authUser?.uid, pushToast]
  );

  const confirmOrDisputeTieBoard = useCallback(
    async (
      tie: ClubTieRecord,
      board: ClubTieBoardRecord,
      action: 'confirm' | 'dispute',
      reason?: string
    ) => {
      try {
        const { updatedBoard } = await confirmOrDisputeClubTieBoard(
          primaryDb,
          tie,
          board,
          action,
          authUser?.uid || 'local-opponent',
          reason
        );
        if (tie.isSandbox) {
          setLocalTieTick((v) => v + 1);
        } else {
          setTieBoardsById((prev) => ({
            ...prev,
            [tie.id]: (prev[tie.id] || []).map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
          }));
        }
        pushToast(
          action === 'confirm' ? 'success' : 'info',
          action === 'confirm'
            ? `Board ${board.boardNumber} confirmed!`
            : `Board ${board.boardNumber} sent to Referee Desk.`
        );
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not update board status.');
      }
    },
    [authUser?.uid, pushToast]
  );

  const resolveTieBoardAsReferee = useCallback(
    async (
      tie: ClubTieRecord,
      board: ClubTieBoardRecord,
      homeScore: number,
      awayScore: number
    ) => {
      const isAssignedTieRef = Boolean(authUser && tie.refereeUid && tie.refereeUid === authUser.uid);
      if (!canActAsReferee && !isAssignedTieRef && !tie.isSandbox) {
        pushToast('error', 'Only Referees or Admins can finalize disputed board scores.');
        return;
      }
      try {
        const { updatedBoard } = await resolveClubTieBoardAsReferee(
          primaryDb,
          tie,
          board,
          homeScore,
          awayScore,
          authUser?.uid || 'local-referee'
        );
        if (tie.isSandbox) {
          setLocalTieTick((v) => v + 1);
        } else {
          setTieBoardsById((prev) => ({
            ...prev,
            [tie.id]: (prev[tie.id] || []).map((b) => (b.id === updatedBoard.id ? updatedBoard : b)),
          }));
        }
        pushToast('success', `Referee locked Board ${board.boardNumber}: ${homeScore}-${awayScore}.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Referee score lock failed.');
      }
    },
    [authUser, canActAsReferee, pushToast]
  );

  const myMatches = useMemo(() => {
    if (!authUser) {
      return allMatchesIndex;
    }
    const mine = allMatchesIndex.filter(
      (m) =>
        m.homeUid === authUser.uid ||
        m.awayUid === authUser.uid ||
        (m.participantUids || []).includes(authUser.uid)
    );
    return mine.length > 0 ? mine : allMatchesIndex.filter((m) => m.isSandbox);
  }, [allMatchesIndex, authUser]);

  const playerTournamentStatsMap = useMemo(() => {
    const mergedMap = new Map<string, TournamentMatchRecord>();
    [...allMatchesIndex, ...selectedMatches].forEach((m) => {
      mergedMap.set(`${m.tournamentId}:${m.id}`, m);
    });
    const standings = computePlayerTournamentStandings(Array.from(mergedMap.values()));
    const map: Record<string, PlayerTournamentStanding> = {};
    standings.forEach((row) => {
      map[row.playerId] = row;
    });
    return map;
  }, [allMatchesIndex, selectedMatches]);

  const disputedMatchesQueue = useMemo(() => {
    if (!authUser) return [];
    return allMatchesIndex.filter((m) => {
      if (m.status !== 'disputed' && m.status !== 'reported') return false;
      if (canActAsReferee || canManageTournaments || canManageSystem) return true;
      const cup = allTournaments.find((t) => t.id === m.tournamentId);
      return cup?.creatorUid === authUser.uid;
    });
  }, [allMatchesIndex, allTournaments, authUser, canActAsReferee, canManageSystem, canManageTournaments]);

  const pendingApprovalsQueue = useMemo(() => {
    if (!authUser) return [];
    return allRegsIndex.filter(({ tournament }) => {
      if (canManageTournaments || canManageSystem) return true;
      return tournament.creatorUid === authUser.uid;
    });
  }, [allRegsIndex, authUser, canManageSystem, canManageTournaments]);

  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const activeBannerAnnouncement = useMemo(
    () => announcements.find((a) => a.active) || null,
    [announcements]
  );

  const value = useMemo<TournamentContextValue>(
    () => ({
      tournaments: combinedCloudTournaments,
      sandboxTournaments,
      allTournaments,
      hasMoreTournaments,
      loadingMoreTournaments,
      loadMoreTournaments,
      selectedTournamentId,
      selectedTournament,
      selectedRegistrations,
      selectedMatches,
      detailLoading,
      myMatches,
      pendingApprovalsQueue,
      disputedMatchesQueue,
      notifications,
      unreadNotifCount,
      hasMoreNotifications,
      loadingMoreNotifications,
      loadMoreNotifications,
      announcements,
      activeBannerAnnouncement,
      createModalOpen,
      setCreateModalOpen,
      openTournamentHub,
      closeTournamentHub,
      preselectedMatchCode,
      clearPreselectedMatchCode,
      createTournament,
      joinTournament,
      decideRegistration,
      startGroupStage,
      autoSetupGroups,
      deployGroupMatches,
      assignClubGroupManual,
      deployManualClubMatch,
      autoProgressStage,
      startKnockoutStage,
      assignPlayerToBracketSlot,
      assignKnockoutBracketSlot,
      saveMatchPlayerPairings,
      reportPlayerLeg,
      confirmOrDisputePlayerLeg,
      resolvePlayerLegAsAdmin,
      updateTournamentConfig,
      adminEnrollClubs,
      adminApproveAllPending,
      adminRemoveClub,
      deleteMatchFromTournament,
      createDemoTournament,
      restoreDemoTournament,
      simulateDemoStage,
      resetTournamentEmergency,
      distributeTournamentPrizes,
      syncSelectedTournamentStats,
      playerTournamentStatsMap,
      submitMatchReport,
      confirmOrDisputeMatch,
      resolveDisputeAsHost,
      removeTournament,
      markNotificationRead,
      markAllNotificationsRead,
      postAnnouncement,
      toggleAnnouncement,
      refreshAllDetails,
      loadMyMatchesFeed,
      loadClubTieBoards,
      allClubTies,
      hasMoreClubTies,
      loadingMoreClubTies,
      loadMoreClubTies,
      tieBoardsById,
      createClubTie,
      generateLeagueMatchdayTies,
      assignTieReferee,
      deployClubTieLineup,
      reportTieBoard,
      confirmOrDisputeTieBoard,
      resolveTieBoardAsReferee,
    }),
    [
      combinedCloudTournaments,
      sandboxTournaments,
      allTournaments,
      hasMoreTournaments,
      loadingMoreTournaments,
      loadMoreTournaments,
      selectedTournamentId,
      selectedTournament,
      selectedRegistrations,
      selectedMatches,
      detailLoading,
      myMatches,
      pendingApprovalsQueue,
      disputedMatchesQueue,
      notifications,
      unreadNotifCount,
      hasMoreNotifications,
      loadingMoreNotifications,
      loadMoreNotifications,
      announcements,
      activeBannerAnnouncement,
      createModalOpen,
      setCreateModalOpen,
      openTournamentHub,
      closeTournamentHub,
      preselectedMatchCode,
      clearPreselectedMatchCode,
      createTournament,
      joinTournament,
      decideRegistration,
      startGroupStage,
      autoSetupGroups,
      deployGroupMatches,
      assignClubGroupManual,
      deployManualClubMatch,
      autoProgressStage,
      startKnockoutStage,
      assignPlayerToBracketSlot,
      assignKnockoutBracketSlot,
      saveMatchPlayerPairings,
      reportPlayerLeg,
      confirmOrDisputePlayerLeg,
      resolvePlayerLegAsAdmin,
      updateTournamentConfig,
      adminEnrollClubs,
      adminApproveAllPending,
      adminRemoveClub,
      deleteMatchFromTournament,
      createDemoTournament,
      restoreDemoTournament,
      simulateDemoStage,
      resetTournamentEmergency,
      distributeTournamentPrizes,
      syncSelectedTournamentStats,
      playerTournamentStatsMap,
      submitMatchReport,
      confirmOrDisputeMatch,
      resolveDisputeAsHost,
      removeTournament,
      markNotificationRead,
      markAllNotificationsRead,
      postAnnouncement,
      toggleAnnouncement,
      refreshAllDetails,
      loadMyMatchesFeed,
      loadClubTieBoards,
      allClubTies,
      hasMoreClubTies,
      loadingMoreClubTies,
      loadMoreClubTies,
      tieBoardsById,
      createClubTie,
      generateLeagueMatchdayTies,
      assignTieReferee,
      deployClubTieLineup,
      reportTieBoard,
      confirmOrDisputeTieBoard,
      resolveTieBoardAsReferee,
    ]
  );

  return <TournamentContext.Provider value={value}>{children}</TournamentContext.Provider>;
}

export function useTournaments() {
  const ctx = useContext(TournamentContext);
  if (!ctx) throw new Error('useTournaments must be used inside TournamentProvider');
  return ctx;
}
