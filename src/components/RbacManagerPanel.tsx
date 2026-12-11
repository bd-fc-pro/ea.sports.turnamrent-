import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck, Trash2, UserCheck, UserPlus } from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import {
  assignRoleByEmail,
  listRoleAssignments,
  listUserProfiles,
  removeRoleAssignment,
  updateUserProfileRole,
} from '../services/rbacService';
import {
  PRIMARY_ROLE_HIERARCHY,
  RoleAssignmentRecord,
  USER_ROLE_DESCRIPTIONS,
  USER_ROLE_LABELS,
  UserProfileRecord,
  UserRole,
} from '../types/infrastructure';
import { Button, StatusBadge, SurfaceCard } from './ui/Primitives';

const ALL_ROLES: UserRole[] = PRIMARY_ROLE_HIERARCHY;

export function RbacManagerPanel() {
  const { authUser, canManageSystem, state } = useLeague();
  const [assignments, setAssignments] = useState<RoleAssignmentRecord[]>([]);
  const [users, setUsers] = useState<UserProfileRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const [emailInput, setEmailInput] = useState('');
  const [roleInput, setRoleInput] = useState<UserRole>('LEAGUE_ADMIN');
  const [clubInput, setClubInput] = useState<string>('');
  const [labelInput, setLabelInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    if (!canManageSystem) return;
    setLoading(true);
    try {
      const [a, u] = await Promise.all([listRoleAssignments(), listUserProfiles()]);
      setAssignments(a);
      setUsers(u);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [canManageSystem]);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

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
      await assignRoleByEmail(
        authUser.uid,
        emailInput.trim(),
        roleInput,
        clubInput || null,
        labelInput.trim() || undefined
      );
      setEmailInput('');
      setLabelInput('');
      setFeedback(`Role ${USER_ROLE_LABELS[roleInput]} saved securely using SHA-256 email hash.`);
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
    if (role === 'LEAGUE_ADMIN') return 'indigo';
    if (role === 'REFEREE' || role === 'MODERATOR') return 'emerald';
    if (role === 'CAPTAIN') return 'violet';
    if (role === 'CLUB_MANAGER') return 'slate';
    return 'slate';
  };

  return (
    <div className="space-y-6">
      {/* Assign Role by Email (Stored as SHA-256 Hash in Firestore) */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl nm-chip-btn flex items-center justify-center text-amber-500">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-400">
                Database-Backed RBAC
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Assign User Roles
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
                User Google Email
              </label>
              <input
                type="email"
                required
                placeholder="manager@example.com"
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
                onChange={(e) => setRoleInput(e.target.value as UserRole)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {USER_ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Lock to Club (Optional)
              </label>
              <select
                value={clubInput}
                onChange={(e) => setClubInput(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value="">Any Club (Unrestricted)</option>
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
                placeholder="e.g. Season 1 Referee"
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

      {/* Active Signed-in Users */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
            Registered Accounts ({users.length})
          </h3>
          <StatusBadge tone="indigo">Live Firestore Users</StatusBadge>
        </div>

        {users.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            No user profiles loaded yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {users.map((u) => (
              <div
                key={u.uid}
                className="nm-inset rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {u.displayName}
                    </span>
                    <StatusBadge tone={roleTone(u.role)}>{USER_ROLE_LABELS[u.role]}</StatusBadge>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {u.email || u.uid} · Club: {u.assignedClubId || u.selectedClubId}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={u.role}
                    aria-label={`Change role for ${u.displayName}`}
                    onChange={async (e) => {
                      const nextRole = e.target.value as UserRole;
                      await updateUserProfileRole(u.uid, nextRole, u.assignedClubId ?? null);
                      await loadDirectory();
                    }}
                    className="h-9 px-3 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer"
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {USER_ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Pre-Assigned SHA-256 Email Role Rules */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
            Hashed Email Role Rules ({assignments.length})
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
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
