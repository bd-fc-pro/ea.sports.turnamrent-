import {
  collection,
  deleteDoc,
  doc,
  documentId,
  DocumentSnapshot,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  QueryConstraint,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  BDFC_IN_GAME_LEAGUES,
  BdfcInGameLeague,
  RoleAssignmentRecord,
  UserProfileRecord,
  UserRole,
} from '../types/infrastructure';
import { BLUEPRINT_LIMITS, clampMoney, sanitizeId, sanitizePlayerPhotoUrl, truncateString } from '../utils/validation';

function sanitizeBdfcLeague(raw: unknown): BdfcInGameLeague | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toUpperCase();
  return (BDFC_IN_GAME_LEAGUES as readonly string[]).includes(normalized)
    ? (normalized as BdfcInGameLeague)
    : null;
}

const BOOTSTRAP_PROBE_PREFIX = 'bd_fc_pro_admin_probe_v1:';
const CACHED_ROLE_PREFIX = 'bd_fc_pro_role_cache_v1:';

export async function hashEmailSha256(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const encoded = new TextEncoder().encode(normalized);
  const digest = await window.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function getCachedUserProfileLocal(uid: string): UserProfileRecord | null {
  try {
    const raw = window.localStorage.getItem(`${CACHED_ROLE_PREFIX}${uid}`);
    if (!raw) return null;
    return JSON.parse(raw) as UserProfileRecord;
  } catch {
    return null;
  }
}

function setCachedUserProfileLocal(profile: UserProfileRecord): void {
  try {
    window.localStorage.setItem(`${CACHED_ROLE_PREFIX}${profile.uid}`, JSON.stringify(profile));
  } catch {
    // Ignore storage issues
  }
}

const inFlightRoleSync = new Map<string, Promise<UserProfileRecord>>();

/**
 * Resolves the signed-in user's role strictly from Firestore records:
 * 1. /admins/{uid}
 * 2. /roleAssignments/{sha256(email)}
 * 3. First-time bootstrap admin check enforced server-side by firestore.rules
 * 4. /users/{uid} existing role or default CLUB_MANAGER
 */
export async function resolveAndSyncUserRole(
  user: User,
  selectedClubId: string
): Promise<UserProfileRecord> {
  const existingPromise = inFlightRoleSync.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const runPromise = (async () => {
    const safeClubId = sanitizeId(selectedClubId || 'manchester-united', BLUEPRINT_LIMITS.SHORT_ID_MAX);
    const displayName =
      truncateString(user.displayName || 'Arena Player', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) ||
      'Arena Player';

    let resolvedRole: UserRole = 'PLAYER';
    let assignedClubId: string | null = null;

    // 1. Check database-backed /admins/{uid}
    let hasAdminDoc = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', user.uid));
      if (adminSnap.exists()) {
        hasAdminDoc = true;
        resolvedRole = 'SUPER_ADMIN';
      }
    } catch {
      // Continue checking role assignments
    }

    // 2. Check hashed email /roleAssignments/{emailHash}
    if (!hasAdminDoc && user.email) {
      try {
        const emailHash = await hashEmailSha256(user.email);
        const roleSnap = await getDoc(doc(db, 'roleAssignments', emailHash));
        if (roleSnap.exists()) {
          const data = roleSnap.data();
          if (data.role) {
            resolvedRole = data.role as UserRole;
          }
          if (data.assignedClubId) {
            assignedClubId = sanitizeId(String(data.assignedClubId), BLUEPRINT_LIMITS.SHORT_ID_MAX);
          }
        }
      } catch {
        // No pre-assigned role document or offline
      }
    }

    // 3. One-time silent bootstrap probe for database-backed admin seeding
    // (No plaintext admin email exists in client code; Firestore Rules validate the hash server-side)
    if (!hasAdminDoc) {
      let alreadyProbed = false;
      try {
        alreadyProbed = window.localStorage.getItem(`${BOOTSTRAP_PROBE_PREFIX}${user.uid}`) === '1';
      } catch {
        alreadyProbed = false;
      }

      if (!alreadyProbed || resolvedRole === 'SUPER_ADMIN') {
        try {
          await setDoc(doc(db, 'admins', user.uid), {
            uid: user.uid,
            role: 'SUPER_ADMIN',
            createdAt: serverTimestamp(),
          });
          resolvedRole = 'SUPER_ADMIN';
          hasAdminDoc = true;
        } catch {
          // Expected for standard non-admin accounts
        } finally {
          try {
            window.localStorage.setItem(`${BOOTSTRAP_PROBE_PREFIX}${user.uid}`, '1');
          } catch {
            // Ignore
          }
        }
      }
    }

    // 4. Upsert /users/{uid} with synchronized role & competitive profile
    const userPath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const effectiveClubId = assignedClubId || safeClubId;
    let hydratedExtras: Partial<UserProfileRecord> = {};

    try {
      const snap = await getDoc(userRef);
      const existingData = snap.exists() ? snap.data() : null;
      if (!snap.exists() || !existingData || !existingData.createdAt) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName,
          ...(user.email ? { email: truncateString(user.email, BLUEPRINT_LIMITS.EMAIL_MAX) } : {}),
          role: resolvedRole,
          assignedClubId,
          selectedClubId: effectiveClubId,
          profileCompleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        hydratedExtras = { profileCompleted: false };
      } else {
        const existingRawRole = existingData.role as UserRole | undefined;
        const hasExistingRole = typeof existingRawRole === 'string' && existingRawRole.length > 0;
        const existingRole: UserRole = existingRawRole || 'PLAYER';
        const finalRole: UserRole =
          hasAdminDoc || resolvedRole !== 'PLAYER' ? resolvedRole : existingRole;
        const existingAssignedClub =
          typeof existingData.assignedClubId === 'string' ? existingData.assignedClubId : null;
        // Master Admin can never be assigned as a Club Manager
        const finalAssignedClub =
          finalRole === 'SUPER_ADMIN'
            ? null
            : assignedClubId !== null
            ? assignedClubId
            : existingAssignedClub;
        resolvedRole = finalRole;
        assignedClubId = finalAssignedClub;

        hydratedExtras = {
          accountType: existingData.accountType || undefined,
          bdfcLeague: sanitizeBdfcLeague(existingData.bdfcLeague),
          inGameName: existingData.inGameName ? String(existingData.inGameName) : undefined,
          inGameUID: existingData.inGameUID ? String(existingData.inGameUID) : undefined,
          ovr: typeof existingData.ovr === 'number' ? existingData.ovr : undefined,
          starRating: typeof existingData.starRating === 'number' ? existingData.starRating : null,
          winRate: typeof existingData.winRate === 'number' ? existingData.winRate : null,
          playerPrice: typeof existingData.playerPrice === 'number' ? existingData.playerPrice : null,
          photoUrl: existingData.photoUrl ? String(existingData.photoUrl) : null,
          clubId: existingData.clubId ? String(existingData.clubId) : undefined,
          fbUrl: existingData.fbUrl ? String(existingData.fbUrl) : undefined,
          whatsappNumber: existingData.whatsappNumber ? String(existingData.whatsappNumber) : undefined,
          leagueName: existingData.leagueName ? String(existingData.leagueName) : undefined,
          leagueMessengerGroupLink: existingData.leagueMessengerGroupLink
            ? String(existingData.leagueMessengerGroupLink)
            : undefined,
          profileCompleted: Boolean(existingData.profileCompleted),
        };

        const updatePayload: Record<string, unknown> = {
          displayName,
          selectedClubId: finalAssignedClub || safeClubId,
          updatedAt: serverTimestamp(),
        };
        if (
          !hasExistingRole ||
          finalRole !== existingRole ||
          finalAssignedClub !== existingAssignedClub
        ) {
          updatePayload.role = finalRole;
          updatePayload.assignedClubId = finalAssignedClub;
        }
        await updateDoc(userRef, updatePayload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, userPath);
    }

    const profile: UserProfileRecord = {
      uid: user.uid,
      displayName,
      email: user.email || null,
      role: resolvedRole,
      assignedClubId,
      selectedClubId: assignedClubId || safeClubId,
      ...hydratedExtras,
    };
    setCachedUserProfileLocal(profile);
    return profile;
  })();

  inFlightRoleSync.set(user.uid, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightRoleSync.delete(user.uid);
  }
}

export async function updateUserCompetitiveProfile(
  uid: string,
  currentProfile: UserProfileRecord | null,
  input: {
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
  }
): Promise<UserProfileRecord> {
  const safeUid = sanitizeId(uid, BLUEPRINT_LIMITS.ID_MAX);
  const path = `users/${safeUid}`;
  const cleanClubId = sanitizeId(input.clubId || 'manchester-united', BLUEPRINT_LIMITS.SHORT_ID_MAX);
  const cleanDisplayName = truncateString(
    input.displayName || input.inGameName || currentProfile?.displayName || 'Arena Player',
    BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
  );
  const cleanOvr = Math.max(50, Math.min(130, Math.round(Number(input.ovr) || 100)));
  const cleanStar =
    input.starRating === null || input.starRating === undefined
      ? currentProfile?.starRating ?? null
      : Math.max(0, Math.min(500, Math.round(Number(input.starRating) || 0)));
  const cleanWinRate =
    input.winRate === null || input.winRate === undefined
      ? currentProfile?.winRate ?? null
      : Math.max(0, Math.min(100, Math.round(Number(input.winRate) || 0)));
  const cleanPrice =
    input.playerPrice === null || input.playerPrice === undefined
      ? currentProfile?.playerPrice ?? null
      : clampMoney(Number(input.playerPrice) || 500);
  const cleanPhotoUrl =
    input.photoUrl === undefined
      ? currentProfile?.photoUrl ?? null
      : input.photoUrl === null
      ? null
      : sanitizePlayerPhotoUrl(input.photoUrl);
  const cleanIgName = truncateString(input.inGameName, 50);
  const cleanIgUid = truncateString(input.inGameUID.replace(/[^\dA-Za-z_-]/g, ''), 24);
  const cleanBdfcLeague = sanitizeBdfcLeague(input.bdfcLeague);
  const cleanFb = input.fbUrl ? truncateString(input.fbUrl, 240) : null;
  const cleanWa = input.whatsappNumber ? truncateString(input.whatsappNumber, 24) : null;
  const cleanLeagueName = input.leagueName ? truncateString(input.leagueName, 80) : null;
  const cleanLeagueLink = input.leagueMessengerGroupLink
    ? truncateString(input.leagueMessengerGroupLink, 240)
    : null;

  try {
    await updateDoc(doc(db, 'users', safeUid), {
      displayName: cleanDisplayName,
      accountType: input.accountType,
      bdfcLeague: cleanBdfcLeague,
      inGameName: cleanIgName,
      inGameUID: cleanIgUid,
      ovr: cleanOvr,
      starRating: cleanStar,
      winRate: cleanWinRate,
      playerPrice: cleanPrice,
      photoUrl: cleanPhotoUrl,
      clubId: cleanClubId,
      fbUrl: cleanFb,
      whatsappNumber: cleanWa,
      leagueName: cleanLeagueName,
      leagueMessengerGroupLink: cleanLeagueLink,
      profileCompleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  const nextProfile: UserProfileRecord = {
    uid: safeUid,
    displayName: cleanDisplayName,
    email: currentProfile?.email ?? null,
    role: currentProfile?.role ?? 'PLAYER',
    assignedClubId: currentProfile?.assignedClubId ?? null,
    selectedClubId: currentProfile?.selectedClubId ?? cleanClubId,
    accountType: input.accountType,
    bdfcLeague: cleanBdfcLeague,
    inGameName: cleanIgName,
    inGameUID: cleanIgUid,
    ovr: cleanOvr,
    starRating: cleanStar,
    winRate: cleanWinRate,
    playerPrice: cleanPrice,
    photoUrl: cleanPhotoUrl,
    clubId: cleanClubId,
    fbUrl: cleanFb || undefined,
    whatsappNumber: cleanWa || undefined,
    leagueName: cleanLeagueName || undefined,
    leagueMessengerGroupLink: cleanLeagueLink || undefined,
    profileCompleted: true,
  };
  setCachedUserProfileLocal(nextProfile);
  return nextProfile;
}

export async function adminUpdateUserCompetitiveProfile(
  targetUid: string,
  existingProfile: UserProfileRecord | null,
  input: {
    displayName?: string;
    accountType?: 'player' | 'publisher' | 'admin';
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
  }
): Promise<UserProfileRecord> {
  const safeUid = sanitizeId(targetUid, BLUEPRINT_LIMITS.ID_MAX);
  const path = `users/${safeUid}`;
  const cleanClubId = sanitizeId(
    input.clubId || existingProfile?.clubId || existingProfile?.selectedClubId || 'manchester-united',
    BLUEPRINT_LIMITS.SHORT_ID_MAX
  );
  const cleanDisplayName = truncateString(
    input.displayName || input.inGameName || existingProfile?.displayName || 'Arena Player',
    BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
  );
  const cleanAccountType =
    input.accountType ||
    existingProfile?.accountType ||
    (existingProfile?.role === 'SUPER_ADMIN' || existingProfile?.role === 'LEAGUE_ADMIN'
      ? 'admin'
      : existingProfile?.role === 'CLUB_MANAGER'
      ? 'publisher'
      : 'player');
  const cleanOvr = Math.max(50, Math.min(130, Math.round(Number(input.ovr) || 100)));
  const cleanStar =
    input.starRating === null || input.starRating === undefined
      ? existingProfile?.starRating ?? null
      : Math.max(0, Math.min(500, Math.round(Number(input.starRating) || 0)));
  const cleanWinRate =
    input.winRate === null || input.winRate === undefined
      ? existingProfile?.winRate ?? null
      : Math.max(0, Math.min(100, Math.round(Number(input.winRate) || 0)));
  const cleanPrice =
    input.playerPrice === null || input.playerPrice === undefined
      ? existingProfile?.playerPrice ?? null
      : clampMoney(Number(input.playerPrice) || 500);
  const cleanPhotoUrl =
    input.photoUrl === undefined
      ? existingProfile?.photoUrl ?? null
      : input.photoUrl === null
      ? null
      : sanitizePlayerPhotoUrl(input.photoUrl);
  const cleanIgName = truncateString(input.inGameName, 50);
  const cleanIgUid = truncateString(input.inGameUID.replace(/[^\dA-Za-z_-]/g, ''), 24);
  const cleanBdfcLeague = sanitizeBdfcLeague(input.bdfcLeague);
  const cleanFb = input.fbUrl ? truncateString(input.fbUrl, 240) : null;
  const cleanWa = input.whatsappNumber ? truncateString(input.whatsappNumber, 24) : null;
  const cleanLeagueName = input.leagueName ? truncateString(input.leagueName, 80) : null;
  const cleanLeagueLink = input.leagueMessengerGroupLink
    ? truncateString(input.leagueMessengerGroupLink, 240)
    : null;

  try {
    await updateDoc(doc(db, 'users', safeUid), {
      displayName: cleanDisplayName,
      accountType: cleanAccountType,
      bdfcLeague: cleanBdfcLeague,
      inGameName: cleanIgName,
      inGameUID: cleanIgUid,
      ovr: cleanOvr,
      starRating: cleanStar,
      winRate: cleanWinRate,
      playerPrice: cleanPrice,
      photoUrl: cleanPhotoUrl,
      clubId: cleanClubId,
      selectedClubId: cleanClubId,
      fbUrl: cleanFb,
      whatsappNumber: cleanWa,
      leagueName: cleanLeagueName,
      leagueMessengerGroupLink: cleanLeagueLink,
      profileCompleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    uid: safeUid,
    displayName: cleanDisplayName,
    email: existingProfile?.email ?? null,
    role: existingProfile?.role ?? 'PLAYER',
    assignedClubId: existingProfile?.assignedClubId ?? null,
    selectedClubId: cleanClubId,
    accountType: cleanAccountType,
    bdfcLeague: cleanBdfcLeague,
    inGameName: cleanIgName,
    inGameUID: cleanIgUid,
    ovr: cleanOvr,
    starRating: cleanStar,
    winRate: cleanWinRate,
    playerPrice: cleanPrice,
    photoUrl: cleanPhotoUrl,
    clubId: cleanClubId,
    fbUrl: cleanFb || undefined,
    whatsappNumber: cleanWa || undefined,
    leagueName: cleanLeagueName || undefined,
    leagueMessengerGroupLink: cleanLeagueLink || undefined,
    profileCompleted: true,
  };
}

export async function assignRoleByEmail(
  adminUid: string,
  email: string,
  role: UserRole,
  assignedClubId?: string | null,
  label?: string
): Promise<RoleAssignmentRecord> {
  const emailHash = await hashEmailSha256(email);
  // Master Admin can never be assigned as a Club Manager
  const safeClub =
    role === 'SUPER_ADMIN'
      ? null
      : assignedClubId
      ? sanitizeId(assignedClubId, BLUEPRINT_LIMITS.SHORT_ID_MAX)
      : null;
  const safeLabel = label ? truncateString(label, 80) : null;
  const path = `roleAssignments/${emailHash}`;

  const ref = doc(db, 'roleAssignments', emailHash);
  try {
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        emailHash,
        role,
        assignedClubId: safeClub,
        label: safeLabel,
        assignedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        role,
        assignedClubId: safeClub,
        label: safeLabel,
        assignedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    }
    return {
      emailHash,
      role,
      assignedClubId: safeClub,
      label: safeLabel,
      assignedBy: adminUid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeRoleAssignment(emailHash: string): Promise<void> {
  const path = `roleAssignments/${emailHash}`;
  try {
    await deleteDoc(doc(db, 'roleAssignments', emailHash));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export const RBAC_PAGE_SIZE = 25;

export async function listRoleAssignments(
  cursorDoc: DocumentSnapshot | null = null,
  pageSize = RBAC_PAGE_SIZE
): Promise<{
  items: RoleAssignmentRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  try {
    const constraints: QueryConstraint[] = [
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
    ];
    if (cursorDoc) constraints.push(startAfter(cursorDoc));
    constraints.push(limit(pageSize));
    const snap = await getDocs(query(collection(db, 'roleAssignments'), ...constraints));
    return {
      items: snap.docs.map((d) => {
        const data = d.data();
        return {
          emailHash: String(data.emailHash || d.id),
          role: (data.role || 'PLAYER') as UserRole,
          assignedClubId: data.assignedClubId ? String(data.assignedClubId) : null,
          label: data.label ? String(data.label) : null,
          assignedBy: String(data.assignedBy || ''),
        };
      }),
      lastDoc: snap.docs[snap.docs.length - 1] || null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'roleAssignments');
  }
}

export async function listUserProfiles(
  cursorDoc: DocumentSnapshot | null = null,
  pageSize = RBAC_PAGE_SIZE
): Promise<{
  items: UserProfileRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  try {
    const constraints: QueryConstraint[] = [
      orderBy('createdAt', 'desc'),
      orderBy(documentId(), 'desc'),
    ];
    if (cursorDoc) constraints.push(startAfter(cursorDoc));
    constraints.push(limit(pageSize));
    const snap = await getDocs(query(collection(db, 'users'), ...constraints));
    return {
      items: snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Arena Player'),
          email: data.email ? String(data.email) : null,
          role: (data.role || 'PLAYER') as UserRole,
          assignedClubId: data.assignedClubId ? String(data.assignedClubId) : null,
          selectedClubId: String(data.selectedClubId || 'manchester-united'),
          accountType: data.accountType || undefined,
          bdfcLeague: sanitizeBdfcLeague(data.bdfcLeague),
          inGameName: data.inGameName ? String(data.inGameName) : undefined,
          inGameUID: data.inGameUID ? String(data.inGameUID) : undefined,
          ovr: typeof data.ovr === 'number' ? data.ovr : undefined,
          starRating: typeof data.starRating === 'number' ? data.starRating : null,
          winRate: typeof data.winRate === 'number' ? data.winRate : null,
          playerPrice: typeof data.playerPrice === 'number' ? data.playerPrice : null,
          photoUrl: data.photoUrl ? String(data.photoUrl) : null,
          clubId: data.clubId ? String(data.clubId) : undefined,
          fbUrl: data.fbUrl ? String(data.fbUrl) : undefined,
          whatsappNumber: data.whatsappNumber ? String(data.whatsappNumber) : undefined,
          leagueName: data.leagueName ? String(data.leagueName) : undefined,
          leagueMessengerGroupLink: data.leagueMessengerGroupLink
            ? String(data.leagueMessengerGroupLink)
            : undefined,
          profileCompleted: Boolean(data.profileCompleted),
        };
      }),
      lastDoc: snap.docs[snap.docs.length - 1] || null,
      hasMore: snap.docs.length === pageSize,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function listAssignableUsers(maxLimit = 100): Promise<UserProfileRecord[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(maxLimit))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Arena User'),
        email: data.email ? String(data.email) : null,
        role: (data.role || 'PLAYER') as UserRole,
        assignedClubId: data.assignedClubId ? String(data.assignedClubId) : null,
        selectedClubId: String(data.selectedClubId || 'manchester-united'),
        bdfcLeague: sanitizeBdfcLeague(data.bdfcLeague),
        inGameName: data.inGameName ? String(data.inGameName) : undefined,
        inGameUID: data.inGameUID ? String(data.inGameUID) : undefined,
        clubId: data.clubId ? String(data.clubId) : undefined,
        profileCompleted: Boolean(data.profileCompleted),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function listOfficialUserProfiles(maxLimit = 25): Promise<UserProfileRecord[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users'),
        where('role', 'in', ['REFEREE', 'LEAGUE_ADMIN', 'SUPER_ADMIN']),
        limit(maxLimit)
      )
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Arena Official'),
        email: data.email ? String(data.email) : null,
        role: (data.role || 'REFEREE') as UserRole,
        assignedClubId: data.assignedClubId ? String(data.assignedClubId) : null,
        selectedClubId: String(data.selectedClubId || 'manchester-united'),
        bdfcLeague: sanitizeBdfcLeague(data.bdfcLeague),
        inGameName: data.inGameName ? String(data.inGameName) : undefined,
        inGameUID: data.inGameUID ? String(data.inGameUID) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserProfileRole(
  userId: string,
  role: UserRole,
  assignedClubId: string | null,
  options?: {
    adminUid?: string;
    userEmail?: string | null;
    label?: string | null;
  }
): Promise<void> {
  const safeUid = sanitizeId(userId, BLUEPRINT_LIMITS.ID_MAX);
  // Master Admin can never be bound as a Club Manager
  const cleanClub =
    role === 'SUPER_ADMIN'
      ? null
      : assignedClubId
      ? sanitizeId(assignedClubId, BLUEPRINT_LIMITS.SHORT_ID_MAX)
      : null;
  const path = `users/${safeUid}`;
  try {
    let emailHash: string | null = null;
    let roleDocExists = false;
    if (options?.userEmail && options?.adminUid) {
      emailHash = await hashEmailSha256(options.userEmail);
      if (!(role === 'PLAYER' && !cleanClub)) {
        const snap = await getDoc(doc(db, 'roleAssignments', emailHash));
        roleDocExists = snap.exists();
      }
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', safeUid), {
      role,
      assignedClubId: cleanClub,
      updatedAt: serverTimestamp(),
    });

    if (role === 'SUPER_ADMIN') {
      batch.set(doc(db, 'admins', safeUid), {
        uid: safeUid,
        role: 'SUPER_ADMIN',
        createdAt: serverTimestamp(),
      });
    } else if (!options?.adminUid || safeUid !== options.adminUid) {
      batch.delete(doc(db, 'admins', safeUid));
    }

    if (emailHash && options?.adminUid) {
      const roleRef = doc(db, 'roleAssignments', emailHash);
      if (role === 'PLAYER' && !cleanClub) {
        batch.delete(roleRef);
      } else if (roleDocExists) {
        batch.update(roleRef, {
          role,
          assignedClubId: cleanClub,
          label: options.label ? truncateString(options.label, 80) : null,
          assignedBy: options.adminUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(roleRef, {
          emailHash,
          role,
          assignedClubId: cleanClub,
          label: options.label ? truncateString(options.label, 80) : null,
          assignedBy: options.adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function canAccessAdminMatchEngine(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN';
}

export function canManageTournamentsAndPlayers(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN';
}

export function canManageTransferWindow(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN' || role === 'MODERATOR';
}

export function canManageClubsAndTransfers(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN' || role === 'CLUB_MANAGER';
}

export function canDeployClubLineup(role: UserRole): boolean {
  return (
    role === 'SUPER_ADMIN' ||
    role === 'LEAGUE_ADMIN' ||
    role === 'CLUB_MANAGER' ||
    role === 'CAPTAIN'
  );
}

export function canActAsReferee(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN' || role === 'REFEREE';
}

export function canManageClusterAndRbac(role: UserRole): boolean {
  return role === 'SUPER_ADMIN';
}

/**
 * Only non-Player roles can update their own profile.
 * Player profiles & cards are exclusively updated by Master Admin.
 */
export function canEditOwnProfile(role: UserRole): boolean {
  return role !== 'PLAYER';
}

/**
 * Master Admin holds full website control except becoming a Club Manager.
 */
export function canBeClubManager(role: UserRole): boolean {
  return role === 'CLUB_MANAGER' || role === 'LEAGUE_ADMIN';
}
