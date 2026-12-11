import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  RoleAssignmentRecord,
  UserProfileRecord,
  UserRole,
} from '../types/infrastructure';
import { BLUEPRINT_LIMITS, sanitizeId, truncateString } from '../utils/validation';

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
  const safeClubId = sanitizeId(selectedClubId || 'dhaka-titans', BLUEPRINT_LIMITS.SHORT_ID_MAX);
  const displayName =
    truncateString(user.displayName || 'League Manager', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX) ||
    'League Manager';

  let resolvedRole: UserRole = 'CLUB_MANAGER';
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

  // 4. Upsert /users/{uid} with synchronized role
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const effectiveClubId = assignedClubId || safeClubId;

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
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingRawRole = existingData.role as UserRole | undefined;
      const hasExistingRole = typeof existingRawRole === 'string' && existingRawRole.length > 0;
      const existingRole: UserRole = existingRawRole || 'CLUB_MANAGER';
      const finalRole: UserRole =
        hasAdminDoc || resolvedRole !== 'CLUB_MANAGER' ? resolvedRole : existingRole;
      const existingAssignedClub =
        typeof existingData.assignedClubId === 'string' ? existingData.assignedClubId : null;
      const finalAssignedClub = assignedClubId !== null ? assignedClubId : existingAssignedClub;
      resolvedRole = finalRole;
      assignedClubId = finalAssignedClub;

      const updatePayload: Record<string, unknown> = {
        displayName,
        selectedClubId: finalAssignedClub || safeClubId,
        updatedAt: serverTimestamp(),
      };
      if (
        !hasExistingRole ||
        finalRole !== existingRole ||
        finalAssignedClub !== existingData.assignedClubId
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
  };
  setCachedUserProfileLocal(profile);
  return profile;
}

export async function assignRoleByEmail(
  adminUid: string,
  email: string,
  role: UserRole,
  assignedClubId?: string | null,
  label?: string
): Promise<RoleAssignmentRecord> {
  const emailHash = await hashEmailSha256(email);
  const safeClub = assignedClubId ? sanitizeId(assignedClubId, BLUEPRINT_LIMITS.SHORT_ID_MAX) : null;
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

export async function listRoleAssignments(): Promise<RoleAssignmentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'roleAssignments'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        emailHash: String(data.emailHash || d.id),
        role: (data.role || 'CLUB_MANAGER') as UserRole,
        assignedClubId: data.assignedClubId ? String(data.assignedClubId) : null,
        label: data.label ? String(data.label) : null,
        assignedBy: String(data.assignedBy || ''),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'roleAssignments');
  }
}

export async function listUserProfiles(): Promise<UserProfileRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Manager'),
        email: data.email ? String(data.email) : null,
        role: (data.role || 'CLUB_MANAGER') as UserRole,
        assignedClubId: data.assignedClubId ? String(data.assignedClubId) : null,
        selectedClubId: String(data.selectedClubId || 'dhaka-titans'),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserProfileRole(
  userId: string,
  role: UserRole,
  assignedClubId: string | null
): Promise<void> {
  const safeUid = sanitizeId(userId, BLUEPRINT_LIMITS.ID_MAX);
  const path = `users/${safeUid}`;
  try {
    await updateDoc(doc(db, 'users', safeUid), {
      role,
      assignedClubId: assignedClubId ? sanitizeId(assignedClubId, BLUEPRINT_LIMITS.SHORT_ID_MAX) : null,
      updatedAt: serverTimestamp(),
    });
    if (role === 'SUPER_ADMIN') {
      await setDoc(doc(db, 'admins', safeUid), {
        uid: safeUid,
        role: 'SUPER_ADMIN',
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function canAccessAdminMatchEngine(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN';
}

export function canManageTransferWindow(role: UserRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'LEAGUE_ADMIN' || role === 'MODERATOR';
}

export function canManageClubsAndTransfers(role: UserRole): boolean {
  return role !== 'SPECTATOR';
}

export function canManageClusterAndRbac(role: UserRole): boolean {
  return role === 'SUPER_ADMIN';
}
