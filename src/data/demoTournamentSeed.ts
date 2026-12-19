import {
  CLUB_CREST_PRESETS,
  DEFAULT_TOURNAMENT_RULES,
  TeamFormatSize,
  TournamentMatchRecord,
  TournamentPlayerLeg,
  TournamentRecord,
  TournamentRegistrationRecord,
} from '../types/tournament';

export interface DemoClubPlayerProfile {
  id: string;
  name: string;
  ovr: number;
}

/**
 * 16 Official Clubs x 6 Competitive FC Mobile Players = 96 Named Demo Players.
 * Used to seed the interactive 16-Club 6v6 Demo Champions Cup and as named
 * sandbox fallbacks when testing club ties without full league rosters.
 */
export const DEMO_CLUB_ROSTERS: Record<string, DemoClubPlayerProfile[]> = {
  'manchester-united': [
    { id: 'demo-mun-1', name: 'BDFC_Raiyan', ovr: 112 },
    { id: 'demo-mun-2', name: 'RedDevil_Sakib', ovr: 110 },
    { id: 'demo-mun-3', name: 'Bruno_Tactix', ovr: 109 },
    { id: 'demo-mun-4', name: 'Rafi_OldTrafford', ovr: 108 },
    { id: 'demo-mun-5', name: 'Nabil_CR7', ovr: 107 },
    { id: 'demo-mun-6', name: 'Tamim_UTD', ovr: 106 },
  ],
  arsenal: [
    { id: 'demo-ars-1', name: 'Gunner_Shopon', ovr: 111 },
    { id: 'demo-ars-2', name: 'Saka_Dhaka', ovr: 109 },
    { id: 'demo-ars-3', name: 'Odegaard_BD', ovr: 108 },
    { id: 'demo-ars-4', name: 'Farhan_AFC', ovr: 107 },
    { id: 'demo-ars-5', name: 'Zihad_Cannon', ovr: 106 },
    { id: 'demo-ars-6', name: 'Sajid_Emirates', ovr: 105 },
  ],
  liverpool: [
    { id: 'demo-liv-1', name: 'Anfield_XLR8', ovr: 112 },
    { id: 'demo-liv-2', name: 'Salah_KingBD', ovr: 110 },
    { id: 'demo-liv-3', name: 'KOP_Mahmud', ovr: 109 },
    { id: 'demo-liv-4', name: 'Rashed_LFC', ovr: 107 },
    { id: 'demo-liv-5', name: 'Arafat_YNWA', ovr: 106 },
    { id: 'demo-liv-6', name: 'Jubayer_Red', ovr: 105 },
  ],
  'manchester-city': [
    { id: 'demo-mci-1', name: 'Cityzen_Tanvir', ovr: 113 },
    { id: 'demo-mci-2', name: 'Haaland_99BD', ovr: 111 },
    { id: 'demo-mci-3', name: 'KDB_Maestro', ovr: 110 },
    { id: 'demo-mci-4', name: 'Sabbir_Blue', ovr: 108 },
    { id: 'demo-mci-5', name: 'Imran_Etihad', ovr: 107 },
    { id: 'demo-mci-6', name: 'Hasib_MCI', ovr: 106 },
  ],
  'real-madrid': [
    { id: 'demo-rma-1', name: 'Madridista_Ahmed', ovr: 114 },
    { id: 'demo-rma-2', name: 'Vini_7Pro', ovr: 112 },
    { id: 'demo-rma-3', name: 'Belli_BD10', ovr: 110 },
    { id: 'demo-rma-4', name: 'Hala_Siam', ovr: 109 },
    { id: 'demo-rma-5', name: 'Fahim_Bernabeu', ovr: 108 },
    { id: 'demo-rma-6', name: 'Shanto_RMA', ovr: 107 },
  ],
  'fc-barcelona': [
    { id: 'demo-fcb-1', name: 'Culer_MonjoyJr', ovr: 113 },
    { id: 'demo-fcb-2', name: 'Pedri_MagicBD', ovr: 111 },
    { id: 'demo-fcb-3', name: 'Lamine_Blaugrana', ovr: 110 },
    { id: 'demo-fcb-4', name: 'Ashik_CampNou', ovr: 108 },
    { id: 'demo-fcb-5', name: 'Riyad_FCB', ovr: 107 },
    { id: 'demo-fcb-6', name: 'Emon_TikiTaka', ovr: 106 },
  ],
  'atletico-madrid': [
    { id: 'demo-atm-1', name: 'Atleti_Mehedi', ovr: 109 },
    { id: 'demo-atm-2', name: 'Grizi_7BD', ovr: 108 },
    { id: 'demo-atm-3', name: 'Cholo_Tactics', ovr: 107 },
    { id: 'demo-atm-4', name: 'Nayeem_ATM', ovr: 106 },
    { id: 'demo-atm-5', name: 'Tariq_Metrop', ovr: 105 },
    { id: 'demo-atm-6', name: 'Kamrul_Rojo', ovr: 104 },
  ],
  'sevilla-fc': [
    { id: 'demo-sev-1', name: 'Sevilla_Noyon', ovr: 108 },
    { id: 'demo-sev-2', name: 'Navas_WingBD', ovr: 106 },
    { id: 'demo-sev-3', name: 'Ocampos_Pro', ovr: 106 },
    { id: 'demo-sev-4', name: 'Rony_Andalusia', ovr: 105 },
    { id: 'demo-sev-5', name: 'Sohel_SEV', ovr: 104 },
    { id: 'demo-sev-6', name: 'Bappy_Nervion', ovr: 103 },
  ],
  juventus: [
    { id: 'demo-juv-1', name: 'Juve_AsifPro', ovr: 110 },
    { id: 'demo-juv-2', name: 'Vlaho_Turin', ovr: 108 },
    { id: 'demo-juv-3', name: 'Yildiz_10BD', ovr: 107 },
    { id: 'demo-juv-4', name: 'Mizan_Bianconeri', ovr: 106 },
    { id: 'demo-juv-5', name: 'Shuvo_JUV', ovr: 105 },
    { id: 'demo-juv-6', name: 'Arman_Zebra', ovr: 104 },
  ],
  'ac-milan': [
    { id: 'demo-acm-1', name: 'Rossoneri_Tarek', ovr: 110 },
    { id: 'demo-acm-2', name: 'Leao_SurfBD', ovr: 109 },
    { id: 'demo-acm-3', name: 'Theo_Turbo', ovr: 108 },
    { id: 'demo-acm-4', name: 'Pulisic_ACM', ovr: 107 },
    { id: 'demo-acm-5', name: 'Sohan_SanSiro', ovr: 106 },
    { id: 'demo-acm-6', name: 'Reza_Milan7', ovr: 105 },
  ],
  'inter-milan': [
    { id: 'demo-int-1', name: 'Nerazzurri_Habib', ovr: 111 },
    { id: 'demo-int-2', name: 'Lautaro_ToroBD', ovr: 110 },
    { id: 'demo-int-3', name: 'Barella_Engine', ovr: 109 },
    { id: 'demo-int-4', name: 'Dimarco_Left', ovr: 107 },
    { id: 'demo-int-5', name: 'Sumon_INT', ovr: 106 },
    { id: 'demo-int-6', name: 'Kawsar_Inter', ovr: 105 },
  ],
  'ssc-napoli': [
    { id: 'demo-nap-1', name: 'Napoli_Alamin', ovr: 109 },
    { id: 'demo-nap-2', name: 'Kvara_77BD', ovr: 108 },
    { id: 'demo-nap-3', name: 'Lukaku_Power', ovr: 107 },
    { id: 'demo-nap-4', name: 'Milon_Azzurri', ovr: 106 },
    { id: 'demo-nap-5', name: 'Rakib_NAP', ovr: 105 },
    { id: 'demo-nap-6', name: 'Parvez_Maradona', ovr: 104 },
  ],
  'bayern-munich': [
    { id: 'demo-bay-1', name: 'Bavaria_Nafis', ovr: 113 },
    { id: 'demo-bay-2', name: 'Kane_9Finish', ovr: 111 },
    { id: 'demo-bay-3', name: 'Musiala_Bambi', ovr: 110 },
    { id: 'demo-bay-4', name: 'Kimmich_CTRL', ovr: 109 },
    { id: 'demo-bay-5', name: 'Tushar_FCB', ovr: 108 },
    { id: 'demo-bay-6', name: 'Faisal_Allianz', ovr: 107 },
  ],
  'borussia-dortmund': [
    { id: 'demo-bvb-1', name: 'YellowWall_Rifat', ovr: 109 },
    { id: 'demo-bvb-2', name: 'Brandt_BVB10', ovr: 108 },
    { id: 'demo-bvb-3', name: 'Adeyemi_Speed', ovr: 107 },
    { id: 'demo-bvb-4', name: 'Saiful_Dortmund', ovr: 106 },
    { id: 'demo-bvb-5', name: 'Hridoy_BVB', ovr: 105 },
    { id: 'demo-bvb-6', name: 'Limon_Signal', ovr: 104 },
  ],
  'bayer-leverkusen': [
    { id: 'demo-lev-1', name: 'Werkself_Sajib', ovr: 110 },
    { id: 'demo-lev-2', name: 'Wirtz_10Pro', ovr: 109 },
    { id: 'demo-lev-3', name: 'Frimpong_Jet', ovr: 108 },
    { id: 'demo-lev-4', name: 'Grimaldo_FK', ovr: 107 },
    { id: 'demo-lev-5', name: 'Morshed_LEV', ovr: 106 },
    { id: 'demo-lev-6', name: 'Zahid_BayArena', ovr: 105 },
  ],
  psg: [
    { id: 'demo-psg-1', name: 'Paris_Mahin', ovr: 112 },
    { id: 'demo-psg-2', name: 'Dembele_Skillz', ovr: 110 },
    { id: 'demo-psg-3', name: 'Vitinha_PSG', ovr: 109 },
    { id: 'demo-psg-4', name: 'Hakimi_Flash', ovr: 108 },
    { id: 'demo-psg-5', name: 'Shihab_Parc', ovr: 107 },
    { id: 'demo-psg-6', name: 'Maruf_Paris', ovr: 106 },
  ],
};

export const DEMO_TOURNAMENT_ID = 'demo-bdfc-champions-cup-16';

export function getDemoRosterForClub(
  clubId: string | null | undefined,
  clubName: string,
  teamSize: TeamFormatSize
): DemoClubPlayerProfile[] {
  const known = clubId ? DEMO_CLUB_ROSTERS[clubId] : undefined;
  const list: DemoClubPlayerProfile[] = [];
  for (let i = 0; i < teamSize; i += 1) {
    if (known && known[i]) {
      list.push(known[i]);
    } else {
      list.push({
        id: `${clubId || 'club'}-slot-${i + 1}`,
        name: `${clubName} P${i + 1}`,
        ovr: Math.max(98, 108 - i),
      });
    }
  }
  return list;
}

// Deterministic pseudo-random score generator for realistic FC Mobile H2H leg results (0-4 goals)
function deterministicScore(seed: number, strengthDelta: number): [number, number] {
  const s1 = Math.abs(Math.sin(seed * 12.9898 + 78.233) * 43758.5453);
  const s2 = Math.abs(Math.sin(seed * 93.9898 + 19.137) * 28461.9123);
  const r1 = s1 - Math.floor(s1);
  const r2 = s2 - Math.floor(s2);
  const bias = Math.max(-0.35, Math.min(0.35, strengthDelta * 0.05));
  const home = Math.max(0, Math.min(5, Math.floor((r1 + Math.max(0, bias)) * 3.6)));
  const away = Math.max(0, Math.min(5, Math.floor((r2 + Math.max(0, -bias)) * 3.5)));
  return [home, away];
}

export function buildDemo16ClubTournamentBundle(options?: {
  id?: string;
  shortCode?: string;
  title?: string;
  creatorUid?: string;
  organizerName?: string;
}): {
  tournament: TournamentRecord;
  registrations: TournamentRegistrationRecord[];
  matches: TournamentMatchRecord[];
} {
  const tournamentId = options?.id || DEMO_TOURNAMENT_ID;
  const shortCode = options?.shortCode || 'BDFP16';
  const title = options?.title || 'BD FC PRO 16-Club Champions Cup (Demo)';
  const creatorUid = options?.creatorUid || 'sandbox-host';
  const organizerName = options?.organizerName || 'BD FC Official Admin';
  const teamSize: TeamFormatSize = 6;
  const legsPerPairing: 1 | 2 = 2;

  // Build 16 approved club registrations with realistic squad avg OVR
  const baseRegs: TournamentRegistrationRecord[] = CLUB_CREST_PRESETS.map((preset) => {
    const roster = getDemoRosterForClub(preset.id, preset.name, teamSize);
    const avgOvr = Math.round(roster.reduce((sum, p) => sum + p.ovr, 0) / roster.length);
    return {
      id: preset.id,
      tournamentId,
      uid: `demo-mgr-${preset.id}`,
      inGameName: preset.name,
      inGameUID: preset.shortCode,
      ovr: avgOvr,
      clubId: preset.id,
      status: 'APPROVED',
      groupName: null,
      seedNumber: null,
      createdAtMs: Date.now() - 86400000,
    };
  });

  // Snake-seed 16 clubs into balanced Groups A, B, C, D (4 clubs each)
  const groupNames = ['A', 'B', 'C', 'D'];
  const sorted = [...baseRegs].sort((a, b) => b.ovr - a.ovr);
  const registrations: TournamentRegistrationRecord[] = sorted.map((r, idx) => {
    const pot = Math.floor(idx / 4);
    const posInPot = idx % 4;
    const groupIdx = pot % 2 === 0 ? posInPot : 3 - posInPot;
    return {
      ...r,
      groupName: groupNames[groupIdx],
      seedNumber: idx + 1,
    };
  });

  const matches: TournamentMatchRecord[] = [];
  let matchIndex = 0;

  groupNames.forEach((gName, gIdx) => {
    const members = registrations.filter((r) => r.groupName === gName);
    let tieCounter = 1;

    for (let i = 0; i < members.length; i += 1) {
      for (let j = i + 1; j < members.length; j += 1) {
        const home = members[i];
        const away = members[j];
        const homeRoster = getDemoRosterForClub(home.clubId, home.inGameName, teamSize);
        const awayRoster = getDemoRosterForClub(away.clubId, away.inGameName, teamSize);

        // Realistic progression states so user can test every workflow immediately:
        // - Group A: 4 completed, Tie #5 LIVE (10 completed, 1 reported, 1 disputed), Tie #6 scheduled
        // - Group B: 5 completed, Tie #6 LIVE (9 completed, 2 reported, 1 scheduled)
        // - Group C: 5 completed, Tie #6 scheduled
        // - Group D: All 6 completed (standings locked!)
        let tieMode: 'completed' | 'live_dispute' | 'live_verify' | 'scheduled' = 'completed';
        if (gName === 'A' && tieCounter === 5) tieMode = 'live_dispute';
        else if (gName === 'A' && tieCounter === 6) tieMode = 'scheduled';
        else if (gName === 'B' && tieCounter === 6) tieMode = 'live_verify';
        else if (gName === 'C' && tieCounter === 6) tieMode = 'scheduled';

        const playerLegs: TournamentPlayerLeg[] = [];
        let homeGoals = 0;
        let awayGoals = 0;
        let homeLegWins = 0;
        let awayLegWins = 0;
        let legOrdinal = 0;

        for (let pIdx = 0; pIdx < teamSize; pIdx += 1) {
          const hp = homeRoster[pIdx];
          const ap = awayRoster[pIdx];
          for (let legNum = 1; legNum <= legsPerPairing; legNum += 1) {
            legOrdinal += 1;
            const seed = (gIdx + 1) * 1000 + tieCounter * 100 + pIdx * 13 + legNum * 7;
            const delta = hp.ovr - ap.ovr + (legNum === 1 ? 0.5 : -0.5);
            const [hs, as] = deterministicScore(seed, delta);

            let status: TournamentPlayerLeg['status'] = 'scheduled';
            let legHomeScore: number | null = null;
            let legAwayScore: number | null = null;
            let reportedByUid: string | null = null;
            let disputedByUid: string | null = null;
            let disputeReason: string | null = null;
            let proofSummary: string | null = null;
            let winnerSide: 'home' | 'away' | 'draw' | null = null;

            if (tieMode === 'completed') {
              status = 'completed';
              legHomeScore = hs;
              legAwayScore = as;
              reportedByUid = home.uid;
              winnerSide = hs > as ? 'home' : as > hs ? 'away' : 'draw';
              homeGoals += hs;
              awayGoals += as;
              if (hs > as) homeLegWins += 1;
              else if (as > hs) awayLegWins += 1;
            } else if (tieMode === 'live_dispute') {
              if (legOrdinal <= 10) {
                status = 'completed';
                legHomeScore = hs;
                legAwayScore = as;
                reportedByUid = home.uid;
                winnerSide = hs > as ? 'home' : as > hs ? 'away' : 'draw';
                homeGoals += hs;
                awayGoals += as;
                if (hs > as) homeLegWins += 1;
                else if (as > hs) awayLegWins += 1;
              } else if (legOrdinal === 11) {
                status = 'reported';
                legHomeScore = 2;
                legAwayScore = 1;
                reportedByUid = home.uid;
                proofSummary = 'FT screenshot shared in club chat (2-1)';
                winnerSide = 'home';
              } else {
                status = 'disputed';
                legHomeScore = 3;
                legAwayScore = 1;
                reportedByUid = home.uid;
                disputedByUid = away.uid;
                disputeReason = 'Opponent claims match ended 2-2 after lag reconnect.';
                proofSummary = 'Awaiting Referee review';
                winnerSide = 'home';
              }
            } else if (tieMode === 'live_verify') {
              if (legOrdinal <= 9) {
                status = 'completed';
                legHomeScore = hs;
                legAwayScore = as;
                reportedByUid = home.uid;
                winnerSide = hs > as ? 'home' : as > hs ? 'away' : 'draw';
                homeGoals += hs;
                awayGoals += as;
                if (hs > as) homeLegWins += 1;
                else if (as > hs) awayLegWins += 1;
              } else if (legOrdinal <= 11) {
                status = 'reported';
                legHomeScore = hs;
                legAwayScore = as;
                reportedByUid = away.uid;
                proofSummary = 'Submitted via H2H match room';
                winnerSide = hs > as ? 'home' : as > hs ? 'away' : 'draw';
              }
            }

            playerLegs.push({
              id: `p${pIdx + 1}-l${legNum}`,
              pairNumber: pIdx + 1,
              legNumber: legNum as 1 | 2,
              homePlayerId: hp.id,
              homePlayerName: hp.name,
              homePlayerUid: home.uid,
              awayPlayerId: ap.id,
              awayPlayerName: ap.name,
              awayPlayerUid: away.uid,
              homeScore: legHomeScore,
              awayScore: legAwayScore,
              status,
              reportedByUid,
              disputedByUid,
              disputeReason,
              proofSummary,
              winnerSide,
            });
          }
        }

        const matchStatus: TournamentMatchRecord['status'] =
          tieMode === 'completed'
            ? 'completed'
            : tieMode === 'live_dispute'
            ? 'disputed'
            : tieMode === 'live_verify'
            ? 'reported'
            : 'scheduled';

        const hasCompletedAny = tieMode !== 'scheduled';
        const winnerUid =
          matchStatus === 'completed'
            ? homeGoals > awayGoals
              ? home.clubId
              : awayGoals > homeGoals
              ? away.clubId
              : null
            : null;

        matches.push({
          id: `${tournamentId}-gm-${gName.toLowerCase()}-${tieCounter}`,
          matchCode: `G${gName}-T${String(tieCounter).padStart(2, '0')}`,
          tournamentId,
          tournamentTitle: title,
          stage: 'GROUP',
          groupName: gName,
          roundOrder: 1,
          matchIndex,
          teamSize,
          legsPerPairing,
          homeUid: home.uid,
          awayUid: away.uid,
          homeName: home.inGameName,
          awayName: away.inGameName,
          homeClubId: home.clubId,
          awayClubId: away.clubId,
          homeOvr: home.ovr,
          awayOvr: away.ovr,
          homeScore: hasCompletedAny ? homeGoals : null,
          awayScore: hasCompletedAny ? awayGoals : null,
          homeLegWins,
          awayLegWins,
          playerLegs,
          participantUids: [home.uid, away.uid],
          winnerUid,
          status: matchStatus,
          disputeReason:
            matchStatus === 'disputed'
              ? 'Leg 2 of Pair #6 flagged for Referee / Admin review.'
              : null,
          scheduledAt: `Group ${gName} · Tie #${tieCounter} (6v6 · 12 Legs)`,
          isSandbox: true,
        });

        matchIndex += 1;
        tieCounter += 1;
      }
    }
  });

  const tournament: TournamentRecord = {
    id: tournamentId,
    shortCode,
    title,
    seasonLabel: 'Season 28 · Demo',
    description:
      'Interactive 16-club 6v6 sandbox tournament with 96 named players across Groups A–D (12 Home & Away matches per club tie). Test scoring, disputes, standings, and knockout progression freely.',
    organizerName,
    creatorUid,
    format: 'group_knockout',
    competitionType: 'UCL',
    teamSize,
    legsPerPairing,
    maxSlots: 16,
    entryType: 'public',
    inviteKey: null,
    prizePool: '5,000 BDT',
    rewardSplit: 'top_3',
    status: 'ACTIVE',
    resultUploadAuthority: 'PLAYER',
    rules: [...DEFAULT_TOURNAMENT_RULES],
    messengerLink: null,
    whatsappLink: null,
    discordLink: null,
    telegramLink: null,
    otherSocialLink: null,
    supportNotice:
      'This is an interactive 16-club demo cup. Open the Manage tab to simulate remaining legs, resolve disputes, edit tournament settings, and test full Quarter-Final → Semi-Final → Final → Champion progression.',
    registeredCount: registrations.length,
    groupsInitialized: true,
    knockoutInitialized: false,
    championUid: null,
    championName: null,
    isSandbox: true,
    createdAtMs: Date.now(),
  };

  return { tournament, registrations, matches };
}
