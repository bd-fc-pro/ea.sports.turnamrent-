import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  ExternalLink,
  Flag,
  KeyRound,
  Layers,
  Lock,
  Search,
  Shield,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  getClubPreset,
  TournamentMatchRecord,
  TournamentRegistrationRecord,
  TournamentStage,
} from '../types/tournament';
import { computeGroupStandings } from '../services/tournamentService';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { ClubCrest } from './ClubCrest';
import { PlayerInfoModal } from './PlayerInfoModal';
import { ScoreReportModal } from './ScoreReportModal';
import { Button, StatusBadge } from './ui/Primitives';

type HubTab = 'groups' | 'knockout' | 'participants';

const KO_STAGES: TournamentStage[] = ['R32', 'R16', 'QTR', 'SEMI', 'FINAL', '3RD_PLACE'];

export function TournamentHubModal() {
  const { authUser, canManageSystem, canManageTournaments, canActAsReferee, pushToast } = useLeague();
  const {
    selectedTournament,
    selectedRegistrations,
    selectedMatches,
    detailLoading,
    closeTournamentHub,
    preselectedMatchCode,
    clearPreselectedMatchCode,
    joinTournament,
    decideRegistration,
    startGroupStage,
    startKnockoutStage,
    assignPlayerToBracketSlot,
    submitMatchReport,
    confirmOrDisputeMatch,
    resolveDisputeAsHost,
    removeTournament,
  } = useTournaments();

  const [hubTab, setHubTab] = useState<HubTab>('groups');
  const [matchSearch, setMatchSearch] = useState('');
  const [inviteKeyInput, setInviteKeyInput] = useState('');
  const [selectedPlayer, setSelectedPlayer] = useState<TournamentRegistrationRecord | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    match: TournamentMatchRecord;
    mode: 'report' | 'admin_resolve';
  } | null>(null);
  const [assignTarget, setAssignTarget] = useState<{
    matchId: string;
    side: 'home' | 'away';
  } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!selectedTournament) return;
    setConfirmDelete(false);
    setAssignTarget(null);
    if (selectedTournament.format === 'knockout') {
      setHubTab('knockout');
    } else if (selectedTournament.groupsInitialized) {
      setHubTab('groups');
    } else {
      setHubTab('participants');
    }
  }, [selectedTournament]);

  useEffect(() => {
    if (!preselectedMatchCode || selectedMatches.length === 0) return;
    setMatchSearch(preselectedMatchCode);
    const matched = selectedMatches.find(
      (m) => m.matchCode.toUpperCase() === preselectedMatchCode.toUpperCase()
    );
    if (matched) {
      setHubTab(matched.stage === 'GROUP' ? 'groups' : 'knockout');
    }
    clearPreselectedMatchCode();
  }, [clearPreselectedMatchCode, preselectedMatchCode, selectedMatches]);

  const groupStandings = useMemo(
    () => computeGroupStandings(selectedRegistrations, selectedMatches),
    [selectedMatches, selectedRegistrations]
  );

  if (!selectedTournament) return null;

  const isHostOrAdmin = Boolean(
    canManageSystem ||
      canManageTournaments ||
      selectedTournament.isSandbox ||
      (authUser && selectedTournament.creatorUid === authUser.uid)
  );
  const canResolveMatch = Boolean(isHostOrAdmin || canActAsReferee);

  const myRegistration = authUser
    ? selectedRegistrations.find((r) => r.uid === authUser.uid)
    : null;

  const approvedPlayers = selectedRegistrations.filter((r) => r.status === 'APPROVED');
  const pendingPlayers = selectedRegistrations.filter((r) => r.status === 'PENDING');

  const groupMatches = selectedMatches.filter((m) => m.stage === 'GROUP');
  const knockoutMatchesByStage = KO_STAGES.map((stage) => ({
    stage,
    matches: selectedMatches.filter((m) => m.stage === stage),
  })).filter((g) => g.matches.length > 0);

  const normalizedSearch = matchSearch.trim().toUpperCase();
  const isHighlighted = (m: TournamentMatchRecord) =>
    Boolean(
      normalizedSearch &&
        (m.matchCode.toUpperCase().includes(normalizedSearch) ||
          m.homeName.toUpperCase().includes(normalizedSearch) ||
          m.awayName.toUpperCase().includes(normalizedSearch))
    );

  const openPlayerByUid = (uid?: string | null, fallbackName?: string, clubId?: string | null, ovr?: number | null) => {
    if (!uid) return;
    const reg = selectedRegistrations.find((r) => r.uid === uid);
    if (reg) {
      setSelectedPlayer(reg);
      return;
    }
    if (fallbackName) {
      setSelectedPlayer({
        id: uid,
        tournamentId: selectedTournament.id,
        uid,
        inGameName: fallbackName,
        inGameUID: 'Verified',
        ovr: ovr || 105,
        clubId: clubId || 'manchester-united',
        status: 'APPROVED',
      });
    }
  };

  const renderMatchCard = (m: TournamentMatchRecord) => {
    const homePreset = getClubPreset(m.homeClubId);
    const awayPreset = getClubPreset(m.awayClubId);
    const isMyMatch = Boolean(authUser && (m.homeUid === authUser.uid || m.awayUid === authUser.uid));
    const canReportHere =
      m.status === 'scheduled' &&
      Boolean(m.homeUid && m.awayUid) &&
      (isMyMatch || selectedTournament.isSandbox || isHostOrAdmin);
    const canConfirmDispute =
      m.status === 'reported' &&
      ((authUser && m.reportedByUid !== authUser.uid && isMyMatch) || selectedTournament.isSandbox);

    const statusTone =
      m.status === 'completed'
        ? 'emerald'
        : m.status === 'disputed'
        ? 'rose'
        : m.status === 'reported'
        ? 'amber'
        : 'indigo';

    return (
      <div
        key={m.id}
        className={`nm-inset rounded-2xl p-3.5 space-y-2.5 transition-all ${
          isHighlighted(m) ? 'ring-2 ring-amber-400 dark:ring-[#ff7a45]' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45]">
              {m.matchCode}
            </span>
            {m.groupName && (
              <span className="text-[9.5px] font-bold text-slate-400 uppercase">
                · Group {m.groupName}
              </span>
            )}
          </div>
          <StatusBadge tone={statusTone}>{m.status}</StatusBadge>
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Home */}
          <div className="flex items-center gap-2 min-w-0">
            <ClubCrest
              shortCode={homePreset.shortCode}
              accentColor={homePreset.accentColor}
              size="sm"
            />
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => openPlayerByUid(m.homeUid, m.homeName, m.homeClubId, m.homeOvr)}
                className="text-xs font-extrabold text-slate-900 dark:text-white truncate block hover:underline cursor-pointer text-left"
              >
                {m.homeName}
              </button>
              {m.homeOvr && (
                <span className="text-[9.5px] font-mono text-slate-400">{m.homeOvr} OVR</span>
              )}
            </div>
          </div>

          {/* Score */}
          <div className="px-2.5 py-1 rounded-xl bg-white/70 dark:bg-white/[0.06] font-mono text-xs font-black text-slate-900 dark:text-white tabular-nums text-center">
            {m.homeScore !== null && m.homeScore !== undefined
              ? `${m.homeScore} - ${m.awayScore}`
              : 'VS'}
          </div>

          {/* Away */}
          <div className="flex items-center justify-end gap-2 min-w-0 text-right">
            <div className="min-w-0">
              <button
                type="button"
                onClick={() => openPlayerByUid(m.awayUid, m.awayName, m.awayClubId, m.awayOvr)}
                className="text-xs font-extrabold text-slate-900 dark:text-white truncate block hover:underline cursor-pointer text-right"
              >
                {m.awayName}
              </button>
              {m.awayOvr && (
                <span className="text-[9.5px] font-mono text-slate-400">{m.awayOvr} OVR</span>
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
          <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
            ✓ {m.proofSummary}
          </div>
        )}

        {/* Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {isHostOrAdmin && m.stage !== 'GROUP' && m.status === 'scheduled' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setAssignTarget({ matchId: m.id, side: 'home' })}
                className="px-2 py-1 rounded-lg nm-chip-btn text-[9px] font-black uppercase tracking-wider cursor-pointer"
              >
                Set Home
              </button>
              <button
                type="button"
                onClick={() => setAssignTarget({ matchId: m.id, side: 'away' })}
                className="px-2 py-1 rounded-lg nm-chip-btn text-[9px] font-black uppercase tracking-wider cursor-pointer"
              >
                Set Away
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 ml-auto">
            {canReportHere && (
              <Button
                size="xs"
                variant="primary"
                onClick={() => setReportTarget({ match: m, mode: 'report' })}
              >
                Report Score
              </Button>
            )}
            {canConfirmDispute && (
              <>
                <Button
                  size="xs"
                  variant="success"
                  onClick={() => confirmOrDisputeMatch(m, 'confirm')}
                >
                  Confirm
                </Button>
                <Button
                  size="xs"
                  variant="danger"
                  onClick={() =>
                    confirmOrDisputeMatch(m, 'dispute', 'Score challenged by opponent.')
                  }
                >
                  <Flag className="w-3 h-3" />
                  Dispute
                </Button>
              </>
            )}
            {canResolveMatch && (m.status === 'disputed' || m.status === 'reported') && (
              <Button
                size="xs"
                variant="premium"
                onClick={() => setReportTarget({ match: m, mode: 'admin_resolve' })}
              >
                <Shield className="w-3 h-3" />
                Referee Resolve
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={selectedTournament.title}
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-slate-950/70 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeTournamentHub();
      }}
    >
      <div className="w-full max-w-6xl h-[92vh] solid-modal rounded-[2.25rem] flex flex-col overflow-hidden">
        {/* Hub Top Bar */}
        <div className="px-5 sm:px-7 py-5 border-b border-slate-200/80 dark:border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(selectedTournament.shortCode).catch(() => {});
                  pushToast('info', `Copied Tournament ID: ${selectedTournament.shortCode}`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl nm-chip-btn font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45] cursor-pointer"
              >
                ID: {selectedTournament.shortCode}
                <Copy className="w-3 h-3" />
              </button>
              <StatusBadge tone={selectedTournament.status === 'ACTIVE' ? 'emerald' : 'indigo'}>
                {selectedTournament.status}
              </StatusBadge>
              <StatusBadge tone={selectedTournament.entryType === 'invited' ? 'amber' : 'slate'}>
                {selectedTournament.entryType === 'invited' ? 'INVITED' : 'PUBLIC'}
              </StatusBadge>
              {selectedTournament.isSandbox && <StatusBadge tone="violet">SANDBOX</StatusBadge>}
              {selectedTournament.prizePool && (
                <StatusBadge tone="amber">
                  <Trophy className="w-3 h-3" />
                  {selectedTournament.prizePool}
                </StatusBadge>
              )}
            </div>
            <h2 className="text-xl sm:text-2xl font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
              {selectedTournament.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Hosted by <span className="font-bold">{selectedTournament.organizerName}</span> ·{' '}
              {approvedPlayers.length}/{selectedTournament.maxSlots} Approved Players
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Host Invite Key Badge */}
            {isHostOrAdmin && selectedTournament.inviteKey && (
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(selectedTournament.inviteKey!).catch(() => {});
                  pushToast('info', `Copied Invite Key: ${selectedTournament.inviteKey}`);
                }}
                className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-700 dark:text-amber-300 font-mono text-[10px] font-black inline-flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {selectedTournament.inviteKey}
              </button>
            )}

            {/* Match ID Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={matchSearch}
                onChange={(e) => setMatchSearch(e.target.value)}
                placeholder="Find Match ID (M-...)"
                className="h-10 pl-8 pr-3 rounded-2xl nm-input text-xs font-mono font-bold w-44 sm:w-52"
              />
            </div>

            <button
              type="button"
              onClick={closeTournamentHub}
              aria-label="Close tournament hub"
              className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-slate-500 dark:text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Join / Support Action Strip */}
        <div className="px-5 sm:px-7 py-3 bg-slate-100/80 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {!myRegistration ? (
              <div className="flex flex-wrap items-center gap-2">
                {selectedTournament.entryType === 'invited' && (
                  <input
                    type="text"
                    value={inviteKeyInput}
                    onChange={(e) => setInviteKeyInput(e.target.value.toUpperCase())}
                    placeholder="Enter INV-XXXXXX"
                    className="h-9 px-3 rounded-xl nm-input text-xs font-mono font-bold w-36"
                  />
                )}
                <Button
                  size="xs"
                  variant="primary"
                  onClick={() => joinTournament(selectedTournament, inviteKeyInput)}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Join Tournament
                </Button>
              </div>
            ) : (
              <StatusBadge
                tone={
                  myRegistration.status === 'APPROVED'
                    ? 'emerald'
                    : myRegistration.status === 'REJECTED'
                    ? 'rose'
                    : 'amber'
                }
              >
                Your Entry: {myRegistration.status}
              </StatusBadge>
            )}

            {/* Host Support Links */}
            {[
              { label: 'Messenger', url: selectedTournament.messengerLink },
              { label: 'WhatsApp', url: selectedTournament.whatsappLink },
              { label: 'Discord', url: selectedTournament.discordLink },
              { label: 'Telegram', url: selectedTournament.telegramLink },
            ]
              .filter((x) => Boolean(x.url))
              .map((link) => (
                <a
                  key={link.label}
                  href={link.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3 py-1.5 rounded-xl nm-chip-btn text-[10px] font-black uppercase tracking-wider text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                >
                  {link.label}
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
          </div>

          {/* Hub Navigation Tabs */}
          <div className="nm-inset rounded-xl p-1 flex items-center gap-1">
            {selectedTournament.format === 'group_knockout' && (
              <button
                type="button"
                onClick={() => setHubTab('groups')}
                className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer ${
                  hubTab === 'groups'
                    ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Group Stage
              </button>
            )}
            <button
              type="button"
              onClick={() => setHubTab('knockout')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer ${
                hubTab === 'knockout'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Knockout Bracket
            </button>
            <button
              type="button"
              onClick={() => setHubTab('participants')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest cursor-pointer ${
                hubTab === 'participants'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Players ({selectedRegistrations.length})
            </button>
          </div>
        </div>

        {/* Main Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {detailLoading ? (
            <div className="nm-inset rounded-3xl p-12 text-center text-sm font-bold text-slate-400">
              Loading tournament tables & brackets...
            </div>
          ) : (
            <>
              {/* GROUP STAGE TAB */}
              {hubTab === 'groups' && (
                <div className="space-y-6">
                  {Object.keys(groupStandings).length === 0 ? (
                    <div className="nm-inset rounded-3xl p-8 text-center space-y-3">
                      <Layers className="w-8 h-8 text-indigo-500 mx-auto" />
                      <div className="text-base font-black uppercase italic text-slate-900 dark:text-white">
                        Group Stage Not Initialized Yet
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Approve at least 4 players in the Players tab, then click below to auto-seed Groups A/B/C/D and generate round-robin H2H fixtures.
                      </p>
                      {isHostOrAdmin && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => startGroupStage(selectedTournament)}
                        >
                          Generate Groups & Fixtures ({approvedPlayers.length} Ready)
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        {Object.entries(groupStandings).map(([gName, rows]) => (
                          <div key={gName} className="nm-flat rounded-3xl p-5 space-y-3">
                            <div className="flex items-center justify-between">
                              <h3 className="text-base font-black uppercase italic text-slate-900 dark:text-white">
                                Group {gName}
                              </h3>
                              <StatusBadge tone="indigo">Top 2 Advance</StatusBadge>
                            </div>
                            <div className="overflow-x-auto">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="text-[9.5px] font-black uppercase tracking-widest text-slate-400 border-b border-slate-200 dark:border-white/10">
                                    <th className="py-2 text-left">Player</th>
                                    <th className="py-2 text-center">P</th>
                                    <th className="py-2 text-center">W</th>
                                    <th className="py-2 text-center">D</th>
                                    <th className="py-2 text-center">L</th>
                                    <th className="py-2 text-center">GD</th>
                                    <th className="py-2 text-right">PTS</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200/70 dark:divide-white/10">
                                  {rows.map((r, idx) => {
                                    const preset = getClubPreset(r.clubId);
                                    return (
                                      <tr key={r.uid}>
                                        <td className="py-2.5">
                                          <button
                                            type="button"
                                            onClick={() => openPlayerByUid(r.uid, r.inGameName, r.clubId, r.ovr)}
                                            className="flex items-center gap-2 font-bold text-slate-900 dark:text-white hover:underline cursor-pointer"
                                          >
                                            <span
                                              className={`w-4 text-[10px] font-mono ${
                                                idx < 2 ? 'text-emerald-500 font-black' : 'text-slate-400'
                                              }`}
                                            >
                                              {idx + 1}
                                            </span>
                                            <ClubCrest
                                              shortCode={preset.shortCode}
                                              accentColor={preset.accentColor}
                                              size="sm"
                                            />
                                            <span className="truncate max-w-[120px]">{r.inGameName}</span>
                                          </button>
                                        </td>
                                        <td className="py-2 text-center font-mono">{r.played}</td>
                                        <td className="py-2 text-center font-mono text-emerald-500 font-bold">{r.won}</td>
                                        <td className="py-2 text-center font-mono">{r.drawn}</td>
                                        <td className="py-2 text-center font-mono text-rose-500">{r.lost}</td>
                                        <td className="py-2 text-center font-mono">{r.gd >= 0 ? `+${r.gd}` : r.gd}</td>
                                        <td className="py-2 text-right font-mono font-black text-slate-900 dark:text-white">
                                          {r.points}
                                        </td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-base font-black uppercase italic text-slate-900 dark:text-white">
                            Group Stage Matches ({groupMatches.length})
                          </h3>
                          {isHostOrAdmin && !selectedTournament.knockoutInitialized && (
                            <Button
                              size="xs"
                              variant="premium"
                              onClick={() => startKnockoutStage(selectedTournament)}
                            >
                              Seed Knockout Stage
                            </Button>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                          {groupMatches.map(renderMatchCard)}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* KNOCKOUT BRACKET TAB */}
              {hubTab === 'knockout' && (
                <div className="space-y-6">
                  {knockoutMatchesByStage.length === 0 ? (
                    <div className="nm-inset rounded-3xl p-8 text-center space-y-3">
                      <Trophy className="w-8 h-8 text-amber-500 mx-auto" />
                      <div className="text-base font-black uppercase italic text-slate-900 dark:text-white">
                        Knockout Bracket Not Seeded Yet
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Once at least 2 players are approved, the tournament host can initialize the elimination bracket (R32 / R16 / QTR / SEMI / FINAL + 3rd Place).
                      </p>
                      {isHostOrAdmin && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => startKnockoutStage(selectedTournament)}
                        >
                          Initialize Knockout Bracket ({approvedPlayers.length} Ready)
                        </Button>
                      )}
                    </div>
                  ) : (
                    <>
                      {assignTarget && (
                        <div className="p-4 rounded-2xl bg-indigo-500/12 border border-indigo-400/40 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-wider text-indigo-700 dark:text-sky-300">
                              Select Approved Player for {assignTarget.side.toUpperCase()} Slot
                            </span>
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => setAssignTarget(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {approvedPlayers.map((reg) => (
                              <button
                                key={reg.id}
                                type="button"
                                onClick={async () => {
                                  await assignPlayerToBracketSlot(
                                    selectedTournament,
                                    assignTarget.matchId,
                                    assignTarget.side,
                                    reg
                                  );
                                  setAssignTarget(null);
                                }}
                                className="px-3 py-1.5 rounded-xl nm-chip-btn text-xs font-bold cursor-pointer"
                              >
                                {reg.inGameName} ({reg.ovr})
                              </button>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                        {knockoutMatchesByStage.map(({ stage, matches }) => (
                          <div key={stage} className="space-y-3">
                            <div className="flex items-center justify-between px-1">
                              <span className="text-xs font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45] flex items-center gap-1.5">
                                {stage === 'FINAL' && <Crown className="w-3.5 h-3.5 text-amber-500" />}
                                {stage.replace('_', ' ')}
                              </span>
                              <StatusBadge tone="slate">{matches.length} Match</StatusBadge>
                            </div>
                            <div className="space-y-3">{matches.map(renderMatchCard)}</div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* PARTICIPANTS & HOST MANAGEMENT TAB */}
              {hubTab === 'participants' && (
                <div className="space-y-5">
                  {isHostOrAdmin && pendingPlayers.length > 0 && (
                    <div className="nm-flat rounded-3xl p-5 space-y-3 border border-amber-400/35">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-black uppercase italic text-amber-600 dark:text-amber-300">
                          Pending Approval Queue ({pendingPlayers.length})
                        </h3>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {pendingPlayers.map((reg) => {
                          const preset = getClubPreset(reg.clubId);
                          return (
                            <div
                              key={reg.id}
                              className="nm-inset rounded-2xl p-3 flex items-center justify-between gap-3"
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedPlayer(reg)}
                                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
                              >
                                <ClubCrest
                                  shortCode={preset.shortCode}
                                  accentColor={preset.accentColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {reg.inGameName}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400">
                                    UID {reg.inGameUID} · {reg.ovr} OVR
                                  </div>
                                </div>
                              </button>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <Button
                                  size="xs"
                                  variant="success"
                                  onClick={() => decideRegistration(selectedTournament, reg, 'APPROVED')}
                                >
                                  <Check className="w-3 h-3" />
                                  Approve
                                </Button>
                                <Button
                                  size="xs"
                                  variant="danger"
                                  onClick={() => decideRegistration(selectedTournament, reg, 'REJECTED')}
                                >
                                  Reject
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-base font-black uppercase italic text-slate-900 dark:text-white flex items-center gap-2">
                        <Users className="w-4 h-4 text-indigo-500" />
                        Registered Players ({selectedRegistrations.length})
                      </h3>
                      {isHostOrAdmin && (
                        <div className="flex items-center gap-2">
                          {selectedTournament.format === 'group_knockout' &&
                            !selectedTournament.groupsInitialized && (
                              <Button
                                size="xs"
                                variant="primary"
                                onClick={() => startGroupStage(selectedTournament)}
                              >
                                Launch Groups
                              </Button>
                            )}
                          {!selectedTournament.knockoutInitialized && (
                            <Button
                              size="xs"
                              variant="premium"
                              onClick={() => startKnockoutStage(selectedTournament)}
                            >
                              Seed Knockout
                            </Button>
                          )}
                          {!confirmDelete ? (
                            <Button
                              size="xs"
                              variant="outline"
                              onClick={() => setConfirmDelete(true)}
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete Cup
                            </Button>
                          ) : (
                            <Button
                              size="xs"
                              variant="danger"
                              onClick={() => removeTournament(selectedTournament)}
                            >
                              Confirm Delete
                            </Button>
                          )}
                        </div>
                      )}
                    </div>

                    {selectedRegistrations.length === 0 ? (
                      <div className="nm-inset rounded-2xl p-8 text-center text-xs text-slate-400">
                        No players registered yet. Click &ldquo;Join Tournament&rdquo; above to enter!
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {selectedRegistrations.map((reg) => {
                          const preset = getClubPreset(reg.clubId);
                          return (
                            <button
                              key={reg.id}
                              type="button"
                              onClick={() => setSelectedPlayer(reg)}
                              className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-2 text-left hover:border-indigo-400/50 transition-all cursor-pointer"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ClubCrest
                                  shortCode={preset.shortCode}
                                  accentColor={preset.accentColor}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                    {reg.inGameName}
                                  </div>
                                  <div className="text-[10px] font-mono text-slate-400">
                                    UID {reg.inGameUID} · {reg.ovr} OVR
                                  </div>
                                </div>
                              </div>
                              <StatusBadge
                                tone={
                                  reg.status === 'APPROVED'
                                    ? 'emerald'
                                    : reg.status === 'REJECTED'
                                    ? 'rose'
                                    : 'amber'
                                }
                              >
                                {reg.status}
                              </StatusBadge>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Invited Lock Hint Footer */}
        {selectedTournament.entryType === 'invited' && !myRegistration && (
          <div className="px-6 py-2.5 border-t border-slate-200/80 dark:border-white/10 text-[11px] text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            Private Invited Cup — ask the organizer for the INV-XXXXXX key to register.
          </div>
        )}
      </div>

      <PlayerInfoModal player={selectedPlayer} onClose={() => setSelectedPlayer(null)} />
      <ScoreReportModal
        match={reportTarget?.match || null}
        mode={reportTarget?.mode || 'report'}
        onClose={() => setReportTarget(null)}
        onSubmit={async (hs, as, penUid, proof) => {
          if (!reportTarget) return;
          if (reportTarget.mode === 'admin_resolve') {
            await resolveDisputeAsHost(reportTarget.match, hs, as, penUid);
          } else {
            await submitMatchReport(reportTarget.match, hs, as, penUid, proof);
          }
        }}
      />
    </div>
  );
}
