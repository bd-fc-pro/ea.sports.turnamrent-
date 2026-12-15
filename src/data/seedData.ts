import { Club, LeagueState, Player } from '../types/league';

const OFFICIAL_16_CLUBS: Club[] = [
  // =========================================================================
  // ENGLAND (EPL): Manchester United, Arsenal, Liverpool, Manchester City
  // =========================================================================
  {
    id: 'manchester-united',
    name: 'Manchester United',
    shortCode: 'MUN',
    city: 'Manchester',
    managerName: 'Unassigned',
    accentColor: '#DA291C',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'arsenal',
    name: 'Arsenal',
    shortCode: 'ARS',
    city: 'London',
    managerName: 'Unassigned',
    accentColor: '#EF0107',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'liverpool',
    name: 'Liverpool',
    shortCode: 'LIV',
    city: 'Liverpool',
    managerName: 'Unassigned',
    accentColor: '#C8102E',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'manchester-city',
    name: 'Manchester City',
    shortCode: 'MCI',
    city: 'Manchester',
    managerName: 'Unassigned',
    accentColor: '#38BDF8',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },

  // =========================================================================
  // SPAIN (La Liga): Real Madrid, FC Barcelona, Atlético Madrid, Sevilla FC
  // =========================================================================
  {
    id: 'real-madrid',
    name: 'Real Madrid',
    shortCode: 'RMA',
    city: 'Madrid',
    managerName: 'Unassigned',
    accentColor: '#EAB308',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'fc-barcelona',
    name: 'FC Barcelona',
    shortCode: 'FCB',
    city: 'Barcelona',
    managerName: 'Unassigned',
    accentColor: '#2563EB',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'atletico-madrid',
    name: 'Atlético Madrid',
    shortCode: 'ATM',
    city: 'Madrid',
    managerName: 'Unassigned',
    accentColor: '#CB3524',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'sevilla-fc',
    name: 'Sevilla FC',
    shortCode: 'SEV',
    city: 'Seville',
    managerName: 'Unassigned',
    accentColor: '#D41B2C',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },

  // =========================================================================
  // ITALY (Serie A): Juventus, AC Milan, Inter Milan, SSC Napoli
  // =========================================================================
  {
    id: 'juventus',
    name: 'Juventus',
    shortCode: 'JUV',
    city: 'Turin',
    managerName: 'Unassigned',
    accentColor: '#0EA5E9',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'ac-milan',
    name: 'AC Milan',
    shortCode: 'ACM',
    city: 'Milan',
    managerName: 'Unassigned',
    accentColor: '#FB090B',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'inter-milan',
    name: 'Inter Milan',
    shortCode: 'INT',
    city: 'Milan',
    managerName: 'Unassigned',
    accentColor: '#1D4ED8',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'ssc-napoli',
    name: 'SSC Napoli',
    shortCode: 'NAP',
    city: 'Naples',
    managerName: 'Unassigned',
    accentColor: '#008CD2',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },

  // =========================================================================
  // GERMANY & FRANCE: Bayern Munich, Borussia Dortmund, Bayer Leverkusen, PSG
  // =========================================================================
  {
    id: 'bayern-munich',
    name: 'Bayern Munich',
    shortCode: 'BAY',
    city: 'Munich',
    managerName: 'Unassigned',
    accentColor: '#DC052D',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'borussia-dortmund',
    name: 'Borussia Dortmund',
    shortCode: 'BVB',
    city: 'Dortmund',
    managerName: 'Unassigned',
    accentColor: '#EAB308',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'bayer-leverkusen',
    name: 'Bayer Leverkusen',
    shortCode: 'B04',
    city: 'Leverkusen',
    managerName: 'Unassigned',
    accentColor: '#E32221',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
  {
    id: 'psg',
    name: 'PSG',
    shortCode: 'PSG',
    city: 'Paris',
    managerName: 'Unassigned',
    accentColor: '#4F46E5',
    budget: 5000,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    captainId: null,
    shardId: 'primary-core',
    databaseProjectId: 'bd-fc-pro-1',
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
    form: [],
  },
];

const DEMO_PLAYERS_TEMPLATE: Array<{ player: Player; preferredSlot: 'ACTIVE' | 'BENCH' | 'FREE'; isCaptain?: boolean }> = [
  // Manchester United (3 Active + 1 Bench, 3 open slots for signing/transfers)
  {
    player: {
      id: 'demo-bruno',
      name: 'Bruno Fernandes',
      shortName: 'Fernandes',
      ovr: 106,
      position: 'MID',
      nationality: 'POR',
      clubId: 'manchester-united',
      baseValue: 640,
      marketValue: 740,
      listedForSale: false,
      goals: 5,
      matchesPlayed: 7,
      tier: 'TOTY',
    },
    preferredSlot: 'ACTIVE',
    isCaptain: true,
  },
  {
    player: {
      id: 'demo-martinez',
      name: 'Lisandro Martinez',
      shortName: 'Martinez',
      ovr: 104,
      position: 'DEF',
      nationality: 'ARG',
      clubId: 'manchester-united',
      baseValue: 520,
      marketValue: 590,
      listedForSale: false,
      goals: 1,
      matchesPlayed: 7,
      tier: 'PRO',
    },
    preferredSlot: 'ACTIVE',
  },
  {
    player: {
      id: 'demo-mainoo',
      name: 'Kobbie Mainoo',
      shortName: 'Mainoo',
      ovr: 101,
      position: 'MID',
      nationality: 'ENG',
      clubId: 'manchester-united',
      baseValue: 410,
      marketValue: 470,
      listedForSale: false,
      goals: 2,
      matchesPlayed: 6,
      tier: 'PRO',
    },
    preferredSlot: 'ACTIVE',
  },
  {
    player: {
      id: 'demo-onana',
      name: 'Andre Onana',
      shortName: 'Onana',
      ovr: 102,
      position: 'GK',
      nationality: 'CMR',
      clubId: 'manchester-united',
      baseValue: 430,
      marketValue: 450,
      listedForSale: false,
      goals: 0,
      matchesPlayed: 7,
      tier: 'PRO',
    },
    preferredSlot: 'BENCH',
  },

  // Real Madrid (2 Active stars)
  {
    player: {
      id: 'demo-mbappe',
      name: 'Kylian Mbappe',
      shortName: 'Mbappe',
      ovr: 109,
      position: 'ATT',
      nationality: 'FRA',
      clubId: 'real-madrid',
      baseValue: 780,
      marketValue: 920,
      listedForSale: false,
      goals: 6,
      matchesPlayed: 8,
      tier: 'ICON',
    },
    preferredSlot: 'ACTIVE',
    isCaptain: true,
  },
  {
    player: {
      id: 'demo-bellingham',
      name: 'Jude Bellingham',
      shortName: 'Bellingham',
      ovr: 107,
      position: 'MID',
      nationality: 'ENG',
      clubId: 'real-madrid',
      baseValue: 700,
      marketValue: 810,
      listedForSale: false,
      goals: 4,
      matchesPlayed: 8,
      tier: 'TOTY',
    },
    preferredSlot: 'ACTIVE',
  },

  // Free Agents (1 Fixed Price Pool + 1 Auction Candidate)
  {
    player: {
      id: 'demo-yamal',
      name: 'Lamine Yamal',
      shortName: 'Yamal',
      ovr: 105,
      position: 'ATT',
      nationality: 'ESP',
      clubId: null,
      baseValue: 580,
      marketValue: 650,
      listedForSale: false,
      signingMode: 'FIXED',
      fixedPrice: 650,
      goals: 4,
      matchesPlayed: 6,
      tier: 'TOTY',
    },
    preferredSlot: 'FREE',
  },
  {
    player: {
      id: 'demo-van-dijk',
      name: 'Virgil van Dijk',
      shortName: 'Van Dijk',
      ovr: 107,
      position: 'DEF',
      nationality: 'NED',
      clubId: null,
      baseValue: 660,
      marketValue: 730,
      listedForSale: false,
      signingMode: 'AUCTION',
      goals: 2,
      matchesPlayed: 8,
      tier: 'ICON',
    },
    preferredSlot: 'FREE',
  },
];

export const DEMO_PLAYER_IDS = DEMO_PLAYERS_TEMPLATE.map((item) => item.player.id);

export function createDemoPlayers(): Player[] {
  return DEMO_PLAYERS_TEMPLATE.map((item) => ({ ...item.player }));
}

export function mergeDemoPlayersIntoState(baseState: LeagueState): {
  nextState: LeagueState;
  addedPlayers: Player[];
  touchedClubs: Club[];
} {
  const existingIds = new Set(baseState.players.map((p) => p.id));
  const addedPlayers: Player[] = [];
  const touchedClubIds = new Set<string>();

  const nextClubs = baseState.clubs.map((c) => {
    const benchIds = Array.isArray(c.benchPlayerIds)
      ? [...c.benchPlayerIds]
      : c.benchPlayerId
      ? [c.benchPlayerId]
      : [];
    return {
      ...c,
      activePlayerIds: [...c.activePlayerIds],
      benchPlayerIds: benchIds,
      benchPlayerId: benchIds[0] || null,
    };
  });

  const clubMap = new Map(nextClubs.map((c) => [c.id, c]));

  for (const entry of DEMO_PLAYERS_TEMPLATE) {
    if (existingIds.has(entry.player.id)) continue;

    const candidate: Player = { ...entry.player };
    if (candidate.clubId) {
      const targetClub = clubMap.get(candidate.clubId);
      if (targetClub) {
        const currentBench = targetClub.benchPlayerIds || [];
        const totalSquad = targetClub.activePlayerIds.length + currentBench.length;
        if (totalSquad >= 7) {
          candidate.clubId = null;
        } else if (entry.preferredSlot === 'BENCH' && currentBench.length < 2) {
          currentBench.push(candidate.id);
          targetClub.benchPlayerIds = currentBench;
          targetClub.benchPlayerId = currentBench[0] || null;
          if (!targetClub.captainId || entry.isCaptain) {
            targetClub.captainId = candidate.id;
          }
          touchedClubIds.add(targetClub.id);
        } else if (targetClub.activePlayerIds.length < 5) {
          targetClub.activePlayerIds.push(candidate.id);
          if (!targetClub.captainId || entry.isCaptain) {
            targetClub.captainId = candidate.id;
          }
          touchedClubIds.add(targetClub.id);
        } else if (currentBench.length < 2) {
          currentBench.push(candidate.id);
          targetClub.benchPlayerIds = currentBench;
          targetClub.benchPlayerId = currentBench[0] || null;
          if (!targetClub.captainId || entry.isCaptain) {
            targetClub.captainId = candidate.id;
          }
          touchedClubIds.add(targetClub.id);
        } else {
          candidate.clubId = null;
        }
      } else {
        candidate.clubId = null;
      }
    }

    addedPlayers.push(candidate);
  }

  if (addedPlayers.length === 0) {
    return { nextState: baseState, addedPlayers: [], touchedClubs: [] };
  }

  return {
    nextState: {
      ...baseState,
      players: [...baseState.players, ...addedPlayers],
      clubs: nextClubs,
    },
    addedPlayers,
    touchedClubs: nextClubs.filter((c) => touchedClubIds.has(c.id)),
  };
}

export function createOfficial16Clubs(): Club[] {
  return OFFICIAL_16_CLUBS.map((club) => ({
    ...club,
    activePlayerIds: [],
    benchPlayerIds: [],
    benchPlayerId: null,
    form: [],
  }));
}

export function createInitialSeedState(): LeagueState {
  const base: LeagueState = {
    seasonName: 'BD FC PRO · 16-Club Super League',
    currentMatchday: 1,
    transferWindowOpen: true,
    userClubId: 'manchester-united',
    clubs: createOfficial16Clubs(),
    players: [],
    matches: [],
    offers: [],
    news: [],
  };
  return mergeDemoPlayersIntoState(base).nextState;
}
