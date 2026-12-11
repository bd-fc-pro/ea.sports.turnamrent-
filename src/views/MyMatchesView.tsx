import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Flag,
  Shield,
  Swords,
  Trophy,
} from 'lucide-react';
import {
  getClubPreset,
  TournamentMatchRecord,
  TournamentMatchStatus,
} from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { ClubCrest } from '../components/ClubCrest';
import { ScoreReportModal } from '../components/ScoreReportModal';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

export function MyMatchesView() {
  const { authUser, canManageSystem } = useLeague();
  const {
    myMatches,
    allTournaments,
    pendingApprovalsQueue,
    disputedMatchesQueue,
    openTournamentHub,
    submitMatchReport,
    confirmOrDisputeMatch,
    resolveDisputeAsHost,
    decideRegistration,
  } = useTournaments();

  const [section, setSection] = useState<'matches' | 'command'>('matches');
  const [statusFilter, setStatusFilter] = useState<'all' | TournamentMatchStatus>('all');
  const [modalTarget, setModalTarget] = useState<{
    match: TournamentMatchRecord;
    mode: 'report' | 'admin_resolve';
  } | null>(null);

  const visibleMatches = useMemo(() => {
    if (statusFilter === 'all') return myMatches;
    return myMatches.filter((m) => m.status === statusFilter);
  }, [myMatches, statusFilter]);

  const showCommandCenter =
    canManageSystem || pendingApprovalsQueue.length > 0 || disputedMatchesQueue.length > 0;

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            H2H Matchday Center
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            My Matches & Disputes
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Submit FC Mobile H2H scores with screenshot proof, confirm opponent results, or resolve disputes.
          </p>
        </div>

        {showCommandCenter && (
          <div className="nm-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setSection('matches')}
              className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                section === 'matches'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              My Fixtures ({myMatches.length})
            </button>
            <button
              type="button"
              onClick={() => setSection('command')}
              className={`px-3.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                section === 'command'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Command ({pendingApprovalsQueue.length + disputedMatchesQueue.length})
            </button>
          </div>
        )}
      </div>

      {section === 'matches' && (
        <>
          {/* Status Filter Strip */}
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'scheduled', 'reported', 'disputed', 'completed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3.5 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                  statusFilter === st
                    ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-md'
                    : 'nm-chip-btn text-slate-600 dark:text-slate-300'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          {visibleMatches.length === 0 ? (
            <SurfaceCard className="p-10 text-center space-y-3">
              <Swords className="w-9 h-9 text-indigo-500 mx-auto" />
              <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
                No H2H Fixtures Yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Join an open tournament or launch a Sandbox Cup to see your live H2H fixtures here.
              </p>
            </SurfaceCard>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleMatches.map((m) => {
                const homePreset = getClubPreset(m.homeClubId);
                const awayPreset = getClubPreset(m.awayClubId);
                const canReport =
                  m.status === 'scheduled' && Boolean(m.homeUid && m.awayUid);
                const canConfirmOrDispute =
                  m.status === 'reported' &&
                  (!authUser || m.reportedByUid !== authUser.uid || m.isSandbox);

                const tone =
                  m.status === 'completed'
                    ? 'emerald'
                    : m.status === 'disputed'
                    ? 'rose'
                    : m.status === 'reported'
                    ? 'amber'
                    : 'indigo';

                return (
                  <SurfaceCard key={m.id} className="p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openTournamentHub(m.tournamentId, m.matchCode)}
                        className="text-left min-w-0 cursor-pointer group"
                      >
                        <div className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45] group-hover:underline truncate">
                          {m.tournamentTitle || 'Tournament Match'}
                        </div>
                        <div className="font-mono text-[11px] font-bold text-slate-400">
                          {m.matchCode} · {m.stage}
                          {m.groupName ? ` (Grp ${m.groupName})` : ''}
                        </div>
                      </button>
                      <StatusBadge tone={tone}>{m.status}</StatusBadge>
                    </div>

                    <div className="nm-inset rounded-2xl p-4 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest
                          shortCode={homePreset.shortCode}
                          accentColor={homePreset.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {m.homeName}
                          </div>
                          {m.homeOvr && (
                            <div className="text-[10px] font-mono text-slate-400">{m.homeOvr} OVR</div>
                          )}
                        </div>
                      </div>

                      <div className="px-3 py-1.5 rounded-xl bg-white/75 dark:bg-white/[0.07] font-mono text-sm font-black text-slate-900 dark:text-white tabular-nums">
                        {m.homeScore !== null && m.homeScore !== undefined
                          ? `${m.homeScore} - ${m.awayScore}`
                          : 'VS'}
                      </div>

                      <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                            {m.awayName}
                          </div>
                          {m.awayOvr && (
                            <div className="text-[10px] font-mono text-slate-400">{m.awayOvr} OVR</div>
                          )}
                        </div>
                        <ClubCrest
                          shortCode={awayPreset.shortCode}
                          accentColor={awayPreset.accentColor}
                          size="sm"
                        />
                      </div>
                    </div>

                    {m.proofSummary && (
                      <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                        ✓ {m.proofSummary}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {m.scheduledAt || 'Open H2H Window'}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => openTournamentHub(m.tournamentId, m.matchCode)}
                        >
                          Open Hub
                        </Button>
                        {canReport && (
                          <Button
                            size="xs"
                            variant="primary"
                            onClick={() => setModalTarget({ match: m, mode: 'report' })}
                          >
                            Report Score
                          </Button>
                        )}
                        {canConfirmOrDispute && (
                          <>
                            <Button
                              size="xs"
                              variant="success"
                              onClick={() => confirmOrDisputeMatch(m, 'confirm')}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Confirm
                            </Button>
                            <Button
                              size="xs"
                              variant="danger"
                              onClick={() =>
                                confirmOrDisputeMatch(m, 'dispute', 'Score disputed in H2H feed.')
                              }
                            >
                              <Flag className="w-3 h-3" />
                              Dispute
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </SurfaceCard>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* HOST & ADMIN COMMAND CENTER */}
      {section === 'command' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pending Registrations Queue */}
          <SurfaceCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                  Publisher Portal
                </span>
                <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white">
                  Pending Cup Approvals
                </h2>
              </div>
              <StatusBadge tone="amber">{pendingApprovalsQueue.length} Waiting</StatusBadge>
            </div>

            {pendingApprovalsQueue.length === 0 ? (
              <div className="nm-inset rounded-2xl p-6 text-center text-xs text-slate-400">
                All tournament registrations are up to date.
              </div>
            ) : (
              <div className="space-y-3">
                {pendingApprovalsQueue.map(({ tournament, registration }) => (
                  <div
                    key={`${tournament.id}-${registration.id}`}
                    className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[10px] font-black uppercase tracking-wider text-indigo-600 dark:text-[#ff7a45] truncate">
                        {tournament.title}
                      </div>
                      <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                        {registration.inGameName} ({registration.ovr} OVR)
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        UID {registration.inGameUID}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        size="xs"
                        variant="success"
                        onClick={() => decideRegistration(tournament, registration, 'APPROVED')}
                      >
                        <Check className="w-3 h-3" />
                        Approve
                      </Button>
                      <Button
                        size="xs"
                        variant="danger"
                        onClick={() => decideRegistration(tournament, registration, 'REJECTED')}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {/* Disputed & Reported Match Resolution Queue */}
          <SurfaceCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-300">
                  Referees & Admins
                </span>
                <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-500" />
                  Reported & Disputed Queue
                </h2>
              </div>
              <StatusBadge tone="rose">{disputedMatchesQueue.length} Active</StatusBadge>
            </div>

            {disputedMatchesQueue.length === 0 ? (
              <div className="nm-inset rounded-2xl p-6 text-center text-xs text-slate-400">
                Zero active match disputes!
              </div>
            ) : (
              <div className="space-y-3">
                {disputedMatchesQueue.map((m) => (
                  <div
                    key={m.id}
                    className="nm-inset rounded-2xl p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45]">
                        {m.matchCode} · {m.tournamentTitle || m.tournamentId}
                      </span>
                      <StatusBadge tone={m.status === 'disputed' ? 'rose' : 'amber'}>
                        {m.status}
                      </StatusBadge>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {m.homeName} {m.homeScore ?? 0} - {m.awayScore ?? 0} {m.awayName}
                    </div>
                    {m.disputeReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-300">
                        Reason: {m.disputeReason}
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="xs"
                        variant="outline"
                        onClick={() => {
                          const cup = allTournaments.find((t) => t.id === m.tournamentId);
                          if (cup) openTournamentHub(cup.id, m.matchCode);
                        }}
                      >
                        Inspect Bracket
                      </Button>
                      <Button
                        size="xs"
                        variant="premium"
                        onClick={() => setModalTarget({ match: m, mode: 'admin_resolve' })}
                      >
                        <Shield className="w-3 h-3" />
                        Set Official Score
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>
      )}

      <ScoreReportModal
        match={modalTarget?.match || null}
        mode={modalTarget?.mode || 'report'}
        onClose={() => setModalTarget(null)}
        onSubmit={async (hs, as, penUid, proof) => {
          if (!modalTarget) return;
          if (modalTarget.mode === 'admin_resolve') {
            await resolveDisputeAsHost(modalTarget.match, hs, as, penUid);
          } else {
            await submitMatchReport(modalTarget.match, hs, as, penUid, proof);
          }
        }}
      />
    </div>
  );
}
