import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { auth, getClientInstanceId, googleProvider } from '../lib/firebase';
import { createInitialSeedState, mergeDemoPlayersIntoState } from '../data/seedData';
import {
  BdfcInGameLeague,
  DatabaseShardDomain,
  DatabaseShardMode,
  DatabaseShardRecord,
  DatabaseShardStatus,
  EMPTY_REVISIONS,
  LeagueRevisions,
  SyncLoaderMetrics,
  UserProfileRecord,
  UserRole,
} from '../types/infrastructure';
import {
  CardTier,
  Club,
  LeagueState,
  MatchImpactSummary,
  NewsItem,
  Player,
  PlayerAuctionRecord,
  Position,
  SigningMode,
  TransferOffer,
} from '../types/league';
import { db as primaryDb } from '../lib/firebase';
import {
  createPlayerAuctionRecord,
  fetchPastAuctionsPage,
  finalizeAuctionStatusRecord,
  loadLocalAuctions,
  placeAuctionBidRecord,
  subscribeCloudAuctions,
} from '../services/auctionService';
import {
  computeMatchSimulation,
  formatMoney,
  getClubBenchIds,
  getClubRosterIds,
  getClubSquadCount,
  MAX_ACTIVE_SIZE,
  MAX_BENCH_SIZE,
  MAX_SQUAD_SIZE,
  QUICK_RELEASE_RATE,
  STARTING_BUDGET,
} from '../utils/leagueEngine';
import { roundMoney, sanitizePlayerPhotoUrl } from '../utils/validation';
import {
  getFirestoreForShard,
  getStoredActiveShardId,
  isWorkspaceRoutableShard,
  loadCachedShards,
  pingDatabaseShard,
  PRIMARY_SHARD,
  registerDatabaseShard,
  removeDatabaseShard,
  setStoredActiveShardId,
  subscribeDatabaseShards,
  updateDatabaseShardStatus,
} from '../services/dbCluster';
import {
  readCachedLeague,
  updateCachedLeagueState,
  writeCachedLeague,
} from '../services/offlineCache';
import {
  canAccessAdminMatchEngine,
  canActAsReferee,
  canDeployClubLineup,
  canManageClubsAndTransfers,
  canManageClusterAndRbac,
  canManageTournamentsAndPlayers,
  canManageTransferWindow,
  getCachedUserProfileLocal,
  resolveAndSyncUserRole,
  updateUserCompetitiveProfile,
} from '../services/rbacService';
import { DocumentSnapshot, Firestore } from 'firebase/firestore';
import {
  bumpRevisions,
  diffChangedSubcollections,
  fetchCloudLeague,
  fetchLeagueSubcollectionsDelta,
  getLeagueDocId,
  saveFullLeagueToCloud,
  subscribeLeaguePushMeta,
  syncAdminPlayerCreate,
  syncClubLineup,
  syncClubOwnershipUpdate,
  syncDemoPlayersBatch,
  syncLeagueSettings,
  syncMatchResult,
  syncNewOffer,
  syncOfferRejection,
  syncPlayerListing,
  syncPlayerPhoto,
  syncTransferExecution,
  syncWindowNews,
} from '../services/firestoreSync';
import { ClubPodSyncResult } from '../services/clubShardSync';

const STORAGE_KEY = 'bd_fc_pro_league_state_v5_16clubs_7squad_5000bdt';
const DEMO_SEED_FLAG_KEY = 'bd_fc_pro_demo_players_v1';

function isValid16ClubLeague(s: LeagueState | null | undefined): s is LeagueState {
  return Boolean(
    s &&
      Array.isArray(s.clubs) &&
      s.clubs.length === 16 &&
      s.clubs.some((c) => c.id === 'manchester-united') &&
      s.clubs.some((c) => c.id === 'psg') &&
      Array.isArray(s.players)
  );
}

function normalizeLegacyClubBudgets(s: LeagueState): LeagueState {
  let changed = false;
  const clubs = s.clubs.map((club) => {
    const benchIds = getClubBenchIds(club);
    const isUntouchedLegacy =
      !club.ownerUid &&
      club.activePlayerIds.length === 0 &&
      benchIds.length === 0 &&
      !club.played &&
      club.budget <= 150;
    if (!isUntouchedLegacy) return club;
    changed = true;
    return { ...club, budget: STARTING_BUDGET };
  });
  return changed ? { ...s, clubs } : s;
}

function hydrateMissingDemoPlayersOnce(s: LeagueState): LeagueState {
  if (s.players.length > 0) return s;
  try {
    if (window.localStorage.getItem(DEMO_SEED_FLAG_KEY) === '1') {
      return s;
    }
    const merged = mergeDemoPlayersIntoState(s);
    window.localStorage.setItem(DEMO_SEED_FLAG_KEY, '1');
    return merged.nextState;
  } catch {
    return mergeDemoPlayersIntoState(s).nextState;
  }
}

export interface ToastNotice {
  id: string;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface ActionResult {
  ok: boolean;
  message: string;
}

interface LeagueContextValue {
  state: LeagueState;
  userClub: Club;
  authUser: User | null;
  authReady: boolean;
  userProfile: UserProfileRecord | null;
  userRole: UserRole;
  cloudSynced: boolean;
  cloudBusy: boolean;
  shards: DatabaseShardRecord[];
  activeShard: DatabaseShardRecord;
  activeDb: Firestore;
  syncLoader: SyncLoaderMetrics;
  podSyncResults: ClubPodSyncResult[];
  syncAllPodsNow: () => Promise<ClubPodSyncResult[]>;
  toasts: ToastNotice[];
  pushToast: (tone: ToastNotice['tone'], message: string) => void;
  dismissToast: (id: string) => void;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  profileModalOpen: boolean;
  setProfileModalOpen: (open: boolean) => void;
  needsProfileSetup: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<{ ok: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ ok: boolean; error?: string }>;
  saveCompetitiveProfile: (input: {
    displayName?: string;
    accountType: 'player' | 'publisher' | 'admin';
    bdfcLeague?: BdfcInGameLeague | null;
    inGameName: string;
    inGameUID: string;
    ovr: number;
    starRating?: number | null;
    winRate?: number | null;
    playerPrice?: number | null;
    photoUrl?: string | null;
    clubId: string;
    fbUrl?: string;
    whatsappNumber?: string;
    leagueName?: string;
    leagueMessengerGroupLink?: string;
  }) => Promise<boolean>;
  signOutAccount: () => Promise<void>;
  saveLeagueToCloudNow: () => Promise<void>;
  forceRefreshFromCloud: () => Promise<void>;
  switchActiveShard: (shardId: string) => Promise<void>;
  addDatabaseShard: (input: {
    shardId: string;
    name: string;
    domain: DatabaseShardDomain;
    mode: DatabaseShardMode;
    status: DatabaseShardStatus;
    databaseId: string;
    projectId: string;
    apiKey?: string;
    authDomain?: string;
    appId?: string;
    region?: string;
    priority?: number;
  }) => Promise<boolean>;
  toggleShardStatus: (shardId: string, status: DatabaseShardStatus) => Promise<void>;
  deleteDatabaseShard: (shardId: string) => Promise<void>;
  testShardConnection: (shard: DatabaseShardRecord) => Promise<{ reachable: boolean; latencyMs: number; note: string }>;
  canSimulateMatches: boolean;
  canManageTournaments: boolean;
  canToggleWindow: boolean;
  canManageClubOps: boolean;
  canDeployLineups: boolean;
  canActAsReferee: boolean;
  canManageSystem: boolean;
  setUserClubId: (clubId: string) => void;
  buyOrClaimClub: (clubId: string, acquisitionFee?: number) => ActionResult;
  delegateClubCaptain: (
    clubId: string,
    mode: 'MANAGER' | 'SQUAD_PLAYER',
    playerId: string,
    captainUid?: string | null
  ) => ActionResult;
  adminAddPlayerToPool: (input: {
    name: string;
    shortName: string;
    ovr: number;
    starRating?: number | null;
    winRate?: number | null;
    position: Position;
    nationality: string;
    marketValue: number;
    tier: CardTier;
    clubId: string | null;
    linkedUid?: string | null;
    photoUrl?: string | null;
    signingMode?: SigningMode;
    fixedPrice?: number | null;
  }) => ActionResult;
  updatePlayerSigningMode: (
    playerId: string,
    signingMode: SigningMode,
    fixedPrice?: number | null
  ) => ActionResult;
  updatePlayerPhoto: (playerId: string, photoUrl: string | null) => ActionResult;
  signIntoClubAsPlayer: (input: {
    clubId: string;
    name: string;
    position: Position;
    ovr: number;
    nationality?: string;
    slotPreference?: 'AUTO' | 'ACTIVE' | 'BENCH';
  }) => ActionResult;
  adminAssignPlayerToClub: (playerId: string, targetClubId: string | null) => ActionResult;
  setCaptain: (clubId: string, playerId: string) => ActionResult;
  swapBenchWithActive: (clubId: string, activePlayerId: string, benchPlayerId?: string) => ActionResult;
  promoteBenchToActive: (clubId: string, benchPlayerId?: string) => ActionResult;
  moveActiveToBench: (clubId: string, activePlayerId: string) => ActionResult;
  toggleListForSale: (playerId: string, askingPrice?: number) => ActionResult;
  quickReleasePlayer: (playerId: string) => ActionResult;
  signFreeAgent: (playerId: string) => ActionResult;
  auctions: PlayerAuctionRecord[];
  pastAuctions: PlayerAuctionRecord[];
  hasMorePastAuctions: boolean;
  loadingPastAuctions: boolean;
  loadPastAuctions: (reset?: boolean) => Promise<void>;
  postPlayerAuction: (input: {
    playerId: string;
    startingPrice: number;
    minIncrement: number;
    endsAtLabel?: string;
  }) => Promise<ActionResult>;
  placeAuctionBid: (auctionId: string, bidAmount: number) => Promise<ActionResult>;
  closePlayerAuction: (auctionId: string, decision: 'SOLD' | 'CANCELLED') => Promise<ActionResult>;
  sendTransferOffer: (playerId: string, offerAmount: number) => ActionResult;
  respondToOffer: (offerId: string, decision: 'ACCEPTED' | 'REJECTED') => ActionResult;
  toggleTransferWindow: () => void;
  recordMatchResult: (params: {
    matchId?: string;
    matchday: number;
    homeClubId: string;
    awayClubId: string;
    homeScore: number;
    awayScore: number;
    homeGoalScorerIds: string[];
    awayGoalScorerIds: string[];
  }) => { ok: boolean; message: string; impact?: MatchImpactSummary };
  loadDemoPlayers: () => ActionResult;
  resetDemoData: () => Promise<void>;
}

const LeagueContext = createContext<LeagueContextValue | null>(null);

function loadLocalState(): LeagueState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(DEMO_SEED_FLAG_KEY, '1');
      return createInitialSeedState();
    }
    const parsed = JSON.parse(raw) as LeagueState;
    if (!isValid16ClubLeague(parsed)) {
      window.localStorage.setItem(DEMO_SEED_FLAG_KEY, '1');
      return createInitialSeedState();
    }
    return hydrateMissingDemoPlayersOnce(normalizeLegacyClubBudgets(parsed));
  } catch {
    return createInitialSeedState();
  }
}

export function LeagueProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<LeagueState>(loadLocalState);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [roleReady, setRoleReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileRecord | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [shards, setShards] = useState<DatabaseShardRecord[]>(loadCachedShards);
  const [activeShardId, setActiveShardId] = useState<string>(getStoredActiveShardId);
  const [podSyncResults, setPodSyncResults] = useState<ClubPodSyncResult[]>([]);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [cloudAuctions, setCloudAuctions] = useState<PlayerAuctionRecord[]>([]);
  const [pastAuctions, setPastAuctions] = useState<PlayerAuctionRecord[]>([]);
  const [pastAuctionsCursor, setPastAuctionsCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMorePastAuctions, setHasMorePastAuctions] = useState(true);
  const [loadingPastAuctions, setLoadingPastAuctions] = useState(false);
  const [localAuctionsTick, setLocalAuctionsTick] = useState(0);

  const auctions = useMemo(() => {
    void localAuctionsTick;
    const localList = loadLocalAuctions();
    return [...cloudAuctions, ...localList].sort(
      (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
    );
  }, [cloudAuctions, localAuctionsTick]);

  const [syncLoader, setSyncLoader] = useState<SyncLoaderMetrics>({
    cacheSource: 'LOCAL_STORAGE',
    activeShardId: getStoredActiveShardId(),
    connectedShards: loadCachedShards().length,
    lastPushAt: null,
    avoidedReadsCount: 0,
    revisions: { ...EMPTY_REVISIONS },
    listenerActive: false,
  });

  const stateRef = useRef(state);
  stateRef.current = state;
  const revisionsRef = useRef<LeagueRevisions>({ ...EMPTY_REVISIONS });
  const saveInFlightRef = useRef(false);

  const activeShard = useMemo(
    () =>
      shards.find(
        (s) =>
          s.shardId === activeShardId &&
          s.status !== 'STANDBY' &&
          isWorkspaceRoutableShard(s)
      ) || PRIMARY_SHARD,
    [activeShardId, shards]
  );

  const activeDb = useMemo(() => getFirestoreForShard(activeShard), [activeShard]);

  const userRole: UserRole = useMemo(() => {
    if (!authUser) return 'PLAYER';
    return userProfile?.role || 'PLAYER';
  }, [authUser, userProfile]);

  const canSimulateMatches = Boolean(authUser && canAccessAdminMatchEngine(userRole));
  const canManageTournaments = Boolean(authUser && canManageTournamentsAndPlayers(userRole));
  const canToggleWindow = Boolean(authUser && canManageTransferWindow(userRole));
  const canManageClubOps = Boolean(authUser && canManageClubsAndTransfers(userRole));
  const canDeployLineups = Boolean(authUser && canDeployClubLineup(userRole));
  const canActAsRefereeFlag = Boolean(authUser && canActAsReferee(userRole));
  const canManageSystem = Boolean(authUser && canManageClusterAndRbac(userRole));

  const pushToast = useCallback((tone: ToastNotice['tone'], message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const getCacheKey = useCallback(
    (uid?: string | null) => {
      const scope = uid ? getLeagueDocId(uid) : 'guest-local';
      return `v5:${activeShard.shardId}:${scope}`;
    },
    [activeShard.shardId]
  );

  // Instant IndexedDB hydration on mount / shard switch
  useEffect(() => {
    let cancelled = false;
    const key = getCacheKey(authUser?.uid);
    readCachedLeague(key).then((cached) => {
      if (cancelled || !cached || !isValid16ClubLeague(cached.state)) return;
      setState(hydrateMissingDemoPlayersOnce(normalizeLegacyClubBudgets(cached.state)));
      revisionsRef.current = cached.revisions;
      setSyncLoader((prev) => ({
        ...prev,
        cacheSource: 'INDEXED_DB',
        activeShardId: activeShard.shardId,
        revisions: cached.revisions,
        avoidedReadsCount: prev.avoidedReadsCount + 5,
      }));
    });
    return () => {
      cancelled = true;
    };
  }, [activeShard.shardId, authUser?.uid, getCacheKey]);

  // Persist locally to localStorage + IndexedDB on every state update
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
    const key = getCacheKey(authUser?.uid);
    updateCachedLeagueState(key, activeShard.shardId, state, revisionsRef.current).catch(() => {});
  }, [activeShard.shardId, authUser?.uid, getCacheKey, state]);

  // Listen to Firebase Auth state changes and resolve database-backed RBAC role
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);

      if (!user) {
        setUserProfile(null);
        setRoleReady(false);
        setCloudSynced(false);
        setSyncLoader((prev) => ({ ...prev, listenerActive: false }));
        return;
      }

      setRoleReady(false);
      const cachedProf = getCachedUserProfileLocal(user.uid);
      if (cachedProf) {
        setUserProfile(cachedProf);
      }

      try {
        const resolved = await resolveAndSyncUserRole(user, stateRef.current.userClubId);
        setUserProfile(resolved);
        if (resolved.assignedClubId) {
          setState((prev) => ({ ...prev, userClubId: resolved.assignedClubId! }));
        }
      } catch (err) {
        console.error(err);
      } finally {
        setRoleReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Subscribe to Active Live Player Auctions
  useEffect(() => {
    if (!authReady || !authUser) {
      setCloudAuctions([]);
      setPastAuctions([]);
      setPastAuctionsCursor(null);
      setHasMorePastAuctions(true);
      return;
    }
    return subscribeCloudAuctions(primaryDb, setCloudAuctions);
  }, [authReady, authUser]);

  const loadPastAuctions = useCallback(
    async (reset = false) => {
      if (!authUser || loadingPastAuctions) return;
      if (!reset && !hasMorePastAuctions) return;
      setLoadingPastAuctions(true);
      try {
        const isAdminUser = canManageSystem || canManageTournaments;
        const page = await fetchPastAuctionsPage(
          primaryDb,
          authUser.uid,
          isAdminUser,
          reset ? null : pastAuctionsCursor
        );
        setPastAuctions((prev) => {
          const base = reset ? [] : prev;
          const map = new Map<string, PlayerAuctionRecord>();
          [...base, ...page.items].forEach((a) => map.set(a.id, a));
          return Array.from(map.values());
        });
        setPastAuctionsCursor(page.lastDoc);
        setHasMorePastAuctions(page.hasMore);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not load auction history.');
      } finally {
        setLoadingPastAuctions(false);
      }
    },
    [
      authUser,
      canManageSystem,
      canManageTournaments,
      hasMorePastAuctions,
      loadingPastAuctions,
      pastAuctionsCursor,
      pushToast,
    ]
  );

  // Subscribe to multi-database shard registry (only after server role is verified)
  useEffect(() => {
    if (!authReady || !authUser || !roleReady) return;
    const isVerifiedAdmin = Boolean(
      userProfile?.role === 'SUPER_ADMIN' && authUser.emailVerified
    );
    const unsubscribe = subscribeDatabaseShards(isVerifiedAdmin, (nextShards) => {
      setShards(nextShards);
      setSyncLoader((prev) => ({
        ...prev,
        connectedShards: nextShards.length,
      }));
    });
    return unsubscribe;
  }, [authReady, authUser, roleReady, userProfile?.role]);

  // Single push-driven listener on root `leagues/{leagueId}` doc:
  // Zero polling, zero repeated full-collection queries — only fetches changed subcollections!
  useEffect(() => {
    if (!authReady || !authUser) return;

    const uid = authUser.uid;
    const cacheKey = getCacheKey(uid);
    let cancelled = false;
    let initialSnapshotHandled = false;

    const unsubscribe = subscribeLeaguePushMeta(
      uid,
      activeDb,
      async (meta) => {
        if (cancelled || saveInFlightRef.current) return;
        setSyncLoader((prev) => ({
          ...prev,
          listenerActive: true,
          activeShardId: activeShard.shardId,
          connectedShards: shards.length,
        }));

        if (!meta) {
          setCloudSynced(false);
          return;
        }

        // Ignore self-writes from this same browser tab (already applied locally & cached)
        if (meta.lastClientId && meta.lastClientId === getClientInstanceId() && initialSnapshotHandled) {
          revisionsRef.current = meta.revisions;
          setCloudSynced(true);
          setSyncLoader((prev) => ({
            ...prev,
            revisions: meta.revisions,
            lastPushAt: Date.now(),
            avoidedReadsCount: prev.avoidedReadsCount + 5,
          }));
          return;
        }

        const cachedSnap = await readCachedLeague(cacheKey);
        if (cancelled) return;

        // If no valid 16-club local IndexedDB cache yet, perform single full fetch and seed cache
        if (!cachedSnap || !isValid16ClubLeague(cachedSnap.state)) {
          try {
            setCloudBusy(true);
            const cloud = await fetchCloudLeague(uid, activeDb);
            if (cancelled) return;
            if (cloud && isValid16ClubLeague(cloud.state)) {
              revisionsRef.current = cloud.meta.revisions;
              setState(cloud.state);
              setCloudSynced(true);
              await writeCachedLeague({
                cacheKey,
                shardId: activeShard.shardId,
                revisions: cloud.meta.revisions,
                updatedAt: Date.now(),
                state: cloud.state,
              });
              setSyncLoader((prev) => ({
                ...prev,
                cacheSource: 'CLOUD_PUSH',
                revisions: cloud.meta.revisions,
                lastPushAt: Date.now(),
              }));
            }
          } catch (err) {
            console.error(err);
          } finally {
            if (!cancelled) setCloudBusy(false);
            initialSnapshotHandled = true;
          }
          return;
        }

        initialSnapshotHandled = true;
        const changedKeys = diffChangedSubcollections(cachedSnap.revisions, meta.revisions);
        const rootMetaChanged =
          cachedSnap.state.currentMatchday !== meta.currentMatchday ||
          cachedSnap.state.transferWindowOpen !== meta.transferWindowOpen ||
          cachedSnap.state.userClubId !== meta.userClubId ||
          cachedSnap.state.seasonName !== meta.seasonName;

        // If revisions match local IndexedDB cache, serve from cache with ZERO subcollection reads!
        if (changedKeys.length === 0 && !rootMetaChanged) {
          revisionsRef.current = meta.revisions;
          setCloudSynced(true);
          setSyncLoader((prev) => ({
            ...prev,
            cacheSource: 'INDEXED_DB',
            revisions: meta.revisions,
            avoidedReadsCount: prev.avoidedReadsCount + 5,
          }));
          return;
        }

        // Only load the specific subcollections that actually changed in Firestore!
        try {
          setCloudBusy(true);
          const mergedState = await fetchLeagueSubcollectionsDelta(
            uid,
            activeDb,
            changedKeys,
            meta,
            cachedSnap.state
          );
          if (cancelled) return;
          revisionsRef.current = meta.revisions;
          setState(mergedState);
          setCloudSynced(true);
          await writeCachedLeague({
            cacheKey,
            shardId: activeShard.shardId,
            revisions: meta.revisions,
            updatedAt: Date.now(),
            state: mergedState,
          });
          const avoided = 5 - changedKeys.length;
          setSyncLoader((prev) => ({
            ...prev,
            cacheSource: 'CLOUD_PUSH',
            revisions: meta.revisions,
            lastPushAt: Date.now(),
            avoidedReadsCount: prev.avoidedReadsCount + Math.max(0, avoided),
          }));
        } catch (err) {
          console.error(err);
        } finally {
          if (!cancelled) setCloudBusy(false);
        }
      },
      (err) => {
        console.error(err);
        setSyncLoader((prev) => ({ ...prev, listenerActive: false }));
      }
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [activeDb, activeShard.shardId, authReady, authUser, getCacheKey, shards.length]);

  const userClub = useMemo(() => {
    const preferredId = userProfile?.assignedClubId || state.userClubId;
    return state.clubs.find((c) => c.id === preferredId) || state.clubs[0];
  }, [state.clubs, state.userClubId, userProfile?.assignedClubId]);

  const hydrateAfterAuthUser = useCallback(
    async (user: User) => {
      const resolved = await resolveAndSyncUserRole(user, stateRef.current.userClubId);
      setUserProfile(resolved);
      setRoleReady(true);
      const existing = await fetchCloudLeague(user.uid, activeDb);
      const cacheKey = getCacheKey(user.uid);
      if (existing && isValid16ClubLeague(existing.state)) {
        revisionsRef.current = existing.meta.revisions;
        setState(existing.state);
        setCloudSynced(true);
        await writeCachedLeague({
          cacheKey,
          shardId: activeShard.shardId,
          revisions: existing.meta.revisions,
          updatedAt: Date.now(),
          state: existing.state,
        });
        pushToast(
          'success',
          `Signed in as ${user.displayName || user.email} (${resolved.role.replace('_', ' ')}).`
        );
      } else {
        const seedOrCurrent = isValid16ClubLeague(stateRef.current)
          ? stateRef.current
          : createInitialSeedState();
        setState(seedOrCurrent);
        saveInFlightRef.current = true;
        try {
          const nextRev = await saveFullLeagueToCloud(
            user.uid,
            seedOrCurrent,
            activeDb,
            activeShard.shardId,
            revisionsRef.current
          );
          revisionsRef.current = nextRev;
          setCloudSynced(true);
          await writeCachedLeague({
            cacheKey,
            shardId: activeShard.shardId,
            revisions: nextRev,
            updatedAt: Date.now(),
            state: seedOrCurrent,
          });
        } finally {
          saveInFlightRef.current = false;
        }
        pushToast(
          'success',
          `Signed in (${resolved.role.replace('_', ' ')}) & synced 16 clubs to bd-fc-pro-1.`
        );
      }
    },
    [activeDb, activeShard.shardId, getCacheKey, pushToast]
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      setCloudBusy(true);
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        await hydrateAfterAuthUser(cred.user);
        setAuthModalOpen(false);
      }
    } catch (error) {
      console.error(error);
      pushToast('error', 'Google sign-in was cancelled or blocked.');
    } finally {
      setCloudBusy(false);
    }
  }, [hydrateAfterAuthUser, pushToast]);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not yet enabled in Firebase Console -> Authentication -> Sign-in method. Please enable it or use Google Sign-In.';
    }
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Invalid email or password.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters.';
    }
    return err instanceof Error ? err.message : 'Authentication failed.';
  };

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        setCloudBusy(true);
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        if (cred.user) {
          await hydrateAfterAuthUser(cred.user);
          setAuthModalOpen(false);
        }
        return { ok: true };
      } catch (err) {
        const msg = mapAuthError(err);
        pushToast('error', msg);
        return { ok: false, error: msg };
      } finally {
        setCloudBusy(false);
      }
    },
    [hydrateAfterAuthUser, pushToast]
  );

  const signUpWithEmail = useCallback(
    async (
      email: string,
      password: string,
      displayName: string
    ): Promise<{ ok: boolean; error?: string }> => {
      try {
        setCloudBusy(true);
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (cred.user) {
          if (displayName.trim()) {
            await updateProfile(cred.user, { displayName: displayName.trim() });
          }
          await hydrateAfterAuthUser(cred.user);
          setAuthModalOpen(false);
          setProfileModalOpen(true);
        }
        return { ok: true };
      } catch (err) {
        const msg = mapAuthError(err);
        pushToast('error', msg);
        return { ok: false, error: msg };
      } finally {
        setCloudBusy(false);
      }
    },
    [hydrateAfterAuthUser, pushToast]
  );

  const resetPassword = useCallback(
    async (email: string): Promise<{ ok: boolean; error?: string }> => {
      const cleanEmail = email.trim();
      if (!cleanEmail) {
        const msg = 'Enter your email address first to receive a password reset link.';
        return { ok: false, error: msg };
      }
      try {
        setCloudBusy(true);
        await sendPasswordResetEmail(auth, cleanEmail);
        pushToast('success', `Password reset link sent to ${cleanEmail}.`);
        return { ok: true };
      } catch (err) {
        const msg = mapAuthError(err);
        pushToast('error', msg);
        return { ok: false, error: msg };
      } finally {
        setCloudBusy(false);
      }
    },
    [pushToast]
  );

  const saveCompetitiveProfile = useCallback(
    async (input: {
      displayName?: string;
      accountType: 'player' | 'publisher' | 'admin';
      bdfcLeague?: BdfcInGameLeague | null;
      inGameName: string;
      inGameUID: string;
      ovr: number;
      starRating?: number | null;
      winRate?: number | null;
      playerPrice?: number | null;
      photoUrl?: string | null;
      clubId: string;
      fbUrl?: string;
      whatsappNumber?: string;
      leagueName?: string;
      leagueMessengerGroupLink?: string;
    }): Promise<boolean> => {
      if (!authUser) {
        setAuthModalOpen(true);
        return false;
      }
      try {
        setCloudBusy(true);
        const updated = await updateUserCompetitiveProfile(authUser.uid, userProfile, input);
        setUserProfile(updated);

        // Mirror updated card identity onto any player card linked to this user in Clubs / Market
        const linkedPlayer = state.players.find((p) => p.linkedUid === authUser.uid);
        if (linkedPlayer) {
          const syncedPlayer: Player = {
            ...linkedPlayer,
            name: (updated.displayName || updated.inGameName || linkedPlayer.name).slice(0, 50),
            shortName: (updated.inGameName || linkedPlayer.shortName).slice(0, 18),
            ovr: updated.ovr ?? linkedPlayer.ovr,
            starRating: updated.starRating ?? linkedPlayer.starRating ?? null,
            winRate: updated.winRate ?? linkedPlayer.winRate ?? null,
            marketValue: updated.playerPrice ?? linkedPlayer.marketValue,
            photoUrl:
              input.photoUrl !== undefined
                ? updated.photoUrl ?? null
                : linkedPlayer.photoUrl ?? null,
          };
          const nextRevs = bumpRevisions(revisionsRef.current, ['players']);
          revisionsRef.current = nextRevs;
          setState((prev) => ({
            ...prev,
            players: prev.players.map((p) => (p.id === linkedPlayer.id ? syncedPlayer : p)),
          }));
          if (activeShard.status !== 'READ_ONLY') {
            syncTransferExecution(
              authUser.uid,
              { clubs: [], player: syncedPlayer, nextRevisions: nextRevs },
              activeDb
            ).catch(console.error);
          }
        }

        setProfileModalOpen(false);
        pushToast('success', 'Competitive profile & player card saved!');
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Could not save competitive profile.');
        return false;
      } finally {
        setCloudBusy(false);
      }
    },
    [activeDb, activeShard.status, authUser, pushToast, state.players, userProfile]
  );

  const needsProfileSetup = Boolean(
    authUser && (!userProfile || !userProfile.profileCompleted || !userProfile.inGameName || !userProfile.inGameUID)
  );

  const signOutAccount = useCallback(async () => {
    try {
      await signOut(auth);
      setUserProfile(null);
      setCloudSynced(false);
      pushToast('info', 'Signed out. Offline cache remains available locally.');
    } catch {
      pushToast('error', 'Sign-out failed.');
    }
  }, [pushToast]);

  const syncAllPodsNow = useCallback(async (): Promise<ClubPodSyncResult[]> => {
    setPodSyncResults([]);
    pushToast('info', 'All 16 clubs are currently synced directly on bd-fc-pro-1.');
    return [];
  }, [pushToast]);

  const syncTouchedClubsToPods = useCallback(
    (_clubsToSync: Club[], _playersSnapshot: Player[]) => {
      // Single-DB mode: all club updates already persist directly to bd-fc-pro-1
    },
    []
  );

  const saveLeagueToCloudNow = useCallback(async () => {
    if (!authUser) {
      await signInWithGoogle();
      return;
    }
    if (activeShard.status === 'READ_ONLY') {
      pushToast('error', `${activeShard.name} is set to READ-ONLY.`);
      return;
    }
    saveInFlightRef.current = true;
    try {
      setCloudBusy(true);
      const nextRev = await saveFullLeagueToCloud(
        authUser.uid,
        stateRef.current,
        activeDb,
        activeShard.shardId,
        revisionsRef.current
      );
      revisionsRef.current = nextRev;
      setCloudSynced(true);
      await writeCachedLeague({
        cacheKey: getCacheKey(authUser.uid),
        shardId: activeShard.shardId,
        revisions: nextRev,
        updatedAt: Date.now(),
        state: stateRef.current,
      });
      setSyncLoader((prev) => ({
        ...prev,
        cacheSource: 'CLOUD_PUSH',
        revisions: nextRev,
        lastPushAt: Date.now(),
      }));
      pushToast('success', `League synced to ${activeShard.name}.`);
    } catch (error) {
      console.error(error);
      pushToast('error', 'Failed to sync league to Cloud Firestore.');
    } finally {
      saveInFlightRef.current = false;
      setCloudBusy(false);
    }
  }, [activeDb, activeShard.name, activeShard.shardId, activeShard.status, authUser, getCacheKey, pushToast, signInWithGoogle]);

  const forceRefreshFromCloud = useCallback(async () => {
    if (!authUser) {
      pushToast('info', 'Sign in with Google to pull latest cloud state.');
      return;
    }
    try {
      setCloudBusy(true);
      const cloud = await fetchCloudLeague(authUser.uid, activeDb);
      if (cloud && isValid16ClubLeague(cloud.state)) {
        revisionsRef.current = cloud.meta.revisions;
        setState(cloud.state);
        setCloudSynced(true);
        await writeCachedLeague({
          cacheKey: getCacheKey(authUser.uid),
          shardId: activeShard.shardId,
          revisions: cloud.meta.revisions,
          updatedAt: Date.now(),
          state: cloud.state,
        });
        setSyncLoader((prev) => ({
          ...prev,
          cacheSource: 'CLOUD_PUSH',
          revisions: cloud.meta.revisions,
          lastPushAt: Date.now(),
        }));
        pushToast('success', `Refreshed local cache from ${activeShard.name}.`);
      } else {
        pushToast('info', `No 16-club cloud workspace yet on ${activeShard.name}.`);
      }
    } catch (error) {
      console.error(error);
      pushToast('error', 'Could not refresh from Firestore.');
    } finally {
      setCloudBusy(false);
    }
  }, [activeDb, activeShard.name, activeShard.shardId, authUser, getCacheKey, pushToast]);

  const switchActiveShard = useCallback(
    async (shardId: string) => {
      const target = shards.find((s) => s.shardId === shardId);
      if (!target) return;
      if (!isWorkspaceRoutableShard(target)) {
        pushToast(
          'info',
          `${target.name} is a dedicated 4-Club Storage Pod. Core auth workspace stays on ${PRIMARY_SHARD.name}.`
        );
        return;
      }
      if (target.status === 'STANDBY') {
        pushToast('error', `${target.name} is on STANDBY. Set status to ACTIVE first.`);
        return;
      }
      setActiveShardId(shardId);
      setStoredActiveShardId(shardId);
      setCloudSynced(false);
      setSyncLoader((prev) => ({
        ...prev,
        activeShardId: shardId,
      }));
      pushToast('info', `Switched active database shard to ${target.name} (${target.databaseId}).`);
    },
    [pushToast, shards]
  );

  const addDatabaseShard = useCallback(
    async (input: {
      shardId: string;
      name: string;
      domain: DatabaseShardDomain;
      mode: DatabaseShardMode;
      status: DatabaseShardStatus;
      databaseId: string;
      projectId: string;
      apiKey?: string;
      authDomain?: string;
      appId?: string;
      region?: string;
      priority?: number;
    }): Promise<boolean> => {
      if (!authUser || !canManageSystem) {
        pushToast('error', 'Only Super Admin can register new database shards.');
        return false;
      }
      try {
        const created = await registerDatabaseShard(authUser.uid, input);
        pushToast('success', `Registered database shard "${created.name}".`);
        return true;
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to register database shard.');
        return false;
      }
    },
    [authUser, canManageSystem, pushToast]
  );

  const toggleShardStatus = useCallback(
    async (shardId: string, status: DatabaseShardStatus) => {
      if (!authUser || !canManageSystem) {
        pushToast('error', 'Only Super Admin can modify shard status.');
        return;
      }
      try {
        await updateDatabaseShardStatus(shardId, status);
        pushToast('info', `Shard ${shardId} marked as ${status}.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to update shard status.');
      }
    },
    [authUser, canManageSystem, pushToast]
  );

  const deleteDatabaseShard = useCallback(
    async (shardId: string) => {
      if (!authUser || !canManageSystem) {
        pushToast('error', 'Only Super Admin can delete shards.');
        return;
      }
      try {
        await removeDatabaseShard(shardId);
        if (activeShardId === shardId) {
          setActiveShardId(PRIMARY_SHARD.shardId);
          setStoredActiveShardId(PRIMARY_SHARD.shardId);
        }
        pushToast('info', `Removed shard ${shardId}.`);
      } catch (err) {
        console.error(err);
        pushToast('error', 'Failed to remove shard.');
      }
    },
    [activeShardId, authUser, canManageSystem, pushToast]
  );

  const runCloudTask = useCallback(
    (task: (uid: string) => Promise<void>) => {
      if (!authUser || !cloudSynced) return;
      if (activeShard.status === 'READ_ONLY') {
        pushToast('info', `${activeShard.name} is READ-ONLY — saved to local cache only.`);
        return;
      }
      task(authUser.uid).catch((err) => {
        console.error(err);
        pushToast('error', 'Cloud sync error — local offline cache kept.');
      });
    },
    [activeShard.name, activeShard.status, authUser, cloudSynced, pushToast]
  );

  const setUserClubId = useCallback(
    (clubId: string) => {
      if (authUser && userProfile?.assignedClubId && userProfile.assignedClubId !== clubId && !canManageSystem) {
        pushToast('error', `Your account is locked to club ${userProfile.assignedClubId}.`);
        return;
      }
      if (!state.clubs.some((c) => c.id === clubId)) return;
      setState((prev) => ({ ...prev, userClubId: clubId }));
      runCloudTask((uid) => syncLeagueSettings(uid, { userClubId: clubId }, activeDb));
      if (authUser) {
        resolveAndSyncUserRole(authUser, clubId).catch(console.error);
      }
      const target = state.clubs.find((c) => c.id === clubId);
      if (target) {
        pushToast('info', `Now managing ${target.name}`);
      }
    },
    [activeDb, authUser, canManageSystem, pushToast, runCloudTask, state.clubs, userProfile?.assignedClubId]
  );

  const buyOrClaimClub = useCallback(
    (clubId: string, acquisitionFee = 0): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Only Club Managers or Admins can acquire/manage a club.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const club = state.clubs.find((c) => c.id === clubId);
      if (!club) return { ok: false, message: 'Club not found.' };
      if (club.budget < acquisitionFee) {
        const msg = `${club.name} needs ${formatMoney(acquisitionFee)} budget to complete takeover.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const managerLabel =
        userProfile?.inGameName || userProfile?.displayName || authUser?.displayName || 'Club Manager';
      const updatedClub: Club = {
        ...club,
        managerName: managerLabel,
        ownerUid: authUser?.uid || 'local-manager',
        budget: roundMoney(Math.max(0, club.budget - acquisitionFee)),
        captainMode: club.captainMode || 'SQUAD_PLAYER',
        captainUid: club.captainMode === 'MANAGER' ? authUser?.uid || 'local-manager' : club.captainUid,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        userClubId: clubId,
        clubs: prev.clubs.map((c) => (c.id === clubId ? updatedClub : c)),
      }));
      runCloudTask(async (uid) => {
        await syncLeagueSettings(uid, { userClubId: clubId }, activeDb);
        await syncClubOwnershipUpdate(uid, updatedClub, nextRevs, activeDb);
        syncTouchedClubsToPods([updatedClub], stateRef.current.players);
      });
      if (authUser) {
        resolveAndSyncUserRole(authUser, clubId).catch(console.error);
      }
      const msg = `You are now Club Manager of ${club.name} (${formatMoney(updatedClub.budget)} transfer budget).`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, authUser, canManageClubOps, pushToast, runCloudTask, state.clubs, syncTouchedClubsToPods, userProfile?.displayName, userProfile?.inGameName]
  );

  const delegateClubCaptain = useCallback(
    (
      clubId: string,
      mode: 'MANAGER' | 'SQUAD_PLAYER',
      playerId: string,
      captainUid?: string | null
    ): ActionResult => {
      if (!canManageClubOps && !canDeployLineups) {
        const msg = 'Only Club Managers, Captains, or Admins can assign club captaincy.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const club = state.clubs.find((c) => c.id === clubId);
      if (!club) return { ok: false, message: 'Club not found.' };
      const player = state.players.find((p) => p.id === playerId && p.clubId === clubId);
      if (!player) {
        return { ok: false, message: 'Selected player must belong to this club squad.' };
      }

      const benchIds = getClubBenchIds(club);
      const resolvedCaptainUid =
        mode === 'MANAGER'
          ? club.ownerUid || authUser?.uid || 'local-manager'
          : captainUid ?? player.linkedUid ?? club.captainUid ?? null;

      const updatedClub: Club = {
        ...club,
        benchPlayerIds: benchIds,
        benchPlayerId: benchIds[0] || null,
        captainId: playerId,
        captainMode: mode,
        captainUid: resolvedCaptainUid,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === clubId ? updatedClub : c)),
      }));
      runCloudTask(async (uid) => {
        await syncClubLineup(uid, updatedClub, nextRevs, activeDb);
        syncTouchedClubsToPods([updatedClub], stateRef.current.players);
      });
      const modeLabel = mode === 'MANAGER' ? 'Manager-Captain' : 'Squad Captain';
      const msg = `${player.name} selected as ${modeLabel} [C] for ${club.shortCode}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, authUser?.uid, canDeployLineups, canManageClubOps, pushToast, runCloudTask, state.clubs, state.players, syncTouchedClubsToPods]
  );

  const adminAddPlayerToPool = useCallback(
    (input: {
      name: string;
      shortName: string;
      ovr: number;
      starRating?: number | null;
      winRate?: number | null;
      position: Position;
      nationality: string;
      marketValue: number;
      tier: CardTier;
      clubId: string | null;
      linkedUid?: string | null;
      photoUrl?: string | null;
      signingMode?: SigningMode;
      fixedPrice?: number | null;
    }): ActionResult => {
      if (!canManageTournaments) {
        const msg = 'Only Admin or Master Admin can create and register new players.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const targetClub = input.clubId ? state.clubs.find((c) => c.id === input.clubId) || null : null;
      if (targetClub && getClubSquadCount(targetClub) >= MAX_SQUAD_SIZE) {
        const msg = `${targetClub.name} already has ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} players.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const mode: SigningMode = input.signingMode || 'OPEN';
      const baseVal = roundMoney(Math.max(1, input.marketValue));
      const fixedFee =
        mode === 'FIXED'
          ? roundMoney(Math.max(1, input.fixedPrice ?? baseVal))
          : null;
      const newPlayer: Player = {
        id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: input.name.trim(),
        shortName: (input.shortName.trim() || input.name.trim().split(' ').slice(-1)[0] || 'PRO').slice(0, 18),
        ovr: Math.max(50, Math.min(130, Math.round(input.ovr))),
        starRating:
          input.starRating !== undefined && input.starRating !== null
            ? Math.max(0, Math.min(500, Math.round(input.starRating)))
            : null,
        winRate:
          input.winRate !== undefined && input.winRate !== null
            ? Math.max(0, Math.min(100, Math.round(input.winRate)))
            : null,
        position: input.position,
        nationality: (input.nationality.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'BD'),
        clubId: targetClub ? targetClub.id : null,
        baseValue: baseVal,
        marketValue: fixedFee ?? baseVal,
        listedForSale: false,
        signingMode: mode,
        fixedPrice: fixedFee,
        goals: 0,
        matchesPlayed: 0,
        tier: input.tier,
        linkedUid: input.linkedUid || null,
        photoUrl: sanitizePlayerPhotoUrl(input.photoUrl),
      };

      let updatedClub: Club | null = null;
      if (targetClub) {
        const existingBench = getClubBenchIds(targetClub);
        if (targetClub.activePlayerIds.length < MAX_ACTIVE_SIZE) {
          updatedClub = {
            ...targetClub,
            activePlayerIds: [...targetClub.activePlayerIds, newPlayer.id],
            benchPlayerIds: existingBench,
            benchPlayerId: existingBench[0] || null,
            captainId: targetClub.captainId || newPlayer.id,
          };
        } else {
          const nextBench = [...existingBench, newPlayer.id].slice(0, MAX_BENCH_SIZE);
          updatedClub = {
            ...targetClub,
            benchPlayerIds: nextBench,
            benchPlayerId: nextBench[0] || null,
            captainId: targetClub.captainId || newPlayer.id,
          };
        }
      }

      const nextRevs = bumpRevisions(revisionsRef.current, updatedClub ? ['players', 'clubs'] : ['players']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        players: [newPlayer, ...prev.players],
        clubs: updatedClub
          ? prev.clubs.map((c) => (c.id === updatedClub!.id ? updatedClub! : c))
          : prev.clubs,
      }));
      runCloudTask((uid) => syncAdminPlayerCreate(uid, newPlayer, updatedClub, nextRevs, activeDb));
      const msg = `${newPlayer.name} (${newPlayer.ovr} OVR) added to ${targetClub ? targetClub.name : `${mode} Free Agent Pool`}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageTournaments, pushToast, runCloudTask, state.clubs]
  );

  const updatePlayerSigningMode = useCallback(
    (playerId: string, signingMode: SigningMode, fixedPrice?: number | null): ActionResult => {
      if (!canManageTournaments) {
        const msg = 'Only Admin or Master Admin can change signing pools.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const targetPlayer = state.players.find((p) => p.id === playerId);
      if (!targetPlayer) return { ok: false, message: 'Player not found.' };

      const nextFixed =
        signingMode === 'FIXED'
          ? roundMoney(Math.max(1, fixedPrice ?? targetPlayer.fixedPrice ?? targetPlayer.marketValue))
          : null;
      const updatedPlayer: Player = {
        ...targetPlayer,
        signingMode,
        fixedPrice: nextFixed,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['players']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        players: prev.players.map((p) => (p.id === playerId ? updatedPlayer : p)),
      }));
      runCloudTask((uid) =>
        syncTransferExecution(uid, { clubs: [], player: updatedPlayer, nextRevisions: nextRevs }, activeDb)
      );
      const msg = `${targetPlayer.name} moved to ${signingMode} pool${nextFixed ? ` (${formatMoney(nextFixed)})` : ''}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageTournaments, pushToast, runCloudTask, state.players]
  );

  const updatePlayerPhoto = useCallback(
    (playerId: string, photoUrl: string | null): ActionResult => {
      const targetPlayer = state.players.find((p) => p.id === playerId);
      if (!targetPlayer) {
        return { ok: false, message: 'Player not found.' };
      }
      const isOwnCard = Boolean(authUser && targetPlayer.linkedUid === authUser.uid);
      if (!canManageTournaments && !isOwnCard) {
        const msg = 'Only Admin, Master Admin, or the card owner can update player images.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const cleanPhoto = photoUrl === null ? null : sanitizePlayerPhotoUrl(photoUrl);
      if (photoUrl !== null && !cleanPhoto) {
        const msg = 'Invalid image URL or oversized image file.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const nextRevs = bumpRevisions(revisionsRef.current, ['players']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        players: prev.players.map((p) =>
          p.id === playerId ? { ...p, photoUrl: cleanPhoto } : p
        ),
      }));
      runCloudTask((uid) => syncPlayerPhoto(uid, playerId, cleanPhoto, nextRevs, activeDb));
      const msg = cleanPhoto
        ? `Updated portrait image for ${targetPlayer.name}.`
        : `Removed portrait image for ${targetPlayer.name}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, authUser, canManageTournaments, pushToast, runCloudTask, state.players]
  );

  const signIntoClubAsPlayer = useCallback(
    (input: {
      clubId: string;
      name: string;
      position: Position;
      ovr: number;
      nationality?: string;
      slotPreference?: 'AUTO' | 'ACTIVE' | 'BENCH';
    }): ActionResult => {
      const targetClub = state.clubs.find((c) => c.id === input.clubId);
      if (!targetClub) {
        return { ok: false, message: 'Club not found.' };
      }
      if (getClubSquadCount(targetClub) >= MAX_SQUAD_SIZE) {
        const msg = `${targetClub.name} already has ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} signed players.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const cleanName = input.name.trim();
      if (cleanName.length < 2) {
        const msg = 'Enter your In-Game Name (at least 2 characters) to sign into this club.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      if (authUser) {
        const alreadySignedHere = state.players.some(
          (p) => p.clubId === targetClub.id && p.linkedUid === authUser.uid
        );
        if (alreadySignedHere) {
          const msg = `You are already signed into ${targetClub.name}'s squad.`;
          pushToast('info', msg);
          return { ok: false, message: msg };
        }
      }

      const clampedOvr = Math.max(50, Math.min(130, Math.round(Number(input.ovr) || 100)));
      const derivedTier: CardTier =
        clampedOvr >= 112 ? 'ICON' : clampedOvr >= 105 ? 'TOTY' : 'PRO';
      const derivedValue = roundMoney(
        userProfile?.playerPrice && userProfile.playerPrice > 0
          ? userProfile.playerPrice
          : Math.max(100, Math.min(2500, Math.round((clampedOvr - 40) * 12)))
      );
      const safeNat =
        (input.nationality || 'BD').trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'BD';
      const fullName = (userProfile?.displayName?.trim() || cleanName).slice(0, 50);
      const shortName = (
        userProfile?.inGameName?.trim() ||
        cleanName.split(/\s+/).slice(-1)[0] ||
        cleanName
      ).slice(0, 18);

      const newPlayer: Player = {
        id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
        name: fullName,
        shortName,
        ovr: clampedOvr,
        starRating: userProfile?.starRating ?? null,
        winRate: userProfile?.winRate ?? null,
        position: input.position,
        nationality: safeNat.length >= 2 ? safeNat : 'BD',
        clubId: targetClub.id,
        baseValue: derivedValue,
        marketValue: derivedValue,
        listedForSale: false,
        goals: 0,
        matchesPlayed: 0,
        tier: derivedTier,
        linkedUid: authUser?.uid || null,
        photoUrl: sanitizePlayerPhotoUrl(userProfile?.photoUrl) || null,
      };

      const existingBench = getClubBenchIds(targetClub);
      const preferBench =
        input.slotPreference === 'BENCH' && existingBench.length < MAX_BENCH_SIZE;
      const canJoinActive =
        !preferBench && targetClub.activePlayerIds.length < MAX_ACTIVE_SIZE;

      const updatedClub: Club = canJoinActive
        ? {
            ...targetClub,
            activePlayerIds: [...targetClub.activePlayerIds, newPlayer.id],
            benchPlayerIds: existingBench,
            benchPlayerId: existingBench[0] || null,
            captainId: targetClub.captainId || newPlayer.id,
          }
        : {
            ...targetClub,
            benchPlayerIds: [...existingBench, newPlayer.id].slice(0, MAX_BENCH_SIZE),
            benchPlayerId: existingBench[0] || newPlayer.id,
            captainId: targetClub.captainId || newPlayer.id,
          };

      const nextRevs = bumpRevisions(revisionsRef.current, ['players', 'clubs']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        userClubId: targetClub.id,
        players: [newPlayer, ...prev.players],
        clubs: prev.clubs.map((c) => (c.id === targetClub.id ? updatedClub : c)),
      }));
      runCloudTask(async (uid) => {
        await syncAdminPlayerCreate(uid, newPlayer, updatedClub, nextRevs, activeDb);
        await syncLeagueSettings(uid, { userClubId: targetClub.id }, activeDb);
      });
      if (authUser) {
        resolveAndSyncUserRole(authUser, targetClub.id).catch(console.error);
      }

      const slotLabel = canJoinActive ? 'Active 5 Lineup' : 'Bench Reserve';
      const msg = `${newPlayer.name} signed into ${targetClub.name} (${slotLabel}).`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, authUser, pushToast, runCloudTask, state.clubs, state.players, userProfile]
  );

  const adminAssignPlayerToClub = useCallback(
    (playerId: string, targetClubId: string | null): ActionResult => {
      if (!canManageTournaments) {
        const msg = 'Only Admin or Master Admin can reassign players.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const player = state.players.find((p) => p.id === playerId);
      if (!player) return { ok: false, message: 'Player not found.' };
      const destClub = targetClubId ? state.clubs.find((c) => c.id === targetClubId) || null : null;
      if (destClub && destClub.id !== player.clubId && getClubSquadCount(destClub) >= MAX_SQUAD_SIZE) {
        const msg = `${destClub.name} is full (${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE}).`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const touchedClubs: Club[] = [];
      const nextClubs = state.clubs.map((club) => {
        if (club.id === player.clubId && club.id !== targetClubId) {
          const nextActive = club.activePlayerIds.filter((id) => id !== playerId);
          const nextBenchIds = getClubBenchIds(club).filter((id) => id !== playerId);
          if (nextActive.length < MAX_ACTIVE_SIZE && nextBenchIds.length > 0) {
            const promoted = nextBenchIds.shift()!;
            nextActive.push(promoted);
          }
          const remainingRoster = [...nextActive, ...nextBenchIds];
          const updated: Club = {
            ...club,
            activePlayerIds: nextActive,
            benchPlayerIds: nextBenchIds,
            benchPlayerId: nextBenchIds[0] || null,
            captainId:
              club.captainId === playerId || (club.captainId && !remainingRoster.includes(club.captainId))
                ? remainingRoster[0] || null
                : club.captainId,
          };
          touchedClubs.push(updated);
          return updated;
        }
        if (destClub && club.id === destClub.id && player.clubId !== destClub.id) {
          const existingBench = getClubBenchIds(club);
          const nextActive =
            club.activePlayerIds.length < MAX_ACTIVE_SIZE
              ? [...club.activePlayerIds, playerId]
              : club.activePlayerIds;
          const nextBenchIds =
            club.activePlayerIds.length < MAX_ACTIVE_SIZE
              ? existingBench
              : [...existingBench, playerId].slice(0, MAX_BENCH_SIZE);
          const updated: Club = {
            ...club,
            activePlayerIds: nextActive,
            benchPlayerIds: nextBenchIds,
            benchPlayerId: nextBenchIds[0] || null,
            captainId: club.captainId || nextActive[0] || nextBenchIds[0] || null,
          };
          touchedClubs.push(updated);
          return updated;
        }
        return club;
      });

      const updatedPlayer: Player = {
        ...player,
        clubId: destClub ? destClub.id : null,
        listedForSale: false,
        askingPrice: undefined,
      };

      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs', 'players']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        clubs: nextClubs,
        players: prev.players.map((p) => (p.id === playerId ? updatedPlayer : p)),
      }));
      runCloudTask((uid) =>
        syncTransferExecution(
          uid,
          {
            clubs: touchedClubs,
            player: updatedPlayer,
            nextRevisions: nextRevs,
          },
          activeDb
        )
      );
      const msg = `${player.name} assigned to ${destClub ? destClub.name : 'Free Agents'}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageTournaments, pushToast, runCloudTask, state.clubs, state.players]
  );

  const setCaptain = useCallback(
    (clubId: string, playerId: string): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const club = state.clubs.find((c) => c.id === clubId);
      if (!club) return { ok: false, message: 'Club not found.' };
      if (!getClubRosterIds(club).includes(playerId)) {
        return { ok: false, message: 'Captain must be one of this club’s 7 squad players.' };
      }
      const benchIds = getClubBenchIds(club);
      const updatedClub: Club = {
        ...club,
        benchPlayerIds: benchIds,
        benchPlayerId: benchIds[0] || null,
        captainId: playerId,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === clubId ? updatedClub : c)),
      }));
      runCloudTask(async (uid) => {
        await syncClubLineup(uid, updatedClub, nextRevs, activeDb);
        syncTouchedClubsToPods([updatedClub], stateRef.current.players);
      });
      const p = state.players.find((pl) => pl.id === playerId);
      const msg = `${p?.name || 'Player'} selected as Club Captain [C] (1.5x goal growth).`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.players, syncTouchedClubsToPods]
  );

  const swapBenchWithActive = useCallback(
    (clubId: string, activePlayerId: string, benchPlayerId?: string): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const club = state.clubs.find((c) => c.id === clubId);
      if (!club) return { ok: false, message: 'Club not found.' };
      const benchIds = getClubBenchIds(club);
      const incomingFromBench =
        benchPlayerId && benchIds.includes(benchPlayerId) ? benchPlayerId : benchIds[0];
      if (!incomingFromBench) {
        return { ok: false, message: 'No player currently on the bench to swap.' };
      }
      if (!club.activePlayerIds.includes(activePlayerId)) {
        return { ok: false, message: 'Selected player is not in the Active 5.' };
      }

      const nextActive = club.activePlayerIds.map((id) =>
        id === activePlayerId ? incomingFromBench : id
      );
      const nextBenchIds = benchIds.map((id) =>
        id === incomingFromBench ? activePlayerId : id
      );

      const updatedClub: Club = {
        ...club,
        activePlayerIds: nextActive,
        benchPlayerIds: nextBenchIds,
        benchPlayerId: nextBenchIds[0] || null,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === clubId ? updatedClub : c)),
      }));
      runCloudTask(async (uid) => {
        await syncClubLineup(uid, updatedClub, nextRevs, activeDb);
        syncTouchedClubsToPods([updatedClub], stateRef.current.players);
      });

      const inP = state.players.find((p) => p.id === incomingFromBench);
      const outP = state.players.find((p) => p.id === activePlayerId);
      const msg = `Swapped ${inP?.shortName || 'Bench'} into Active 5 for ${outP?.shortName || 'Active'}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.players, syncTouchedClubsToPods]
  );

  const promoteBenchToActive = useCallback(
    (clubId: string, benchPlayerId?: string): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const club = state.clubs.find((c) => c.id === clubId);
      const benchIds = club ? getClubBenchIds(club) : [];
      const targetBenchId =
        benchPlayerId && benchIds.includes(benchPlayerId) ? benchPlayerId : benchIds[0];
      if (!club || !targetBenchId) {
        return { ok: false, message: 'No bench player available.' };
      }
      if (club.activePlayerIds.length >= MAX_ACTIVE_SIZE) {
        return { ok: false, message: 'Active 5 is full. Choose an Active player to swap with.' };
      }
      const nextActive = [...club.activePlayerIds, targetBenchId];
      const nextBenchIds = benchIds.filter((id) => id !== targetBenchId);
      const nextCaptain = club.captainId || targetBenchId;
      const updatedClub: Club = {
        ...club,
        activePlayerIds: nextActive,
        benchPlayerIds: nextBenchIds,
        benchPlayerId: nextBenchIds[0] || null,
        captainId: nextCaptain,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === clubId ? updatedClub : c)),
      }));
      runCloudTask(async (uid) => {
        await syncClubLineup(uid, updatedClub, nextRevs, activeDb);
        syncTouchedClubsToPods([updatedClub], stateRef.current.players);
      });
      pushToast('success', 'Moved bench player into Active 5.');
      return { ok: true, message: 'Moved bench player into Active 5.' };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, syncTouchedClubsToPods]
  );

  const moveActiveToBench = useCallback(
    (clubId: string, activePlayerId: string): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const club = state.clubs.find((c) => c.id === clubId);
      if (!club || !club.activePlayerIds.includes(activePlayerId)) {
        return { ok: false, message: 'Player is not in Active 5.' };
      }
      const benchIds = getClubBenchIds(club);
      if (benchIds.length >= MAX_BENCH_SIZE) {
        return swapBenchWithActive(clubId, activePlayerId, benchIds[0]);
      }
      if (club.activePlayerIds.length <= 1) {
        return { ok: false, message: 'Keep at least 1 player in your Active lineup.' };
      }
      const nextActive = club.activePlayerIds.filter((id) => id !== activePlayerId);
      const nextBenchIds = [...benchIds, activePlayerId];
      const updatedClub: Club = {
        ...club,
        activePlayerIds: nextActive,
        benchPlayerIds: nextBenchIds,
        benchPlayerId: nextBenchIds[0] || null,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs']);
      revisionsRef.current = nextRevs;
      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === clubId ? updatedClub : c)),
      }));
      runCloudTask((uid) => syncClubLineup(uid, updatedClub, nextRevs, activeDb));
      const p = state.players.find((pl) => pl.id === activePlayerId);
      const msg = `Moved ${p?.shortName || 'player'} to Bench (${nextBenchIds.length}/${MAX_BENCH_SIZE}).`;
      pushToast('info', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.players, swapBenchWithActive]
  );

  const toggleListForSale = useCallback(
    (playerId: string, askingPrice?: number): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (!state.transferWindowOpen) {
        const msg = 'Transfer Window is CLOSED. Listing players is disabled.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const player = state.players.find((p) => p.id === playerId);
      if (!player || player.clubId !== userClub.id) {
        return { ok: false, message: 'You can only list players owned by your club.' };
      }

      const nextListed = !player.listedForSale;
      const nextAsking = nextListed
        ? roundMoney(askingPrice && askingPrice >= 1 ? askingPrice : player.marketValue)
        : undefined;
      const updatedPlayer: Player = {
        ...player,
        listedForSale: nextListed,
        askingPrice: nextAsking,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['players']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        players: prev.players.map((p) => (p.id === playerId ? updatedPlayer : p)),
      }));
      runCloudTask((uid) => syncPlayerListing(uid, updatedPlayer, nextRevs, activeDb));

      const msg = nextListed
        ? `${player.name} listed on the Transfer Market for ${formatMoney(nextAsking!)}.`
        : `${player.name} removed from the Transfer Market.`;
      pushToast('info', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.players, state.transferWindowOpen, userClub.id]
  );

  const removePlayerFromClubRoster = (club: Club, playerId: string, allPlayers: Player[]): Club => {
    const nextActive = club.activePlayerIds.filter((id) => id !== playerId);
    const nextBenchIds = getClubBenchIds(club).filter((id) => id !== playerId);

    if (nextActive.length < MAX_ACTIVE_SIZE && nextBenchIds.length > 0) {
      const promoted = nextBenchIds.shift()!;
      nextActive.push(promoted);
    }

    const remainingRoster = [...nextActive, ...nextBenchIds];
    let nextCaptain = club.captainId;
    if (nextCaptain === playerId || (nextCaptain && !remainingRoster.includes(nextCaptain))) {
      const sorted = [...remainingRoster].sort((a, b) => {
        const pa = allPlayers.find((p) => p.id === a);
        const pb = allPlayers.find((p) => p.id === b);
        return (pb?.ovr || 0) - (pa?.ovr || 0);
      });
      nextCaptain = sorted[0] || null;
    }

    return {
      ...club,
      activePlayerIds: nextActive,
      benchPlayerIds: nextBenchIds,
      benchPlayerId: nextBenchIds[0] || null,
      captainId: nextCaptain,
    };
  };

  const addPlayerToClubRoster = (club: Club, playerId: string): Club => {
    const nextActive = [...club.activePlayerIds];
    const nextBenchIds = [...getClubBenchIds(club)];
    if (nextActive.length < MAX_ACTIVE_SIZE) {
      nextActive.push(playerId);
    } else if (nextBenchIds.length < MAX_BENCH_SIZE) {
      nextBenchIds.push(playerId);
    }
    const nextCaptain = club.captainId || nextActive[0] || nextBenchIds[0] || null;
    return {
      ...club,
      activePlayerIds: nextActive,
      benchPlayerIds: nextBenchIds,
      benchPlayerId: nextBenchIds[0] || null,
      captainId: nextCaptain,
    };
  };

  const quickReleasePlayer = useCallback(
    (playerId: string): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (!state.transferWindowOpen) {
        const msg = 'Transfer Window is CLOSED. Releasing players is disabled.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const player = state.players.find((p) => p.id === playerId);
      const club = state.clubs.find((c) => c.id === userClub.id);
      if (!player || !club || player.clubId !== club.id) {
        return { ok: false, message: 'Player is not in your club.' };
      }
      if (getClubSquadCount(club) <= 1) {
        const msg = 'You must keep at least 1 player in your squad.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const refund = roundMoney(player.marketValue * QUICK_RELEASE_RATE);
      const rosterUpdated = removePlayerFromClubRoster(club, playerId, state.players);
      const updatedClub: Club = {
        ...rosterUpdated,
        budget: roundMoney(rosterUpdated.budget + refund),
      };
      const updatedPlayer: Player = {
        ...player,
        clubId: null,
        listedForSale: false,
        askingPrice: undefined,
      };
      const affectedOffers: TransferOffer[] = [];
      const updatedOffers = state.offers.map((o) => {
        if (o.playerId === playerId && o.status === 'PENDING') {
          const rejected: TransferOffer = { ...o, status: 'REJECTED' };
          affectedOffers.push(rejected);
          return rejected;
        }
        return o;
      });
      const newsItem: NewsItem = {
        id: `news-${Date.now()}`,
        type: 'TRANSFER',
        headline: `${club.name} released ${player.name} to Free Agency`,
        detail: `Recovered ${formatMoney(refund)} (80% market value) and freed a roster slot.`,
        timestamp: 'Just now',
        highlightValue: `+${formatMoney(refund)}`,
      };

      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs', 'players', 'offers', 'news']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === club.id ? updatedClub : c)),
        players: prev.players.map((p) => (p.id === playerId ? updatedPlayer : p)),
        offers: updatedOffers,
        news: [newsItem, ...prev.news].slice(0, 30),
      }));

      runCloudTask(async (uid) => {
        await syncTransferExecution(
          uid,
          {
            clubs: [updatedClub],
            player: updatedPlayer,
            updatedOffers: affectedOffers,
            newsItem,
            nextRevisions: nextRevs,
          },
          activeDb
        );
        syncTouchedClubsToPods(
          [updatedClub],
          stateRef.current.players.map((p) => (p.id === playerId ? updatedPlayer : p))
        );
      });

      const msg = `Released ${player.name} for ${formatMoney(refund)} (80% value). Roster slot opened.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.offers, state.players, state.transferWindowOpen, syncTouchedClubsToPods, userClub.id]
  );

  const signFreeAgent = useCallback(
    (playerId: string): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Only Club Managers or Admins can sign free agents.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (!state.transferWindowOpen) {
        const msg = 'Transfer Window is CLOSED. Signings are locked.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const player = state.players.find((p) => p.id === playerId);
      const club = state.clubs.find((c) => c.id === userClub.id);
      if (!player || !club) return { ok: false, message: 'Invalid player or club.' };
      if (player.clubId !== null) {
        return { ok: false, message: 'Player is under contract. Send a transfer offer instead.' };
      }
      if (player.signingMode === 'AUCTION') {
        const msg = `${player.name} is reserved for Live Player Auction. Place your bid in the Auctions tab.`;
        pushToast('info', msg);
        return { ok: false, message: msg };
      }
      if (player.signingMode === 'FIXED' && club.fixedPricePlayerId) {
        const existingFixed = state.players.find((p) => p.id === club.fixedPricePlayerId);
        const msg = `Fixed-Price Limit Reached: ${club.name} already signed 1 Fixed-Price player${existingFixed ? ` (${existingFixed.shortName})` : ''}. Use Live Auctions or Transfer Bids for extra signings.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (getClubSquadCount(club) >= MAX_SQUAD_SIZE) {
        const msg = `Squad cap reached (${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE}). Sell or Quick Release a player in Club first.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const signingFee = roundMoney(
        player.signingMode === 'FIXED' && player.fixedPrice
          ? player.fixedPrice
          : player.marketValue
      );
      if (club.budget < signingFee) {
        const msg = `Insufficient budget (${formatMoney(club.budget)} available, need ${formatMoney(signingFee)}).`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const rosterUpdated = addPlayerToClubRoster(club, playerId);
      const updatedClub: Club = {
        ...rosterUpdated,
        budget: roundMoney(rosterUpdated.budget - signingFee),
        fixedPricePlayerId:
          player.signingMode === 'FIXED' ? player.id : rosterUpdated.fixedPricePlayerId ?? null,
      };
      const updatedPlayer: Player = {
        ...player,
        clubId: club.id,
        listedForSale: false,
        askingPrice: undefined,
      };
      const newsItem: NewsItem = {
        id: `news-${Date.now()}`,
        type: 'TRANSFER',
        headline: `${club.name} signed ${player.name} for ${formatMoney(signingFee)}`,
        detail: `${player.ovr} OVR player joins from the ${player.signingMode === 'FIXED' ? 'Fixed-Price (1/Club)' : 'Free Agent'} market.`,
        timestamp: 'Just now',
        highlightValue: formatMoney(signingFee),
      };

      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs', 'players', 'news']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === club.id ? updatedClub : c)),
        players: prev.players.map((p) => (p.id === playerId ? updatedPlayer : p)),
        news: [newsItem, ...prev.news].slice(0, 30),
      }));

      runCloudTask(async (uid) => {
        await syncTransferExecution(
          uid,
          {
            clubs: [updatedClub],
            player: updatedPlayer,
            newsItem,
            nextRevisions: nextRevs,
          },
          activeDb
        );
        syncTouchedClubsToPods(
          [updatedClub],
          stateRef.current.players.map((p) => (p.id === playerId ? updatedPlayer : p))
        );
      });

      const msg = `Signed ${player.name} for ${formatMoney(signingFee)}!`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.players, state.transferWindowOpen, syncTouchedClubsToPods, userClub.id]
  );

  const postPlayerAuction = useCallback(
    async (input: {
      playerId: string;
      startingPrice: number;
      minIncrement: number;
      endsAtLabel?: string;
    }): Promise<ActionResult> => {
      if (!canManageTournaments) {
        const msg = 'Only Admin or Master Admin can post Player Auctions.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const player = state.players.find((p) => p.id === input.playerId);
      if (!player) return { ok: false, message: 'Player not found.' };
      if (player.clubId !== null) {
        const msg = 'Only Free Agents / Auction Pool players can be listed in a Live Auction.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (auctions.some((a) => a.playerId === player.id && a.status === 'ACTIVE')) {
        const msg = `${player.name} already has an active auction.`;
        pushToast('info', msg);
        return { ok: false, message: msg };
      }

      const useSandbox = !authUser;
      try {
        if (player.signingMode !== 'AUCTION') {
          const nextPlayer: Player = { ...player, signingMode: 'AUCTION', fixedPrice: null };
          const nextRevs = bumpRevisions(revisionsRef.current, ['players']);
          revisionsRef.current = nextRevs;
          setState((prev) => ({
            ...prev,
            players: prev.players.map((p) => (p.id === player.id ? nextPlayer : p)),
          }));
          runCloudTask((uid) =>
            syncTransferExecution(uid, { clubs: [], player: nextPlayer, nextRevisions: nextRevs }, activeDb)
          );
        }
        await createPlayerAuctionRecord(primaryDb, {
          player,
          startingPrice: input.startingPrice,
          minIncrement: input.minIncrement,
          endsAtLabel: input.endsAtLabel,
          postedByUid: authUser?.uid || 'sandbox-admin',
          postedByName: userProfile?.displayName || authUser?.displayName || 'League Admin',
          isSandbox: useSandbox,
        });
        if (useSandbox) {
          setLocalAuctionsTick((v) => v + 1);
        }
        const msg = `Live Auction posted for ${player.name} (Start: ${formatMoney(input.startingPrice)})!`;
        pushToast('success', msg);
        return { ok: true, message: msg };
      } catch (err) {
        console.error(err);
        const msg = err instanceof Error ? err.message : 'Failed to post Player Auction.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
    },
    [activeDb, auctions, authUser, canManageTournaments, pushToast, runCloudTask, state.players, userProfile?.displayName]
  );

  const placeAuctionBid = useCallback(
    async (auctionId: string, bidAmount: number): Promise<ActionResult> => {
      if (!canManageClubOps) {
        const msg = 'Only Club Managers or Admins can place bids in Player Auctions.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (!state.transferWindowOpen) {
        const msg = 'Transfer Window is CLOSED. Auction bidding is locked.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const auction = auctions.find((a) => a.id === auctionId);
      if (!auction || auction.status !== 'ACTIVE') {
        return { ok: false, message: 'This auction is no longer active.' };
      }
      if (getClubSquadCount(userClub) >= MAX_SQUAD_SIZE) {
        const msg = `${userClub.name} has reached the ${MAX_SQUAD_SIZE}-player squad limit.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (userClub.budget < bidAmount) {
        const msg = `Insufficient ${userClub.shortCode} budget (${formatMoney(userClub.budget)} available).`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      try {
        await placeAuctionBidRecord(
          primaryDb,
          auction,
          userClub,
          authUser?.uid || 'local-manager',
          bidAmount
        );
        if (auction.isSandbox) {
          setLocalAuctionsTick((v) => v + 1);
        }
        const msg = `${userClub.shortCode} bid ${formatMoney(bidAmount)} for ${auction.playerName}!`;
        pushToast('success', msg);
        return { ok: true, message: msg };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Bid failed.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
    },
    [auctions, authUser?.uid, canManageClubOps, pushToast, state.transferWindowOpen, userClub]
  );

  const closePlayerAuction = useCallback(
    async (auctionId: string, decision: 'SOLD' | 'CANCELLED'): Promise<ActionResult> => {
      if (!canManageTournaments) {
        const msg = 'Only Admin or Master Admin can close or award Player Auctions.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const auction = auctions.find((a) => a.id === auctionId);
      if (!auction || auction.status !== 'ACTIVE') {
        return { ok: false, message: 'Auction is already finalized.' };
      }

      if (decision === 'CANCELLED' || !auction.highestBidderClubId) {
        await finalizeAuctionStatusRecord(primaryDb, auction, 'CANCELLED');
        if (auction.isSandbox) setLocalAuctionsTick((v) => v + 1);
        const msg = `Auction closed without sale for ${auction.playerName}.`;
        pushToast('info', msg);
        return { ok: true, message: msg };
      }

      const winningClub = state.clubs.find((c) => c.id === auction.highestBidderClubId);
      const player = state.players.find((p) => p.id === auction.playerId);
      if (!winningClub || !player) {
        return { ok: false, message: 'Winning club or player record could not be located.' };
      }
      if (getClubSquadCount(winningClub) >= MAX_SQUAD_SIZE) {
        const msg = `${winningClub.name} is already at ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} squad cap.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (winningClub.budget < auction.currentBid) {
        const msg = `${winningClub.name} no longer has ${formatMoney(auction.currentBid)}.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const rosterUpdated = addPlayerToClubRoster(winningClub, player.id);
      const updatedClub: Club = {
        ...rosterUpdated,
        budget: roundMoney(rosterUpdated.budget - auction.currentBid),
      };
      const updatedPlayer: Player = {
        ...player,
        clubId: winningClub.id,
        marketValue: roundMoney(auction.currentBid),
        listedForSale: false,
        askingPrice: undefined,
        signingMode: 'OPEN',
        fixedPrice: null,
      };
      const newsItem: NewsItem = {
        id: `news-${Date.now()}`,
        type: 'TRANSFER',
        headline: `AUCTION SOLD: ${player.name} joins ${winningClub.name} for ${formatMoney(auction.currentBid)}`,
        detail: `Won after ${auction.bidCount} bids in live BDFC Player Auction.`,
        timestamp: 'Just now',
        highlightValue: `SOLD ${formatMoney(auction.currentBid)}`,
      };
      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs', 'players', 'news']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) => (c.id === winningClub.id ? updatedClub : c)),
        players: prev.players.map((p) => (p.id === player.id ? updatedPlayer : p)),
        news: [newsItem, ...prev.news].slice(0, 30),
      }));

      if (auction.isSandbox) {
        await finalizeAuctionStatusRecord(primaryDb, auction, 'SOLD');
        setLocalAuctionsTick((v) => v + 1);
      } else if (activeDb !== primaryDb) {
        await finalizeAuctionStatusRecord(primaryDb, auction, 'SOLD');
      }

      runCloudTask(async (uid) => {
        await syncTransferExecution(
          uid,
          {
            clubs: [updatedClub],
            player: updatedPlayer,
            newsItem,
            soldAuctionId: !auction.isSandbox && activeDb === primaryDb ? auction.id : undefined,
            nextRevisions: nextRevs,
          },
          activeDb
        );
        syncTouchedClubsToPods(
          [updatedClub],
          stateRef.current.players.map((p) => (p.id === player.id ? updatedPlayer : p))
        );
      });

      const msg = `SOLD! ${player.name} awarded to ${winningClub.name} for ${formatMoney(auction.currentBid)}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, auctions, canManageTournaments, pushToast, runCloudTask, state.clubs, state.players, syncTouchedClubsToPods]
  );

  const sendTransferOffer = useCallback(
    (playerId: string, offerAmount: number): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (!state.transferWindowOpen) {
        const msg = 'Transfer Window is CLOSED. Offers are disabled.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const player = state.players.find((p) => p.id === playerId);
      const buyer = state.clubs.find((c) => c.id === userClub.id);
      if (!player || !buyer || !player.clubId) {
        return { ok: false, message: 'Target player must belong to another club.' };
      }
      if (player.clubId === buyer.id) {
        return { ok: false, message: 'You already own this player.' };
      }
      if (getClubSquadCount(buyer) >= MAX_SQUAD_SIZE) {
        const msg = `Squad cap reached (${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE}). Free a roster slot before bidding.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const roundedOffer = roundMoney(offerAmount);
      if (roundedOffer < 1) {
        return { ok: false, message: 'Offer must be at least ৳1.' };
      }
      if (buyer.budget < roundedOffer) {
        const msg = `Insufficient funds (${formatMoney(buyer.budget)} available).`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const duplicate = state.offers.find(
        (o) => o.playerId === playerId && o.fromClubId === buyer.id && o.status === 'PENDING'
      );
      if (duplicate) {
        const msg = `You already have a pending offer for ${player.shortName}.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const seller = state.clubs.find((c) => c.id === player.clubId);
      const newOffer: TransferOffer = {
        id: `offer-${Date.now()}`,
        playerId,
        fromClubId: buyer.id,
        toClubId: player.clubId,
        offerAmount: roundedOffer,
        status: 'PENDING',
        createdAt: 'Just now',
      };
      const newsItem: NewsItem = {
        id: `news-${Date.now()}`,
        type: 'TRANSFER',
        headline: `${buyer.name} bid ${formatMoney(roundedOffer)} for ${player.name}`,
        detail: `Formal transfer proposal submitted to ${seller?.name || 'club'}.`,
        timestamp: 'Just now',
        highlightValue: `${formatMoney(roundedOffer)} BID`,
      };

      const nextRevs = bumpRevisions(revisionsRef.current, ['offers', 'news']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        offers: [newOffer, ...prev.offers],
        news: [newsItem, ...prev.news].slice(0, 30),
      }));

      runCloudTask((uid) => syncNewOffer(uid, newOffer, nextRevs, newsItem, activeDb));

      const msg = `Sent ${formatMoney(roundedOffer)} offer to ${seller?.shortCode || 'club'} for ${player.shortName}.`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.offers, state.players, state.transferWindowOpen, userClub.id]
  );

  const respondToOffer = useCallback(
    (offerId: string, decision: 'ACCEPTED' | 'REJECTED'): ActionResult => {
      if (!canManageClubOps) {
        const msg = 'Spectator role is read-only.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      const offer = state.offers.find((o) => o.id === offerId);
      if (!offer || offer.status !== 'PENDING') {
        return { ok: false, message: 'Offer is no longer pending.' };
      }

      if (decision === 'REJECTED') {
        const nextRevs = bumpRevisions(revisionsRef.current, ['offers']);
        revisionsRef.current = nextRevs;
        setState((prev) => ({
          ...prev,
          offers: prev.offers.map((o) => (o.id === offerId ? { ...o, status: 'REJECTED' } : o)),
        }));
        runCloudTask((uid) => syncOfferRejection(uid, offerId, nextRevs, activeDb));
        pushToast('info', 'Transfer offer rejected.');
        return { ok: true, message: 'Offer rejected.' };
      }

      if (!state.transferWindowOpen) {
        const msg = 'Transfer Window is CLOSED. Cannot complete transfer.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const player = state.players.find((p) => p.id === offer.playerId);
      const buyer = state.clubs.find((c) => c.id === offer.fromClubId);
      const seller = state.clubs.find((c) => c.id === offer.toClubId);

      if (!player || !buyer || !seller || player.clubId !== seller.id) {
        return { ok: false, message: 'Player is no longer owned by the selling club.' };
      }
      if (getClubSquadCount(buyer) >= MAX_SQUAD_SIZE) {
        const msg = `${buyer.name} already has ${MAX_SQUAD_SIZE}/${MAX_SQUAD_SIZE} players and cannot complete this signing.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (buyer.budget < offer.offerAmount) {
        const msg = `${buyer.name} no longer has ${formatMoney(offer.offerAmount)} available.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      if (getClubSquadCount(seller) <= 1) {
        const msg = `${seller.name} must keep at least 1 player.`;
        pushToast('error', msg);
        return { ok: false, message: msg };
      }

      const updatedSellerBase = removePlayerFromClubRoster(seller, player.id, state.players);
      const updatedSeller: Club = {
        ...updatedSellerBase,
        budget: roundMoney(updatedSellerBase.budget + offer.offerAmount),
      };
      const updatedBuyerBase = addPlayerToClubRoster(buyer, player.id);
      const updatedBuyer: Club = {
        ...updatedBuyerBase,
        budget: roundMoney(updatedBuyerBase.budget - offer.offerAmount),
      };
      const updatedPlayer: Player = {
        ...player,
        clubId: buyer.id,
        listedForSale: false,
        askingPrice: undefined,
      };

      const changedOffers: TransferOffer[] = [];
      const nextOffers = state.offers.map((o) => {
        if (o.id === offerId) {
          const accepted: TransferOffer = { ...o, status: 'ACCEPTED' };
          changedOffers.push(accepted);
          return accepted;
        }
        if (o.playerId === player.id && o.status === 'PENDING') {
          const rejected: TransferOffer = { ...o, status: 'REJECTED' };
          changedOffers.push(rejected);
          return rejected;
        }
        return o;
      });

      const newsItem: NewsItem = {
        id: `news-${Date.now()}`,
        type: 'TRANSFER',
        headline: `${buyer.name} signed ${player.name} from ${seller.name} for ${formatMoney(offer.offerAmount)}`,
        detail: `Deal completed. ${seller.shortCode} banked ${formatMoney(offer.offerAmount)} and opened a roster slot.`,
        timestamp: 'Just now',
        highlightValue: formatMoney(offer.offerAmount),
      };

      const nextRevs = bumpRevisions(revisionsRef.current, ['clubs', 'players', 'offers', 'news']);
      revisionsRef.current = nextRevs;

      setState((prev) => ({
        ...prev,
        clubs: prev.clubs.map((c) =>
          c.id === updatedSeller.id ? updatedSeller : c.id === updatedBuyer.id ? updatedBuyer : c
        ),
        players: prev.players.map((p) => (p.id === player.id ? updatedPlayer : p)),
        offers: nextOffers,
        news: [newsItem, ...prev.news].slice(0, 30),
      }));

      runCloudTask(async (uid) => {
        await syncTransferExecution(
          uid,
          {
            clubs: [updatedSeller, updatedBuyer],
            player: updatedPlayer,
            updatedOffers: changedOffers,
            newsItem,
            nextRevisions: nextRevs,
          },
          activeDb
        );
        syncTouchedClubsToPods(
          [updatedSeller, updatedBuyer],
          stateRef.current.players.map((p) => (p.id === player.id ? updatedPlayer : p))
        );
      });

      const msg = `Transfer completed: ${player.name} moves to ${buyer.name} for ${formatMoney(offer.offerAmount)}!`;
      pushToast('success', msg);
      return { ok: true, message: msg };
    },
    [activeDb, canManageClubOps, pushToast, runCloudTask, state.clubs, state.offers, state.players, state.transferWindowOpen, syncTouchedClubsToPods]
  );

  const toggleTransferWindow = useCallback(() => {
    if (!canToggleWindow) {
      pushToast('error', 'Only Moderator or Admin roles can toggle the Transfer Window.');
      return;
    }
    const nextOpen = !state.transferWindowOpen;
    const newsItem: NewsItem = {
      id: `news-${Date.now()}`,
      type: 'WINDOW',
      headline: `Transfer Window is now ${nextOpen ? 'OPEN' : 'CLOSED'}`,
      detail: nextOpen
        ? 'Clubs may sign Free Agents, submit transfer bids, list players, and release contracts.'
        : 'All market activity is frozen until the League Admin reopens the window.',
      timestamp: 'Just now',
      highlightValue: nextOpen ? 'WINDOW OPEN' : 'WINDOW CLOSED',
    };

    const nextRevs = bumpRevisions(revisionsRef.current, ['news']);
    revisionsRef.current = nextRevs;

    setState((prev) => ({
      ...prev,
      transferWindowOpen: nextOpen,
      news: [newsItem, ...prev.news].slice(0, 30),
    }));

    runCloudTask((uid) => syncWindowNews(uid, nextOpen, newsItem, nextRevs, activeDb));
    pushToast(nextOpen ? 'success' : 'info', `Transfer Window ${nextOpen ? 'OPENED' : 'CLOSED'}.`);
  }, [activeDb, canToggleWindow, pushToast, runCloudTask, state.transferWindowOpen]);

  const recordMatchResult = useCallback(
    (params: {
      matchId?: string;
      matchday: number;
      homeClubId: string;
      awayClubId: string;
      homeScore: number;
      awayScore: number;
      homeGoalScorerIds: string[];
      awayGoalScorerIds: string[];
    }) => {
      if (!canSimulateMatches) {
        const msg = 'Only League Admin or Super Admin can record official matches.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
      try {
        const isNewMatch = !params.matchId || !state.matches.some((m) => m.id === params.matchId);
        const { nextState, impact, updatedMatch, newsItem } = computeMatchSimulation(state, params);
        const nextRevs = bumpRevisions(revisionsRef.current, ['clubs', 'players', 'matches', 'news']);
        revisionsRef.current = nextRevs;
        setState(nextState);

        const changedClubs = nextState.clubs.filter(
          (c) => c.id === params.homeClubId || c.id === params.awayClubId
        );
        const homeClubObj = state.clubs.find((c) => c.id === params.homeClubId);
        const awayClubObj = state.clubs.find((c) => c.id === params.awayClubId);
        const touchedPlayerIds = new Set<string>([
          ...(homeClubObj?.activePlayerIds || []),
          ...(awayClubObj?.activePlayerIds || []),
          ...params.homeGoalScorerIds,
          ...params.awayGoalScorerIds,
        ]);
        const changedPlayers = nextState.players.filter((p) => touchedPlayerIds.has(p.id));

        runCloudTask(async (uid) => {
          await syncMatchResult(
            uid,
            {
              leagueMeta: {
                currentMatchday: nextState.currentMatchday,
                transferWindowOpen: nextState.transferWindowOpen,
                userClubId: nextState.userClubId,
                seasonName: nextState.seasonName,
              },
              clubs: changedClubs,
              players: changedPlayers,
              match: updatedMatch,
              isNewMatch,
              newsItem,
              nextRevisions: nextRevs,
            },
            activeDb
          );
          syncTouchedClubsToPods(changedClubs, nextState.players);
        });

        pushToast(
          'success',
          `Match recorded: ${impact.homeClubName} ${impact.homeScore}-${impact.awayScore} ${impact.awayClubName}`
        );
        return { ok: true, message: 'Match result applied and league tables updated.', impact };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to record match.';
        pushToast('error', msg);
        return { ok: false, message: msg };
      }
    },
    [activeDb, canSimulateMatches, pushToast, runCloudTask, state, syncTouchedClubsToPods]
  );

  const loadDemoPlayers = useCallback((): ActionResult => {
    const { nextState, addedPlayers, touchedClubs } = mergeDemoPlayersIntoState(state);
    if (addedPlayers.length === 0) {
      const msg = 'All demo players are already loaded.';
      pushToast('info', msg);
      return { ok: true, message: msg };
    }
    const nextRevs = bumpRevisions(
      revisionsRef.current,
      touchedClubs.length > 0 ? ['players', 'clubs'] : ['players']
    );
    revisionsRef.current = nextRevs;
    setState(nextState);
    try {
      window.localStorage.setItem(DEMO_SEED_FLAG_KEY, '1');
    } catch {
      // Ignore
    }
    runCloudTask(async (uid) => {
      await syncDemoPlayersBatch(uid, addedPlayers, touchedClubs, nextRevs, activeDb);
      if (touchedClubs.length > 0) {
        syncTouchedClubsToPods(touchedClubs, nextState.players);
      }
    });
    const msg = `Added ${addedPlayers.length} demo players across clubs and Free Agents.`;
    pushToast('success', msg);
    return { ok: true, message: msg };
  }, [activeDb, pushToast, runCloudTask, state, syncTouchedClubsToPods]);

  const resetDemoData = useCallback(async () => {
    const fresh = createInitialSeedState();
    setState(fresh);
    try {
      window.localStorage.setItem(DEMO_SEED_FLAG_KEY, '1');
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore
    }
    if (authUser && cloudSynced && activeShard.status !== 'READ_ONLY') {
      saveInFlightRef.current = true;
      try {
        setCloudBusy(true);
        const nextRevs = await saveFullLeagueToCloud(
          authUser.uid,
          fresh,
          activeDb,
          activeShard.shardId,
          revisionsRef.current
        );
        revisionsRef.current = nextRevs;
        await writeCachedLeague({
          cacheKey: getCacheKey(authUser.uid),
          shardId: activeShard.shardId,
          revisions: nextRevs,
          updatedAt: Date.now(),
          state: fresh,
        });
        pushToast('success', `League data reset locally and on ${activeShard.name}.`);
      } catch (error) {
        console.error(error);
        pushToast('error', 'Local data reset, but cloud reset failed.');
      } finally {
        saveInFlightRef.current = false;
        setCloudBusy(false);
      }
    } else {
      pushToast('success', '16-club league data reset to initial state.');
    }
  }, [activeDb, activeShard.name, activeShard.shardId, activeShard.status, authUser, cloudSynced, getCacheKey, pushToast]);

  const value = useMemo<LeagueContextValue>(
    () => ({
      state,
      userClub,
      authUser,
      authReady,
      userProfile,
      userRole,
      cloudSynced,
      cloudBusy,
      shards,
      activeShard,
      activeDb,
      syncLoader,
      podSyncResults,
      syncAllPodsNow,
      toasts,
      pushToast,
      dismissToast,
      authModalOpen,
      setAuthModalOpen,
      profileModalOpen,
      setProfileModalOpen,
      needsProfileSetup,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      saveCompetitiveProfile,
      signOutAccount,
      saveLeagueToCloudNow,
      forceRefreshFromCloud,
      switchActiveShard,
      addDatabaseShard,
      toggleShardStatus,
      deleteDatabaseShard,
      testShardConnection: pingDatabaseShard,
      canSimulateMatches,
      canManageTournaments,
      canToggleWindow,
      canManageClubOps,
      canDeployLineups,
      canActAsReferee: canActAsRefereeFlag,
      canManageSystem,
      setUserClubId,
      buyOrClaimClub,
      delegateClubCaptain,
      adminAddPlayerToPool,
      updatePlayerSigningMode,
      updatePlayerPhoto,
      signIntoClubAsPlayer,
      adminAssignPlayerToClub,
      setCaptain,
      swapBenchWithActive,
      promoteBenchToActive,
      moveActiveToBench,
      toggleListForSale,
      quickReleasePlayer,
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
      respondToOffer,
      toggleTransferWindow,
      recordMatchResult,
      loadDemoPlayers,
      resetDemoData,
    }),
    [
      state,
      userClub,
      authUser,
      authReady,
      userProfile,
      userRole,
      cloudSynced,
      cloudBusy,
      shards,
      activeShard,
      activeDb,
      syncLoader,
      podSyncResults,
      syncAllPodsNow,
      toasts,
      pushToast,
      dismissToast,
      authModalOpen,
      profileModalOpen,
      needsProfileSetup,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resetPassword,
      saveCompetitiveProfile,
      signOutAccount,
      saveLeagueToCloudNow,
      forceRefreshFromCloud,
      switchActiveShard,
      addDatabaseShard,
      toggleShardStatus,
      deleteDatabaseShard,
      canSimulateMatches,
      canManageTournaments,
      canToggleWindow,
      canManageClubOps,
      canDeployLineups,
      canActAsRefereeFlag,
      canManageSystem,
      setUserClubId,
      buyOrClaimClub,
      delegateClubCaptain,
      adminAddPlayerToPool,
      updatePlayerSigningMode,
      updatePlayerPhoto,
      signIntoClubAsPlayer,
      adminAssignPlayerToClub,
      setCaptain,
      swapBenchWithActive,
      promoteBenchToActive,
      moveActiveToBench,
      toggleListForSale,
      quickReleasePlayer,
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
      respondToOffer,
      toggleTransferWindow,
      recordMatchResult,
      loadDemoPlayers,
      resetDemoData,
    ]
  );

  return <LeagueContext.Provider value={value}>{children}</LeagueContext.Provider>;
}

export function useLeague() {
  const ctx = useContext(LeagueContext);
  if (!ctx) throw new Error('useLeague must be used inside LeagueProvider');
  return ctx;
}
