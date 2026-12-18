import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  Settings2,
  Shield,
  Sliders,
  Swords,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  ResultUploadAuthority,
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRegistrationRecord,
  TournamentStage,
} from '../types/tournament';
import { Button, StatusBadge } from './ui/Primitives';

interface TournamentCommandPanelProps {
  tournament: TournamentRecord;
  registrations: TournamentRegistrationRecord[];
  matches: TournamentMatchRecord[];
  onAutoProgress: () => Promise<void>;
  onAutoGroupSetup: () => Promise<void>;
  onAutoMatchDeploy: () => Promise<void>;
  onManualGroupAssign: (regId: string, groupName: string | null) => Promise<void>;
  onManualMatchDeploy: (input: {
    stage: TournamentStage;
    groupName?: string | null;
    homeReg: TournamentRegistrationRecord;
    awayReg: TournamentRegistrationRecord;
  }) => Promise<void>;
  onUpdateUploadAuthority: (authority: ResultUploadAuthority) => Promise<void>;
  onEmergencyReset: () => Promise<void>;
  onDeleteTournament: () => Promise<void>;
  onCopyInviteKey: (key: string) => void;
}

const GROUPS = ['A', 'B', 'C', 'D'];
const MANUAL_STAGES: TournamentStage[] = ['GROUP', 'R16', 'QTR', 'SEMI', '3RD_PLACE', 'FINAL'];

export function TournamentCommandPanel({
  tournament,
  registrations,
  matches,
  onAutoProgress,
  onAutoGroupSetup,
  onAutoMatchDeploy,
  onManualGroupAssign,
  onManualMatchDeploy,
  onUpdateUploadAuthority,
  onEmergencyReset,
  onDeleteTournament,
  onCopyInviteKey,
}: TournamentCommandPanelProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [manualGroupOpen, setManualGroupOpen] = useState(false);
  const [manualMatchOpen, setManualMatchOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const approvedClubs = useMemo(
    () => registrations.filter((r) => r.status === 'APPROVED'),
    [registrations]
  );
  const pendingCount = useMemo(
    () => registrations.filter((r) => r.status === 'PENDING').length,
    [registrations]
  );

  const [manualStage, setManualStage] = useState<TournamentStage>('GROUP');
  const [manualGroup, setManualGroup] = useState<string>('A');
  const [homeRegId, setHomeRegId] = useState<string>('');
  const [awayRegId, setAwayRegId] = useState<string>('');

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusyAction(key);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  };

  const uploadAuthority: ResultUploadAuthority =
    tournament.resultUploadAuthority || 'PLAYER';
  const teamSize = tournament.teamSize || 6;
  const legsPerPairing = tournament.legsPerPairing === 1 ? 1 : 2;

  return (
    <div className="space-y-5">
      {/* Dual-Theme Command Header Card */}
      <div className="nm-flat rounded-[26px] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600/10 dark:bg-[#ff7a45]/15 border border-indigo-500/20 dark:border-[#ff7a45]/30 flex items-center justify-center text-indigo-600 dark:text-[#ff7a45] shrink-0">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-indigo-600 dark:text-[#ff7a45]">
                Admin & Master Admin Control
              </div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Tournament Command
              </h2>
            </div>
          </div>
          <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
            {teamSize}v{teamSize} · {teamSize * legsPerPairing} matches/tie
          </span>
        </div>

        {/* Live Counters */}
        <div className="grid grid-cols-3 gap-3 tabular-nums">
          <div className="nm-inset rounded-2xl p-3.5 text-center">
            <div className="text-xl font-black font-mono text-slate-900 dark:text-white">
              {approvedClubs.length}/{tournament.maxSlots}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Approved Clubs
            </div>
          </div>
          <div className="nm-inset rounded-2xl p-3.5 text-center">
            <div className="text-xl font-black font-mono text-emerald-600 dark:text-emerald-400">
              {matches.length}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Fixtures
            </div>
          </div>
          <div className="nm-inset rounded-2xl p-3.5 text-center">
            <div className="text-xl font-black font-mono text-amber-600 dark:text-amber-400">
              {pendingCount}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Pending Requests
            </div>
          </div>
        </div>
      </div>

      {/* 6-Step Command Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Step 01: Auto-Progression */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-indigo-600 dark:text-[#ff7a45]">
              01. Stage Engine
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Rocket className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45]" />
              Auto-Progression
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Advance the Top 2 clubs from Groups A–D to Quarter-Finals, push winners to Semi-Finals,
              Final & 3rd Place, and crown the Champion.
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={busyAction !== null}
            onClick={() => runAction('advance', onAutoProgress)}
            className="w-full"
          >
            {busyAction === 'advance' ? 'Advancing Stage...' : 'Advance Stage'}
          </Button>
        </div>

        {/* Step 02: Auto Group Setup */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
              02. Group Seeding
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Auto Group Setup
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Snake-seed approved clubs evenly across Groups A, B, C, and D (16 clubs into 4 balanced
              groups of 4).
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={busyAction !== null || approvedClubs.length < 4}
            onClick={() => runAction('autogroup', onAutoGroupSetup)}
            className="w-full"
          >
            {busyAction === 'autogroup' ? 'Distributing...' : 'Auto-Assign Groups A–D'}
          </Button>
        </div>

        {/* Step 03: Auto Match Deploy */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
              03. 2-Leg Fixtures
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Swords className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Auto Match Deploy
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Generate group round-robin Club-vs-Club ties with {teamSize} player pairs ×{' '}
              {legsPerPairing} leg{legsPerPairing > 1 ? 's' : ''} ({teamSize * legsPerPairing} Home
              & Away matches per tie).
            </p>
          </div>
          <Button
            size="sm"
            variant="primary"
            disabled={busyAction !== null || approvedClubs.length < 4}
            onClick={() => runAction('automatch', onAutoMatchDeploy)}
            className="w-full"
          >
            {busyAction === 'automatch' ? 'Deploying...' : 'Deploy Group Fixtures'}
          </Button>
        </div>

        {/* Step 04: Manual Group Setup */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-violet-600 dark:text-violet-400">
              04. Custom Seeding
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-violet-600 dark:text-violet-400" />
              Manual Group Setup
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Assign or reassign any approved club directly into Group A, B, C, or D.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setManualGroupOpen((v) => !v)}
            className="w-full"
          >
            {manualGroupOpen ? 'Hide Group Assignments' : 'Assign Club Groups'}
          </Button>
        </div>

        {/* Step 05: Manual Match Deploy */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
              05. Custom Fixture
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Manual Match Deploy
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Deploy a custom Club-vs-Club 2-leg tie for any group or knockout stage.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setManualMatchOpen((v) => !v)}
            className="w-full"
          >
            {manualMatchOpen ? 'Close Match Creator' : 'Create Custom Match'}
          </Button>
        </div>

        {/* Step 06: Result Upload Type */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-teal-600 dark:text-teal-400">
              06. Upload Authority
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Upload className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              Result Upload Type
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Allow paired players and managers to report scores or restrict uploads strictly to
              Publisher / Admin.
            </p>
          </div>
          <div className="nm-inset rounded-xl p-1 grid grid-cols-2 gap-1">
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => runAction('auth-player', () => onUpdateUploadAuthority('PLAYER'))}
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                uploadAuthority === 'PLAYER'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Player Upload
            </button>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() =>
                runAction('auth-pub', () => onUpdateUploadAuthority('PUBLISHER_ONLY'))
              }
              className={`min-h-[38px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                uploadAuthority === 'PUBLISHER_ONLY'
                  ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Only Publisher
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Step 04 Drawer: Manual Group Assignment */}
      {manualGroupOpen && (
        <div className="nm-flat rounded-[24px] p-5 space-y-3.5 border border-violet-500/30">
          <div className="text-sm font-bold text-violet-700 dark:text-violet-300 flex items-center gap-2">
            <Settings2 className="w-4 h-4" />
            Manual Group Setup ({approvedClubs.length} Approved Clubs)
          </div>
          {approvedClubs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Approve clubs in the Clubs tab first.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {approvedClubs.map((club) => (
                <div
                  key={club.id}
                  className="nm-inset rounded-2xl p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {club.inGameName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      OVR {club.ovr} · {club.groupName ? `Group ${club.groupName}` : 'Unassigned'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {GROUPS.map((g) => (
                      <button
                        key={g}
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() =>
                          runAction(`grp-${club.id}-${g}`, () => onManualGroupAssign(club.id, g))
                        }
                        className={`w-8 h-8 rounded-lg text-xs font-black transition-all cursor-pointer ${
                          club.groupName === g
                            ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                            : 'bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-indigo-500/15'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Expandable Step 05 Drawer: Manual Match Creator */}
      {manualMatchOpen && (
        <div className="nm-flat rounded-[24px] p-5 space-y-3.5 border border-sky-500/30">
          <div className="text-sm font-bold text-sky-700 dark:text-sky-300">
            Create Custom Club-vs-Club Fixture ({teamSize}v{teamSize} · {teamSize * legsPerPairing}{' '}
            Matches)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={manualStage}
              onChange={(e) => setManualStage(e.target.value as TournamentStage)}
              className="h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
            >
              {MANUAL_STAGES.map((st) => (
                <option key={st} value={st}>
                  Stage: {st}
                </option>
              ))}
            </select>

            {manualStage === 'GROUP' && (
              <select
                value={manualGroup}
                onChange={(e) => setManualGroup(e.target.value)}
                className="h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                {GROUPS.map((g) => (
                  <option key={g} value={g}>
                    Group {g}
                  </option>
                ))}
              </select>
            )}

            <select
              value={homeRegId}
              onChange={(e) => setHomeRegId(e.target.value)}
              className="h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="">Select Home Club...</option>
              {approvedClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.inGameName} {c.groupName ? `(Group ${c.groupName})` : ''}
                </option>
              ))}
            </select>

            <select
              value={awayRegId}
              onChange={(e) => setAwayRegId(e.target.value)}
              className="h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="">Select Away Club...</option>
              {approvedClubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.inGameName} {c.groupName ? `(Group ${c.groupName})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="primary"
              disabled={busyAction !== null || !homeRegId || !awayRegId || homeRegId === awayRegId}
              onClick={() => {
                const homeReg = approvedClubs.find((c) => c.id === homeRegId);
                const awayReg = approvedClubs.find((c) => c.id === awayRegId);
                if (!homeReg || !awayReg) return;
                runAction('manual-deploy', async () => {
                  await onManualMatchDeploy({
                    stage: manualStage,
                    groupName: manualStage === 'GROUP' ? manualGroup : null,
                    homeReg,
                    awayReg,
                  });
                  setHomeRegId('');
                  setAwayRegId('');
                });
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Deploy Club Tie
            </Button>
          </div>
        </div>
      )}

      {/* Invite Join Key (if invited tournament) */}
      {tournament.entryType === 'invited' && tournament.inviteKey && (
        <div className="nm-flat rounded-[24px] p-5 flex flex-wrap items-center justify-between gap-3 border border-amber-400/50 dark:border-amber-400/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center">
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                Invitation Join Key
              </div>
              <div className="text-base font-mono font-black tracking-widest text-slate-900 dark:text-white">
                {tournament.inviteKey}
              </div>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => onCopyInviteKey(tournament.inviteKey!)}
          >
            <Copy className="w-3.5 h-3.5" />
            Copy Key
          </Button>
        </div>
      )}

      {/* Emergency Reset & Danger Zone */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="nm-flat rounded-[24px] p-5 border border-amber-400/40 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-black text-amber-700 dark:text-amber-300 inline-flex items-center gap-2">
              <RefreshCw className="w-4 h-4" />
              Emergency Reset
            </span>
            <StatusBadge tone="amber">Keeps Clubs</StatusBadge>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Clears all fixtures, scores, and group assignments so you can re-seed cleanly without
            removing enrolled clubs.
          </p>
          {confirmReset ? (
            <div className="flex items-center gap-2">
              <Button
                size="xs"
                variant="danger"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction('reset', async () => {
                    await onEmergencyReset();
                    setConfirmReset(false);
                  })
                }
              >
                Confirm Reset
              </Button>
              <Button size="xs" variant="outline" onClick={() => setConfirmReset(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="xs" variant="secondary" onClick={() => setConfirmReset(true)}>
              Reset Matches & Groups
            </Button>
          )}
        </div>

        <div className="nm-flat rounded-[24px] p-5 border border-rose-500/35 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-black text-rose-700 dark:text-rose-300 inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Danger Zone
            </span>
            <Shield className="w-4 h-4 text-rose-500" />
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Permanently delete this tournament from the Arena. This action cannot be undone.
          </p>
          {confirmDelete ? (
            <div className="flex items-center gap-2">
              <Button
                size="xs"
                variant="danger"
                disabled={busyAction !== null}
                onClick={() => runAction('delete', onDeleteTournament)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Yes, Delete Permanently
              </Button>
              <Button size="xs" variant="outline" onClick={() => setConfirmDelete(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="xs" variant="danger" onClick={() => setConfirmDelete(true)}>
              <Trash2 className="w-3.5 h-3.5" />
              Delete Tournament
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
