import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  AnnouncementItemRecord,
  AnnouncementTone,
  ClubTieBoardRecord,
  ClubTieRecord,
  CompetitionCategory,
  getCompetitionLabel,
  NotificationItemRecord,
  RegistrationStatus,
  RewardSplit,
  TeamFormatSize,
  TournamentEntryType,
  TournamentFormat,
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRegistrationRecord,
} from '../types/tournament';
import { Club } from '../types/league';
import {
  assignRefereeToClubTie,
  confirmOrDisputeClubTieBoard,
  createClubTieRecord,
  deployCaptainTieLineup,
  fetchClubTieBoards,
  loadLocalTieStore,
  reportClubTieBoardScore,
  resolveClubTieBoardAsReferee,
  subscribeCloudClubTies,
} from '../services/clubTieService';
import {
  adminResolveTournamentMatch,
  assignKnockoutSlot,
  confirmOrDisputeTournamentMatch,
  createTournamentRecord,
  deleteTournamentRecord,
  fetchTournamentDetails,
  generateGroupStageFixtures,
  generateKnockoutBracketMatches,
  loadSandboxStore,
  markNotificationAsRead,
  publishGlobalAnnouncement,
  readCachedCloudTournaments,
  registerPlayerInTournament,
  reportTournamentMatchScore,
  sendUserNotification,
  setAnnouncementActiveState,
  subscribeCloudTournaments,
  subscribeGlobalAnnouncements,
  subscribeUserNotifications,
  updateRegistrationDecision,
} from '../services/tournamentService';
import { db as primaryDb } from '../lib/firebase';
import { useLeague } from './LeagueContext';

interface TournamentContextValue {
  tournaments: TournamentRecord[];
  sandboxTournaments: TournamentRecord[];
  allTournaments: TournamentRecord[];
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
    description?: string;
    organizerName: string;
    format: TournamentFormat;
    competitionType?: CompetitionCategory;
    teamSize?: TeamFormatSize;
    maxSlots: 8 | 16 | 32;
    entryType: TournamentEntryType;
    prizePool?: string;
    rewardSplit: RewardSplit;
    messengerLink?: string;
    whatsappLink?: string;
    discordLink?: string;
    telegramLink?: string;
    isSandbox?: boolean;
  }) => Promise<TournamentRecord | null>;
  joinTournament: (tournament: TournamentRecord, inviteKeyInput?: string) => Promise<boolean>;
  decideRegistration: (
    tournament: TournamentRecord,
    reg: TournamentRegistrationRecord,
    decision: RegistrationStatus
  ) => Promise<void>;
  startGroupStage: (tournament: TournamentRecord) => Promise<void>;
  startKnockoutStage: (tournament: TournamentRecord) => Promise<void>;
  assignPlayerToBracketSlot: (
    tournament: TournamentRecord,
    matchId: string,
    side: 'home' | 'away',
    reg: TournamentRegistrationRecord
  ) => Promise<void>;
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
  allClubTies: ClubTieRecord[];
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

export function TournamentProvider({ children }: { children: React.ReactNode }) {
  const {
    state: leagueState,
    authUser,
    userProfile,
    canManageSystem,
    canManageTournaments,
    canActAsReferee,
    canDeployLineups,
    pushToast,
    setAuthModalOpen,
    setProfileModalOpen,
  } = useLeague();

  const [cloudTournaments, setCloudTournaments] = useState<TournamentRecord[]>(readCachedCloudTournaments);
  const [sandboxStoreTick, setSandboxStoreTick] = useState(0);
  const [localTieTick, setLocalTieTick] = useState(0);
  const [cloudClubTies, setCloudClubTies] = useState<ClubTieRecord[]>([]);
  const [tieBoardsById, setTieBoardsById] = useState<Record<string, ClubTieBoardRecord[]>>({});
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [selectedRegistrations, setSelectedRegistrations] = useState<TournamentRegistrationRecord[]>([]);
  const [selectedMatches, setSelectedMatches] = useState<TournamentMatchRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [preselectedMatchCode, setPreselectedMatchCode] = useState<string | null>(null);

  const [allMatchesIndex, setAllMatchesIndex] = useState<TournamentMatchRecord[]>([]);
  const [allRegsIndex, setAllRegsIndex] = useState<
    Array<{ tournament: TournamentRecord; registration: TournamentRegistrationRecord }>
  >([]);
  const [notifications, setNotifications] = useState<NotificationItemRecord[]>([]);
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

  const allClubTies = useMemo(
    () =>
      [...cloudClubTies, ...localTieStore.ties].sort(
        (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
      ),
    [cloudClubTies, localTieStore.ties]
  );

  const allTournaments = useMemo(
    () =>
      [...cloudTournaments, ...sandboxTournaments].sort(
        (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
      ),
    [cloudTournaments, sandboxTournaments]
  );

  const selectedTournament = useMemo(
    () => allTournaments.find((t) => t.id === selectedTournamentId) || null,
    [allTournaments, selectedTournamentId]
  );

  // Subscribe to Official Cloud Tournaments, Club Ties & Global Announcements when signed in
  useEffect(() => {
    if (!authUser) {
      setCloudTournaments([]);
      setCloudClubTies([]);
      setNotifications([]);
      setAnnouncements([]);
      return;
    }
    const unsubCups = subscribeCloudTournaments(primaryDb, setCloudTournaments);
    const unsubTies = subscribeCloudClubTies(primaryDb, setCloudClubTies);
    const unsubNotifs = subscribeUserNotifications(authUser.uid, setNotifications);
    const unsubAnns = subscribeGlobalAnnouncements(setAnnouncements);
    return () => {
      unsubCups();
      unsubTies();
      unsubNotifs();
      unsubAnns();
    };
  }, [primaryDb, authUser]);

  // Build cross-tournament match & pending approval feed
  const refreshAllDetails = useCallback(async () => {
    const store = loadSandboxStore();
    const collectedMatches: TournamentMatchRecord[] = [];
    const collectedPending: Array<{
      tournament: TournamentRecord;
      registration: TournamentRegistrationRecord;
    }> = [];

    sandboxTournaments.forEach((t) => {
      const mList = (store.matches[t.id] || []).map((m) => ({
        ...m,
        tournamentTitle: t.title,
        isSandbox: true,
      }));
      collectedMatches.push(...mList);
      (store.registrations[t.id] || [])
        .filter((r) => r.status === 'PENDING')
        .forEach((r) => collectedPending.push({ tournament: t, registration: r }));
    });

    if (authUser && cloudTournaments.length > 0) {
      await Promise.all(
        cloudTournaments.slice(0, 12).map(async (t) => {
          try {
            const det = await fetchTournamentDetails(primaryDb, t.id, false);
            det.matches.forEach((m) =>
              collectedMatches.push({ ...m, tournamentTitle: t.title, isSandbox: false })
            );
            det.registrations
              .filter((r) => r.status === 'PENDING')
              .forEach((r) => collectedPending.push({ tournament: t, registration: r }));
          } catch {
            // Skip unreachable detail
          }
        })
      );
    }

    setAllMatchesIndex(collectedMatches);
    setAllRegsIndex(collectedPending);

    // Load Club Tie boards (local + cloud)
    const boardMap: Record<string, ClubTieBoardRecord[]> = {};
    localTieStore.ties.forEach((tie) => {
      boardMap[tie.id] = [...(localTieStore.boards[tie.id] || [])].sort(
        (a, b) => a.boardNumber - b.boardNumber
      );
    });
    if (authUser && cloudClubTies.length > 0) {
      await Promise.all(
        cloudClubTies.slice(0, 12).map(async (tie) => {
          try {
            boardMap[tie.id] = await fetchClubTieBoards(primaryDb, tie.id, false);
          } catch {
            boardMap[tie.id] = [];
          }
        })
      );
    }
    setTieBoardsById(boardMap);
  }, [primaryDb, authUser, cloudClubTies, cloudTournaments, localTieStore.boards, localTieStore.ties, sandboxTournaments]);

  useEffect(() => {
    refreshAllDetails();
  }, [refreshAllDetails]);

  const openTournamentHub = useCallback(
    async (tournamentId: string, initialMatchCode?: string) => {
      const target = allTournaments.find((t) => t.id === tournamentId);
      setSelectedTournamentId(tournamentId);
      if (initialMatchCode) {
        setPreselectedMatchCode(initialMatchCode);
      }
      if (!target) return;
      try {
        setDetailLoading(true);
        const det = await fetchTournamentDetails(primaryDb, target.id, target.isSandbox);
        setSelectedRegistrations(det.registrations);
        setSelectedMatches(det.matches);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not load tournament details.');
      } finally {
        setDetailLoading(false);
      }
    },
    [primaryDb, allTournaments, pushToast]
  );

  const closeTournamentHub = useCallback(() => {
    setSelectedTournamentId(null);
    setPreselectedMatchCode(null);
  }, []);

  const clearPreselectedMatchCode = useCallback(() => setPreselectedMatchCode(null), []);

  const createTournament = useCallback(
    async (input: {
      title: string;
      description?: string;
      organizerName: string;
      format: TournamentFormat;
      competitionType?: CompetitionCategory;
      teamSize?: TeamFormatSize;
      maxSlots: 8 | 16 | 32;
      entryType: TournamentEntryType;
      prizePool?: string;
      rewardSplit: RewardSplit;
      messengerLink?: string;
      whatsappLink?: string;
      discordLink?: string;
      telegramLink?: string;
      isSandbox?: boolean;
    }): Promise<TournamentRecord | null> => {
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
        setCreateModalOpen(false);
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
    [primaryDb, authUser, openTournamentHub, pushToast]
  );

  const joinTournament = useCallback(
    async (tournament: TournamentRecord, inviteKeyInput?: string): Promise<boolean> => {
      if (!tournament.isSandbox && !authUser) {
        setAuthModalOpen(true);
        pushToast('info', 'Please sign in to join Official Tournaments.');
        return false;
      }

      if (tournament.entryType === 'invited' && tournament.inviteKey) {
        const cleaned = (inviteKeyInput || '').trim().toUpperCase();
        if (cleaned !== tournament.inviteKey.toUpperCase()) {
          pushToast('error', 'Invalid Invite Key. Check with the tournament organizer.');
          return false;
        }
      }

      if (authUser && (!userProfile?.inGameName || !userProfile?.inGameUID)) {
        setProfileModalOpen(true);
        pushToast('info', 'Complete your FC Mobile In-Game Name & UID before registering.');
        return false;
      }

      const playerUid = authUser?.uid || `guest-${Date.now().toString(36)}`;
      try {
        await registerPlayerInTournament(primaryDb, tournament, {
          uid: playerUid,
          inGameName: userProfile?.inGameName || authUser?.displayName || 'GuestManager',
          inGameUID: userProfile?.inGameUID || '99001122',
          ovr: userProfile?.ovr || 105,
          clubId: userProfile?.clubId || userProfile?.selectedClubId || 'manchester-united',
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
            title: 'New Cup Registration',
            message: `${userProfile?.inGameName || 'Player'} requested to join ${tournament.title}.`,
            tournamentId: tournament.id,
          });
        }
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast(
          'success',
          tournament.isSandbox
            ? `Joined Sandbox cup "${tournament.title}"!`
            : `Registration submitted! Waiting for host approval.`
        );
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not register for tournament.');
        return false;
      }
    },
    [
      primaryDb,
      authUser,
      openTournamentHub,
      pushToast,
      refreshAllDetails,
      setAuthModalOpen,
      setProfileModalOpen,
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
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox);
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
    [primaryDb, authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const startGroupStage = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox);
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        if (approved.length < 4) {
          pushToast('error', 'Need at least 4 approved players to launch Group Stage.');
          return;
        }
        await generateGroupStageFixtures(primaryDb, tournament, approved);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', 'Group Stage tables & H2H fixtures generated!');
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not generate Group Stage.');
      }
    },
    [primaryDb, openTournamentHub, pushToast, refreshAllDetails]
  );

  const startKnockoutStage = useCallback(
    async (tournament: TournamentRecord) => {
      try {
        const det = await fetchTournamentDetails(primaryDb, tournament.id, tournament.isSandbox);
        const approved = det.registrations.filter((r) => r.status === 'APPROVED');
        if (approved.length < 2) {
          pushToast('error', 'Need at least 2 approved players to seed Knockout Bracket.');
          return;
        }
        await generateKnockoutBracketMatches(primaryDb, tournament, approved, det.matches);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', 'Knockout Bracket generated!');
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not initialize Knockout Bracket.');
      }
    },
    [primaryDb, openTournamentHub, pushToast, refreshAllDetails]
  );

  const assignPlayerToBracketSlot = useCallback(
    async (
      tournament: TournamentRecord,
      matchId: string,
      side: 'home' | 'away',
      reg: TournamentRegistrationRecord
    ) => {
      try {
        await assignKnockoutSlot(primaryDb, tournament, matchId, side, reg);
        if (tournament.isSandbox) setSandboxStoreTick((n) => n + 1);
        await openTournamentHub(tournament.id);
        await refreshAllDetails();
        pushToast('success', `Assigned ${reg.inGameName} to ${side.toUpperCase()} slot.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not assign bracket slot.');
      }
    },
    [primaryDb, openTournamentHub, pushToast, refreshAllDetails]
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
    [primaryDb, authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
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
    [primaryDb, authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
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
    [primaryDb, authUser, openTournamentHub, pushToast, refreshAllDetails, selectedTournamentId]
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
    [primaryDb, pushToast, refreshAllDetails, selectedTournamentId]
  );

  const markNotificationRead = useCallback(async (notifId: string) => {
    await markNotificationAsRead(notifId);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const unread = notifications.filter((n) => !n.read);
    await Promise.all(unread.map((n) => markNotificationAsRead(n.id)));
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
        } else {
          await refreshAllDetails();
        }
        pushToast('success', `${size}v${size} Tie scheduled: ${tie.homeShortCode} vs ${tie.awayShortCode} (${tie.tieCode})`);
        return tie;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not create Club Tie.');
        return null;
      }
    },
    [authUser, leagueState.players, pushToast, refreshAllDetails]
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
      let createdCount = 0;

      for (let i = 0; i < pairCount; i += 1) {
        const c1 = ordered[i];
        const c2 = ordered[ordered.length - 1 - i];
        if (!c1 || !c2 || c1.id === c2.id) continue;
        const swapHome = (mdIndex + i) % 2 === 1;
        const homeClub = swapHome ? c2 : c1;
        const awayClub = swapHome ? c1 : c2;
        await createClubTieRecord(primaryDb, authUser?.uid || 'local-admin', {
          title: `${compLabel} · MD${params.matchday} (${homeClub.shortCode} vs ${awayClub.shortCode})`,
          matchday: params.matchday,
          teamSize: params.teamSize,
          competitionType: params.competitionType,
          refereeUid: params.refereeUid,
          refereeName: params.refereeName,
          homeClub,
          awayClub,
          allPlayers: leagueState.players,
          isSandbox: useSandbox,
        });
        createdCount += 1;
      }

      if (useSandbox) {
        setLocalTieTick((v) => v + 1);
      } else {
        await refreshAllDetails();
      }
      pushToast(
        'success',
        `Scheduled ${createdCount} ${params.teamSize}v${params.teamSize} club ties across ${compLabel} Matchday ${params.matchday}!`
      );
      return createdCount;
    },
    [authUser, leagueState.clubs, leagueState.players, pushToast, refreshAllDetails]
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
        } else {
          await refreshAllDetails();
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
    [canManageSystem, canManageTournaments, pushToast, refreshAllDetails]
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
          await refreshAllDetails();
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
    [authUser, canDeployLineups, leagueState.players, pushToast, refreshAllDetails]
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
        await reportClubTieBoardScore(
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
          await refreshAllDetails();
        }
        pushToast('success', `Board ${board.boardNumber} score reported (${homeScore}-${awayScore}).`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to report board score.');
      }
    },
    [primaryDb, authUser?.uid, pushToast, refreshAllDetails]
  );

  const confirmOrDisputeTieBoard = useCallback(
    async (
      tie: ClubTieRecord,
      board: ClubTieBoardRecord,
      action: 'confirm' | 'dispute',
      reason?: string
    ) => {
      try {
        await confirmOrDisputeClubTieBoard(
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
          await refreshAllDetails();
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
    [primaryDb, authUser?.uid, pushToast, refreshAllDetails]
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
        await resolveClubTieBoardAsReferee(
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
          await refreshAllDetails();
        }
        pushToast('success', `Referee locked Board ${board.boardNumber}: ${homeScore}-${awayScore}.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Referee score lock failed.');
      }
    },
    [authUser, canActAsReferee, pushToast, refreshAllDetails]
  );

  const myMatches = useMemo(() => {
    if (!authUser) {
      return allMatchesIndex;
    }
    const mine = allMatchesIndex.filter(
      (m) => m.homeUid === authUser.uid || m.awayUid === authUser.uid
    );
    return mine.length > 0 ? mine : allMatchesIndex.filter((m) => m.isSandbox);
  }, [allMatchesIndex, authUser]);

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
      tournaments: cloudTournaments,
      sandboxTournaments,
      allTournaments,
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
      startKnockoutStage,
      assignPlayerToBracketSlot,
      submitMatchReport,
      confirmOrDisputeMatch,
      resolveDisputeAsHost,
      removeTournament,
      markNotificationRead,
      markAllNotificationsRead,
      postAnnouncement,
      toggleAnnouncement,
      refreshAllDetails,
      allClubTies,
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
      cloudTournaments,
      sandboxTournaments,
      allTournaments,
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
      announcements,
      activeBannerAnnouncement,
      createModalOpen,
      openTournamentHub,
      closeTournamentHub,
      preselectedMatchCode,
      clearPreselectedMatchCode,
      createTournament,
      joinTournament,
      decideRegistration,
      startGroupStage,
      startKnockoutStage,
      assignPlayerToBracketSlot,
      submitMatchReport,
      confirmOrDisputeMatch,
      resolveDisputeAsHost,
      removeTournament,
      markNotificationRead,
      markAllNotificationsRead,
      postAnnouncement,
      toggleAnnouncement,
      refreshAllDetails,
      allClubTies,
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
