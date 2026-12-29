import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Camera,
  Check,
  Globe,
  Loader2,
  MessageCircle,
  Shield,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
} from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import {
  BDFC_IN_GAME_LEAGUES,
  BdfcInGameLeague,
  USER_ROLE_LABELS,
} from '../types/infrastructure';
import { CLUB_CREST_PRESETS, isValidFbOrMessengerUrl } from '../types/tournament';
import { isGalleryPhotoRef } from '../data/playerPhotoGallery';
import { processPlayerPortraitFile } from '../utils/imageUpload';
import { ClubCrest } from './ClubCrest';
import { EsportsPlayerCard } from './PlayerCard';
import { PlayerPhotoGalleryPicker } from './PlayerPhotoGalleryPicker';
import { Button, ModalShell, StatusBadge } from './ui/Primitives';

export function ProfileSetupModal() {
  const {
    authUser,
    userProfile,
    userRole,
    canManageSystem,
    canEditOwnProfile,
    profileModalOpen,
    setProfileModalOpen,
    saveCompetitiveProfile,
    cloudBusy,
    pushToast,
  } = useLeague();

  const [accountType, setAccountType] = useState<'player' | 'publisher'>('player');
  const [bdfcLeague, setBdfcLeague] = useState<BdfcInGameLeague>('BDFC WARBORN');
  const [fullName, setFullName] = useState('');
  const [inGameName, setInGameName] = useState('');
  const [inGameUID, setInGameUID] = useState('');
  const [ovr, setOvr] = useState<number>(108);
  const [starRating, setStarRating] = useState<number>(30);
  const [playerPrice, setPlayerPrice] = useState<number>(500);
  const [winRate, setWinRate] = useState<number>(85);
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [clubId, setClubId] = useState('psg');
  const [fbUrl, setFbUrl] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [leagueName, setLeagueName] = useState('');
  const [leagueMessengerGroupLink, setLeagueMessengerGroupLink] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const photoFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!profileModalOpen) return;
    setAccountType(userProfile?.accountType === 'publisher' ? 'publisher' : 'player');
    setBdfcLeague(userProfile?.bdfcLeague || 'BDFC WARBORN');
    setFullName(userProfile?.displayName || authUser?.displayName || '');
    setInGameName(userProfile?.inGameName || authUser?.displayName || '');
    setInGameUID(userProfile?.inGameUID || '');
    setOvr(userProfile?.ovr || 108);
    setStarRating(typeof userProfile?.starRating === 'number' ? userProfile.starRating : 30);
    setPlayerPrice(typeof userProfile?.playerPrice === 'number' ? userProfile.playerPrice : 500);
    setWinRate(typeof userProfile?.winRate === 'number' ? userProfile.winRate : 85);
    setPhotoUrl(userProfile?.photoUrl || '');
    setClubId(userProfile?.clubId || userProfile?.selectedClubId || 'psg');
    setFbUrl(userProfile?.fbUrl || '');
    setWhatsappNumber(userProfile?.whatsappNumber || '');
    setLeagueName(userProfile?.leagueName || '');
    setLeagueMessengerGroupLink(userProfile?.leagueMessengerGroupLink || '');
    setErrorMsg(null);
  }, [authUser?.displayName, profileModalOpen, userProfile]);

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg(null);
    try {
      const optimized = await processPlayerPortraitFile(file);
      setPhotoUrl(optimized);
      pushToast('success', 'Player card portrait ready!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process portrait photo.';
      setErrorMsg(msg);
      pushToast('error', msg);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!canEditOwnProfile) {
      setErrorMsg('Player profiles can only be updated by Master Admin.');
      return;
    }

    const cleanFullName = (fullName.trim() || inGameName.trim()).slice(0, 50);
    const cleanIdName = inGameName.trim();

    if (!cleanIdName) {
      setErrorMsg('Please enter your FC Mobile ID Name.');
      return;
    }
    if (!inGameUID.trim() || !/^\d{4,20}$/.test(inGameUID.trim())) {
      setErrorMsg('In-Game UID must be a numeric ID (4-20 digits).');
      return;
    }
    if (fbUrl.trim() && !isValidFbOrMessengerUrl(fbUrl)) {
      setErrorMsg(
        'Facebook / Messenger link must start with https:// (facebook.com, fb.com, m.me, or messenger.com).'
      );
      return;
    }

    await saveCompetitiveProfile({
      displayName: cleanFullName,
      accountType: userProfile?.role === 'SUPER_ADMIN' ? 'admin' : accountType,
      bdfcLeague,
      inGameName: cleanIdName,
      inGameUID: inGameUID.trim(),
      ovr: Math.max(50, Math.min(130, Number(ovr) || 105)),
      starRating: Math.max(0, Math.min(500, Math.round(Number(starRating) || 0))),
      winRate: Math.max(0, Math.min(100, Math.round(Number(winRate) || 0))),
      playerPrice: Math.max(50, Math.min(50000, Math.round(Number(playerPrice) || 500))),
      photoUrl: photoUrl.trim() || null,
      clubId,
      fbUrl: fbUrl.trim() || undefined,
      whatsappNumber: whatsappNumber.trim() || undefined,
      leagueName: accountType === 'publisher' ? leagueName.trim() || undefined : undefined,
      leagueMessengerGroupLink:
        accountType === 'publisher' ? leagueMessengerGroupLink.trim() || undefined : undefined,
    });
  };

  const selectedCrest = CLUB_CREST_PRESETS.find((c) => c.id === clubId) || CLUB_CREST_PRESETS[0];

  return (
    <ModalShell
      open={profileModalOpen}
      onClose={() => setProfileModalOpen(false)}
      title="Official Profile & Card Setup"
      subtitle="Manage your BD FC PRO identity card. Player cards are governed by Master Admin."
      maxWidthClass="max-w-4xl"
    >
      {authUser && !canEditOwnProfile ? (
        <div className="p-6 text-center space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-black uppercase tracking-widest">
            <Shield className="w-4 h-4" />
            Master Admin Controlled Profile
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto leading-relaxed">
            Accounts with the <strong>Player</strong> role cannot edit their own profile or card stats. Please contact Master Admin to update your name, photo, OVR, or club details.
          </p>
          <Button variant="primary" size="sm" onClick={() => setProfileModalOpen(false)}>
            Close
          </Button>
        </div>
      ) : (
      <form onSubmit={handleSubmit} className="max-h-[78vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT COLUMN: FORM FIELDS */}
          <div className="lg:col-span-7 space-y-4">
            {/* Assigned System Role + Account Mode */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Assigned Role &amp; Profile Mode
                </span>
                <StatusBadge tone={userRole === 'SUPER_ADMIN' ? 'amber' : 'indigo'}>
                  {USER_ROLE_LABELS[userRole]} {userRole === 'PLAYER' ? '(Default)' : ''}
                </StatusBadge>
              </div>
              <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setAccountType('player')}
                  className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    accountType === 'player'
                      ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  Competitive Player
                </button>
                <button
                  type="button"
                  onClick={() => setAccountType('publisher')}
                  className={`py-2 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    accountType === 'publisher'
                      ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  Publisher / Host
                </button>
              </div>
            </div>

            {/* Full Name (Bottom Banner) + ID Name (Top Stat Box) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  Player Full Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g., HABIBUL BASHAR"
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  ID Name (In-Game) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  value={inGameName}
                  onChange={(e) => setInGameName(e.target.value)}
                  placeholder="e.g., M.H_Bashar"
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-bold"
                />
              </div>
            </div>

            {/* Card Stats Row: OVR, STAR, PRICE, WIN RATE */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  OVR *
                </label>
                <input
                  type="number"
                  required
                  min={50}
                  max={130}
                  value={ovr}
                  onChange={(e) => setOvr(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  STAR
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={starRating}
                  onChange={(e) => setStarRating(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  PRICE (৳)
                </label>
                <input
                  type="number"
                  min={50}
                  max={50000}
                  step={50}
                  value={playerPrice}
                  onChange={(e) => setPlayerPrice(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  WIN RATE %
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={winRate}
                  onChange={(e) => setWinRate(Number(e.target.value))}
                  className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-mono font-black"
                />
              </div>
            </div>

            {/* Portrait Photo Selection */}
            <div className="nm-inset rounded-2xl p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-sky-500" />
                  Player Card Portrait
                </span>
                {photoUrl && (
                  <button
                    type="button"
                    onClick={() => setPhotoUrl('')}
                    className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500 hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Remove
                  </button>
                )}
              </div>

              {canManageSystem && (
                <PlayerPhotoGalleryPicker
                  value={photoUrl}
                  onSelect={(galleryRef) => setPhotoUrl(galleryRef)}
                  onClear={() => setPhotoUrl('')}
                  compact
                />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={photoFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handlePhotoFileChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="xs"
                  variant="secondary"
                  disabled={uploadingPhoto}
                  onClick={() => photoFileInputRef.current?.click()}
                >
                  {uploadingPhoto ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploadingPhoto ? 'Optimizing...' : photoUrl ? 'Change Photo' : 'Upload Photo'}
                </Button>
                <input
                  type="url"
                  placeholder="Or paste HTTPS portrait URL..."
                  value={photoUrl.startsWith('data:') || isGalleryPhotoRef(photoUrl) ? '' : photoUrl}
                  onChange={(e) => setPhotoUrl(e.target.value)}
                  className="flex-1 min-w-[160px] h-9 px-3 rounded-xl nm-input text-xs font-medium"
                />
              </div>
            </div>

            {/* FC Mobile UID + Club Crest */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                  FC Mobile Numeric UID *
                </label>
                <input
                  type="text"
                  required
                  maxLength={20}
                  value={inGameUID}
                  onChange={(e) => setInGameUID(e.target.value)}
                  placeholder="e.g., 90881234"
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-bold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>Club Crest</span>
                  <StatusBadge tone="indigo">{selectedCrest.shortCode}</StatusBadge>
                </label>
                <div className="flex items-center gap-2">
                  <ClubCrest
                    clubId={selectedCrest.id}
                    shortCode={selectedCrest.shortCode}
                    accentColor={selectedCrest.accentColor}
                    size="sm"
                  />
                  <select
                    value={clubId}
                    onChange={(e) => setClubId(e.target.value)}
                    className="flex-1 h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
                  >
                    {CLUB_CREST_PRESETS.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.shortCode})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Select Your BDFC In-Game League */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-amber-500" />
                  Select Your BDFC League *
                </label>
                <StatusBadge tone="amber">{bdfcLeague}</StatusBadge>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {BDFC_IN_GAME_LEAGUES.map((lg) => {
                  const active = bdfcLeague === lg;
                  return (
                    <button
                      key={lg}
                      type="button"
                      onClick={() => setBdfcLeague(lg)}
                      className={`py-2 px-3 rounded-xl text-[10.5px] font-black uppercase tracking-wider text-left flex items-center justify-between gap-2 border transition-all cursor-pointer ${
                        active
                          ? 'bg-gradient-to-r from-indigo-600 to-violet-600 dark:from-[#ff7a45] dark:to-[#ec4899] text-white border-transparent shadow-sm'
                          : 'nm-inset border-transparent text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span className="truncate">{lg}</span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Social & Contact Links */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Globe className="w-3 h-3" />
                  Facebook / Messenger Link
                </label>
                <input
                  type="url"
                  value={fbUrl}
                  onChange={(e) => setFbUrl(e.target.value)}
                  placeholder="https://facebook.com/yourprofile"
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-semibold"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <MessageCircle className="w-3 h-3" />
                  WhatsApp Number
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={whatsappNumber}
                  onChange={(e) => setWhatsappNumber(e.target.value)}
                  placeholder="+88017XXXXXXXX"
                  className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-semibold"
                />
              </div>
            </div>

            {/* Publisher Specific Fields */}
            {accountType === 'publisher' && (
              <div className="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-white/[0.04] border border-indigo-200/70 dark:border-white/10 space-y-2.5">
                <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
                  <Shield className="w-3.5 h-3.5" />
                  Organizer / Publisher Details
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={leagueName}
                    onChange={(e) => setLeagueName(e.target.value)}
                    placeholder="Organization / League Name"
                    className="w-full h-10 px-3 rounded-xl nm-input text-xs font-semibold"
                  />
                  <input
                    type="url"
                    maxLength={240}
                    value={leagueMessengerGroupLink}
                    onChange={(e) => setLeagueMessengerGroupLink(e.target.value)}
                    placeholder="https://m.me/j/your-group"
                    className="w-full h-10 px-3 rounded-xl nm-input text-xs font-semibold"
                  />
                </div>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: LIVE OFFICIAL PLAYER CARD PREVIEW */}
          <div className="lg:col-span-5 lg:sticky lg:top-0 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-sky-400">
                Live Player Card Preview
              </span>
              <span className="text-[10px] font-mono font-bold text-slate-400">
                BD FC PRO EDITION
              </span>
            </div>

            <div className="max-w-[340px] mx-auto w-full">
              <EsportsPlayerCard
                fullName={fullName.trim() || inGameName.trim() || 'PLAYER NAME'}
                idName={inGameName.trim() || 'ID_Handle'}
                ovr={Number(ovr) || 108}
                starRating={Number(starRating) || 0}
                price={Number(playerPrice) || 500}
                winRate={Number(winRate) || 0}
                photoUrl={photoUrl || null}
                clubId={selectedCrest.id}
                clubShortCode={selectedCrest.shortCode}
                clubAccentColor={selectedCrest.accentColor}
                clubName={selectedCrest.name}
                canEditPhoto
                onEditPhoto={() => photoFileInputRef.current?.click()}
              />
            </div>

            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400 px-2">
              Your custom card automatically syncs across your Profile, Club Roster, and Transfer Market listings.
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-4 mt-4 border-t border-slate-200/80 dark:border-white/10">
          <Button variant="outline" size="sm" onClick={() => setProfileModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={cloudBusy || uploadingPhoto}>
            <Check className="w-4 h-4" />
            Save Player Card
          </Button>
        </div>
      </form>
      )}
    </ModalShell>
  );
}
