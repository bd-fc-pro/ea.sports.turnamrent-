import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCheck,
  Copy,
  FastForward,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Settings2,
  Shield,
  ShieldAlert,
  Sliders,
  SlidersHorizontal,
  Swords,
  Terminal,
  Trash2,
  Upload,
  UserMinus,
} from 'lucide-react';
import {
  ResultUploadAuthority,
  RewardSplit,
  TeamFormatSize,
  TournamentEntryType,
  TournamentMatchRecord,
  TournamentRecord,
  TournamentRegistrationRecord,
  TournamentStage,
} from '../types/tournament';
import { Club } from '../types/league';
import { generateInviteKey, TournamentSettingsPatch } from '../services/tournamentService';
import { Button, StatusBadge } from './ui/Primitives';

interface TournamentCommandPanelProps {
  tournament: TournamentRecord;
  registrations: TournamentRegistrationRecord[];
  matches: TournamentMatchRecord[];
  availableClubs: Club[];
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
  onUpdateSettings: (patch: TournamentSettingsPatch) => Promise<boolean>;
  onAdminEnrollClubs: (clubIds: string[]) => Promise<number>;
  onAdminApproveAllPending: () => Promise<number>;
  onAdminRemoveClub: (regId: string) => Promise<boolean>;
  onDeleteMatch: (matchId: string) => Promise<boolean>;
  onJumpToMatch: (match: TournamentMatchRecord) => void;
  onSimulateDemoStage?: () => Promise<boolean>;
  onRestoreDemoSeed?: () => Promise<boolean>;
  onEmergencyReset: () => Promise<void>;
  onDeleteTournament: () => Promise<void>;
  onCopyInviteKey: (key: string) => void;
}

const GROUPS = ['A', 'B', 'C', 'D'];
const MANUAL_STAGES: TournamentStage[] = ['GROUP', 'R16', 'QTR', 'SEMI', '3RD_PLACE', 'FINAL'];
const STATUS_OPTIONS: Array<{ id: TournamentRecord['status']; label: string }> = [
  { id: 'REGISTRATION', label: 'Registration' },
  { id: 'ACTIVE', label: 'Live / Active' },
  { id: 'COMPLETED', label: 'Completed' },
];

export function TournamentCommandPanel({
  tournament,
  registrations,
  matches,
  availableClubs,
  onAutoProgress,
  onAutoGroupSetup,
  onAutoMatchDeploy,
  onManualGroupAssign,
  onManualMatchDeploy,
  onUpdateUploadAuthority,
  onUpdateSettings,
  onAdminEnrollClubs,
  onAdminApproveAllPending,
  onAdminRemoveClub,
  onDeleteMatch,
  onJumpToMatch,
  onSimulateDemoStage,
  onRestoreDemoSeed,
  onEmergencyReset,
  onDeleteTournament,
  onCopyInviteKey,
}: TournamentCommandPanelProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [rosterOpen, setRosterOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [manualGroupOpen, setManualGroupOpen] = useState(false);
  const [manualMatchOpen, setManualMatchOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [clubToEnrollId, setClubToEnrollId] = useState<string>('');
  const [manualStage, setManualStage] = useState<TournamentStage>('GROUP');
  const [manualGroup, setManualGroup] = useState<string>('A');
  const [homeRegId, setHomeRegId] = useState<string>('');
  const [awayRegId, setAwayRegId] = useState<string>('');

  // Tournament settings draft
  const [draftSettings, setDraftSettings] = useState<{
    title: string;
    seasonLabel: string;
    description: string;
    prizePool: string;
    rewardSplit: RewardSplit;
    entryType: TournamentEntryType;
    maxSlots: 8 | 16 | 32;
    teamSize: TeamFormatSize;
    legsPerPairing: 1 | 2;
  }>({
    title: tournament.title,
    seasonLabel: tournament.seasonLabel || '',
    description: tournament.description || '',
    prizePool: tournament.prizePool || '',
    rewardSplit: tournament.rewardSplit,
    entryType: tournament.entryType,
    maxSlots: tournament.maxSlots,
    teamSize: tournament.teamSize || 6,
    legsPerPairing: tournament.legsPerPairing === 1 ? 1 : 2,
  });

  useEffect(() => {
    setDraftSettings({
      title: tournament.title,
      seasonLabel: tournament.seasonLabel || '',
      description: tournament.description || '',
      prizePool: tournament.prizePool || '',
      rewardSplit: tournament.rewardSplit,
      entryType: tournament.entryType,
      maxSlots: tournament.maxSlots,
      teamSize: tournament.teamSize || 6,
      legsPerPairing: tournament.legsPerPairing === 1 ? 1 : 2,
    });
  }, [tournament]);

  const approvedClubs = useMemo(
    () => registrations.filter((r) => r.status === 'APPROVED'),
    [registrations]
  );
  const pendingClubs = useMemo(
    () => registrations.filter((r) => r.status === 'PENDING'),
    [registrations]
  );

  const unenrolledClubs = useMemo(() => {
    const enrolledIds = new Set(registrations.map((r) => r.clubId));
    return availableClubs.filter((c) => !enrolledIds.has(c.id));
  }, [availableClubs, registrations]);

  const attentionMatches = useMemo(() => {
    return matches.filter(
      (m) =>
        m.status === 'disputed' ||
        (m.playerLegs || []).some((l) => l.status === 'disputed' || l.status === 'reported')
    );
  }, [matches]);

  const disputedCount = useMemo(
    () =>
      matches.filter(
        (m) => m.status === 'disputed' || (m.playerLegs || []).some((l) => l.status === 'disputed')
      ).length,
    [matches]
  );

  const runAction = async (key: string, fn: () => Promise<unknown>) => {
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
  const openSlots = Math.max(0, tournament.maxSlots - approvedClubs.length);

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
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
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
              {pendingClubs.length}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Pending Requests
            </div>
          </div>
          <div className="nm-inset rounded-2xl p-3.5 text-center">
            <div
              className={`text-xl font-black font-mono ${
                disputedCount > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {disputedCount}
            </div>
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              Disputed Ties
            </div>
          </div>
        </div>

        {/* Quick Tournament Status Switcher */}
        <div className="pt-2 border-t border-slate-200/80 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            Tournament Status
          </span>
          <div className="nm-inset rounded-xl p-1 grid grid-cols-3 gap-1 sm:w-80">
            {STATUS_OPTIONS.map((opt) => {
              const active = tournament.status === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={busyAction !== null || active}
                  onClick={() =>
                    runAction(`status-${opt.id}`, () => onUpdateSettings({ status: opt.id }))
                  }
                  className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    active
                      ? opt.id === 'ACTIVE'
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : opt.id === 'COMPLETED'
                        ? 'bg-amber-500 text-slate-950 shadow-sm'
                        : 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Demo Sandbox Testing Tools (Only shown on Sandbox / Demo Tournaments) */}
      {tournament.isSandbox && (onSimulateDemoStage || onRestoreDemoSeed) && (
        <div className="nm-flat rounded-[24px] p-5 border border-indigo-500/30 dark:border-[#ff7a45]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold text-indigo-600 dark:text-[#ff7a45]">
              Demo Sandbox Test Lab
            </div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              Fast-Test Full Tournament Lifecycle
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Simulate remaining legs of the active stage, then click Advance Stage to test Groups →
              Quarter-Finals → Semi-Finals → Final &amp; 3rd Place → Champion.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSimulateDemoStage && (
              <Button
                size="sm"
                variant="primary"
                disabled={busyAction !== null}
                onClick={() => runAction('sim-stage', onSimulateDemoStage)}
              >
                <FastForward className="w-3.5 h-3.5" />
                {busyAction === 'sim-stage' ? 'Simulating...' : 'Simulate Active Stage'}
              </Button>
            )}
            {onRestoreDemoSeed && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busyAction !== null}
                onClick={() => runAction('restore-demo', onRestoreDemoSeed)}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restore 16-Club Seed
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Dispute & Verification Review Desk (auto-surfaces flagged ties) */}
      {attentionMatches.length > 0 && (
        <div className="nm-flat rounded-[24px] p-5 border border-rose-500/35 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-black text-rose-700 dark:text-rose-300">
              <ShieldAlert className="w-4 h-4" />
              Dispute &amp; Verification Queue ({attentionMatches.length})
            </div>
            <StatusBadge tone="rose">Needs Review</StatusBadge>
          </div>
          <div className="space-y-2">
            {attentionMatches.map((m) => {
              const disputedLegs = (m.playerLegs || []).filter((l) => l.status === 'disputed').length;
              const verifyLegs = (m.playerLegs || []).filter((l) => l.status === 'reported').length;
              return (
                <div
                  key={m.id}
                  className="nm-inset rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                      <span className="font-mono text-[11px] text-indigo-600 dark:text-[#ff7a45]">
                        {m.matchCode}
                      </span>
                      <span className="truncate">
                        {m.homeName} vs {m.awayName}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {m.stage === 'GROUP' ? `Group ${m.groupName || 'A'}` : m.stage}
                      {disputedLegs > 0 ? ` · ${disputedLegs} disputed leg(s)` : ''}
                      {verifyLegs > 0 ? ` · ${verifyLegs} awaiting verification` : ''}
                      {m.disputeReason ? ` · ${m.disputeReason}` : ''}
                    </div>
                  </div>
                  <Button size="xs" variant="primary" onClick={() => onJumpToMatch(m)}>
                    Review &amp; Resolve
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 8-Step Command Grid */}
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
              Final &amp; 3rd Place, and crown the Champion.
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
              &amp; Away matches per tie).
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

        {/* Step 04: Club Roster & Direct Enrollment Manager */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-cyan-600 dark:text-cyan-400">
              04. Club Roster
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
              Direct Club Enrollment
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Add clubs directly, fill all {tournament.maxSlots} slots in one click, bulk-approve
              requests, or remove clubs from the roster.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setRosterOpen((v) => !v)}
            className="w-full"
          >
            {rosterOpen
              ? 'Hide Club Roster Manager'
              : `Manage Clubs (${approvedClubs.length}/${tournament.maxSlots})`}
          </Button>
        </div>

        {/* Step 05: Tournament Configuration Editor */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-fuchsia-600 dark:text-fuchsia-400">
              05. Configuration
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-fuchsia-600 dark:text-fuchsia-400" />
              Tournament Settings
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Edit title, season, prize pool, reward split, public/invited access, squad size
              (4v4–7v7), and legs per pairing.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setSettingsOpen((v) => !v)}
            className="w-full"
          >
            {settingsOpen ? 'Close Settings Editor' : 'Edit Tournament Info & Format'}
          </Button>
        </div>

        {/* Step 06: Manual Group Setup */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-violet-600 dark:text-violet-400">
              06. Custom Seeding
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

        {/* Step 07: Manual Match Deploy & Fixture Removal */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-sky-600 dark:text-sky-400">
              07. Custom Fixture
            </span>
            <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              Manual Match &amp; Fixtures
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Deploy a custom Club-vs-Club 2-leg tie for any stage or remove an erroneous fixture.
            </p>
          </div>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setManualMatchOpen((v) => !v)}
            className="w-full"
          >
            {manualMatchOpen ? 'Close Match Manager' : 'Create / Remove Fixtures'}
          </Button>
        </div>

        {/* Step 08: Result Upload Type */}
        <div className="nm-flat rounded-[24px] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-teal-600 dark:text-teal-400">
              08. Upload Authority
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

      {/* Expandable Drawer: Step 04 Direct Club Enrollment & Roster Manager */}
      {rosterOpen && (
        <div className="nm-flat rounded-[24px] p-5 space-y-4 border border-cyan-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-bold text-cyan-700 dark:text-cyan-300 flex items-center gap-2">
              <Building2 className="w-4 h-4" />
              Club Roster Manager ({approvedClubs.length}/{tournament.maxSlots} Approved)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {pendingClubs.length > 0 && (
                <Button
                  size="xs"
                  variant="primary"
                  disabled={busyAction !== null}
                  onClick={() => runAction('approve-all', onAdminApproveAllPending)}
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  Approve All Pending ({pendingClubs.length})
                </Button>
              )}
              {unenrolledClubs.length > 0 && openSlots > 0 && (
                <Button
                  size="xs"
                  variant="secondary"
                  disabled={busyAction !== null}
                  onClick={() =>
                    runAction('enroll-all', () =>
                      onAdminEnrollClubs(unenrolledClubs.slice(0, openSlots).map((c) => c.id))
                    )
                  }
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add All {Math.min(unenrolledClubs.length, openSlots)} Clubs
                </Button>
              )}
            </div>
          </div>

          {/* Add Single Club */}
          {unenrolledClubs.length > 0 && openSlots > 0 ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <select
                value={clubToEnrollId}
                onChange={(e) => setClubToEnrollId(e.target.value)}
                className="flex-1 h-11 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value="">Select a club to enroll &amp; auto-approve...</option>
                {unenrolledClubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.shortCode})
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="primary"
                disabled={busyAction !== null || !clubToEnrollId}
                onClick={() =>
                  runAction('enroll-one', async () => {
                    await onAdminEnrollClubs([clubToEnrollId]);
                    setClubToEnrollId('');
                  })
                }
              >
                <Plus className="w-3.5 h-3.5" />
                Enroll Club
              </Button>
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {openSlots === 0
                ? 'All tournament slots are filled.'
                : 'All 16 league clubs are already enrolled in this tournament.'}
            </div>
          )}

          {/* Enrolled Club List with Remove Action */}
          {registrations.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {registrations.map((reg) => (
                <div
                  key={reg.id}
                  className="nm-inset rounded-2xl p-3 flex items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {reg.inGameName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                      {reg.inGameUID} · OVR {reg.ovr} · {reg.status}
                      {reg.groupName ? ` · Grp ${reg.groupName}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => runAction(`rm-${reg.id}`, () => onAdminRemoveClub(reg.id))}
                    className="p-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/15 cursor-pointer transition-colors shrink-0"
                    title="Remove club from tournament"
                  >
                    <UserMinus className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Expandable Drawer: Step 05 Tournament Settings Editor */}
      {settingsOpen && (
        <div className="nm-flat rounded-[24px] p-5 space-y-4 border border-fuchsia-500/30">
          <div className="text-sm font-bold text-fuchsia-700 dark:text-fuchsia-300 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4" />
            Edit Tournament Info &amp; Format
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Tournament Title
              </span>
              <input
                type="text"
                maxLength={80}
                value={draftSettings.title}
                onChange={(e) => setDraftSettings({ ...draftSettings, title: e.target.value })}
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Season Label
              </span>
              <input
                type="text"
                maxLength={40}
                value={draftSettings.seasonLabel}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, seasonLabel: e.target.value })
                }
                placeholder="Season 28"
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-semibold"
              />
            </label>

            <label className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Description
              </span>
              <textarea
                rows={2}
                maxLength={400}
                value={draftSettings.description}
                onChange={(e) =>
                  setDraftSettings({ ...draftSettings, description: e.target.value })
                }
                className="w-full p-3 rounded-xl nm-input text-xs resize-none"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Prize Pool
              </span>
              <input
                type="text"
                maxLength={60}
                value={draftSettings.prizePool}
                onChange={(e) => setDraftSettings({ ...draftSettings, prizePool: e.target.value })}
                placeholder="5,000 BDT"
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-semibold"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Reward Split
              </span>
              <select
                value={draftSettings.rewardSplit}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    rewardSplit: e.target.value as RewardSplit,
                  })
                }
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value="top_3">Top 3 Clubs (1st, 2nd, 3rd)</option>
                <option value="winner_only">Champion Club Only</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Access Type
              </span>
              <select
                value={draftSettings.entryType}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    entryType: e.target.value as TournamentEntryType,
                  })
                }
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value="public">Public (Open Club Entry)</option>
                <option value="invited">Invited (Requires Join Key)</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Max Club Slots
              </span>
              <select
                value={draftSettings.maxSlots}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    maxSlots: Number(e.target.value) as 8 | 16 | 32,
                  })
                }
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value={8}>8 Clubs</option>
                <option value={16}>16 Clubs (4 Groups of 4)</option>
                <option value={32}>32 Clubs</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Players per Club (Tie Size)
              </span>
              <select
                value={draftSettings.teamSize}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    teamSize: Number(e.target.value) as TeamFormatSize,
                  })
                }
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value={4}>4v4</option>
                <option value={5}>5v5</option>
                <option value={6}>6v6 (Standard)</option>
                <option value={7}>7v7</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Legs per Player Pairing
              </span>
              <select
                value={draftSettings.legsPerPairing}
                onChange={(e) =>
                  setDraftSettings({
                    ...draftSettings,
                    legsPerPairing: Number(e.target.value) as 1 | 2,
                  })
                }
                className="w-full h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value={2}>2 Legs (Home &amp; Away)</option>
                <option value={1}>1 Leg (Single Match)</option>
              </select>
            </label>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button size="xs" variant="outline" onClick={() => setSettingsOpen(false)}>
              Cancel
            </Button>
            <Button
              size="xs"
              variant="primary"
              disabled={busyAction !== null || !draftSettings.title.trim()}
              onClick={() =>
                runAction('save-settings', async () => {
                  const ok = await onUpdateSettings({
                    title: draftSettings.title.trim(),
                    seasonLabel: draftSettings.seasonLabel.trim() || null,
                    description: draftSettings.description.trim(),
                    prizePool: draftSettings.prizePool.trim(),
                    rewardSplit: draftSettings.rewardSplit,
                    entryType: draftSettings.entryType,
                    maxSlots: draftSettings.maxSlots,
                    teamSize: draftSettings.teamSize,
                    legsPerPairing: draftSettings.legsPerPairing,
                  });
                  if (ok) setSettingsOpen(false);
                })
              }
            >
              <Save className="w-3.5 h-3.5" />
              Save Settings
            </Button>
          </div>
        </div>
      )}

      {/* Expandable Step 06 Drawer: Manual Group Assignment */}
      {manualGroupOpen && (
        <div className="nm-flat rounded-[24px] p-5 space-y-3.5 border border-violet-500/30">
          <div className="text-sm font-bold text-violet-700 dark:text-violet-300 flex items-center gap-2">
            <Settings2 className="w-4 h-4" />
            Manual Group Setup ({approvedClubs.length} Approved Clubs)
          </div>
          {approvedClubs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enroll or approve clubs in Step 04 (Club Roster) first.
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

      {/* Expandable Step 07 Drawer: Manual Match Creator + Fixture Removal */}
      {manualMatchOpen && (
        <div className="nm-flat rounded-[24px] p-5 space-y-4 border border-sky-500/30">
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

          {/* Deployed Fixtures Removal List */}
          {matches.length > 0 && (
            <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-2">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Deployed Fixtures ({matches.length}) — Remove Individual Tie
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                {matches.map((m) => (
                  <div
                    key={m.id}
                    className="nm-inset rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-bold text-indigo-600 dark:text-[#ff7a45] mr-2">
                        {m.matchCode}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">
                        {m.homeName} vs {m.awayName}
                      </span>
                      <span className="text-[10px] text-slate-500 ml-2">
                        ({m.stage === 'GROUP' ? `Grp ${m.groupName || 'A'}` : m.stage})
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => runAction(`del-m-${m.id}`, () => onDeleteMatch(m.id))}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/15 cursor-pointer shrink-0"
                      title="Delete fixture"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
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
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onCopyInviteKey(tournament.inviteKey!)}
            >
              <Copy className="w-3.5 h-3.5" />
              Copy Key
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={busyAction !== null}
              onClick={() =>
                runAction('regen-key', () => onUpdateSettings({ inviteKey: generateInviteKey() }))
              }
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Regenerate
            </Button>
          </div>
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
              Reset Matches &amp; Groups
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
