import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DocumentSnapshot } from 'firebase/firestore';
import {
  Camera,
  Check,
  Edit3,
  Globe,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import {
  adminUpdateUserCompetitiveProfile,
  assignRoleByEmail,
  listRoleAssignments,
  listUserProfiles,
  removeRoleAssignment,
  updateUserProfileRole,
} from '../services/rbacService';
import {
  BDFC_IN_GAME_LEAGUES,
  BdfcInGameLeague,
  PRIMARY_ROLE_HIERARCHY,
  RoleAssignmentRecord,
  USER_ROLE_DESCRIPTIONS,
  USER_ROLE_LABELS,
  UserProfileRecord,
  UserRole,
} from '../types/infrastructure';
import { CLUB_CREST_PRESETS, isValidFbOrMessengerUrl } from '../types/tournament';
import { isGalleryPhotoRef } from '../data/playerPhotoGallery';
import { processPlayerPortraitFile } from '../utils/imageUpload';
import { EsportsPlayerCard } from './PlayerCard';
import { PlayerPhotoGalleryPicker } from './PlayerPhotoGalleryPicker';
import { Button, ModalShell, StatusBadge, SurfaceCard } from './ui/Primitives';

const ALL_ROLES: UserRole[] = PRIMARY_ROLE_HIERARCHY;

function formatRoleOptionLabel(role: UserRole): string {
  return role === 'PLAYER' ? 'Player (Default)' : USER_ROLE_LABELS[role];
}

export function RbacManagerPanel() {
  const {
    authUser,
    canManageSystem,
    state,
    pushToast,
    adminAssignClubManager,
    adminSyncLinkedPlayerFromProfile,
  } = useLeague();
  const [assignments, setAssignments] = useState<RoleAssignmentRecord[]>([]);
  const [assignmentsCursor, setAssignmentsCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreAssignments, setHasMoreAssignments] = useState(false);
  const [loadingMoreAssignments, setLoadingMoreAssignments] = useState(false);

  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [usersCursor, setUsersCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreUsers, setHasMoreUsers] = useState(false);
  const [loadingMoreUsers, setLoadingMoreUsers] = useState(false);

  const [loading, setLoading] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<UserRole>('LEAGUE_ADMIN');
  const [clubInput, setClubInput] = useState<string>('');
  const [labelInput, setLabelInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Master Admin Player Profile Editor Modal State
  const [editingUser, setEditingUser] = useState<UserProfileRecord | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editInGameName, setEditInGameName] = useState('');
  const [editInGameUID, setEditInGameUID] = useState('');
  const [editOvr, setEditOvr] = useState(108);
  const [editStarRating, setEditStarRating] = useState(30);
  const [editPlayerPrice, setEditPlayerPrice] = useState(500);
  const [editWinRate, setEditWinRate] = useState(85);
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editClubId, setEditClubId] = useState('manchester-united');
  const [editBdfcLeague, setEditBdfcLeague] = useState<BdfcInGameLeague>('BDFC WARBORN');
  const [editFbUrl, setEditFbUrl] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const loadDirectory = useCallback(async () => {
    if (!canManageSystem) return;
    setLoading(true);
    try {
      const [aPage, uPage] = await Promise.all([listRoleAssignments(), listUserProfiles()]);
      setAssignments(aPage.items);
      setAssignmentsCursor(aPage.lastDoc);
      setHasMoreAssignments(aPage.hasMore);
      setUsers(uPage.items);
      setUsersCursor(uPage.lastDoc);
      setHasMoreUsers(uPage.hasMore);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [canManageSystem]);

  const loadMoreUsers = useCallback(async () => {
    if (!canManageSystem || !usersCursor || loadingMoreUsers || !hasMoreUsers) return;
    setLoadingMoreUsers(true);
    try {
      const page = await listUserProfiles(usersCursor);
      setUsers((prev) => {
        const map = new Map<string, UserProfileRecord>();
        [...prev, ...page.items].forEach((u) => map.set(u.uid, u));
        return Array.from(map.values());
      });
      setUsersCursor(page.lastDoc);
      setHasMoreUsers(page.hasMore);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMoreUsers(false);
    }
  }, [canManageSystem, hasMoreUsers, loadingMoreUsers, usersCursor]);

  const loadMoreAssignments = useCallback(async () => {
    if (!canManageSystem || !assignmentsCursor || loadingMoreAssignments || !hasMoreAssignments) return;
    setLoadingMoreAssignments(true);
    try {
      const page = await listRoleAssignments(assignmentsCursor);
      setAssignments((prev) => {
        const map = new Map<string, RoleAssignmentRecord>();
        [...prev, ...page.items].forEach((a) => map.set(a.emailHash, a));
        return Array.from(map.values());
      });
      setAssignmentsCursor(page.lastDoc);
      setHasMoreAssignments(page.hasMore);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingMoreAssignments(false);
    }
  }, [assignmentsCursor, canManageSystem, hasMoreAssignments, loadingMoreAssignments]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const openProfileEditor = (u: UserProfileRecord) => {
    setEditingUser(u);
    setEditFullName(u.displayName || '');
    setEditInGameName(u.inGameName || u.displayName || '');
    setEditInGameUID(u.inGameUID || '');
    setEditOvr(typeof u.ovr === 'number' ? u.ovr : 108);
    setEditStarRating(typeof u.starRating === 'number' ? u.starRating : 30);
    setEditPlayerPrice(typeof u.playerPrice === 'number' ? u.playerPrice : 500);
    setEditWinRate(typeof u.winRate === 'number' ? u.winRate : 85);
    setEditPhotoUrl(u.photoUrl || '');
    setEditClubId(u.clubId || u.assignedClubId || u.selectedClubId || 'manchester-united');
    setEditBdfcLeague(u.bdfcLeague || 'BDFC WARBORN');
    setEditFbUrl(u.fbUrl || '');
    setEditWhatsapp(u.whatsappNumber || '');
    setEditError(null);
  };

  const handleAdminPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setEditError(null);
    try {
      const optimized = await processPlayerPortraitFile(file);
      setEditPhotoUrl(optimized);
      pushToast('success', 'Portrait image optimized and ready to save.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process portrait photo.';
      setEditError(msg);
      pushToast('error', msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSaveAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    const cleanFullName = (editFullName.trim() || editInGameName.trim()).slice(0, 50);
    const cleanIgName = editInGameName.trim();
    const cleanUidDigits = editInGameUID.trim();

    if (!cleanIgName) {
      setEditError('Please enter the player In-Game Name.');
      return;
    }
    if (cleanUidDigits && !/^\d{4,20}$/.test(cleanUidDigits)) {
      setEditError('FC Mobile UID must be 4-20 numeric digits.');
      return;
    }
    if (editFbUrl.trim() && !isValidFbOrMessengerUrl(editFbUrl)) {
      setEditError('Facebook / Messenger link must start with https://facebook.com, fb.com, or m.me.');
      return;
    }

    setSavingProfile(true);
    try {
      const updated = await adminUpdateUserCompetitiveProfile(editingUser.uid, editingUser, {
        displayName: cleanFullName,
        bdfcLeague: editBdfcLeague,
        inGameName: cleanIgName,
        inGameUID: cleanUidDigits || '00000000',
        ovr: Math.max(50, Math.min(130, Number(editOvr) || 105)),
        starRating: Math.max(0, Math.min(500, Math.round(Number(editStarRating) || 0))),
        winRate: Math.max(0, Math.min(100, Math.round(Number(editWinRate) || 0))),
        playerPrice: Math.max(50, Math.min(50000, Math.round(Number(editPlayerPrice) || 500))),
        photoUrl: editPhotoUrl.trim() || null,
        clubId: editClubId,
        fbUrl: editFbUrl.trim() || undefined,
        whatsappNumber: editWhatsapp.trim() || undefined,
      });
      adminSyncLinkedPlayerFromProfile(editingUser.uid, updated);
      setUsers((prev) => prev.map((item) => (item.uid === editingUser.uid ? { ...item, ...updated } : item)));
      pushToast('success', `Updated official profile & card for ${updated.displayName}.`);
      setEditingUser(null);
    } catch (err) {
      console.error(err);
      setEditError('Failed to save profile update in Firestore.');
    } finally {
      setSavingProfile(false);
    }
  };

  if (!canManageSystem) {
    return (
      <SurfaceCard className="p-6 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
          Master Admin Access Required
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Role assignments and permissions are managed strictly in Firestore by verified Master Admins.
        </p>
      </SurfaceCard>
    );
  }

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !emailInput.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const effectiveClub = roleInput === 'SUPER_ADMIN' ? null : clubInput || null;
      await assignRoleByEmail(
        authUser.uid,
        emailInput.trim(),
        roleInput,
        effectiveClub,
        labelInput.trim() || undefined
      );
      setEmailInput('');
      setLabelInput('');
      setFeedback(`Role ${formatRoleOptionLabel(roleInput)} saved securely for that Gmail account.`);
      await loadDirectory();
    } catch (err) {
      console.error(err);
      setFeedback('Could not save role assignment.');
    } finally {
      setSaving(false);
    }
  };

  const roleTone = (role: UserRole) => {
    if (role === 'SUPER_ADMIN') return 'amber';
    if (role === 'LEAGUE_ADMIN') return 'rose';
    if (role === 'CLUB_MANAGER') return 'indigo';
    if (role === 'REFEREE' || role === 'MODERATOR') return 'emerald';
    if (role === 'CAPTAIN') return 'violet';
    return 'slate';
  };

  const editCrest = CLUB_CREST_PRESETS.find((c) => c.id === editClubId) || CLUB_CREST_PRESETS[0];

  return (
    <div className="space-y-6">
      {/* Assign Role by Gmail (Stored as SHA-256 Hash in Firestore) */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl nm-chip-btn flex items-center justify-center text-amber-500">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                Gmail-Verified RBAC · Default Role: Player
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Assign User Roles by Gmail
              </h2>
            </div>
          </div>

          <Button size="xs" variant="secondary" disabled={loading} onClick={loadDirectory}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Directory
          </Button>
        </div>

        <form onSubmit={handleAssignSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                User Gmail Address
              </label>
              <input
                type="email"
                required
                placeholder="player@gmail.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Assigned Role
              </label>
              <select
                value={roleInput}
                onChange={(e) => {
                  const next = e.target.value as UserRole;
                  setRoleInput(next);
                  if (next === 'SUPER_ADMIN') setClubInput('');
                }}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {formatRoleOptionLabel(r)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Assign Club (For Manager / Captain)
              </label>
              <select
                value={roleInput === 'SUPER_ADMIN' ? '' : clubInput}
                disabled={roleInput === 'SUPER_ADMIN'}
                onChange={(e) => setClubInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed"
              >
                <option value="">
                  {roleInput === 'SUPER_ADMIN'
                    ? 'Master Admin cannot manage a club'
                    : 'Any Club (Unrestricted)'}
                </option>
                {state.clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.shortCode})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Note / Label
              </label>
              <input
                type="text"
                placeholder="e.g. Group A Referee"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {USER_ROLE_DESCRIPTIONS[roleInput]}
            </p>
            <Button type="submit" size="sm" variant="primary" disabled={saving}>
              <UserCheck className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Role Assignment'}
            </Button>
          </div>

          {feedback && (
            <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-4 py-2.5 rounded-2xl">
              {feedback}
            </div>
          )}
        </form>
      </SurfaceCard>

      {/* Active Signed-in Gmail Users + Master Admin Profile Editor */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
              Registered Gmail Accounts ({users.length})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Assign roles, appoint Club Managers, and edit any Player&apos;s official profile &amp; trading card below.
            </p>
          </div>
          <StatusBadge tone="indigo">Live Firestore Users</StatusBadge>
        </div>

        {users.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No user profiles loaded yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {users.map((u) => {
              const isSelf = authUser?.uid === u.uid;
              const isSuperAdminRow = u.role === 'SUPER_ADMIN';
              return (
                <div
                  key={u.uid}
                  className="nm-inset rounded-2xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                        {u.displayName}
                      </span>
                      <StatusBadge tone={roleTone(u.role)}>{formatRoleOptionLabel(u.role)}</StatusBadge>
                      {isSelf && <StatusBadge tone="amber">You</StatusBadge>}
                      {u.ovr && (
                        <StatusBadge tone="slate">OVR {u.ovr}</StatusBadge>
                      )}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {u.email || u.uid}
                      {u.inGameName ? ` · ID: ${u.inGameName}` : ''}
                      {' · '}
                      Club: {u.assignedClubId || u.clubId || u.selectedClubId}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => openProfileEditor(u)}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Profile
                    </Button>

                    <select
                      value={u.role}
                      aria-label={`Change role for ${u.displayName}`}
                      onChange={async (e) => {
                        const nextRole = e.target.value as UserRole;
                        const nextClub = nextRole === 'SUPER_ADMIN' ? null : u.assignedClubId ?? null;
                        if (nextRole === 'CLUB_MANAGER' && nextClub) {
                          await adminAssignClubManager(nextClub, {
                            uid: u.uid,
                            displayName: u.inGameName || u.displayName,
                            email: u.email,
                            role: nextRole,
                          });
                        } else {
                          await updateUserProfileRole(u.uid, nextRole, nextClub, {
                            adminUid: authUser?.uid,
                            userEmail: u.email,
                          });
                          pushToast(
                            'success',
                            `${u.displayName} role updated to ${formatRoleOptionLabel(nextRole)}.`
                          );
                        }
                        await loadDirectory();
                      }}
                      className="h-9 px-3 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {formatRoleOptionLabel(r)}
                        </option>
                      ))}
                    </select>

                    <select
                      value={isSuperAdminRow ? '' : u.assignedClubId || ''}
                      disabled={isSuperAdminRow}
                      aria-label={`Assign club lock for ${u.displayName}`}
                      onChange={async (e) => {
                        const nextClubId = e.target.value || null;
                        if (nextClubId && u.role === 'CLUB_MANAGER') {
                          await adminAssignClubManager(nextClubId, {
                            uid: u.uid,
                            displayName: u.inGameName || u.displayName,
                            email: u.email,
                            role: u.role,
                          });
                        } else {
                          await updateUserProfileRole(u.uid, u.role, nextClubId, {
                            adminUid: authUser?.uid,
                            userEmail: u.email,
                          });
                          pushToast(
                            'success',
                            nextClubId
                              ? `${u.displayName} assigned to ${nextClubId}.`
                              : `${u.displayName} club lock cleared.`
                          );
                        }
                        await loadDirectory();
                      }}
                      className="h-9 px-3 rounded-xl nm-input text-[10px] font-bold cursor-pointer max-w-[165px] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <option value="">
                        {isSuperAdminRow ? 'No Club (Master Admin)' : 'Any Club'}
                      </option>
                      {state.clubs.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.shortCode} · {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
            {hasMoreUsers && (
              <div className="flex justify-center pt-2">
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={loadingMoreUsers}
                  onClick={loadMoreUsers}
                >
                  {loadingMoreUsers ? 'Loading...' : 'Load More Accounts'}
                </Button>
              </div>
            )}
          </div>
        )}
      </SurfaceCard>

      {/* Pre-Assigned SHA-256 Email Role Rules */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
            Hashed Gmail Role Rules ({assignments.length})
          </h3>
          <StatusBadge tone="emerald">Privacy Protected</StatusBadge>
        </div>

        {assignments.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No pre-assigned email hash rules configured yet.
          </p>
        ) : (
          <div className="space-y-2">
            {assignments.map((item) => (
              <div
                key={item.emailHash}
                className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={roleTone(item.role)}>
                      {USER_ROLE_LABELS[item.role]}
                    </StatusBadge>
                    {item.label && (
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {item.label}
                      </span>
                    )}
                    {item.assignedClubId && (
                      <StatusBadge tone="slate">{item.assignedClubId}</StatusBadge>
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 truncate mt-1">
                    SHA-256: {item.emailHash}
                  </div>
                </div>

                <Button
                  size="xs"
                  variant="danger"
                  onClick={async () => {
                    await removeRoleAssignment(item.emailHash);
                    await loadDirectory();
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            ))}
            {hasMoreAssignments && (
              <div className="flex justify-center pt-2">
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={loadingMoreAssignments}
                  onClick={loadMoreAssignments}
                >
                  {loadingMoreAssignments ? 'Loading...' : 'Load More Rules'}
                </Button>
              </div>
            )}
          </div>
        )}
      </SurfaceCard>

      {/* Master Admin Player Profile Editor Modal */}
      <ModalShell
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        title={`Edit Profile · ${editingUser?.displayName || 'Player'}`}
        subtitle={`Master Admin profile & player card control (${editingUser?.email || editingUser?.uid || ''})`}
        maxWidthClass="max-w-4xl"
      >
        {editingUser && (
          <form onSubmit={handleSaveAdminProfile} className="max-h-[78vh] overflow-y-auto pr-1">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={50}
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      ID Name (In-Game) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={32}
                      value={editInGameName}
                      onChange={(e) => setEditInGameName(e.target.value)}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      OVR
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={130}
                      value={editOvr}
                      onChange={(e) => setEditOvr(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      STAR
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={editStarRating}
                      onChange={(e) => setEditStarRating(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      PRICE (৳)
                    </label>
                    <input
                      type="number"
                      min={50}
                      max={50000}
                      step={50}
                      value={editPlayerPrice}
                      onChange={(e) => setEditPlayerPrice(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      WIN RATE %
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={editWinRate}
                      onChange={(e) => setEditWinRate(Number(e.target.value))}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                    />
                  </div>
                </div>

                {/* Portrait Selection: Local HD Gallery + Upload / URL Fallback */}
                <div className="nm-inset rounded-2xl p-3 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-sky-500" />
                      Player Portrait
                    </span>
                    {editPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setEditPhotoUrl('')}
                        className="text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <PlayerPhotoGalleryPicker
                    value={editPhotoUrl}
                    onSelect={(galleryRef) => setEditPhotoUrl(galleryRef)}
                    onClear={() => setEditPhotoUrl('')}
                    compact
                  />

                  <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAdminPhotoUpload}
                      className="hidden"
                    />
                    <Button
                      type="button"
                      size="xs"
                      variant="secondary"
                      disabled={uploadingPhoto}
                      onClick={() => photoInputRef.current?.click()}
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      {uploadingPhoto ? 'Optimizing...' : 'Upload Photo'}
                    </Button>
                    <input
                      type="url"
                      placeholder="Or paste HTTPS portrait URL..."
                      value={
                        editPhotoUrl.startsWith('data:') || isGalleryPhotoRef(editPhotoUrl)
                          ? ''
                          : editPhotoUrl
                      }
                      onChange={(e) => setEditPhotoUrl(e.target.value)}
                      className="flex-1 min-w-[150px] h-9 px-3 rounded-xl nm-input text-xs font-medium"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      FC Mobile UID
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={editInGameUID}
                      onChange={(e) => setEditInGameUID(e.target.value)}
                      placeholder="e.g., 90881234"
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-mono font-bold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                      Club Crest
                    </label>
                    <select
                      value={editClubId}
                      onChange={(e) => setEditClubId(e.target.value)}
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                    >
                      {CLUB_CREST_PRESETS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.shortCode})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* BDFC League */}
                <div className="space-y-1.5">
                  <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    BDFC League
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {BDFC_IN_GAME_LEAGUES.map((lg) => {
                      const active = editBdfcLeague === lg;
                      return (
                        <button
                          key={lg}
                          type="button"
                          onClick={() => setEditBdfcLeague(lg)}
                          className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-wider text-left flex items-center justify-between border cursor-pointer ${
                            active
                              ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white border-transparent'
                              : 'nm-inset border-transparent text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <span className="truncate">{lg}</span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Globe className="w-3 h-3" />
                      Facebook Link
                    </label>
                    <input
                      type="url"
                      value={editFbUrl}
                      onChange={(e) => setEditFbUrl(e.target.value)}
                      placeholder="https://facebook.com/..."
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={editWhatsapp}
                      onChange={(e) => setEditWhatsapp(e.target.value)}
                      placeholder="+88017XXXXXXXX"
                      className="w-full h-10 px-3 rounded-2xl nm-input text-xs font-mono font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* Right Column: Live Card Preview */}
              <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-2">
                <div className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-sky-400 px-1">
                  Live Card Preview
                </div>
                <div className="max-w-[330px] mx-auto w-full">
                  <EsportsPlayerCard
                    fullName={editFullName.trim() || editInGameName.trim() || 'PLAYER NAME'}
                    idName={editInGameName.trim() || 'ID_Handle'}
                    ovr={Number(editOvr) || 108}
                    starRating={Number(editStarRating) || 0}
                    price={Number(editPlayerPrice) || 500}
                    winRate={Number(editWinRate) || 0}
                    photoUrl={editPhotoUrl || null}
                    clubId={editCrest.id}
                    clubShortCode={editCrest.shortCode}
                    clubAccentColor={editCrest.accentColor}
                    clubName={editCrest.name}
                    canEditPhoto
                    onEditPhoto={() => photoInputRef.current?.click()}
                  />
                </div>
              </div>
            </div>

            {editError && (
              <div className="mt-4 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-300">
                {editError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-slate-200/80 dark:border-white/10">
              <Button variant="outline" size="sm" onClick={() => setEditingUser(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" disabled={savingProfile || uploadingPhoto}>
                <Check className="w-4 h-4" />
                {savingProfile ? 'Saving...' : 'Save Player Profile'}
              </Button>
            </div>
          </form>
        )}
      </ModalShell>
    </div>
  );
}
