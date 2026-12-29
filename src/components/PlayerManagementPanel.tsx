import React, { useMemo, useRef, useState } from 'react';
import { Camera, Crown, Images, Search, ShieldCheck, Trash2, Upload, UserPlus, Users } from 'lucide-react';
import { CardTier, SigningMode } from '../types/league';
import { DEMO_PLAYER_IDS } from '../data/seedData';
import {
  extractGalleryPhotoId,
  isGalleryPhotoRef,
  resolvePlayerPhotoUrl,
} from '../data/playerPhotoGallery';
import { useLeague } from '../context/LeagueContext';
import { formatMoney, getClubSquadCount, MAX_SQUAD_SIZE } from '../utils/leagueEngine';
import { processPlayerPortraitFile } from '../utils/imageUpload';
import { ClubCrest } from './ClubCrest';
import {
  PlayerPhotoGalleryModal,
  PlayerPhotoGalleryPicker,
} from './PlayerPhotoGalleryPicker';
import { Button, StatusBadge, SurfaceCard } from './ui/Primitives';

const TIERS: CardTier[] = ['ICON', 'TOTY', 'PRO'];

export function PlayerManagementPanel() {
  const {
    state,
    canManageSystem,
    canManageTournaments,
    adminAddPlayerToPool,
    adminAssignPlayerToClub,
    updatePlayerSigningMode,
    updatePlayerPhoto,
    loadDemoPlayers,
    pushToast,
  } = useLeague();
  const hasMissingDemoPlayers = DEMO_PLAYER_IDS.some(
    (id) => !state.players.some((p) => p.id === id)
  );

  const [name, setName] = useState('');
  const [shortName, setShortName] = useState('');
  const [ovr, setOvr] = useState(108);
  const [starRating, setStarRating] = useState(30);
  const [winRate, setWinRate] = useState(85);
  const [marketValue, setMarketValue] = useState(500);
  const [tier, setTier] = useState<CardTier>('TOTY');
  const [nationality, setNationality] = useState('Bangladesh');
  const [targetClubId, setTargetClubId] = useState<string>('');
  const [signingMode, setSigningMode] = useState<SigningMode>('OPEN');
  const [fixedPrice, setFixedPrice] = useState<number>(600);
  const [linkedUid, setLinkedUid] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const createFileRef = useRef<HTMLInputElement>(null);
  const rowFileInputRef = useRef<HTMLInputElement>(null);
  const [rowUploadPlayerId, setRowUploadPlayerId] = useState<string | null>(null);
  const [galleryModalPlayerId, setGalleryModalPlayerId] = useState<string | null>(null);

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
          p.shortName.toLowerCase().includes(q)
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
      starRating: Math.max(0, Math.min(500, Number(starRating) || 0)),
      winRate: Math.max(0, Math.min(100, Number(winRate) || 0)),
      position: 'ATT',
      nationality: nationality.trim() || 'Bangladesh',
      marketValue: Number(marketValue) || 500,
      tier,
      clubId: targetClubId || null,
      linkedUid: linkedUid.trim() || null,
      photoUrl: photoUrl.trim() || null,
      signingMode,
      fixedPrice: signingMode === 'FIXED' ? Number(fixedPrice) || Number(marketValue) || 600 : null,
    });
    if (res.ok) {
      setName('');
      setShortName('');
      setLinkedUid('');
      setPhotoUrl('');
    }
  };

  const handleCreatePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const compressed = await processPlayerPortraitFile(file);
      setPhotoUrl(compressed);
      pushToast('success', 'Portrait ready for new player.');
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to process image.');
    }
  };

  const handleRowPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = rowUploadPlayerId;
    setRowUploadPlayerId(null);
    if (!file || !targetId) return;
    try {
      const compressed = await processPlayerPortraitFile(file);
      updatePlayerPhoto(targetId, compressed);
    } catch (err) {
      pushToast('error', err instanceof Error ? err.message : 'Failed to upload image.');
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
          <div className="flex flex-wrap items-center gap-2">
            {hasMissingDemoPlayers && (
              <Button size="xs" variant="secondary" onClick={loadDemoPlayers}>
                <UserPlus className="w-3.5 h-3.5" />
                Add Demo Players
              </Button>
            )}
            <StatusBadge tone="indigo">{state.players.length} Total Players</StatusBadge>
          </div>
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
                Card Tier
              </label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as CardTier)}
                className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
              >
                {TIERS.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                OVR · Star · Win% · Price (৳)
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                <input
                  type="number"
                  min={50}
                  max={130}
                  value={ovr}
                  onChange={(e) => setOvr(Number(e.target.value))}
                  aria-label="Player OVR"
                  title="OVR"
                  className="h-11 px-2 rounded-xl nm-input text-xs font-mono font-bold text-center"
                />
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={starRating}
                  onChange={(e) => setStarRating(Number(e.target.value))}
                  aria-label="Player Star Rating"
                  title="Star"
                  className="h-11 px-2 rounded-xl nm-input text-xs font-mono font-bold text-center"
                />
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={winRate}
                  onChange={(e) => setWinRate(Number(e.target.value))}
                  aria-label="Player Win Rate Percentage"
                  title="Win Rate %"
                  className="h-11 px-2 rounded-xl nm-input text-xs font-mono font-bold text-center"
                />
                <input
                  type="number"
                  min={50}
                  max={50000}
                  step={50}
                  value={marketValue}
                  onChange={(e) => setMarketValue(Number(e.target.value))}
                  aria-label="Market value in BDT Taka"
                  title="Price (৳)"
                  className="h-11 px-2 rounded-xl nm-input text-xs font-mono font-bold text-center"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 items-end">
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
                Signing Pool Mode
              </label>
              <div className="flex gap-1.5">
                <select
                  value={signingMode}
                  onChange={(e) => setSigningMode(e.target.value as SigningMode)}
                  className="flex-1 h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                >
                  <option value="OPEN">Open Free Agent</option>
                  <option value="FIXED">Fixed Price (1/Club)</option>
                  <option value="AUCTION">Auction Pool</option>
                </select>
                {signingMode === 'FIXED' && (
                  <input
                    type="number"
                    min={50}
                    max={50000}
                    step={50}
                    value={fixedPrice}
                    onChange={(e) => setFixedPrice(Number(e.target.value))}
                    aria-label="Fixed Price in BDT"
                    className="w-24 h-11 px-2.5 rounded-2xl nm-input text-xs font-mono font-bold"
                  />
                )}
              </div>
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

          {canManageSystem && (
            <PlayerPhotoGalleryPicker
              value={photoUrl}
              onSelect={(galleryRef, photo) => {
                setPhotoUrl(galleryRef);
                pushToast('success', `Selected gallery photo ${photo.id} (${photo.label}).`);
              }}
              onClear={() => setPhotoUrl('')}
              compact
            />
          )}

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3 flex-1">
              <div className="w-12 h-12 rounded-2xl nm-inset overflow-hidden flex items-center justify-center shrink-0">
                {resolvePlayerPhotoUrl(photoUrl) ? (
                  <img
                    src={resolvePlayerPhotoUrl(photoUrl)!}
                    alt="New player preview"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <Camera className="w-4 h-4 text-slate-400" />
                )}
              </div>
              <input
                ref={createFileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleCreatePhotoUpload}
                className="hidden"
              />
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={() => createFileRef.current?.click()}
              >
                <Upload className="w-3.5 h-3.5" />
                {photoUrl ? 'Change Portrait' : 'Upload Player Image'}
              </Button>
              <input
                type="url"
                placeholder="Or paste HTTPS image URL..."
                value={photoUrl.startsWith('data:') || isGalleryPhotoRef(photoUrl) ? '' : photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                aria-label="Player portrait URL"
                className="h-9 px-3 rounded-xl nm-input text-xs font-medium flex-1 min-w-[180px]"
              />
              {photoUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoUrl('')}
                  aria-label="Clear selected player portrait"
                  className="p-2 rounded-xl nm-chip-btn text-rose-500 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <Button type="submit" size="sm" variant="primary" className="shrink-0">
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

        <input
          ref={rowFileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleRowPhotoUpload}
          className="hidden"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {filteredPlayers.map((p) => {
            const club = state.clubs.find((c) => c.id === p.clubId);
            const isCap = club?.captainId === p.id;
            const resolvedRowPhoto = resolvePlayerPhotoUrl(p.photoUrl);
            const rowGalleryId = extractGalleryPhotoId(p.photoUrl);
            return (
              <div
                key={p.id}
                className="nm-inset rounded-2xl p-3.5 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {resolvedRowPhoto ? (
                    <img
                      src={resolvedRowPhoto}
                      alt={p.name}
                      referrerPolicy="no-referrer"
                      className="w-9 h-9 rounded-xl object-cover object-top border border-slate-300/60 dark:border-white/15 shrink-0"
                    />
                  ) : club ? (
                    <ClubCrest
                      shortCode={club.shortCode}
                      accentColor={club.accentColor}
                      clubId={club.id}
                      size="sm"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-white/10 flex items-center justify-center text-[10px] font-black text-slate-500 shrink-0">
                      FA
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1 truncate">
                      {isCap && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
                      <span className="truncate">{p.name}</span>
                      {canManageSystem && rowGalleryId && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 text-[9px] font-mono font-black shrink-0">
                          {rowGalleryId}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {p.ovr} OVR · {formatMoney(p.marketValue)}
                      {p.clubId === null && p.signingMode && p.signingMode !== 'OPEN'
                        ? ` · ${p.signingMode === 'FIXED' ? `Fixed ${formatMoney(p.fixedPrice || p.marketValue)}` : 'Auction'}`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {canManageSystem && (
                    <button
                      type="button"
                      title="Pick portrait from Local Player Photo Gallery"
                      aria-label={`Select gallery photo for ${p.name}`}
                      onClick={() => setGalleryModalPlayerId(p.id)}
                      className="w-9 h-9 rounded-xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/10 cursor-pointer"
                    >
                      <Images className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    title={p.photoUrl ? 'Replace portrait photo' : 'Upload portrait photo'}
                    aria-label={`Upload image for ${p.name}`}
                    onClick={() => {
                      setRowUploadPlayerId(p.id);
                      rowFileInputRef.current?.click();
                    }}
                    className="w-9 h-9 rounded-xl nm-chip-btn flex items-center justify-center text-slate-600 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-sky-300 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                  {p.photoUrl && (
                    <button
                      type="button"
                      title="Remove portrait photo"
                      aria-label={`Remove image for ${p.name}`}
                      onClick={() => updatePlayerPhoto(p.id, null)}
                      className="w-9 h-9 rounded-xl nm-chip-btn flex items-center justify-center text-rose-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {p.clubId === null && (
                    <select
                      value={p.signingMode || 'OPEN'}
                      aria-label={`Signing mode for ${p.name}`}
                      onChange={(e) =>
                        updatePlayerSigningMode(
                          p.id,
                          e.target.value as SigningMode,
                          p.fixedPrice ?? p.marketValue
                        )
                      }
                      className="h-9 px-2 rounded-xl nm-input text-[9.5px] font-black uppercase cursor-pointer"
                    >
                      <option value="OPEN">Open</option>
                      <option value="FIXED">Fixed</option>
                      <option value="AUCTION">Auction</option>
                    </select>
                  )}
                  <select
                    value={p.clubId || ''}
                    aria-label={`Assign ${p.name} to club`}
                    onChange={(e) => adminAssignPlayerToClub(p.id, e.target.value || null)}
                    className="h-9 px-2.5 rounded-xl nm-input text-[10px] font-black uppercase cursor-pointer max-w-[124px]"
                  >
                    <option value="">Free Agent</option>
                    {state.clubs.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.shortCode} ({getClubSquadCount(c)}/{MAX_SQUAD_SIZE})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </SurfaceCard>

      {canManageSystem && (() => {
        const targetPlayer = galleryModalPlayerId
          ? state.players.find((pl) => pl.id === galleryModalPlayerId) || null
          : null;
        return (
          <PlayerPhotoGalleryModal
            open={Boolean(targetPlayer)}
            title={targetPlayer ? `Gallery Photo · ${targetPlayer.name}` : 'Select Player Photo'}
            value={targetPlayer?.photoUrl}
            onSelect={(galleryRef) => {
              if (!targetPlayer) return;
              updatePlayerPhoto(targetPlayer.id, galleryRef);
            }}
            onClear={() => {
              if (!targetPlayer) return;
              updatePlayerPhoto(targetPlayer.id, null);
            }}
            onClose={() => setGalleryModalPlayerId(null)}
          />
        );
      })()}
    </div>
  );
}
