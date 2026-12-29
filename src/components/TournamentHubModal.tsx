import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  GitBranch,
  Hash,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  Lock,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Share2,
  Shield,
  Swords,
  Trash2,
  Trophy,
  Users,
} from 'lucide-react';
import {
  DEFAULT_TOURNAMENT_RULES,
  formatWhatsAppHref,
  getClubPreset,
  getCompetitionLabel,
  PlayerTournamentStanding,
  TournamentMatchRecord,
  TournamentRegistrationRecord,
} from '../types/tournament';
import {
  computeGroupStandings,
  computePlayerTournamentStandings,
} from '../services/tournamentService';
import { computeTournamentAwards } from '../utils/leagueEngine';
import { buildDeepLinkUrl, copyShareUrl } from '../utils/deepLinks';
import {
  downloadChampionAwardsPosterPng,
  downloadGroupStandingsPng,
} from '../utils/broadcastGraphicsExport';
import { getClubBrandAsset } from '../data/clubBranding';
import { resolvePlayerPhotoUrl } from '../data/playerPhotoGallery';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { ClubCrest } from './ClubCrest';
import { ClubTieMatchCard } from './ClubTieMatchCard';
import { KnockoutBracketTree } from './KnockoutBracketTree';
import { ScoreReportModal } from './ScoreReportModal';
import { TournamentCommandPanel } from './TournamentCommandPanel';
import { Button, StatusBadge } from './ui/Primitives';

function PlayerTableAvatar({
  name,
  photoUrl,
  accentColor,
  rank,
}: {
  name: string;
  photoUrl: string | null;
  accentColor: string;
  rank?: number;
}) {
  const [failed, setFailed] = useState(false);
  const initials = useMemo(() => {
    const cleaned = name.replace(/[_-]+/g, ' ').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return cleaned.slice(0, 2).toUpperCase() || 'PL';
  }, [name]);

  return (
    <div
      className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden shrink-0 flex items-center justify-center select-none ${
        rank === 1
          ? 'ring-2 ring-amber-400 shadow-xs'
          : 'ring-1 ring-slate-200 dark:ring-white/15'
      }`}
      style={{
        background:
          !photoUrl || failed
            ? `linear-gradient(135deg, ${accentColor}26, ${accentColor}52)`
            : undefined,
      }}
    >
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span
          className="text-[10px] font-black tracking-tight"
          style={{ color: accentColor }}
        >
          {initials}
        </span>
      )}
    </div>
  );
}

type HubTab = 'groups' | 'brackets' | 'clubs' | 'awards' | 'rules' | 'support' | 'manage';
type BracketStageTab = 'ALL' | 'R32' | 'R16' | 'QTR' | 'SEMI' | 'FINAL';

export function TournamentHubModal() {
  const {
    state: leagueState,
    userClub,
    userProfile,
    authUser,
    canManageSystem,
    canManageTournaments,
    canManageClubOps,
    canActAsReferee,
    pushToast,
  } = useLeague();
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
    autoSetupGroups,
    deployGroupMatches,
    assignClubGroupManual,
    deployManualClubMatch,
    autoProgressStage,
    assignKnockoutBracketSlot,
    saveMatchPlayerPairings,
    reportPlayerLeg,
    confirmOrDisputePlayerLeg,
    resolvePlayerLegAsAdmin,
    submitMatchReport,
    resolveDisputeAsHost,
    updateTournamentConfig,
    adminEnrollClubs,
    adminApproveAllPending,
    adminRemoveClub,
    deleteMatchFromTournament,
    restoreDemoTournament,
    simulateDemoStage,
    resetTournamentEmergency,
    distributeTournamentPrizes,
    syncSelectedTournamentStats,
    removeTournament,
  } = useTournaments();

  const [tab, setTab] = useState<HubTab>('groups');
  const [selectedGroup, setSelectedGroup] = useState<string>('A');
  const [bracketStage, setBracketStage] = useState<BracketStageTab>('ALL');
  const [matchSearch, setMatchSearch] = useState('');
  const [inviteKeyInput, setInviteKeyInput] = useState('');
  const [selectedEnrollClubId, setSelectedEnrollClubId] = useState<string>('');
  const [joining, setJoining] = useState(false);

  const [clubsSubTab, setClubsSubTab] = useState<'rosters' | 'leaderboard'>('rosters');
  const [expandedClubId, setExpandedClubId] = useState<string | null>(null);

  // Rules & Support inline editors (Admin only)
  const [editingRules, setEditingRules] = useState(false);
  const [draftRules, setDraftRules] = useState<string[]>([]);
  const [editingSupport, setEditingSupport] = useState(false);
  const [draftSupport, setDraftSupport] = useState({
    messengerLink: '',
    whatsappLink: '',
    discordLink: '',
    telegramLink: '',
    otherSocialLink: '',
    supportNotice: '',
  });
  const [savingMeta, setSavingMeta] = useState(false);

  // Fallback Aggregate Modal (for Admin override or legacy ties)
  const [reportTarget, setReportTarget] = useState<{
    match: TournamentMatchRecord;
    mode: 'report' | 'resolve';
  } | null>(null);

  const lastTournamentIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!selectedTournament) {
      lastTournamentIdRef.current = null;
      return;
    }
    const isDifferentTournament = lastTournamentIdRef.current !== selectedTournament.id;
    if (isDifferentTournament) {
      lastTournamentIdRef.current = selectedTournament.id;
      setTab(selectedTournament.format === 'knockout' ? 'brackets' : 'groups');
      setMatchSearch(preselectedMatchCode || '');
      setEditingRules(false);
      setEditingSupport(false);
    } else if (preselectedMatchCode) {
      setMatchSearch(preselectedMatchCode);
    }

    if (isDifferentTournament || !editingRules) {
      setDraftRules(
        selectedTournament.rules && selectedTournament.rules.length > 0
          ? [...selectedTournament.rules]
          : [...DEFAULT_TOURNAMENT_RULES]
      );
    }
    if (isDifferentTournament || !editingSupport) {
      setDraftSupport({
        messengerLink: selectedTournament.messengerLink || '',
        whatsappLink: selectedTournament.whatsappLink || '',
        discordLink: selectedTournament.discordLink || '',
        telegramLink: selectedTournament.telegramLink || '',
        otherSocialLink: selectedTournament.otherSocialLink || '',
        supportNotice: selectedTournament.supportNotice || '',
      });
    }
    if (preselectedMatchCode) {
      clearPreselectedMatchCode();
    }
  }, [clearPreselectedMatchCode, editingRules, editingSupport, preselectedMatchCode, selectedTournament]);

  const isPrivilegedAdmin = canManageSystem || canManageTournaments;

  const isHost = useMemo(() => {
    if (!selectedTournament) return false;
    if (isPrivilegedAdmin) return true;
    if (selectedTournament.isSandbox) return canManageTournaments;
    return Boolean(
      authUser &&
        (selectedTournament.creatorUid === authUser.uid ||
          selectedTournament.tournamentAdminUids?.includes(authUser.uid))
    );
  }, [authUser, canManageTournaments, isPrivilegedAdmin, selectedTournament]);

  const canActAsMatchOfficial = (match: TournamentMatchRecord): boolean => {
    if (isHost || canActAsReferee) return true;
    if (!authUser || !selectedTournament?.groupReferees) return false;
    const slot =
      match.stage === 'GROUP' ? ((match.groupName || 'A') as 'A' | 'B' | 'C' | 'D') : 'KNOCKOUT';
    return selectedTournament.groupReferees[slot]?.uid === authUser.uid;
  };

  const selectedGroupReferee = selectedTournament?.groupReferees?.[selectedGroup as 'A' | 'B' | 'C' | 'D'];
  const knockoutReferee = selectedTournament?.groupReferees?.KNOCKOUT;

  const managerLockedClubId =
    !isPrivilegedAdmin && userProfile?.assignedClubId ? userProfile.assignedClubId : null;

  useEffect(() => {
    if (!selectedTournament) return;
    setSelectedEnrollClubId(managerLockedClubId || userClub?.id || leagueState.clubs[0]?.id || '');
  }, [leagueState.clubs, managerLockedClubId, selectedTournament, userClub?.id]);

  const myEnrollmentClubId = managerLockedClubId || selectedEnrollClubId || userClub?.id || '';
  const myRegistration = useMemo(() => {
    if (!myEnrollmentClubId) return null;
    return (
      selectedRegistrations.find((r) => r.clubId === myEnrollmentClubId) ||
      (authUser ? selectedRegistrations.find((r) => r.uid === authUser.uid) : null) ||
      null
    );
  }, [authUser, myEnrollmentClubId, selectedRegistrations]);

  const approvedRegs = useMemo(
    () => selectedRegistrations.filter((r) => r.status === 'APPROVED'),
    [selectedRegistrations]
  );
  const pendingRegs = useMemo(
    () => selectedRegistrations.filter((r) => r.status === 'PENDING'),
    [selectedRegistrations]
  );

  // Merge Club entries from both registrations & matches so non-admins also see all 16 clubs
  const visibleClubs = useMemo(() => {
    const map = new Map<
      string,
      {
        clubId: string;
        clubName: string;
        shortCode: string;
        groupName: string | null;
        ovr: number;
        reg?: TournamentRegistrationRecord;
      }
    >();

    approvedRegs.forEach((r) => {
      const leagueClub = leagueState.clubs.find((c) => c.id === r.clubId);
      const preset = getClubPreset(r.clubId);
      map.set(r.clubId, {
        clubId: r.clubId,
        clubName: r.inGameName || leagueClub?.name || preset.name,
        shortCode: leagueClub?.shortCode || r.inGameUID || preset.shortCode,
        groupName: r.groupName || null,
        ovr: r.ovr,
        reg: r,
      });
    });

    selectedMatches.forEach((m) => {
      const addFromMatch = (
        clubId?: string | null,
        name?: string,
        ovr?: number | null,
        grp?: string | null
      ) => {
        if (!clubId || map.has(clubId)) return;
        const leagueClub = leagueState.clubs.find((c) => c.id === clubId);
        const preset = getClubPreset(clubId);
        map.set(clubId, {
          clubId,
          clubName: name || leagueClub?.name || preset.name,
          shortCode: leagueClub?.shortCode || preset.shortCode,
          groupName: grp || null,
          ovr: ovr || 100,
        });
      };
      addFromMatch(m.homeClubId, m.homeName, m.homeOvr, m.groupName);
      addFromMatch(m.awayClubId, m.awayName, m.awayOvr, m.groupName);
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        (a.groupName || 'Z').localeCompare(b.groupName || 'Z') ||
        a.clubName.localeCompare(b.clubName)
    );
  }, [approvedRegs, leagueState.clubs, selectedMatches]);

  const groupStandings = useMemo(
    () => computeGroupStandings(selectedRegistrations, selectedMatches),
    [selectedMatches, selectedRegistrations]
  );

  const playerStandings = useMemo(
    () => computePlayerTournamentStandings(selectedMatches),
    [selectedMatches]
  );

  const tournamentAwards = useMemo(
    () => computeTournamentAwards(selectedMatches, leagueState.players, leagueState.clubs),
    [leagueState.clubs, leagueState.players, selectedMatches]
  );

  const playerStandingById = useMemo(() => {
    const map: Record<string, PlayerTournamentStanding> = {};
    playerStandings.forEach((row) => {
      map[row.playerId] = row;
    });
    return map;
  }, [playerStandings]);

  const playerPhotoLookup = useMemo(() => {
    const byId = new Map<string, string | null>();
    const byName = new Map<string, string | null>();
    leagueState.players.forEach((p) => {
      const resolved = resolvePlayerPhotoUrl(p.photoUrl);
      byId.set(p.id, resolved);
      if (p.linkedUid) byId.set(p.linkedUid, resolved);
      byName.set(p.name.trim().toLowerCase(), resolved);
      byName.set(p.shortName.trim().toLowerCase(), resolved);
    });
    return (playerId?: string | null, playerName?: string | null): string | null => {
      if (playerId && byId.has(playerId)) return byId.get(playerId) || null;
      if (playerName) {
        const key = playerName.trim().toLowerCase();
        if (byName.has(key)) return byName.get(key) || null;
      }
      return null;
    };
  }, [leagueState.players]);

  const rankedVisibleClubs = useMemo(() => {
    const groupRowByClubId = new Map<string, { points: number; gd: number; gf: number }>();
    Object.values(groupStandings).forEach((rows) => {
      rows.forEach((r) => {
        groupRowByClubId.set(r.clubId, { points: r.points, gd: r.gd, gf: r.gf });
      });
    });

    return visibleClubs
      .map((club) => {
        const squadPlayers = leagueState.players.filter((p) => p.clubId === club.clubId);
        const matchClubPlayers = playerStandings.filter(
          (ps) =>
            ps.clubId === club.clubId &&
            !squadPlayers.some((sp) => sp.id === ps.playerId)
        );

        const unifiedPlayers = [
          ...squadPlayers.map((p) => {
            const st = playerStandingById[p.id];
            return {
              id: p.id,
              name: p.name,
              ovr: p.ovr as number | null,
              played: st?.played ?? 0,
              won: st?.won ?? 0,
              drawn: st?.drawn ?? 0,
              lost: st?.lost ?? 0,
              gf: st?.gf ?? 0,
              ga: st?.ga ?? 0,
              gd: st?.gd ?? 0,
              points: st?.points ?? 0,
            };
          }),
          ...matchClubPlayers.map((st) => ({
            id: st.playerId,
            name: st.playerName,
            ovr: null as number | null,
            played: st.played,
            won: st.won,
            drawn: st.drawn,
            lost: st.lost,
            gf: st.gf,
            ga: st.ga,
            gd: st.gd,
            points: st.points,
          })),
        ].sort(
          (a, b) =>
            b.points - a.points ||
            b.gd - a.gd ||
            b.gf - a.gf ||
            b.won - a.won ||
            (b.ovr ?? 0) - (a.ovr ?? 0) ||
            a.name.localeCompare(b.name)
        );

        const totalClubPlayerPts = unifiedPlayers.reduce((sum, p) => sum + p.points, 0);
        const totalClubGd = unifiedPlayers.reduce((sum, p) => sum + p.gd, 0);
        const totalClubGf = unifiedPlayers.reduce((sum, p) => sum + p.gf, 0);
        const groupStats = groupRowByClubId.get(club.clubId);

        return {
          ...club,
          unifiedPlayers,
          totalClubPlayerPts,
          totalClubGd,
          totalClubGf,
          clubGroupPts: groupStats?.points ?? 0,
        };
      })
      .sort(
        (a, b) =>
          b.totalClubPlayerPts - a.totalClubPlayerPts ||
          b.clubGroupPts - a.clubGroupPts ||
          b.totalClubGd - a.totalClubGd ||
          b.totalClubGf - a.totalClubGf ||
          b.ovr - a.ovr ||
          a.clubName.localeCompare(b.clubName)
      );
  }, [groupStandings, leagueState.players, playerStandingById, playerStandings, visibleClubs]);

  const groupKeys = useMemo(() => {
    const keys = Object.keys(groupStandings).sort();
    return keys.length > 0 ? keys : ['A', 'B', 'C', 'D'];
  }, [groupStandings]);

  useEffect(() => {
    if (!groupKeys.includes(selectedGroup)) {
      setSelectedGroup(groupKeys[0] || 'A');
    }
  }, [groupKeys, selectedGroup]);

  const availableBracketTabs = useMemo<BracketStageTab[]>(() => {
    const ko = selectedMatches.filter((m) => m.stage !== 'GROUP');
    const stages: BracketStageTab[] = ['ALL'];
    if (ko.some((m) => m.stage === 'R32')) stages.push('R32');
    if (ko.some((m) => m.stage === 'R16')) stages.push('R16');
    stages.push('QTR', 'SEMI', 'FINAL');
    return stages;
  }, [selectedMatches]);

  const normalizedSearch = matchSearch.trim().toLowerCase();

  const filteredGroupMatches = useMemo(() => {
    return selectedMatches
      .filter((m) => m.stage === 'GROUP')
      .filter((m) => {
        if (normalizedSearch) {
          return (
            m.matchCode.toLowerCase().includes(normalizedSearch) ||
            m.homeName.toLowerCase().includes(normalizedSearch) ||
            m.awayName.toLowerCase().includes(normalizedSearch) ||
            (m.playerLegs || []).some(
              (l) =>
                l.homePlayerName.toLowerCase().includes(normalizedSearch) ||
                l.awayPlayerName.toLowerCase().includes(normalizedSearch)
            )
          );
        }
        return (m.groupName || 'A') === selectedGroup;
      })
      .sort((a, b) => a.matchIndex - b.matchIndex);
  }, [normalizedSearch, selectedGroup, selectedMatches]);

  const bracketStageMatches = useMemo(() => {
    const stageOrder: Record<string, number> = {
      R32: 1,
      R16: 2,
      QTR: 3,
      SEMI: 4,
      FINAL: 5,
      '3RD_PLACE': 6,
    };
    const stageFilter = (m: TournamentMatchRecord) => {
      if (m.stage === 'GROUP') return false;
      if (!m.homeClubId || !m.awayClubId) return false;
      if (bracketStage === 'ALL') return true;
      if (bracketStage === 'FINAL') {
        return m.stage === 'FINAL' || m.stage === '3RD_PLACE';
      }
      return m.stage === bracketStage;
    };
    return selectedMatches
      .filter(stageFilter)
      .filter((m) => {
        if (!normalizedSearch) return true;
        return (
          m.matchCode.toLowerCase().includes(normalizedSearch) ||
          m.homeName.toLowerCase().includes(normalizedSearch) ||
          m.awayName.toLowerCase().includes(normalizedSearch) ||
          (m.playerLegs || []).some(
            (l) =>
              l.homePlayerName.toLowerCase().includes(normalizedSearch) ||
              l.awayPlayerName.toLowerCase().includes(normalizedSearch)
          )
        );
      })
      .sort((a, b) => {
        const diff = (stageOrder[a.stage] || 99) - (stageOrder[b.stage] || 99);
        return diff !== 0 ? diff : a.matchIndex - b.matchIndex;
      });
  }, [bracketStage, normalizedSearch, selectedMatches]);

  if (!selectedTournament) return null;

  const teamSize = selectedTournament.teamSize || 6;
  const legsPerPairing = selectedTournament.legsPerPairing === 1 ? 1 : 2;
  const matchesPerTie = teamSize * legsPerPairing;
  const tournamentRules =
    selectedTournament.rules && selectedTournament.rules.length > 0
      ? selectedTournament.rules
      : DEFAULT_TOURNAMENT_RULES;

  const statusText =
    selectedTournament.status === 'ACTIVE'
      ? 'Live'
      : selectedTournament.status === 'COMPLETED'
      ? 'Completed'
      : 'Upcoming';

  const statusToneClass =
    selectedTournament.status === 'ACTIVE'
      ? 'text-emerald-600 dark:text-emerald-400'
      : selectedTournament.status === 'COMPLETED'
      ? 'text-amber-600 dark:text-amber-400'
      : 'text-indigo-600 dark:text-[#ff7a45]';

  const enrolledCount = Math.max(selectedTournament.registeredCount, visibleClubs.length);

  const currentStageSummary = selectedTournament.championName
    ? selectedTournament.championName
    : selectedTournament.status === 'COMPLETED'
    ? 'Tournament Ended'
    : selectedMatches.some((m) => m.stage === 'FINAL')
    ? 'Grand Final'
    : selectedMatches.some((m) => m.stage === 'SEMI')
    ? 'Semi-Finals'
    : selectedMatches.some((m) => m.stage === 'QTR')
    ? 'Quarter-Finals'
    : selectedMatches.some((m) => m.stage === 'GROUP')
    ? 'Group Stage'
    : 'Registration Open';

  const handleJoin = async () => {
    setJoining(true);
    try {
      await joinTournament(
        selectedTournament,
        inviteKeyInput,
        managerLockedClubId || selectedEnrollClubId
      );
      setInviteKeyInput('');
    } finally {
      setJoining(false);
    }
  };

  const handleCopy = (value: string, label: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    pushToast('info', `Copied ${label}: ${value}`);
  };

  const handleSaveRules = async () => {
    setSavingMeta(true);
    try {
      const ok = await updateTournamentConfig(selectedTournament, {
        rules: draftRules.map((r) => r.trim()).filter(Boolean),
      });
      if (ok) setEditingRules(false);
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSaveSupport = async () => {
    setSavingMeta(true);
    try {
      const ok = await updateTournamentConfig(selectedTournament, {
        messengerLink: draftSupport.messengerLink.trim() || null,
        whatsappLink: draftSupport.whatsappLink.trim() || null,
        discordLink: draftSupport.discordLink.trim() || null,
        telegramLink: draftSupport.telegramLink.trim() || null,
        otherSocialLink: draftSupport.otherSocialLink.trim() || null,
        supportNotice: draftSupport.supportNotice.trim() || null,
      });
      if (ok) setEditingSupport(false);
    } finally {
      setSavingMeta(false);
    }
  };

  const disputedBadgeCount = selectedMatches.filter(
    (m) => m.status === 'disputed' || (m.playerLegs || []).some((l) => l.status === 'disputed')
  ).length;

  const handleJumpToMatch = (target: TournamentMatchRecord) => {
    setMatchSearch(target.matchCode);
    if (target.stage === 'GROUP') {
      if (target.groupName) setSelectedGroup(target.groupName);
      setTab('groups');
    } else {
      const targetBracket: BracketStageTab =
        target.stage === '3RD_PLACE' || target.stage === 'FINAL'
          ? 'FINAL'
          : target.stage === 'SEMI'
          ? 'SEMI'
          : target.stage === 'R16'
          ? 'R16'
          : target.stage === 'R32'
          ? 'R32'
          : 'QTR';
      setBracketStage(targetBracket);
      setTab('brackets');
    }
  };

  const tabsConfig: Array<{ id: HubTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'groups', label: 'Groups', icon: <LayoutGrid className="w-4 h-4 shrink-0" /> },
    { id: 'brackets', label: 'Brackets', icon: <GitBranch className="w-4 h-4 shrink-0" /> },
    {
      id: 'clubs',
      label: 'Clubs',
      icon: <Users className="w-4 h-4 shrink-0" />,
      badge: isHost && pendingRegs.length > 0 ? pendingRegs.length : undefined,
    },
    { id: 'awards', label: 'Awards', icon: <Award className="w-4 h-4 shrink-0" /> },
    { id: 'rules', label: 'Rules', icon: <FileText className="w-4 h-4 shrink-0" /> },
    { id: 'support', label: 'Support', icon: <HelpCircle className="w-4 h-4 shrink-0" /> },
    ...(isHost
      ? [
          {
            id: 'manage' as HubTab,
            label: 'Manage',
            icon: <Settings className="w-4 h-4 shrink-0" />,
            badge: disputedBadgeCount > 0 ? disputedBadgeCount : undefined,
          },
        ]
      : []),
  ];

  const activeGroupRows = groupStandings[selectedGroup] || [];

  return (
    <section className="space-y-6 pb-4">
      {/* Top Section Navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={closeTournamentHub}
          className="nm-chip-btn min-h-[42px] px-4 rounded-2xl inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Tournaments
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={async () => {
              const url = buildDeepLinkUrl({ tournamentId: selectedTournament.id });
              const ok = await copyShareUrl(url);
              pushToast(
                ok ? 'success' : 'error',
                ok ? `Share link copied for ${selectedTournament.title}.` : 'Could not copy link.'
              );
            }}
            className="nm-chip-btn min-h-[42px] px-3.5 rounded-2xl inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
            title="Copy Shareable Tournament Link"
          >
            <Share2 className="w-3.5 h-3.5 text-indigo-600 dark:text-[#ff7a45]" />
            Share
          </button>

          <button
            type="button"
            onClick={() => handleCopy(selectedTournament.shortCode, 'Cup ID')}
            className="nm-chip-btn min-h-[42px] px-3.5 rounded-2xl inline-flex items-center gap-1.5 font-mono text-xs font-bold text-indigo-600 dark:text-[#ff7a45] cursor-pointer whitespace-nowrap shrink-0"
            title="Copy Tournament ID"
          >
            <Hash className="w-3.5 h-3.5 opacity-70" />
            {selectedTournament.shortCode}
            <Copy className="w-3.5 h-3.5 ml-0.5 opacity-70" />
          </button>

          {selectedTournament.messengerLink && (
            <a
              href={selectedTournament.messengerLink}
              target="_blank"
              rel="noreferrer"
              className="min-h-[42px] px-4 rounded-2xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              <span className="hidden sm:inline">Group Chat</span>
            </a>
          )}
        </div>
      </div>

      {/* Full-Width Dual-Theme Tournament Hero Header */}
      <div className="nm-flat rounded-[28px] overflow-hidden">
        {/* Subtle top championship accent hairline */}
        <div className="h-1.5 w-full bg-gradient-to-r from-indigo-600 via-violet-500 to-emerald-500 dark:from-[#ff7a45] dark:via-[#ec4899] dark:to-indigo-500" />

        <div className="p-5 sm:p-7 space-y-6">
          {/* Header Top Area: Metadata + Title + Organizer */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className={`font-black uppercase tracking-wider ${statusToneClass}`}>
                {statusText}
              </span>
              <span aria-hidden="true">·</span>
              <span>{selectedTournament.seasonLabel || 'Season 01'}</span>
              <span aria-hidden="true">·</span>
              <span>{getCompetitionLabel(selectedTournament.competitionType)}</span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedTournament.format === 'group_knockout'
                  ? 'Group + Knockout'
                  : 'Direct Knockout'}
              </span>
            </div>

            <div className="space-y-2">
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                {selectedTournament.title}
              </h1>
              {selectedTournament.description && (
                <p className="text-sm text-slate-600 dark:text-slate-300 max-w-3xl leading-relaxed">
                  {selectedTournament.description}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 dark:text-slate-200">
                <Shield className="w-3.5 h-3.5 text-indigo-600 dark:text-[#ff7a45]" />
                Organizer: {selectedTournament.organizerName}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {selectedTournament.entryType === 'invited'
                  ? 'Invite-Only Club Entry'
                  : 'Open Club Registration'}
              </span>
            </div>
          </div>

          {/* 4-Column KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="nm-inset rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Enrolled Clubs
              </div>
              <div className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {enrolledCount}
                <span className="text-sm font-bold text-slate-400 dark:text-slate-500">
                  /{selectedTournament.maxSlots}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {Math.max(0, selectedTournament.maxSlots - enrolledCount)} spots remaining
              </div>
            </div>

            <div className="nm-inset rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Tie Format
              </div>
              <div className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                {teamSize}v{teamSize}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {matchesPerTie} {legsPerPairing === 2 ? 'Home & Away' : 'Single-Leg'} matches/tie
              </div>
            </div>

            <div className="nm-inset rounded-2xl p-4 space-y-1">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Prize Pool
              </div>
              <div className="text-xl font-black tracking-tight text-indigo-700 dark:text-amber-300 truncate">
                {selectedTournament.prizePool || 'Trophy Cup'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedTournament.rewardSplit === 'top_3'
                  ? 'Top 3 clubs rewarded'
                  : 'Champion club takes all'}
              </div>
            </div>

            <div
              className={`rounded-2xl p-4 space-y-1 ${
                selectedTournament.championName
                  ? 'bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-400/40'
                  : 'nm-inset'
              }`}
            >
              <div
                className={`text-[11px] font-semibold ${
                  selectedTournament.championName
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {selectedTournament.championName ? 'Champion Club' : 'Current Stage'}
              </div>
              <div className="text-lg font-black tracking-tight text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                {selectedTournament.championName && (
                  <Trophy className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <span className="truncate">{currentStageSummary}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {selectedMatches.length} fixtures deployed
              </div>
            </div>
          </div>

          {/* Club-Only Registration Strip */}
          {selectedTournament.status === 'REGISTRATION' && (
            <div className="nm-inset rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {canManageClubOps ? (
                myRegistration ? (
                  <div className="flex flex-wrap items-center justify-between w-full gap-2">
                    <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200">
                      <Building2 className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
                      <span>
                        Club Entry ({myRegistration.inGameName}):{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {myRegistration.status}
                        </strong>
                      </span>
                    </div>
                    <StatusBadge
                      tone={
                        myRegistration.status === 'APPROVED'
                          ? 'emerald'
                          : myRegistration.status === 'REJECTED'
                          ? 'rose'
                          : 'amber'
                      }
                    >
                      {myRegistration.status}
                    </StatusBadge>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap">
                        <Building2 className="w-4 h-4 text-indigo-600 dark:text-[#ff7a45]" />
                        Enroll Club:
                      </span>
                      {managerLockedClubId ? (
                        <StatusBadge tone="indigo">
                          {leagueState.clubs.find((c) => c.id === managerLockedClubId)?.name ||
                            userClub.name}
                        </StatusBadge>
                      ) : (
                        <select
                          value={selectedEnrollClubId}
                          onChange={(e) => setSelectedEnrollClubId(e.target.value)}
                          className="h-10 px-3 rounded-xl nm-input text-xs font-bold cursor-pointer"
                        >
                          {leagueState.clubs.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} ({c.shortCode})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedTournament.entryType === 'invited' && (
                        <div className="relative">
                          <KeyRound className="w-3.5 h-3.5 text-amber-500 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={inviteKeyInput}
                            onChange={(e) => setInviteKeyInput(e.target.value)}
                            placeholder="INV-XXXXXX"
                            className="h-10 pl-8 pr-3 rounded-xl nm-input text-xs font-mono uppercase w-36"
                          />
                        </div>
                      )}
                      <Button
                        size="sm"
                        variant="primary"
                        disabled={joining}
                        onClick={handleJoin}
                      >
                        {joining ? 'Enrolling...' : 'Enroll Club'}
                      </Button>
                    </div>
                  </>
                )
              ) : (
                <div className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
                  <Lock className="w-4 h-4 text-amber-500 shrink-0" />
                  <span>
                    Club-only tournament registration. Ask your Club Manager to enroll your club.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Single-Row Responsive Navigation Tab Rail */}
      <nav aria-label="Tournament sections" className="nm-flat rounded-2xl p-1.5">
        <div
          className={`flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:grid ${
            isHost ? 'sm:grid-cols-7' : 'sm:grid-cols-6'
          }`}
        >
          {tabsConfig.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`relative min-h-[44px] px-4 sm:px-3 py-2.5 rounded-xl flex items-center justify-center gap-2 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  active
                    ? 'bg-slate-900 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.07] hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
                {t.badge ? (
                  <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black tabular-nums flex items-center justify-center">
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Active Section Content */}
      <div className="space-y-6">
        {detailLoading ? (
          <div className="nm-flat rounded-[26px] py-16 text-center text-xs font-bold tracking-wider uppercase text-slate-500 dark:text-slate-400">
            Loading tournament standings and fixtures...
          </div>
        ) : null}

        {/* ============================================================== */}
        {/* TAB 1: GROUPS (Club Points Table + 2-Leg Group Fixtures)       */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'groups' && (
          <div className="space-y-6">
            {/* Group Selector + Search Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="nm-inset rounded-2xl p-1.5 flex items-center gap-1 overflow-x-auto no-scrollbar">
                {groupKeys.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGroup(g)}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                      selectedGroup === g
                        ? 'bg-slate-900 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    Group {g}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 md:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={matchSearch}
                  onChange={(e) => setMatchSearch(e.target.value)}
                  placeholder="Search Match ID, club, or player..."
                  className="w-full h-11 pl-10 pr-4 rounded-2xl nm-input text-xs font-semibold"
                />
              </div>
            </div>

            {/* Active Group Standings Table */}
            <div className="nm-flat rounded-[26px] overflow-hidden">
              <div className="relative px-4 sm:px-5 pt-4 pb-3 border-b border-slate-200/70 dark:border-white/10 flex flex-col items-center text-center gap-1">
                {activeGroupRows.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const clubMeta: Record<
                        string,
                        { shortCode: string; accentColor: string; logoUrl?: string }
                      > = {};
                      activeGroupRows.forEach((row) => {
                        const preset = getClubPreset(row.clubId);
                        const brand =
                          getClubBrandAsset(row.clubId) ||
                          getClubBrandAsset(preset.shortCode);
                        clubMeta[row.clubId] = {
                          shortCode: preset.shortCode,
                          accentColor: preset.accentColor,
                          logoUrl: brand?.logoUrl,
                        };
                      });
                      await downloadGroupStandingsPng({
                        tournamentTitle: selectedTournament.title,
                        groupName: selectedGroup,
                        rows: activeGroupRows,
                        clubMeta,
                      });
                      pushToast('success', `Group ${selectedGroup} Standings PNG downloaded.`);
                    }}
                    className="sm:absolute sm:right-4 sm:top-4 h-8 px-2.5 rounded-xl nm-chip-btn text-[10px] font-black uppercase inline-flex items-center gap-1 text-indigo-600 dark:text-[#ff7a45] cursor-pointer mb-1 sm:mb-0"
                  >
                    <Download className="w-3 h-3" />
                    Table PNG
                  </button>
                )}
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 dark:text-slate-500">
                  Active Tournament Group
                </span>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-black italic tracking-tight uppercase text-slate-900 dark:text-white">
                    Group {selectedGroup}
                  </h2>
                  <span className="text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                    ({activeGroupRows.length})
                  </span>
                </div>
                <div className="h-1 w-10 rounded-full bg-indigo-500/70 dark:bg-[#ff7a45]/80 mt-0.5" />
              </div>

              {activeGroupRows.length === 0 ? (
                <div className="p-8 sm:p-10 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl nm-inset mx-auto flex items-center justify-center text-slate-400">
                    <LayoutGrid className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      No clubs assigned to Group {selectedGroup} yet
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      Approve enrolled clubs and seed them across Groups A–D to begin the group stage.
                    </p>
                  </div>
                  {isHost && (
                    <div className="pt-1">
                      <Button size="sm" variant="primary" onClick={() => setTab('manage')}>
                        Open Manage Terminal
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="px-2.5 sm:px-4 pt-3 pb-3.5 space-y-2">
                  {/* Column Header Row — Fits 100% on Mobile with Zero Horizontal Scroll */}
                  <div className="grid grid-cols-[20px_minmax(0,1fr)_20px_20px_20px_20px_28px_26px] gap-x-1 sm:grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_32px_40px_38px] sm:gap-x-2 md:grid-cols-[32px_minmax(0,1fr)_36px_36px_36px_36px_38px_38px_44px_44px] md:gap-x-2.5 items-center px-2 sm:px-3.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    <span>#</span>
                    <span>Club</span>
                    <span className="text-center">P</span>
                    <span className="text-center">W</span>
                    <span className="text-center">D</span>
                    <span className="text-center">L</span>
                    <span
                      className="hidden md:block text-center"
                      title="Net Goals earned from player leg wins (opponent goals deducted, e.g. 3-2 = +1)"
                    >
                      GF
                    </span>
                    <span
                      className="hidden md:block text-center"
                      title="Net Goals conceded from player leg losses"
                    >
                      GA
                    </span>
                    <span
                      className="text-center"
                      title="Net Goal Difference across all player matches"
                    >
                      GD
                    </span>
                    <span className="text-right text-slate-700 dark:text-slate-200">PTS</span>
                  </div>

                  {/* Club Rows */}
                  <div className="space-y-1.5 tabular-nums">
                    {activeGroupRows.map((row, idx) => {
                      const preset = getClubPreset(row.clubId);
                      const qualifies = idx < 2;
                      return (
                        <div
                          key={row.clubId}
                          className={`grid grid-cols-[20px_minmax(0,1fr)_20px_20px_20px_20px_28px_26px] gap-x-1 sm:grid-cols-[28px_minmax(0,1fr)_32px_32px_32px_32px_40px_38px] sm:gap-x-2 md:grid-cols-[32px_minmax(0,1fr)_36px_36px_36px_36px_38px_38px_44px_44px] md:gap-x-2.5 items-center px-2 sm:px-3.5 py-2.5 sm:py-3 rounded-2xl border transition-colors ${
                            qualifies
                              ? 'bg-indigo-50/90 dark:bg-indigo-500/[0.11] border-indigo-200/70 dark:border-indigo-400/25'
                              : 'bg-white/75 dark:bg-white/[0.03] border-slate-200/70 dark:border-white/[0.07]'
                          }`}
                        >
                          <span
                            className={`font-mono text-[11px] sm:text-xs font-black ${
                              qualifies
                                ? 'text-indigo-600 dark:text-[#ff7a45]'
                                : 'text-slate-400 dark:text-slate-500'
                            }`}
                          >
                            {String(idx + 1).padStart(2, '0')}
                          </span>

                          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                            <ClubCrest
                              clubId={row.clubId}
                              shortCode={preset.shortCode}
                              accentColor={preset.accentColor}
                              size="sm"
                              className="!w-6 !h-6 !p-0.5 !rounded-lg sm:!w-8 sm:!h-8 sm:!p-1 sm:!rounded-xl"
                            />
                            <span className="text-[11px] sm:text-xs font-extrabold uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                              {row.inGameName}
                            </span>
                          </div>

                          <span className="text-center font-mono text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {row.played}
                          </span>
                          <span className="text-center font-mono text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200">
                            {row.won}
                          </span>
                          <span className="text-center font-mono text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                            {row.drawn}
                          </span>
                          <span className="text-center font-mono text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                            {row.lost}
                          </span>
                          <span className="hidden md:block text-center font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
                            {row.gf}
                          </span>
                          <span className="hidden md:block text-center font-mono text-xs font-medium text-slate-500 dark:text-slate-400">
                            {row.ga}
                          </span>
                          <span
                            className={`text-center font-mono text-[11px] sm:text-xs font-bold ${
                              row.gd > 0
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : row.gd < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {row.gd > 0 ? `+${row.gd}` : row.gd}
                          </span>
                          <span className="text-right font-mono text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                            {row.points}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Compact Legend Footer */}
                  <div className="pt-2 px-1.5 sm:px-2 flex flex-wrap items-center justify-between gap-2 text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 dark:bg-[#ff7a45] shrink-0" />
                      <span>Top 2 qualify · Per-Player Leg Scoring (W: 3 · D: 1 · L: 0)</span>
                    </span>
                    <span className="font-mono shrink-0">
                      Net Goals (e.g. 3–2 = +1)
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Group Fixtures */}
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-black tracking-tight text-slate-900 dark:text-white">
                    Group {selectedGroup} Fixtures ({filteredGroupMatches.length})
                  </h3>
                  {selectedGroupReferee && (
                    <StatusBadge tone="emerald">
                      Ref: {selectedGroupReferee.displayName}
                    </StatusBadge>
                  )}
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Expand any club tie to report or verify all {teamSize} pairs × {legsPerPairing}{' '}
                  {legsPerPairing === 2 ? 'Home & Away legs' : 'leg'}
                </span>
              </div>

              {filteredGroupMatches.length === 0 ? (
                <div className="nm-flat rounded-[24px] p-10 text-center space-y-2">
                  <Swords className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    No fixtures deployed for Group {selectedGroup}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {normalizedSearch
                      ? 'No ties matched your search query. Try clearing the search box.'
                      : 'Once the host deploys group fixtures, all 2-leg club ties will appear here.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredGroupMatches.map((m) => (
                    <ClubTieMatchCard
                      key={m.id}
                      match={m}
                      resultUploadAuthority={selectedTournament.resultUploadAuthority}
                      currentUid={authUser?.uid}
                      canActAsAdminOrRef={canActAsMatchOfficial(m)}
                      onCopyMatchCode={(code) => handleCopy(code, 'Match ID')}
                      onReportLeg={reportPlayerLeg}
                      onConfirmOrDisputeLeg={confirmOrDisputePlayerLeg}
                      onResolveLegAsAdmin={resolvePlayerLegAsAdmin}
                      onSavePlayerPairings={saveMatchPlayerPairings}
                      onOpenAggregateModal={(target, mode) =>
                        setReportTarget({ match: target, mode })
                      }
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 2: BRACKETS (Symmetrical QF -> SF -> Final Tree + Matches) */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'brackets' && (
          <div className="space-y-6">
            {/* Symmetrical Visual Knockout Bracket Tree */}
            <KnockoutBracketTree
              tournament={selectedTournament}
              matches={selectedMatches}
              approvedRegs={approvedRegs}
              allClubs={leagueState.clubs}
              allPlayers={leagueState.players}
              canManageBracket={isHost}
              onAssignSlot={(stage, matchIndex, side, choice) =>
                assignKnockoutBracketSlot(selectedTournament, stage, matchIndex, side, choice)
              }
              onSelectMatch={(target) => {
                setBracketStage('ALL');
                setMatchSearch('');
                window.setTimeout(() => {
                  document
                    .getElementById(`ko-match-${target.id}`)
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 80);
              }}
            />

            {/* Stage Filter + Search for Knockout Matches Below */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-2 border-t border-slate-200/80 dark:border-white/10">
              <div className="nm-inset rounded-2xl p-1.5 inline-flex items-center gap-1 overflow-x-auto no-scrollbar">
                {availableBracketTabs.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setBracketStage(st)}
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                      bracketStage === st
                        ? 'bg-slate-900 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                    }`}
                  >
                    {st === 'ALL'
                      ? 'All Knockout'
                      : st === 'QTR'
                      ? 'Quarter-Finals'
                      : st === 'SEMI'
                      ? 'Semi-Finals'
                      : st === 'FINAL'
                      ? 'Final & 3rd'
                      : st}
                  </button>
                ))}
              </div>

              <div className="relative flex-1 md:max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={matchSearch}
                  onChange={(e) => setMatchSearch(e.target.value)}
                  placeholder="Search knockout match ID, club, or player..."
                  className="w-full h-11 pl-10 pr-4 rounded-2xl nm-input text-xs font-semibold"
                />
              </div>
            </div>

            {/* Knockout Matches Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h3 className="text-base sm:text-lg font-black tracking-tight text-slate-900 dark:text-white">
                  Knockout Tie Matches ({bracketStageMatches.length})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Matches appear automatically when two rival clubs are placed in a bracket pairing ({matchesPerTie} player matches). Higher earned points advances (goals break ties).
                </p>
              </div>
              {knockoutReferee && (
                <StatusBadge tone="emerald">
                  Knockout Ref: {knockoutReferee.displayName}
                </StatusBadge>
              )}
            </div>

            {/* Auto-Created Playable Knockout Match Cards */}
            {bracketStageMatches.length === 0 ? (
              <div className="nm-flat rounded-[26px] p-10 text-center space-y-2.5">
                <div className="w-12 h-12 rounded-2xl nm-inset mx-auto flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
                  <GitBranch className="w-5 h-5" />
                </div>
                <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  No rival knockout pairings ready yet
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  {isHost
                    ? 'Click any two rival club boxes in the Knockout Bracket Tree above to auto-create their playable Club-vs-Club match right here, or run Auto-Progression in Manage.'
                    : 'Once two rival clubs are placed into any Quarter-Final, Semi-Final, or Final bracket slot above, their match will appear here.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {bracketStageMatches.map((m) => (
                  <div key={m.id} id={`ko-match-${m.id}`}>
                    <ClubTieMatchCard
                      match={m}
                      resultUploadAuthority={selectedTournament.resultUploadAuthority}
                      currentUid={authUser?.uid}
                      canActAsAdminOrRef={canActAsMatchOfficial(m)}
                      onCopyMatchCode={(code) => handleCopy(code, 'Match ID')}
                      onReportLeg={reportPlayerLeg}
                      onConfirmOrDisputeLeg={confirmOrDisputePlayerLeg}
                      onResolveLegAsAdmin={resolvePlayerLegAsAdmin}
                      onSavePlayerPairings={saveMatchPlayerPairings}
                      onOpenAggregateModal={(target, mode) =>
                        setReportTarget({ match: target, mode })
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 3: CLUBS (Approvals + Club Squads with Earned Player Pts)  */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'clubs' && (
          <div className="space-y-6">
            {/* Pending Club Approval Queue (Admin only) */}
            {isHost && pendingRegs.length > 0 && (
              <div className="nm-flat rounded-[26px] p-5 space-y-3.5 border border-amber-400/50 dark:border-amber-400/30">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black tracking-tight text-amber-800 dark:text-amber-300">
                    Pending Club Approval Queue ({pendingRegs.length})
                  </h3>
                  <StatusBadge tone="amber">Action Required</StatusBadge>
                </div>
                <div className="space-y-2.5">
                  {pendingRegs.map((reg) => {
                    const preset = getClubPreset(reg.clubId);
                    return (
                      <div
                        key={reg.id}
                        className="nm-inset rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3">
                          <ClubCrest
                            clubId={reg.clubId}
                            shortCode={preset.shortCode}
                            accentColor={preset.accentColor}
                            size="sm"
                          />
                          <div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white">
                              {reg.inGameName}
                            </div>
                            <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                              {reg.inGameUID} · AVG OVR {reg.ovr}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="xs"
                            variant="primary"
                            onClick={() =>
                              decideRegistration(selectedTournament, reg, 'APPROVED')
                            }
                          >
                            <Check className="w-3.5 h-3.5" />
                            Approve Club
                          </Button>
                          <Button
                            size="xs"
                            variant="danger"
                            onClick={() =>
                              decideRegistration(selectedTournament, reg, 'REJECTED')
                            }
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

            {/* Sub-toggle: Club Squads vs Individual Player Points */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="nm-inset rounded-2xl p-1.5 inline-flex gap-1">
                <button
                  type="button"
                  onClick={() => setClubsSubTab('rosters')}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                    clubsSubTab === 'rosters'
                      ? 'bg-slate-900 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Clubs & Player Points ({visibleClubs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setClubsSubTab('leaderboard')}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-all ${
                    clubsSubTab === 'leaderboard'
                      ? 'bg-slate-900 dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white'
                  }`}
                >
                  Player Points Table ({playerStandings.length})
                </button>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Individual scoring: 3 pts Leg Win · 1 pt Draw
              </span>
            </div>

            {clubsSubTab === 'rosters' ? (
              rankedVisibleClubs.length === 0 ? (
                <div className="nm-flat rounded-[26px] p-10 text-center space-y-2">
                  <Users className="w-7 h-7 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    No approved clubs enrolled yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Approved clubs and their squad players&apos; earned tournament points will appear
                    here.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                  {rankedVisibleClubs.map((club, rankIdx) => {
                    const preset = getClubPreset(club.clubId);
                    const rank = rankIdx + 1;
                    const isOpen = expandedClubId === club.clubId || rankedVisibleClubs.length <= 4;

                    const clubTotals = club.unifiedPlayers.reduce(
                      (acc, p) => ({
                        played: acc.played + p.played,
                        won: acc.won + p.won,
                        drawn: acc.drawn + p.drawn,
                        lost: acc.lost + p.lost,
                        gf: acc.gf + p.gf,
                        points: acc.points + p.points,
                      }),
                      { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, points: 0 }
                    );

                    return (
                      <div
                        key={club.clubId}
                        className="nm-flat rounded-[24px] overflow-hidden transition-shadow duration-200"
                      >
                        {/* Club Color Top Accent Hairline when expanded */}
                        {isOpen && (
                          <div
                            className="h-[3px] w-full opacity-90"
                            style={{
                              background: `linear-gradient(90deg, ${preset.accentColor}, ${preset.accentColor}40 70%, transparent)`,
                            }}
                            aria-hidden="true"
                          />
                        )}

                        {/* Club Accordion Header */}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedClubId((prev) =>
                              prev === club.clubId ? null : club.clubId
                            )
                          }
                          className="w-full px-4 sm:px-5 py-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-slate-900/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-xl font-mono text-xs font-black tabular-nums flex items-center justify-center shrink-0 ${
                                rank === 1
                                  ? 'bg-amber-400/20 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/50'
                                  : rank <= 3
                                  ? 'bg-indigo-500/12 text-indigo-600 dark:bg-[#ff7a45]/15 dark:text-[#ff7a45]'
                                  : 'bg-slate-200/70 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {String(rank).padStart(2, '0')}
                            </span>
                            <ClubCrest
                              clubId={club.clubId}
                              shortCode={club.shortCode}
                              accentColor={preset.accentColor}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-black tracking-tight text-slate-900 dark:text-white truncate">
                                {club.clubName}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                <span className="font-mono font-semibold tabular-nums">
                                  OVR {club.ovr}
                                </span>
                                {club.groupName && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-indigo-600 dark:text-[#ff7a45]">
                                      Group {club.groupName}
                                    </span>
                                  </>
                                )}
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  {club.unifiedPlayers.length} Players
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <div className="text-right tabular-nums">
                              <div className="text-base font-mono font-black leading-none text-indigo-600 dark:text-[#ff7a45]">
                                {club.totalClubPlayerPts}
                              </div>
                              <div className="text-[10px] font-mono font-bold text-slate-400 dark:text-slate-500 mt-0.5">
                                PTS · {clubTotals.gf} G
                              </div>
                            </div>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-400 transition-transform duration-200 ${
                                isOpen ? 'rotate-180 text-indigo-600 dark:text-[#ff7a45]' : ''
                              }`}
                            />
                          </div>
                        </button>

                        {/* Expanded Club Squad Points Table */}
                        {isOpen && (
                          <div className="border-t border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-slate-950/45">
                            {club.unifiedPlayers.length === 0 ? (
                              <div className="text-xs text-slate-500 dark:text-slate-400 px-5 py-6 text-center">
                                No squad players registered in this club yet.
                              </div>
                            ) : (
                              <>
                                {/* Crisp Tabular Column Header */}
                                <div className="grid grid-cols-[18px_minmax(0,1fr)_22px_20px_20px_20px_26px_30px] gap-x-1 sm:grid-cols-[22px_minmax(0,1fr)_26px_24px_24px_24px_30px_34px] sm:gap-x-1.5 items-center px-3 sm:px-4 py-2 text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-200/75 dark:border-white/[0.08] bg-slate-100/70 dark:bg-white/[0.025]">
                                  <span>#</span>
                                  <span>Player</span>
                                  <span className="text-center" title="Played">
                                    P
                                  </span>
                                  <span className="text-center" title="Won">
                                    W
                                  </span>
                                  <span className="text-center" title="Drawn">
                                    D
                                  </span>
                                  <span className="text-center" title="Lost">
                                    L
                                  </span>
                                  <span className="text-center" title="Goals">
                                    G
                                  </span>
                                  <span
                                    className="text-right text-slate-700 dark:text-slate-200"
                                    title="Points"
                                  >
                                    PTS
                                  </span>
                                </div>

                                {/* Unified Clean Rows with Hairline Dividers */}
                                <div className="divide-y divide-slate-200/65 dark:divide-white/[0.06] tabular-nums">
                                  {club.unifiedPlayers.map((p, pIdx) => {
                                    const isTopPlayer = pIdx === 0 && p.points > 0;
                                    return (
                                      <div
                                        key={p.id}
                                        className={`grid grid-cols-[18px_minmax(0,1fr)_22px_20px_20px_20px_26px_30px] gap-x-1 sm:grid-cols-[22px_minmax(0,1fr)_26px_24px_24px_24px_30px_34px] sm:gap-x-1.5 items-center px-3 sm:px-4 py-2.5 text-xs transition-colors ${
                                          isTopPlayer
                                            ? 'bg-amber-50/60 dark:bg-amber-500/[0.06]'
                                            : 'hover:bg-white/80 dark:hover:bg-white/[0.03]'
                                        }`}
                                      >
                                        <span
                                          className={`font-mono text-[10.5px] font-black ${
                                            isTopPlayer
                                              ? 'text-amber-600 dark:text-amber-400'
                                              : 'text-slate-400 dark:text-slate-500'
                                          }`}
                                        >
                                          {pIdx + 1}
                                        </span>

                                        <div className="min-w-0 flex items-center gap-2">
                                          <PlayerTableAvatar
                                            name={p.name}
                                            photoUrl={playerPhotoLookup(p.id, p.name)}
                                            accentColor={preset.accentColor}
                                            rank={isTopPlayer ? 1 : undefined}
                                          />
                                          <div className="min-w-0">
                                            <div className="text-[11.5px] sm:text-xs font-bold text-slate-900 dark:text-white truncate leading-tight">
                                              {p.name}
                                            </div>
                                            {p.ovr !== null && (
                                              <div className="text-[9.5px] font-mono text-slate-400 dark:text-slate-500 leading-tight mt-0.5">
                                                OVR {p.ovr}
                                              </div>
                                            )}
                                          </div>
                                        </div>

                                        <span className="text-center font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                                          {p.played}
                                        </span>
                                        <span className="text-center font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                          {p.won}
                                        </span>
                                        <span className="text-center font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                          {p.drawn}
                                        </span>
                                        <span className="text-center font-mono text-[11px] font-bold text-rose-500 dark:text-rose-400">
                                          {p.lost}
                                        </span>
                                        <span className="text-center font-mono text-[11px] font-bold text-slate-800 dark:text-slate-100">
                                          {p.gf}
                                        </span>
                                        <span className="text-right font-mono text-[13px] font-black text-indigo-600 dark:text-[#ff7a45]">
                                          {p.points}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>

                                {/* Squad Totals Summary Footer */}
                                <div className="grid grid-cols-[18px_minmax(0,1fr)_22px_20px_20px_20px_26px_30px] gap-x-1 sm:grid-cols-[22px_minmax(0,1fr)_26px_24px_24px_24px_30px_34px] sm:gap-x-1.5 items-center px-3 sm:px-4 py-2 text-[10.5px] font-mono font-black tabular-nums border-t border-slate-200/80 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.03] text-slate-600 dark:text-slate-300">
                                  <span />
                                  <span className="font-sans text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                    Squad Total
                                  </span>
                                  <span className="text-center">{clubTotals.played}</span>
                                  <span className="text-center text-emerald-600 dark:text-emerald-400">
                                    {clubTotals.won}
                                  </span>
                                  <span className="text-center">{clubTotals.drawn}</span>
                                  <span className="text-center text-rose-500 dark:text-rose-400">
                                    {clubTotals.lost}
                                  </span>
                                  <span className="text-center text-slate-900 dark:text-white">
                                    {clubTotals.gf}
                                  </span>
                                  <span className="text-right text-indigo-600 dark:text-[#ff7a45]">
                                    {clubTotals.points}
                                  </span>
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : (
              /* Individual Player Points Leaderboard */
              <div className="nm-flat rounded-[26px] overflow-hidden">
                {playerStandings.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    Individual player points will appear here once 2-leg matches are played.
                  </div>
                ) : (
                  <div className="px-2.5 sm:px-4 pt-3 pb-3.5 space-y-1.5">
                    {/* Column Header Row — Fits 100% on Mobile without Horizontal Scroll */}
                    <div className="grid grid-cols-[20px_minmax(0,1fr)_20px_20px_20px_20px_26px_28px] gap-x-1 sm:grid-cols-[26px_minmax(0,1fr)_30px_30px_30px_30px_36px_38px] sm:gap-x-1.5 md:grid-cols-[32px_minmax(0,1.25fr)_minmax(0,0.95fr)_34px_34px_34px_34px_40px_44px] md:gap-x-2 items-center px-2 sm:px-3 py-1.5 text-[9.5px] sm:text-[10.5px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 border-b border-slate-200/80 dark:border-white/10">
                      <span>#</span>
                      <span>Player</span>
                      <span className="hidden md:block">Club</span>
                      <span className="text-center" title="Matches Played">
                        P
                      </span>
                      <span className="text-center" title="Matches Won">
                        W
                      </span>
                      <span className="text-center" title="Matches Drawn">
                        D
                      </span>
                      <span className="text-center" title="Matches Lost">
                        L
                      </span>
                      <span className="text-center" title="Total Goals Scored (no deductions)">
                        G
                      </span>
                      <span className="text-right text-slate-700 dark:text-slate-200" title="Points Earned">
                        PTS
                      </span>
                    </div>

                    {/* Player Rows */}
                    <div className="divide-y divide-slate-200/60 dark:divide-white/[0.06] tabular-nums">
                      {playerStandings.map((ps, idx) => {
                        const clubPreset = getClubPreset(ps.clubId);
                        const avatarUrl = playerPhotoLookup(ps.playerId, ps.playerName);
                        return (
                          <div
                            key={ps.playerId}
                            className="grid grid-cols-[20px_minmax(0,1fr)_20px_20px_20px_20px_26px_28px] gap-x-1 sm:grid-cols-[26px_minmax(0,1fr)_30px_30px_30px_30px_36px_38px] sm:gap-x-1.5 md:grid-cols-[32px_minmax(0,1.25fr)_minmax(0,0.95fr)_34px_34px_34px_34px_40px_44px] md:gap-x-2 items-center px-2 sm:px-3 py-2 sm:py-2.5 hover:bg-slate-200/40 dark:hover:bg-white/[0.03] transition-colors rounded-xl"
                          >
                            <span
                              className={`font-mono text-[10.5px] sm:text-xs font-black ${
                                idx === 0
                                  ? 'text-amber-600 dark:text-amber-300'
                                  : idx < 3
                                  ? 'text-indigo-600 dark:text-[#ff7a45]'
                                  : 'text-slate-400 dark:text-slate-500'
                              }`}
                            >
                              {String(idx + 1).padStart(2, '0')}
                            </span>

                            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                              <PlayerTableAvatar
                                name={ps.playerName}
                                photoUrl={avatarUrl}
                                accentColor={clubPreset.accentColor}
                                rank={idx + 1}
                              />
                              <div className="min-w-0">
                                <div className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white truncate leading-tight">
                                  {ps.playerName}
                                </div>
                                <div className="md:hidden text-[9.5px] font-medium text-slate-500 dark:text-slate-400 truncate leading-tight mt-0.5">
                                  {ps.clubName}
                                </div>
                              </div>
                            </div>

                            <div className="hidden md:flex items-center gap-2 min-w-0">
                              <ClubCrest
                                clubId={ps.clubId}
                                shortCode={clubPreset.shortCode}
                                accentColor={clubPreset.accentColor}
                                size="sm"
                                className="!w-5 !h-5 !p-0.5 !rounded-md"
                              />
                              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                                {ps.clubName}
                              </span>
                            </div>

                            <span className="text-center font-mono text-[10.5px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {ps.played}
                            </span>
                            <span className="text-center font-mono text-[10.5px] sm:text-xs font-bold text-emerald-600 dark:text-emerald-400">
                              {ps.won}
                            </span>
                            <span className="text-center font-mono text-[10.5px] sm:text-xs text-slate-500 dark:text-slate-400">
                              {ps.drawn}
                            </span>
                            <span className="text-center font-mono text-[10.5px] sm:text-xs font-bold text-rose-600 dark:text-rose-400">
                              {ps.lost}
                            </span>
                            <span className="text-center font-mono text-[10.5px] sm:text-xs font-bold text-slate-800 dark:text-slate-100">
                              {ps.gf}
                            </span>
                            <span className="text-right font-mono text-xs sm:text-sm font-black text-indigo-600 dark:text-[#ff7a45]">
                              {ps.points}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Table Scoring Legend */}
                    <div className="pt-2 px-2 flex flex-wrap items-center justify-between gap-2 text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 border-t border-slate-200/70 dark:border-white/10">
                      <span>P: Played · W: Won · D: Drawn · L: Lost · G: Total Goals (No Minus)</span>
                      <span className="font-mono">Win: 3 pts · Draw: 1 pt · Loss: 0 pts</span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 4: RULES (Numbered Official Rules + Admin Editor)          */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'rules' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div>
                <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  Official Tournament Rules
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Club-vs-Club {teamSize}v{teamSize} ·{' '}
                  {legsPerPairing === 2 ? '2 Legs (Home & Away)' : '1 Leg'} ({matchesPerTie}{' '}
                  matches per tie)
                </p>
              </div>
              {isHost && !editingRules && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setDraftRules([...tournamentRules]);
                    setEditingRules(true);
                  }}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Rules
                </Button>
              )}
            </div>

            {editingRules ? (
              <div className="nm-flat rounded-[26px] p-5 space-y-3.5">
                {draftRules.map((rule, idx) => (
                  <div key={idx} className="flex items-start gap-2.5">
                    <span className="mt-2.5 text-xs font-mono font-black text-indigo-600 dark:text-[#ff7a45] w-6">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <textarea
                      rows={2}
                      maxLength={240}
                      value={rule}
                      onChange={(e) => {
                        const next = [...draftRules];
                        next[idx] = e.target.value;
                        setDraftRules(next);
                      }}
                      className="flex-1 p-3 rounded-xl nm-input text-xs resize-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDraftRules((prev) => prev.filter((_, i) => i !== idx))}
                      className="mt-2 p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                      aria-label="Remove rule"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <Button
                    size="xs"
                    variant="secondary"
                    disabled={draftRules.length >= 20}
                    onClick={() => setDraftRules((prev) => [...prev, ''])}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Rule
                  </Button>
                  <div className="flex items-center gap-2">
                    <Button size="xs" variant="outline" onClick={() => setEditingRules(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="xs"
                      variant="primary"
                      disabled={savingMeta}
                      onClick={handleSaveRules}
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Rules
                    </Button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {tournamentRules.map((rule, idx) => (
                  <div
                    key={idx}
                    className="nm-flat rounded-[22px] p-4 sm:p-5 flex items-start gap-4"
                  >
                    <span className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-[#ff7a45] text-white font-mono text-xs font-black flex items-center justify-center shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-200 leading-relaxed pt-1.5">
                      {rule}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 5: SUPPORT (Official Contact Channels + Admin Editor)      */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'support' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 px-1">
              <div>
                <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                  Tournament Support & Channels
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Official organizer links for fixture coordination and dispute desk
                </p>
              </div>
              {isHost && !editingSupport && (
                <Button size="sm" variant="secondary" onClick={() => setEditingSupport(true)}>
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Links
                </Button>
              )}
            </div>

            {editingSupport ? (
              <div className="nm-flat rounded-[26px] p-5 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="url"
                    value={draftSupport.messengerLink}
                    onChange={(e) =>
                      setDraftSupport({ ...draftSupport, messengerLink: e.target.value })
                    }
                    placeholder="Facebook / Messenger Group URL"
                    className="h-11 px-3.5 rounded-xl nm-input text-xs"
                  />
                  <input
                    type="url"
                    value={draftSupport.whatsappLink}
                    onChange={(e) =>
                      setDraftSupport({ ...draftSupport, whatsappLink: e.target.value })
                    }
                    placeholder="WhatsApp Group URL or Number"
                    className="h-11 px-3.5 rounded-xl nm-input text-xs"
                  />
                  <input
                    type="url"
                    value={draftSupport.discordLink}
                    onChange={(e) =>
                      setDraftSupport({ ...draftSupport, discordLink: e.target.value })
                    }
                    placeholder="Discord Server URL"
                    className="h-11 px-3.5 rounded-xl nm-input text-xs"
                  />
                  <input
                    type="url"
                    value={draftSupport.telegramLink}
                    onChange={(e) =>
                      setDraftSupport({ ...draftSupport, telegramLink: e.target.value })
                    }
                    placeholder="Telegram Channel URL"
                    className="h-11 px-3.5 rounded-xl nm-input text-xs"
                  />
                  <input
                    type="url"
                    value={draftSupport.otherSocialLink}
                    onChange={(e) =>
                      setDraftSupport({ ...draftSupport, otherSocialLink: e.target.value })
                    }
                    placeholder="Other Official Link"
                    className="h-11 px-3.5 rounded-xl nm-input text-xs sm:col-span-2"
                  />
                </div>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={draftSupport.supportNotice}
                  onChange={(e) =>
                    setDraftSupport({ ...draftSupport, supportNotice: e.target.value })
                  }
                  placeholder="Organizer support notice..."
                  className="w-full p-3.5 rounded-xl nm-input text-xs resize-none"
                />
                <div className="flex justify-end gap-2">
                  <Button size="xs" variant="outline" onClick={() => setEditingSupport(false)}>
                    Cancel
                  </Button>
                  <Button
                    size="xs"
                    variant="primary"
                    disabled={savingMeta}
                    onClick={handleSaveSupport}
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Support Info
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {selectedTournament.supportNotice && (
                  <div className="nm-flat rounded-[22px] p-5 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {selectedTournament.supportNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {[
                    {
                      label: 'Facebook / Messenger Group',
                      href: selectedTournament.messengerLink,
                      tone: 'from-blue-600 to-sky-500',
                    },
                    {
                      label: 'WhatsApp Community',
                      href: formatWhatsAppHref(selectedTournament.whatsappLink),
                      tone: 'from-emerald-600 to-teal-500',
                    },
                    {
                      label: 'Discord Arena Server',
                      href: selectedTournament.discordLink,
                      tone: 'from-indigo-600 to-violet-600',
                    },
                    {
                      label: 'Telegram Updates',
                      href: selectedTournament.telegramLink,
                      tone: 'from-sky-500 to-cyan-500',
                    },
                    {
                      label: 'Official Portal Link',
                      href: selectedTournament.otherSocialLink,
                      tone: 'from-amber-500 to-orange-500',
                    },
                  ]
                    .filter((item) => Boolean(item.href))
                    .map((item) => (
                      <a
                        key={item.label}
                        href={item.href!}
                        target="_blank"
                        rel="noreferrer"
                        className={`rounded-2xl p-5 bg-gradient-to-r ${item.tone} text-white flex items-center justify-between gap-3 shadow-md hover:opacity-95 transition-opacity`}
                      >
                        <div>
                          <div className="text-[11px] font-semibold opacity-90">
                            Official Channel
                          </div>
                          <div className="text-sm font-black tracking-tight mt-0.5">
                            {item.label}
                          </div>
                        </div>
                        <ExternalLink className="w-5 h-5 shrink-0" />
                      </a>
                    ))}
                </div>

                {!selectedTournament.messengerLink &&
                  !selectedTournament.whatsappLink &&
                  !selectedTournament.discordLink &&
                  !selectedTournament.telegramLink &&
                  !selectedTournament.otherSocialLink && (
                    <div className="nm-flat rounded-[24px] p-10 text-center space-y-1.5">
                      <HelpCircle className="w-7 h-7 text-slate-400 mx-auto" />
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                        No external support channels linked yet
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Reach out to organizer{' '}
                        <strong className="text-slate-800 dark:text-white">
                          {selectedTournament.organizerName}
                        </strong>{' '}
                        for match scheduling and assistance.
                      </p>
                    </div>
                  )}
              </div>
            )}
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB: AWARDS & BROADCAST STUDIO                                 */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'awards' && (
          <div className="space-y-6">
            {/* Broadcast Studio Action Strip */}
            <div className="nm-flat rounded-[26px] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-600 dark:text-amber-300">
                  Broadcast Studio &amp; Tournament Honors
                </span>
                <h2 className="text-xl font-black uppercase italic text-slate-900 dark:text-white mt-0.5">
                  Golden Boot, MVP &amp; Team of the Tournament
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Auto-computed from all confirmed player legs. Export HD social posters or sync stats straight to player cards.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="premium"
                  onClick={() => {
                    const champClub = selectedTournament.championUid
                      ? leagueState.clubs.find((c) => c.id === selectedTournament.championUid)
                      : null;
                    downloadChampionAwardsPosterPng({
                      tournamentTitle: selectedTournament.title,
                      seasonLabel: selectedTournament.seasonLabel || 'Season 01',
                      championName: selectedTournament.championName || 'TBD CHAMPION',
                      championShort:
                        champClub?.shortCode ||
                        (selectedTournament.championName || 'TBD').slice(0, 3).toUpperCase(),
                      championColor: champClub?.accentColor || '#f59e0b',
                      prizePool: selectedTournament.prizePool,
                      awards: tournamentAwards,
                    });
                    pushToast('success', 'HD Champion & Awards Broadcast Poster PNG downloaded.');
                  }}
                >
                  <Download className="w-3.5 h-3.5" />
                  Awards Poster PNG
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => syncSelectedTournamentStats()}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync Card Stats
                </Button>
                {isHost &&
                  (selectedTournament.prizesDistributed ? (
                    <StatusBadge tone="emerald">
                      <Trophy className="w-3 h-3" />
                      Prizes &amp; Trophies Awarded
                    </StatusBadge>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!selectedTournament.championName}
                      onClick={() => distributeTournamentPrizes(selectedTournament)}
                    >
                      <Trophy className="w-3.5 h-3.5" />
                      Award Prizes &amp; Trophies
                    </Button>
                  ))}
              </div>
            </div>

            {/* 4 Individual Awards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  label: 'Golden Boot',
                  tone: 'text-amber-500',
                  winner: tournamentAwards.goldenBoot,
                  metric: tournamentAwards.goldenBoot
                    ? `${tournamentAwards.goldenBoot.gf} Goals (${tournamentAwards.goldenBoot.played}P)`
                    : '',
                },
                {
                  label: 'Tournament MVP',
                  tone: 'text-indigo-500 dark:text-[#ff7a45]',
                  winner: tournamentAwards.mvp,
                  metric: tournamentAwards.mvp
                    ? `${tournamentAwards.mvp.points} PTS · ${tournamentAwards.mvp.gf}G · GD ${tournamentAwards.mvp.gd >= 0 ? `+${tournamentAwards.mvp.gd}` : tournamentAwards.mvp.gd}`
                    : '',
                },
                {
                  label: 'Best Win Rate',
                  tone: 'text-emerald-500',
                  winner: tournamentAwards.bestWinRate,
                  metric: tournamentAwards.bestWinRate
                    ? `${tournamentAwards.bestWinRate.winRate}% WR (${tournamentAwards.bestWinRate.won}W/${tournamentAwards.bestWinRate.played}P)`
                    : '',
                },
                {
                  label: 'Best Captain [C]',
                  tone: 'text-violet-500',
                  winner: tournamentAwards.bestCaptain,
                  metric: tournamentAwards.bestCaptain
                    ? `${tournamentAwards.bestCaptain.points} PTS · ${tournamentAwards.bestCaptain.gf}G`
                    : '',
                },
              ].map((card) => (
                <div key={card.label} className="nm-flat rounded-[22px] p-5 space-y-2">
                  <div className={`text-[10px] font-black uppercase tracking-widest ${card.tone}`}>
                    {card.label}
                  </div>
                  {card.winner ? (
                    <>
                      <div className="text-base font-black uppercase italic text-slate-900 dark:text-white truncate">
                        {card.winner.playerName}
                      </div>
                      <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
                        {card.winner.clubName} ({getClubPreset(card.winner.clubId).shortCode})
                      </div>
                      <div className="pt-1 font-mono text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {card.metric}
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-400 pt-2">
                      Awaiting completed player legs
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Team of the Tournament (Best 6) */}
            <div className="nm-flat rounded-[26px] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                    All-Star Selection
                  </span>
                  <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
                    Team of the Tournament (Best 6)
                  </h3>
                </div>
                <StatusBadge tone="amber">{tournamentAwards.teamOfTournament.length} Stars</StatusBadge>
              </div>

              {tournamentAwards.teamOfTournament.length === 0 ? (
                <div className="nm-inset rounded-2xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Complete group or knockout player legs to populate the Team of the Tournament leaderboard.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {tournamentAwards.teamOfTournament.map((star, idx) => {
                    const wr = star.played > 0 ? Math.round((star.won / star.played) * 100) : 0;
                    const shortCode = getClubPreset(star.clubId).shortCode;
                    return (
                      <div
                        key={star.playerId}
                        className="nm-inset rounded-2xl p-4 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 font-mono text-sm font-black flex items-center justify-center shrink-0">
                            #{idx + 1}
                          </span>
                          <div className="min-w-0">
                            <div className="text-sm font-black text-slate-900 dark:text-white truncate flex items-center gap-1">
                              {idx === 0 && <Crown className="w-3.5 h-3.5 text-amber-500 shrink-0" />}
                              <span className="truncate">{star.playerName}</span>
                            </div>
                            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                              {shortCode} · {star.won}W-{star.drawn}D-{star.lost}L · {wr}% WR
                            </div>
                          </div>
                        </div>
                        <div className="text-right font-mono shrink-0 tabular-nums">
                          <div className="text-sm font-black text-indigo-600 dark:text-[#ff7a45]">
                            {star.points} PTS
                          </div>
                          <div className="text-[10px] font-bold text-slate-400">
                            {star.gf}G · {star.played}P
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* TAB 6: MANAGE (Dual-Theme Tournament Command - Admin Only)     */}
        {/* ============================================================== */}
        {!detailLoading && tab === 'manage' && isHost && (
          <TournamentCommandPanel
            tournament={selectedTournament}
            registrations={selectedRegistrations}
            matches={selectedMatches}
            availableClubs={leagueState.clubs}
            onAutoProgress={() => autoProgressStage(selectedTournament)}
            onAutoGroupSetup={() => autoSetupGroups(selectedTournament)}
            onAutoMatchDeploy={() => deployGroupMatches(selectedTournament)}
            onManualGroupAssign={(regId, grp) =>
              assignClubGroupManual(selectedTournament, regId, grp)
            }
            onManualMatchDeploy={(input) => deployManualClubMatch(selectedTournament, input)}
            onUpdateUploadAuthority={async (authority) => {
              await updateTournamentConfig(selectedTournament, {
                resultUploadAuthority: authority,
              });
            }}
            onUpdateSettings={(patch) => updateTournamentConfig(selectedTournament, patch)}
            onAdminEnrollClubs={(clubIds) => adminEnrollClubs(selectedTournament, clubIds)}
            onAdminApproveAllPending={() => adminApproveAllPending(selectedTournament)}
            onAdminRemoveClub={(regId) => adminRemoveClub(selectedTournament, regId)}
            onDeleteMatch={(matchId) => deleteMatchFromTournament(selectedTournament, matchId)}
            onJumpToMatch={handleJumpToMatch}
            onSimulateDemoStage={
              selectedTournament.isSandbox
                ? () => simulateDemoStage(selectedTournament)
                : undefined
            }
            onRestoreDemoSeed={
              selectedTournament.isSandbox
                ? () => restoreDemoTournament(selectedTournament)
                : undefined
            }
            onEmergencyReset={async () => {
              await resetTournamentEmergency(selectedTournament);
            }}
            onDeleteTournament={async () => {
              await removeTournament(selectedTournament);
              closeTournamentHub();
            }}
            onCopyInviteKey={(key) => handleCopy(key, 'Invite Key')}
          />
        )}
      </div>

      {/* Aggregate Admin Override / Legacy Score Modal */}
      {reportTarget && (
        <ScoreReportModal
          match={reportTarget.match}
          mode={reportTarget.mode === 'resolve' ? 'admin_resolve' : 'report'}
          onClose={() => setReportTarget(null)}
          onSubmit={async (hs, as, penUid, proof) => {
            if (reportTarget.mode === 'resolve') {
              await resolveDisputeAsHost(reportTarget.match, hs, as, penUid);
            } else {
              await submitMatchReport(reportTarget.match, hs, as, penUid, proof);
            }
            setReportTarget(null);
          }}
        />
      )}
    </section>
  );
}
