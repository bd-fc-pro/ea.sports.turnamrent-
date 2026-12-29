import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Flag,
  Plus,
  Share2,
  Shield,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import {
  ClubTieBoardRecord,
  ClubTieRecord,
  COMPETITION_PRESETS,
  CompetitionCategory,
  getClubPreset,
  getCompetitionLabel,
  TeamFormatSize,
  TournamentMatchRecord,
  TournamentMatchStatus,
} from '../types/tournament';
import { UserProfileRecord } from '../types/infrastructure';
import { listOfficialUserProfiles } from '../services/rbacService';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import {
  downloadMatchdayPosterPng,
  downloadMatchResultPosterPng,
} from '../utils/broadcastGraphicsExport';
import { buildDeepLinkUrl, copyShareUrl } from '../utils/deepLinks';
import { ClubCrest } from '../components/ClubCrest';
import { ClubTieDeployModal } from '../components/ClubTieDeployModal';
import { ClubTieMatchCard } from '../components/ClubTieMatchCard';
import { ScoreReportModal } from '../components/ScoreReportModal';
import { Button, StatusBadge, SurfaceCard } from '../components/ui/Primitives';

const TIE_FORMATS: TeamFormatSize[] = [4, 5, 6, 7];

type ModalTarget =
  | {
      kind: 'cup';
      match: TournamentMatchRecord;
      mode: 'report' | 'admin_resolve';
    }
  | {
      kind: 'tie_board';
      tie: ClubTieRecord;
      board: ClubTieBoardRecord;
      match: TournamentMatchRecord;
      mode: 'report' | 'admin_resolve';
    };

function toBoardModalMatch(tie: ClubTieRecord, board: ClubTieBoardRecord): TournamentMatchRecord {
  return {
    id: `${tie.id}-${board.id}`,
    matchCode: `${tie.tieCode}-B${board.boardNumber}`,
    tournamentId: tie.id,
    tournamentTitle: tie.title,
    stage: 'GROUP',
    groupName: `${tie.homeShortCode} vs ${tie.awayShortCode}`,
    roundOrder: board.boardNumber,
    matchIndex: board.boardNumber,
    homeUid: board.homePlayerUid || board.homePlayerId,
    awayUid: board.awayPlayerUid || board.awayPlayerId,
    homeName: `${board.homePlayerName} (${tie.homeShortCode})`,
    awayName: `${board.awayPlayerName} (${tie.awayShortCode})`,
    homeClubId: tie.homeClubId,
    awayClubId: tie.awayClubId,
    homeScore: board.homeScore ?? null,
    awayScore: board.awayScore ?? null,
    status: board.status,
    reportedByUid: board.reportedByUid ?? null,
    disputedByUid: board.disputedByUid ?? null,
    disputeReason: board.disputeReason ?? null,
    proofSummary: board.proofSummary ?? null,
    isSandbox: tie.isSandbox,
  };
}

export function MyMatchesView() {
  const {
    state,
    authUser,
    userProfile,
    canManageSystem,
    canManageTournaments,
    canActAsReferee,
    canDeployLineups,
    pushToast,
  } = useLeague();
  const {
    myMatches,
    allTournaments,
    pendingApprovalsQueue,
    disputedMatchesQueue,
    allClubTies,
    hasMoreClubTies,
    loadingMoreClubTies,
    loadMoreClubTies,
    loadMyMatchesFeed,
    loadClubTieBoards,
    tieBoardsById,
    openTournamentHub,
    submitMatchReport,
    resolveDisputeAsHost,
    reportPlayerLeg,
    confirmOrDisputePlayerLeg,
    resolvePlayerLegAsAdmin,
    saveMatchPlayerPairings,
    decideRegistration,
    createClubTie,
    generateLeagueMatchdayTies,
    assignTieReferee,
    deployClubTieLineup,
    reportTieBoard,
    confirmOrDisputeTieBoard,
    resolveTieBoardAsReferee,
  } = useTournaments();

  const [section, setSection] = useState<'ties' | 'matches' | 'command'>('ties');
  const [tieScheduleFilter, setTieScheduleFilter] = useState<'all' | 'action' | 'completed'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'action' | TournamentMatchStatus>('all');
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);
  const [deployTargetTie, setDeployTargetTie] = useState<ClubTieRecord | null>(null);

  // Schedule new Club Tie form state (4v4, 5v5, 6v6, 7v7 + Competitions + Referee)
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [tieTitle, setTieTitle] = useState('Premier League Club Clash');
  const [tieMatchday, setTieMatchday] = useState(state.currentMatchday);
  const [tieTeamSize, setTieTeamSize] = useState<TeamFormatSize>(5);
  const [tieCompetition, setTieCompetition] = useState<CompetitionCategory>('PREMIER_LEAGUE');
  const [homeClubId, setHomeClubId] = useState(state.clubs[0]?.id || '');
  const [awayClubId, setAwayClubId] = useState(state.clubs[1]?.id || '');
  const [refereeUid, setRefereeUid] = useState('');
  const [refereeName, setRefereeName] = useState('');
  const [officialDirectory, setOfficialDirectory] = useState<UserProfileRecord[]>([]);

  useEffect(() => {
    if (!canManageSystem || !authUser) return;
    listOfficialUserProfiles()
      .then(setOfficialDirectory)
      .catch(() => {});
  }, [authUser, canManageSystem]);

  useEffect(() => {
    loadMyMatchesFeed();
  }, [loadMyMatchesFeed]);

  useEffect(() => {
    const deployedIds = allClubTies
      .filter((t) => !t.isSandbox && (t.status !== 'LINEUP_OPEN' || t.homeDeployed || t.awayDeployed))
      .map((t) => t.id);
    if (deployedIds.length > 0) {
      loadClubTieBoards(deployedIds);
    }
  }, [allClubTies, loadClubTieBoards]);

  const visibleTies = useMemo(() => {
    if (tieScheduleFilter === 'all') return allClubTies;
    if (tieScheduleFilter === 'completed') {
      return allClubTies.filter((t) => t.status === 'COMPLETED');
    }
    return allClubTies.filter((t) => t.status !== 'COMPLETED');
  }, [allClubTies, tieScheduleFilter]);

  const visibleMatches = useMemo(() => {
    if (statusFilter === 'all') return myMatches;
    if (statusFilter === 'action') {
      return myMatches.filter(
        (m) => m.status === 'scheduled' || m.status === 'reported' || m.status === 'disputed'
      );
    }
    return myMatches.filter((m) => m.status === statusFilter);
  }, [myMatches, statusFilter]);

  const isAssignedRefOnTie = (tie: ClubTieRecord) =>
    Boolean(authUser && tie.refereeUid && tie.refereeUid === authUser.uid);

  const canScheduleTie = canManageTournaments || canManageSystem;
  const canUseRefereeDesk =
    canActAsReferee ||
    canManageTournaments ||
    canManageSystem ||
    allClubTies.some((t) => isAssignedRefOnTie(t));

  const refereeBoardQueue = useMemo(() => {
    const rows: Array<{ tie: ClubTieRecord; board: ClubTieBoardRecord }> = [];
    allClubTies.forEach((tie) => {
      const boards = tieBoardsById[tie.id] || [];
      boards.forEach((b) => {
        if (b.status === 'reported' || b.status === 'disputed') {
          rows.push({ tie, board: b });
        }
      });
    });
    return rows;
  }, [allClubTies, tieBoardsById]);

  const commandQueueCount =
    pendingApprovalsQueue.length + disputedMatchesQueue.length + refereeBoardQueue.length;
  const showCommandCenter = canUseRefereeDesk || commandQueueCount > 0;

  const handleCreateTie = async (e: React.FormEvent) => {
    e.preventDefault();
    const home = state.clubs.find((c) => c.id === homeClubId);
    const away = state.clubs.find((c) => c.id === awayClubId && c.id !== homeClubId);
    if (!home || !away) return;
    await createClubTie({
      title: tieTitle.trim() || `${home.shortCode} vs ${away.shortCode} ${tieTeamSize}v${tieTeamSize}`,
      matchday: Number(tieMatchday) || state.currentMatchday,
      teamSize: tieTeamSize,
      competitionType: tieCompetition,
      refereeUid: refereeUid.trim() || null,
      refereeName: refereeName.trim() || null,
      homeClub: home,
      awayClub: away,
      isSandbox: !authUser,
    });
    setShowScheduleForm(false);
  };

  const handleGenerateRoundRobin = async () => {
    await generateLeagueMatchdayTies({
      matchday: Number(tieMatchday) || state.currentMatchday,
      teamSize: tieTeamSize,
      competitionType: tieCompetition,
      refereeUid: refereeUid.trim() || null,
      refereeName: refereeName.trim() || null,
    });
    setShowScheduleForm(false);
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
            4v4 – 7v7 Club Ties & H2H Center
          </span>
          <h1 className="text-3xl sm:text-4xl font-black uppercase italic tracking-tighter text-slate-900 dark:text-slate-50 mt-0.5">
            Matchday Ties & H2H
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Captains deploy 5v5 (2 bench), 6v6 (1 bench), or 7v7 (0 bench) lineups from strict 7-player club squads; assigned Referees oversee fair results.
          </p>
        </div>

        <div className="nm-inset rounded-2xl p-1 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setSection('ties')}
            className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
              section === 'ties'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Club Ties ({allClubTies.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('matches')}
            className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
              section === 'matches'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Cup H2H ({myMatches.length})
          </button>
          {showCommandCenter && (
            <button
              type="button"
              onClick={() => setSection('command')}
              className={`px-3 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                section === 'command'
                  ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Referee Desk ({commandQueueCount})
            </button>
          )}
        </div>
      </div>

      {/* SECTION 1: MULTI-FORMAT CLUB VS CLUB TIES & CAPTAIN DEPLOYMENT */}
      {section === 'ties' && (
        <div className="space-y-5">
          {canScheduleTie && (
            <SurfaceCard className="p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                    Club vs Club 4v4–7v7 Tie Engine
                  </span>
                  <h2 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
                    Schedule Club Ties & League Rounds
                  </h2>
                </div>
                <Button
                  size="xs"
                  variant={showScheduleForm ? 'outline' : 'primary'}
                  onClick={() => setShowScheduleForm((v) => !v)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showScheduleForm ? 'Hide Scheduler' : 'Schedule Tie / Round'}
                </Button>
              </div>

              {showScheduleForm && (
                <form onSubmit={handleCreateTie} className="space-y-3.5 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Competition League / Cup
                      </label>
                      <select
                        value={tieCompetition}
                        onChange={(e) => setTieCompetition(e.target.value as CompetitionCategory)}
                        className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                      >
                        {COMPETITION_PRESETS.map((comp) => (
                          <option key={comp.id} value={comp.id}>
                            {comp.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Match Format (Active + Bench)
                      </label>
                      <div className="nm-inset rounded-2xl p-1 grid grid-cols-4 gap-1">
                        {TIE_FORMATS.map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => setTieTeamSize(sz)}
                            className={`py-2 rounded-xl text-[10px] font-black uppercase cursor-pointer transition-all ${
                              tieTeamSize === sz
                                ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {sz}v{sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Tie Title
                      </label>
                      <input
                        type="text"
                        required
                        value={tieTitle}
                        onChange={(e) => setTieTitle(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Matchday #
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={50}
                        value={tieMatchday}
                        onChange={(e) => setTieMatchday(Number(e.target.value))}
                        className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-bold"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Home Club
                      </label>
                      <select
                        value={homeClubId}
                        onChange={(e) => {
                          setHomeClubId(e.target.value);
                          if (e.target.value === awayClubId) {
                            const alt = state.clubs.find((c) => c.id !== e.target.value);
                            if (alt) setAwayClubId(alt.id);
                          }
                        }}
                        className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                      >
                        {state.clubs.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.shortCode})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Away Club
                      </label>
                      <select
                        value={awayClubId}
                        onChange={(e) => setAwayClubId(e.target.value)}
                        className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                      >
                        {state.clubs
                          .filter((c) => c.id !== homeClubId)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.shortCode})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                        Assign Official Referee
                      </label>
                      {officialDirectory.length > 0 ? (
                        <select
                          value={refereeUid}
                          onChange={(e) => {
                            const chosen = officialDirectory.find((u) => u.uid === e.target.value);
                            setRefereeUid(e.target.value);
                            setRefereeName(
                              chosen ? chosen.inGameName || chosen.displayName : ''
                            );
                          }}
                          className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                        >
                          <option value="">Open Referee Pool</option>
                          {officialDirectory.map((u) => (
                            <option key={u.uid} value={u.uid}>
                              {u.inGameName || u.displayName} ({u.role.replace('_', ' ')})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            placeholder="Referee name..."
                            value={refereeName}
                            onChange={(e) => setRefereeName(e.target.value)}
                            className="flex-1 h-11 px-3 rounded-2xl nm-input text-xs font-bold"
                          />
                          {authUser && (
                            <button
                              type="button"
                              onClick={() => {
                                setRefereeUid(authUser.uid);
                                setRefereeName(
                                  userProfile?.inGameName ||
                                    userProfile?.displayName ||
                                    authUser.displayName ||
                                    'Official Referee'
                                );
                              }}
                              className="px-2.5 h-11 rounded-2xl nm-chip-btn text-[9px] font-black uppercase cursor-pointer"
                            >
                              Me
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <Button type="submit" size="sm" variant="primary" className="flex-1">
                        Create Tie
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={handleGenerateRoundRobin}
                        title="Auto-pair all 16 clubs into 8 league ties for this matchday"
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        8 Ties (16 Clubs)
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </SurfaceCard>
          )}

          {/* Smart Schedule Filter Strip */}
          {allClubTies.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'all', label: `All Ties (${allClubTies.length})` },
                  {
                    id: 'action',
                    label: `Action Needed (${allClubTies.filter((t) => t.status !== 'COMPLETED').length})`,
                  },
                  {
                    id: 'completed',
                    label: `Completed (${allClubTies.filter((t) => t.status === 'COMPLETED').length})`,
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTieScheduleFilter(opt.id)}
                  className={`px-3.5 py-2 rounded-2xl text-[10px] font-black uppercase tracking-widest cursor-pointer transition-all ${
                    tieScheduleFilter === opt.id
                      ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-md'
                      : 'nm-chip-btn text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {visibleTies.length === 0 ? (
            <SurfaceCard className="p-10 text-center space-y-3">
              <Users className="w-9 h-9 text-indigo-500 mx-auto" />
              <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
                No Club Ties Match This Filter
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Admins can schedule a single 4v4–7v7 Club Tie or auto-generate an entire 16-club Matchday round above.
              </p>
            </SurfaceCard>
          ) : (
            <div className="space-y-5">
              {visibleTies.map((tie) => {
                const boards = tieBoardsById[tie.id] || [];
                const homePreset = getClubPreset(tie.homeClubId);
                const awayPreset = getClubPreset(tie.awayClubId);
                const tieSize = tie.teamSize || 5;
                const tieTone =
                  tie.status === 'COMPLETED'
                    ? 'emerald'
                    : tie.status === 'DEPLOYED'
                    ? 'indigo'
                    : 'amber';

                return (
                  <SurfaceCard key={tie.id} className="p-5 sm:p-6 space-y-5">
                    {/* Tie Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/10">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45]">
                            {tie.tieCode} · MD {tie.matchday}
                          </span>
                          <StatusBadge tone="indigo">
                            {getCompetitionLabel(tie.competitionType)}
                          </StatusBadge>
                          <StatusBadge tone="violet">
                            {tieSize}v{tieSize} ({7 - tieSize} Sub)
                          </StatusBadge>
                          <StatusBadge tone={tieTone}>{tie.status.replace('_', ' ')}</StatusBadge>
                          {tie.refereeName && (
                            <StatusBadge tone="emerald">
                              <Shield className="w-3 h-3" />
                              Ref: {tie.refereeName}
                            </StatusBadge>
                          )}
                          {tie.isSandbox && <StatusBadge tone="violet">SANDBOX</StatusBadge>}
                        </div>
                        <h3 className="text-xl font-black uppercase italic text-slate-900 dark:text-white">
                          {tie.title}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => {
                            const hWins =
                              boards.length > 0
                                ? boards.filter((b) => b.status === 'completed' && b.winnerSide === 'home')
                                    .length
                                : tie.homeWins;
                            const aWins =
                              boards.length > 0
                                ? boards.filter((b) => b.status === 'completed' && b.winnerSide === 'away')
                                    .length
                                : tie.awayWins;
                            if (tie.status === 'COMPLETED') {
                              downloadMatchResultPosterPng({
                                competition: getCompetitionLabel(tie.competitionType),
                                stageLabel: `MD ${tie.matchday} · ${tieSize}v${tieSize} CLUB TIE`,
                                matchCode: tie.tieCode,
                                homeName: tie.homeClubName,
                                homeShort: tie.homeShortCode,
                                homeColor: homePreset.accentColor,
                                homeScore: hWins,
                                awayName: tie.awayClubName,
                                awayShort: tie.awayShortCode,
                                awayColor: awayPreset.accentColor,
                                awayScore: aWins,
                                subtitle: tie.title,
                              });
                            } else {
                              downloadMatchdayPosterPng({
                                competition: getCompetitionLabel(tie.competitionType),
                                stageLabel: `MD ${tie.matchday} · ${tieSize}v${tieSize} CLUB TIE`,
                                matchCode: tie.tieCode,
                                homeName: tie.homeClubName,
                                homeShort: tie.homeShortCode,
                                homeColor: homePreset.accentColor,
                                awayName: tie.awayClubName,
                                awayShort: tie.awayShortCode,
                                awayColor: awayPreset.accentColor,
                              });
                            }
                            pushToast('success', `${tie.tieCode} HD Broadcast Poster PNG downloaded.`);
                          }}
                        >
                          <Download className="w-3.5 h-3.5" />
                          Poster PNG
                        </Button>
                        {canScheduleTie && officialDirectory.length > 0 && (
                          <select
                            value={tie.refereeUid || ''}
                            aria-label={`Assign referee for ${tie.tieCode}`}
                            onChange={(e) => {
                              const refUser = officialDirectory.find(
                                (u) => u.uid === e.target.value
                              );
                              assignTieReferee(
                                tie,
                                refUser ? refUser.uid : null,
                                refUser ? refUser.inGameName || refUser.displayName : null
                              );
                            }}
                            className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-bold cursor-pointer"
                          >
                            <option value="">Assign Referee...</option>
                            {officialDirectory.map((u) => (
                              <option key={u.uid} value={u.uid}>
                                Ref: {u.inGameName || u.displayName}
                              </option>
                            ))}
                          </select>
                        )}
                        {(canDeployLineups || !authUser || tie.isSandbox) && (
                          <Button
                            size="sm"
                            variant={tie.status === 'LINEUP_OPEN' ? 'primary' : 'secondary'}
                            onClick={() => setDeployTargetTie(tie)}
                          >
                            <Crown className="w-3.5 h-3.5" />
                            {tie.status === 'LINEUP_OPEN'
                              ? `Deploy ${tieSize}v${tieSize} Lineup`
                              : 'Update Captain Deployment'}
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Aggregate Club Score Banner */}
                    <div className="nm-inset rounded-[1.5rem] p-4 grid grid-cols-[1fr_auto_1fr] items-center gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrest
                          shortCode={homePreset.shortCode}
                          accentColor={homePreset.accentColor}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-black uppercase italic text-slate-900 dark:text-white truncate">
                            {tie.homeClubName}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate">
                            <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                            C: {tie.homeCaptainName}
                          </div>
                        </div>
                      </div>

                      <div className="text-center px-4 py-2 rounded-2xl bg-white/80 dark:bg-white/[0.06]">
                        <div className="font-mono text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                          {boards.length > 0
                            ? boards.filter((b) => b.status === 'completed' && b.winnerSide === 'home').length
                            : tie.homeWins}{' '}
                          -{' '}
                          {boards.length > 0
                            ? boards.filter((b) => b.status === 'completed' && b.winnerSide === 'away').length
                            : tie.awayWins}
                        </div>
                        <div className="text-[9px] font-black uppercase tracking-widest text-slate-400">
                          Board Wins (Bo{tieSize})
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-3 min-w-0 text-right">
                        <div className="min-w-0">
                          <div className="text-sm sm:text-base font-black uppercase italic text-slate-900 dark:text-white truncate">
                            {tie.awayClubName}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-end gap-1 truncate">
                            <span>C: {tie.awayCaptainName}</span>
                            <Crown className="w-3 h-3 text-amber-500 shrink-0" />
                          </div>
                        </div>
                        <ClubCrest
                          shortCode={awayPreset.shortCode}
                          accentColor={awayPreset.accentColor}
                          size="md"
                        />
                      </div>
                    </div>

                    {/* Deployed 1v1 H2H Boards */}
                    {boards.length === 0 ? (
                      <div className="nm-inset rounded-2xl p-6 text-center space-y-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                          Awaiting Captain {tieSize}v{tieSize} Lineup Deployment
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Captain selects {tieSize} starters + {7 - tieSize} sub{7 - tieSize === 1 ? '' : 's'} and maps 1v1 opponent pairings to unlock Boards 1–{tieSize}.
                        </p>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                        {boards.map((board) => {
                          const modalMatch = toBoardModalMatch(tie, board);
                          const canReportBoard = board.status === 'scheduled';
                          const canConfirmOrDisputeBoard =
                            board.status === 'reported' &&
                            (!authUser || board.reportedByUid !== authUser.uid || tie.isSandbox);
                          const canRefResolveBoard =
                            (board.status === 'reported' || board.status === 'disputed') &&
                            (canUseRefereeDesk || isAssignedRefOnTie(tie));

                          const boardTone =
                            board.status === 'completed'
                              ? 'emerald'
                              : board.status === 'disputed'
                              ? 'rose'
                              : board.status === 'reported'
                              ? 'amber'
                              : 'indigo';

                          return (
                            <div
                              key={board.id}
                              className="nm-inset rounded-2xl p-3.5 space-y-2.5 flex flex-col justify-between"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45]">
                                  BOARD {board.boardNumber}
                                </span>
                                <StatusBadge tone={boardTone}>{board.status}</StatusBadge>
                              </div>

                              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                                  {board.homePlayerName}
                                </div>
                                <div className="px-2 py-1 rounded-lg bg-white/75 dark:bg-white/[0.06] font-mono text-xs font-black tabular-nums">
                                  {board.homeScore !== null && board.homeScore !== undefined
                                    ? `${board.homeScore} - ${board.awayScore}`
                                    : 'VS'}
                                </div>
                                <div className="text-xs font-extrabold text-slate-900 dark:text-white text-right truncate">
                                  {board.awayPlayerName}
                                </div>
                              </div>

                              {board.proofSummary && (
                                <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                                  ✓ {board.proofSummary}
                                </div>
                              )}
                              {board.disputeReason && (
                                <div className="text-[10px] text-rose-600 dark:text-rose-300 truncate">
                                  Dispute: {board.disputeReason}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1">
                                {canReportBoard && (
                                  <Button
                                    size="xs"
                                    variant="primary"
                                    onClick={() =>
                                      setModalTarget({
                                        kind: 'tie_board',
                                        tie,
                                        board,
                                        match: modalMatch,
                                        mode: 'report',
                                      })
                                    }
                                  >
                                    Report
                                  </Button>
                                )}
                                {canConfirmOrDisputeBoard && (
                                  <>
                                    <Button
                                      size="xs"
                                      variant="success"
                                      onClick={() => confirmOrDisputeTieBoard(tie, board, 'confirm')}
                                    >
                                      Confirm
                                    </Button>
                                    <Button
                                      size="xs"
                                      variant="danger"
                                      onClick={() =>
                                        confirmOrDisputeTieBoard(
                                          tie,
                                          board,
                                          'dispute',
                                          'Score challenged on 5v5 board'
                                        )
                                      }
                                    >
                                      Dispute
                                    </Button>
                                  </>
                                )}
                                {canRefResolveBoard && (
                                  <Button
                                    size="xs"
                                    variant="premium"
                                    onClick={() =>
                                      setModalTarget({
                                        kind: 'tie_board',
                                        tie,
                                        board,
                                        match: modalMatch,
                                        mode: 'admin_resolve',
                                      })
                                    }
                                  >
                                    <Shield className="w-3 h-3" />
                                    Referee
                                  </Button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </SurfaceCard>
                );
              })}
              {hasMoreClubTies && (
                <div className="flex justify-center pt-1">
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={loadingMoreClubTies}
                    onClick={loadMoreClubTies}
                  >
                    {loadingMoreClubTies ? 'Loading More Ties...' : 'Load More Club Ties'}
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: 1v1 TOURNAMENT FIXTURES */}
      {section === 'matches' && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'action', 'scheduled', 'reported', 'disputed', 'completed'] as const).map((st) => (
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
                {st === 'action' ? 'Action Needed' : st}
              </button>
            ))}
          </div>

          {visibleMatches.length === 0 ? (
            <SurfaceCard className="p-10 text-center space-y-3">
              <Swords className="w-9 h-9 text-indigo-500 mx-auto" />
              <div className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
                No Cup H2H Fixtures Yet
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Club Managers enroll clubs into Tournaments. Once Group or Knockout ties are deployed, your 2-Leg Home & Away fixtures appear here.
              </p>
            </SurfaceCard>
          ) : (
            <div className="space-y-5">
              {visibleMatches.map((m) => {
                const parentCup = allTournaments.find((t) => t.id === m.tournamentId);
                const homePreset = m.homeClubId ? getClubPreset(m.homeClubId) : null;
                const awayPreset = m.awayClubId ? getClubPreset(m.awayClubId) : null;
                return (
                  <div key={m.id} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <button
                        type="button"
                        onClick={() => openTournamentHub(m.tournamentId, m.matchCode)}
                        className="text-[11px] font-black uppercase tracking-wider text-indigo-600 dark:text-[#ff7a45] hover:underline cursor-pointer"
                      >
                        {m.tournamentTitle || parentCup?.title || 'Club Tournament'} → Open Hub
                      </button>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            const url = buildDeepLinkUrl({
                              tournamentId: m.tournamentId,
                              matchCode: m.matchCode,
                            });
                            const ok = await copyShareUrl(url);
                            pushToast(
                              ok ? 'success' : 'error',
                              ok ? `Share link copied for ${m.matchCode}.` : 'Could not copy link.'
                            );
                          }}
                          className="h-7 px-2.5 rounded-xl nm-chip-btn text-[10px] font-black uppercase inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <Share2 className="w-3 h-3" />
                          Share
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (m.status === 'completed') {
                              downloadMatchResultPosterPng({
                                competition: m.tournamentTitle || parentCup?.title || 'BD FC PRO CUP',
                                stageLabel: m.groupName ? `GROUP ${m.groupName}` : m.stage,
                                matchCode: m.matchCode,
                                homeName: m.homeName,
                                homeShort: homePreset?.shortCode || m.homeName.slice(0, 3).toUpperCase(),
                                homeColor: homePreset?.accentColor || '#6366f1',
                                homeScore: m.homeScore || 0,
                                awayName: m.awayName,
                                awayShort: awayPreset?.shortCode || m.awayName.slice(0, 3).toUpperCase(),
                                awayColor: awayPreset?.accentColor || '#f97316',
                                awayScore: m.awayScore || 0,
                              });
                            } else {
                              downloadMatchdayPosterPng({
                                competition: m.tournamentTitle || parentCup?.title || 'BD FC PRO CUP',
                                stageLabel: m.groupName ? `GROUP ${m.groupName}` : m.stage,
                                matchCode: m.matchCode,
                                homeName: m.homeName,
                                homeShort: homePreset?.shortCode || m.homeName.slice(0, 3).toUpperCase(),
                                homeColor: homePreset?.accentColor || '#6366f1',
                                awayName: m.awayName,
                                awayShort: awayPreset?.shortCode || m.awayName.slice(0, 3).toUpperCase(),
                                awayColor: awayPreset?.accentColor || '#f97316',
                              });
                            }
                            pushToast('success', `${m.matchCode} HD Poster PNG downloaded.`);
                          }}
                          className="h-7 px-2.5 rounded-xl nm-chip-btn text-[10px] font-black uppercase inline-flex items-center gap-1 text-indigo-600 dark:text-[#ff7a45] cursor-pointer"
                        >
                          <Download className="w-3 h-3" />
                          Poster
                        </button>
                      </div>
                    </div>
                    <ClubTieMatchCard
                      match={m}
                      tournamentTitle={m.tournamentTitle || parentCup?.title}
                      resultUploadAuthority={parentCup?.resultUploadAuthority}
                      currentUid={authUser?.uid}
                      canActAsAdminOrRef={Boolean(
                        canUseRefereeDesk ||
                          (authUser &&
                            parentCup &&
                            (parentCup.creatorUid === authUser.uid ||
                              parentCup.tournamentAdminUids?.includes(authUser.uid) ||
                              parentCup.groupReferees?.[
                                m.stage === 'GROUP'
                                  ? ((m.groupName || 'A') as 'A' | 'B' | 'C' | 'D')
                                  : 'KNOCKOUT'
                              ]?.uid === authUser.uid))
                      )}
                      defaultExpanded={(m.playerLegs?.length || 0) > 0}
                      onCopyMatchCode={(code) => {
                        navigator.clipboard?.writeText(code).catch(() => {});
                        pushToast('info', `Copied Match ID: ${code}`);
                      }}
                      onReportLeg={reportPlayerLeg}
                      onConfirmOrDisputeLeg={confirmOrDisputePlayerLeg}
                      onResolveLegAsAdmin={resolvePlayerLegAsAdmin}
                      onSavePlayerPairings={saveMatchPlayerPairings}
                      onOpenAggregateModal={(target, mode) =>
                        setModalTarget({
                          kind: 'cup',
                          match: target,
                          mode: mode === 'resolve' ? 'admin_resolve' : 'report',
                        })
                      }
                    />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* SECTION 3: REFEREE DESK & HOST APPROVALS */}
      {section === 'command' && (
        <div className="space-y-6">
          {/* 5v5 Club Tie Referee Queue */}
          <SurfaceCard className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[9.5px] font-black uppercase tracking-widest text-emerald-600 dark:text-emerald-300">
                  Official Match Officials
                </span>
                <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white flex items-center gap-2">
                  <Shield className="w-5 h-5 text-emerald-500" />
                  5v5 Tie Referee Desk
                </h2>
              </div>
              <StatusBadge tone="emerald">{refereeBoardQueue.length} Boards</StatusBadge>
            </div>

            {refereeBoardQueue.length === 0 ? (
              <div className="nm-inset rounded-2xl p-6 text-center text-xs text-slate-400">
                All 5v5 club tie boards are verified cleanly!
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {refereeBoardQueue.map(({ tie, board }) => (
                  <div key={`${tie.id}-${board.id}`} className="nm-inset rounded-2xl p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-black text-indigo-600 dark:text-[#ff7a45]">
                        {tie.tieCode} · BOARD {board.boardNumber}
                      </span>
                      <StatusBadge tone={board.status === 'disputed' ? 'rose' : 'amber'}>
                        {board.status}
                      </StatusBadge>
                    </div>
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {board.homePlayerName} ({tie.homeShortCode}) {board.homeScore ?? 0} -{' '}
                      {board.awayScore ?? 0} {board.awayPlayerName} ({tie.awayShortCode})
                    </div>
                    {board.proofSummary && (
                      <div className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 truncate">
                        ✓ {board.proofSummary}
                      </div>
                    )}
                    {board.disputeReason && (
                      <div className="text-[11px] text-rose-600 dark:text-rose-300">
                        Reason: {board.disputeReason}
                      </div>
                    )}
                    <div className="flex justify-end">
                      <Button
                        size="xs"
                        variant="premium"
                        onClick={() =>
                          setModalTarget({
                            kind: 'tie_board',
                            tie,
                            board,
                            match: toBoardModalMatch(tie, board),
                            mode: 'admin_resolve',
                          })
                        }
                      >
                        <Shield className="w-3 h-3" />
                        Referee Set Official Score
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Pending Cup Registrations Queue */}
            <SurfaceCard className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                    Admin & Host Portal
                  </span>
                  <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white flex items-center gap-2">
                    <Trophy className="w-5 h-5 text-amber-500" />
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

            {/* Disputed & Reported Cup Match Resolution Queue */}
            <SurfaceCard className="p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[9.5px] font-black uppercase tracking-widest text-rose-600 dark:text-rose-300">
                    Referees & Admins
                  </span>
                  <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-500" />
                    Cup Reported & Disputed Queue
                  </h2>
                </div>
                <StatusBadge tone="rose">{disputedMatchesQueue.length} Active</StatusBadge>
              </div>

              {disputedMatchesQueue.length === 0 ? (
                <div className="nm-inset rounded-2xl p-6 text-center text-xs text-slate-400">
                  Zero active cup match disputes!
                </div>
              ) : (
                <div className="space-y-3">
                  {disputedMatchesQueue.map((m) => (
                    <div key={m.id} className="nm-inset rounded-2xl p-3.5 space-y-2.5">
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
                          onClick={() =>
                            setModalTarget({ kind: 'cup', match: m, mode: 'admin_resolve' })
                          }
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
        </div>
      )}

      <ScoreReportModal
        match={modalTarget?.match || null}
        mode={modalTarget?.mode || 'report'}
        onClose={() => setModalTarget(null)}
        onSubmit={async (hs, as, penUid, proof) => {
          if (!modalTarget) return;
          if (modalTarget.kind === 'cup') {
            if (modalTarget.mode === 'admin_resolve') {
              await resolveDisputeAsHost(modalTarget.match, hs, as, penUid);
            } else {
              await submitMatchReport(modalTarget.match, hs, as, penUid, proof);
            }
          } else {
            if (modalTarget.mode === 'admin_resolve') {
              await resolveTieBoardAsReferee(modalTarget.tie, modalTarget.board, hs, as);
            } else {
              await reportTieBoard(modalTarget.tie, modalTarget.board, hs, as, proof);
            }
          }
        }}
      />

      <ClubTieDeployModal
        tie={deployTargetTie}
        onClose={() => setDeployTargetTie(null)}
        onDeploy={deployClubTieLineup}
      />
    </div>
  );
}
