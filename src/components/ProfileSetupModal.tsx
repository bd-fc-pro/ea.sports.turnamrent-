import React, { useEffect, useState } from 'react';
import { Award, Check, Globe, MessageCircle, Shield, Trophy, UserCheck } from 'lucide-react';
import { useLeague } from '../context/LeagueContext';
import {
  BDFC_IN_GAME_LEAGUES,
  BdfcInGameLeague,
  USER_ROLE_LABELS,
} from '../types/infrastructure';
import { CLUB_CREST_PRESETS, isValidFbOrMessengerUrl } from '../types/tournament';
import { ClubCrest } from './ClubCrest';
import { Button, ModalShell, StatusBadge } from './ui/Primitives';

export function ProfileSetupModal() {
  const {
    authUser,
    userProfile,
    userRole,
    profileModalOpen,
    setProfileModalOpen,
    saveCompetitiveProfile,
    cloudBusy,
  } = useLeague();

  const [accountType, setAccountType] = useState<'player' | 'publisher'>('player');
  const [bdfcLeague, setBdfcLeague] = useState<BdfcInGameLeague>('BDFC WARBORN');
  const [inGameName, setInGameName] = useState('');
  const [inGameUID, setInGameUID] = useState('');
  const [ovr, setOvr] = useState<number>(106);
  const [clubId, setClubId] = useState('manchester-united');
  const [fbUrl, setFbUrl] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [leagueName, setLeagueName] = useState('');
  const [leagueMessengerGroupLink, setLeagueMessengerGroupLink] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!profileModalOpen) return;
    setAccountType(userProfile?.accountType === 'publisher' ? 'publisher' : 'player');
    setBdfcLeague(userProfile?.bdfcLeague || 'BDFC WARBORN');
    setInGameName(userProfile?.inGameName || authUser?.displayName || '');
    setInGameUID(userProfile?.inGameUID || '');
    setOvr(userProfile?.ovr || 106);
    setClubId(userProfile?.clubId || userProfile?.selectedClubId || 'manchester-united');
    setFbUrl(userProfile?.fbUrl || '');
    setWhatsappNumber(userProfile?.whatsappNumber || '');
    setLeagueName(userProfile?.leagueName || '');
    setLeagueMessengerGroupLink(userProfile?.leagueMessengerGroupLink || '');
    setErrorMsg(null);
  }, [authUser?.displayName, profileModalOpen, userProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!inGameName.trim()) {
      setErrorMsg('Please enter your FC Mobile In-Game Name.');
      return;
    }
    if (!inGameUID.trim() || !/^\d{4,20}$/.test(inGameUID.trim())) {
      setErrorMsg('In-Game UID must be a numeric ID (4-20 digits).');
      return;
    }
    if (fbUrl.trim() && !isValidFbOrMessengerUrl(fbUrl)) {
      setErrorMsg('Facebook / Messenger link must start with https:// (facebook.com, fb.com, m.me, or messenger.com).');
      return;
    }

    await saveCompetitiveProfile({
      displayName: inGameName.trim(),
      accountType: userProfile?.role === 'SUPER_ADMIN' ? 'admin' : accountType,
      bdfcLeague,
      inGameName: inGameName.trim(),
      inGameUID: inGameUID.trim(),
      ovr: Number(ovr) || 105,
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
      title="Competitive Player, Captain & Host Profile"
      subtitle="Setup your FC Mobile card so Captains, Referees, and Admins can verify and pair you in matches."
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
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
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            All accounts start as Player. Admin, Manager, and Referee roles are granted by the Master Admin.
          </p>
          <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setAccountType('player')}
              className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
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
              className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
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

        {/* Core FC Mobile Identity */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2 space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              In-Game Name *
            </label>
            <input
              type="text"
              required
              maxLength={50}
              value={inGameName}
              onChange={(e) => setInGameName(e.target.value)}
              placeholder="e.g., BD_RakibX"
              className="w-full h-12 px-4 rounded-2xl nm-input text-sm font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Team OVR *
            </label>
            <input
              type="number"
              required
              min={50}
              max={130}
              value={ovr}
              onChange={(e) => setOvr(Number(e.target.value))}
              className="w-full h-12 px-4 rounded-2xl nm-input text-sm font-mono font-bold"
            />
          </div>
        </div>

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
              className="w-full h-12 px-4 rounded-2xl nm-input text-sm font-mono font-bold"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span>Club Crest</span>
              <StatusBadge tone="indigo">{selectedCrest.shortCode}</StatusBadge>
            </label>
            <div className="flex items-center gap-2">
              <ClubCrest
                shortCode={selectedCrest.shortCode}
                accentColor={selectedCrest.accentColor}
                size="sm"
              />
              <select
                value={clubId}
                onChange={(e) => setClubId(e.target.value)}
                className="flex-1 h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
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
                  className={`py-2.5 px-3 rounded-xl text-[11px] font-black uppercase tracking-wider text-left flex items-center justify-between gap-2 border transition-all cursor-pointer ${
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
              className="w-full h-12 px-4 rounded-2xl nm-input text-xs font-semibold"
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
              className="w-full h-12 px-4 rounded-2xl nm-input text-xs font-mono font-semibold"
            />
          </div>
        </div>

        {/* Publisher Specific Fields */}
        {accountType === 'publisher' && (
          <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-white/[0.04] border border-indigo-200/70 dark:border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-[#ff7a45]">
              <Shield className="w-3.5 h-3.5" />
              Organizer / Publisher Details
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                maxLength={80}
                value={leagueName}
                onChange={(e) => setLeagueName(e.target.value)}
                placeholder="Organization / League Name"
                className="w-full h-11 px-3.5 rounded-xl nm-input text-xs font-semibold"
              />
              <input
                type="url"
                maxLength={240}
                value={leagueMessengerGroupLink}
                onChange={(e) => setLeagueMessengerGroupLink(e.target.value)}
                placeholder="https://m.me/j/your-group"
                className="w-full h-11 px-3.5 rounded-xl nm-input text-xs font-semibold"
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setProfileModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={cloudBusy}>
            <Check className="w-4 h-4" />
            Save Profile
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
