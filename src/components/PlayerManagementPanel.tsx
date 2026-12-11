import React, { useMemo, useState } from 'react';
import { Crown, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { CardTier, Position } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import { ClubCrest } from './ClubCrest';
import { Button, StatusBadge, SurfaceCard } from './ui/Primitives';

const POSITIONS: Position[] = ['GK', 'DEF', 'MID', 'ATT'];
const TIERS: CardTier[] = ['ICON', 'TOTY', 'PRO'];

export function PlayerManagementPanel() {
  const {
    state,
    canManageTournaments,
    adminAddPlayerToPool,
    adminAssignPlayerToClub,
  } = useLeague();

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [position, setPosition] = useState<Position>('ATT');
  const [ovr, setOvr] = useState(104);
  const [marketValue, setMarketValue] = useState(12.5);
  const [tier, setTier] = useState<CardTier>('TOTY');
  const [nationality, setNationality] = useState('Bangladesh');
  const [targetClubId, setTargetClubId] = useState<string>('');
  const [linkedUid, setLinkedUid] = useState('');

  const [search, setSearch] = useState('');
  const [clubFilter, setClubFilter] = useState<string>('ALL');

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.players
      .filter((p) => {
        if (clubFilter === 'FREE' && p.clubId !== null) return false;
        if (clubFilter !== 'ALL' && clubFilter !== 'FREE' && p.clubId !== clubFilter) return false;
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.shortName.toLowerCase().includes(q) ||
          p.position.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.ovr - a.ovr);
  }, [clubFilter, search, state.players]);

  const handleCreatePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const derivedShort =
      shortName.trim() || name.trim().split(/\s+/).slice(-1)[0].slice(0, 14);
    const res = adminAddPlayerToPool({
      name: name.trim(),
      shortName: derivedShort,
      ovr: Number(ovr) || 100,
      position,
      nationality: nationality.trim() || 'Bangladesh',
      marketValue: Number(marketValue) || 10,
      tier,
      clubId: targetClubId || null,
      linkedUid: linkedUid.trim() || null,
    });
    if (res.ok) {
      setName('');
      setShortName('');
      setLinkedUid('');
    }
  };

  if (!canManageTournaments) {
    return (
      <SurfaceCard className="p-8 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-slate-400 mx-auto" />
        <h3 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
          Admin & Master Admin Access Required
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Adding players to the league pool and assigning club contracts is restricted to Admin and Master Admin roles.
        </p>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      {/* Add Player Form */}
      <SurfaceCard className="p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200/80 dark:border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[9.5px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                Admin Roster Control
              </span>
              <h2 className="text-xl font-black uppercase italic tracking-tight text-slate-900 dark:text-slate-50">
                Add Player to League Pool
              </h2>
            </div>
          </div>
          <StatusBadge tone="indigo">{state.players.length} Total Players</StatusBadge>
        </div>

        <form onSubmit={handleCreatePlayer} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Player Full Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g., Karim Benzema"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Card Short Name
              </label>
              <input
                type="text"
                placeholder="Auto from last name"
                value={shortName}
                onChange={(e) => setShortName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Position & Tier
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value as Position)}
                  className="h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                >
                  {POSITIONS.map((pos) => (
                    <option key={pos} value={pos}>
                      {pos}
                    </option>
                  ))}
                </select>
                <select
                  value={tier}
                  onChange={(e) => setTier(e.target.value as CardTier)}
                  className="h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                >
                  {TIERS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                OVR & Value ($M)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={50}
                  max={130}
                  value={ovr}
                  onChange={(e) => setOvr(Number(e.target.value))}
                  aria-label="Player OVR"
                  className="h-11 px-3 rounded-2xl nm-input text-xs font-mono font-bold"
                />
                <input
                  type="number"
                  min={0.5}
                  max={250}
                  step={0.5}
                  value={marketValue}
                  onChange={(e) => setMarketValue(Number(e.target.value))}
                  aria-label="Market value in millions"
                  className="h-11 px-3 rounded-2xl nm-input text-xs font-mono font-bold"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Assign to Club (or Free Agent)
              </label>
              <select
                value={targetClubId}
                onChange={(e) => setTargetClubId(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold cursor-pointer"
              >
                <option value="">Free Agent Pool</option>
                {state.clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({getClubSquadCount(c)}/{MAX_SQUAD_SIZE})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Nationality
              </label>
              <input
                type="text"
                value={nationality}
                onChange={(e) => setNationality(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
              />
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Linked Firebase UID (Optional)
              </label>
              <input
                type="text"
                placeholder="Links player to user account"
                value={linkedUid}
                onChange={(e) => setLinkedUid(e.target.value)}
                className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-bold"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <Button type="submit" size="sm" variant="primary">
              <UserPlus className="w-4 h-4" />
              Add Player to Pool
            </Button>
          </div>
        </form>
      </SurfaceCard>

      {/* Searchable League Player Registry */}
      <SurfaceCard className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-indigo-500" />
            <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white">
              League Player & Club Assignments ({filteredPlayers.length})
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player..."
                className="h-10 pl-8 pr-3 rounded-2xl nm-input text-xs font-bold w-44"
              />
            </div>
            <select
              value={clubFilter}
              onChange={(e) => setClubFilter(e.target.value)}
              className="h-10 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="ALL">All Clubs + Free Agents</option>
              <option value="FREE">Free Agents Only</option>
              {state.clubs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortCode} · {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {filteredPlayers.map((p) => {
            const club = state.clubs.find((c) => c.id === p.clubId);
            const isCap = club?.captainId === p.id;
            return (
              <div
                key={p.id}
                className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {club ? (
                    <ClubCrest
                      shortCode={club.shortCode}
                      accentColor={club.accentColor}
                      size="sm"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-white/10 flex items-center justify-center text-[10px] font-black text-slate-500">
                      FA
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                      {isCap && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                      <span className="truncate">{p.name}</span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {p.ovr} OVR · {p.position} · {formatMoney(p.marketValue)}
                    </div>
                  </div>
                </div>

                <select
                  value={p.clubId || ''}
                  aria-label={`Assign ${p.name} to club`}
                  onChange={(e) => adminAssignPlayerToClub(p.id, e.target.value || null)}
                  className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer shrink-0 max-w-[140px]"
                >
                  <option value="">Free Agent</option>
                  {state.clubs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortCode} ({getClubSquadCount(c)}/6)
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
        </div>
      </SurfaceCard>
    </div>
  );
}
