import React, { useEffect, useState } from 'react';
import { Globe, Lock, PlusCircle, Repeat, Shield, Trophy, Upload } from 'lucide-react';
import {
  COMPETITION_PRESETS,
  CompetitionCategory,
  ResultUploadAuthority,
  RewardSplit,
  TeamFormatSize,
  TournamentEntryType,
  TournamentFormat,
} from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { Button, ModalShell, StatusBadge } from './ui/Primitives';

const TEAM_FORMATS: TeamFormatSize[] = [4, 5, 6, 7];

export function CreateTournamentModal() {
  const { authUser, userProfile, activeShard, canManageSystem, canManageTournaments } = useLeague();
  const { createModalOpen, setCreateModalOpen, createTournament } = useTournaments();

  const [mode, setMode] = useState<'official' | 'sandbox'>(authUser ? 'official' : 'sandbox');
  const [title, setTitle] = useState('');
  const [seasonLabel, setSeasonLabel] = useState('SEASON 01');
  const [description, setDescription] = useState(
    'Join the club tournament and prove your squad dominance.'
  );
  const [organizerName, setOrganizerName] = useState('');
  const [competitionType, setCompetitionType] = useState<CompetitionCategory>('UCL');
  const [teamSize, setTeamSize] = useState<TeamFormatSize>(6);
  const [legsPerPairing, setLegsPerPairing] = useState<1 | 2>(2);
  const [format, setFormat] = useState<TournamentFormat>('group_knockout');
  const [maxSlots, setMaxSlots] = useState<8 | 16 | 32>(16);
  const [entryType, setEntryType] = useState<TournamentEntryType>('public');
  const [resultUploadAuthority, setResultUploadAuthority] =
    useState<ResultUploadAuthority>('PLAYER');
  const [prizePool, setPrizePool] = useState('500 BDT');
  const [rewardSplit, setRewardSplit] = useState<RewardSplit>('top_3');
  const [messengerLink, setMessengerLink] = useState('');
  const [whatsappLink, setWhatsappLink] = useState('');
  const [discordLink, setDiscordLink] = useState('');
  const [telegramLink, setTelegramLink] = useState('');
  const [otherSocialLink, setOtherSocialLink] = useState('');
  const [supportNotice, setSupportNotice] = useState(
    'Contact tournament admins for fixture scheduling, substitution approval, or dispute verification.'
  );
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!createModalOpen) return;
    setMode(authUser ? 'official' : 'sandbox');
    setOrganizerName(
      userProfile?.leagueName || userProfile?.inGameName || authUser?.displayName || 'OFFICIAL TM'
    );
    setMessengerLink(userProfile?.leagueMessengerGroupLink || '');
  }, [authUser, createModalOpen, userProfile]);

  const totalMatchesPerTie = teamSize * legsPerPairing;
  const groupsSummary =
    format === 'group_knockout'
      ? maxSlots === 16
        ? '16 Clubs → 4 Groups (A, B, C, D) · 4 Clubs/Group · Top 2 Qualify'
        : maxSlots === 32
        ? '32 Clubs → 4 Groups (A, B, C, D) · 8 Clubs/Group · Top 2 Qualify'
        : '8 Clubs → 4 Groups (A, B, C, D) or 2 Groups · Top 2 Qualify'
      : `${maxSlots} Clubs → Direct Elimination Knockout Bracket`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTournaments || !title.trim()) return;
    setSubmitting(true);
    try {
      await createTournament({
        title: title.trim(),
        seasonLabel: seasonLabel.trim() || 'SEASON 01',
        description: description.trim(),
        organizerName: organizerName.trim() || 'OFFICIAL TM',
        format,
        competitionType,
        teamSize,
        legsPerPairing,
        maxSlots,
        entryType,
        resultUploadAuthority,
        prizePool: prizePool.trim(),
        rewardSplit,
        messengerLink: messengerLink.trim() || undefined,
        whatsappLink: whatsappLink.trim() || undefined,
        discordLink: discordLink.trim() || undefined,
        telegramLink: telegramLink.trim() || undefined,
        otherSocialLink: otherSocialLink.trim() || undefined,
        supportNotice: supportNotice.trim() || undefined,
        isSandbox: mode === 'sandbox' || !authUser,
      });
      setTitle('');
    } finally {
      setSubmitting(false);
    }
  };

  if (!canManageTournaments) return null;

  return (
    <ModalShell
      open={createModalOpen}
      onClose={() => setCreateModalOpen(false)}
      title="Launch Club-vs-Club Tournament"
      subtitle="Admin & Master Admin Cup Builder · Club Managers enroll their clubs to compete."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[78vh] overflow-y-auto pr-1">
        {/* Official vs Sandbox Mode */}
        <div className="nm-inset rounded-2xl p-1.5 grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!authUser}
            onClick={() => setMode('official')}
            className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-45 ${
              mode === 'official'
                ? 'bg-white dark:bg-gradient-to-r dark:from-[#ff7a45] dark:to-[#ec4899] text-indigo-600 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            {canManageSystem ? `Official (${activeShard.name})` : 'Official Arena'}
          </button>
          <button
            type="button"
            onClick={() => setMode('sandbox')}
            className={`py-2.5 px-3 rounded-xl text-[10px] font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              mode === 'sandbox'
                ? 'bg-white dark:bg-gradient-to-r dark:from-emerald-500 dark:to-teal-500 text-emerald-700 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Sandbox / Local Demo
          </button>
        </div>

        {/* Title, Season & Organizer */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1 sm:col-span-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Tournament Title *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., BD FC Champions League"
              className="w-full h-11 px-4 rounded-2xl nm-input text-sm font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Season Label
            </label>
            <input
              type="text"
              maxLength={32}
              value={seasonLabel}
              onChange={(e) => setSeasonLabel(e.target.value)}
              placeholder="SEASON 01"
              className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-black uppercase tracking-wider"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Organizer / Federation *
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={organizerName}
              onChange={(e) => setOrganizerName(e.target.value)}
              placeholder="e.g., OFFICIAL TM"
              className="w-full h-11 px-4 rounded-2xl nm-input text-xs font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Competition Category
            </label>
            <select
              value={competitionType}
              onChange={(e) => setCompetitionType(e.target.value as CompetitionCategory)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              {COMPETITION_PRESETS.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.label} ({comp.shortLabel})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Tagline & Brief
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Join the tournament and prove your club's performance."
            className="w-full p-3 rounded-2xl nm-input text-xs font-medium resize-none"
          />
        </div>

        {/* Squad Size (6v6 default) & Home/Away 2-Leg Configuration */}
        <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-white/[0.04] border border-indigo-200/70 dark:border-white/10 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
                Club Squad Size (Players per Tie)
              </label>
              <div className="nm-inset rounded-2xl p-1 grid grid-cols-4 gap-1">
                {TEAM_FORMATS.map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setTeamSize(sz)}
                    className={`py-2 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                      teamSize === sz
                        ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {sz}v{sz}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                <Repeat className="w-3 h-3" />
                Matches Per Player Pairing
              </label>
              <div className="nm-inset rounded-2xl p-1 grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={() => setLegsPerPairing(2)}
                  className={`py-2 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    legsPerPairing === 2
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  2 Legs (Home & Away)
                </button>
                <button
                  type="button"
                  onClick={() => setLegsPerPairing(1)}
                  className={`py-2 px-2 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    legsPerPairing === 1
                      ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  1 Leg (Single)
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-indigo-200/60 dark:border-white/10 text-[11px]">
            <span className="font-bold text-indigo-700 dark:text-amber-300">
              {teamSize}v{teamSize} × {legsPerPairing === 2 ? '2 Legs (Home & Away)' : '1 Leg'} ={' '}
              <span className="font-black">{totalMatchesPerTie} Matches per Club Tie</span>
            </span>
            <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
              {groupsSummary}
            </span>
          </div>
        </div>

        {/* Format, Slots, Entry Type */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Stage Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as TournamentFormat)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="group_knockout">Group + Knockout</option>
              <option value="knockout">Direct Knockout</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Club Slots
            </label>
            <select
              value={maxSlots}
              onChange={(e) => setMaxSlots(Number(e.target.value) as 8 | 16 | 32)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value={8}>8 Clubs</option>
              <option value={16}>16 Clubs (4 Groups of 4)</option>
              <option value={32}>32 Clubs (4 Groups of 8)</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Access Type
            </label>
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as TournamentEntryType)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="public">Public (Club Managers)</option>
              <option value="invited">Invited (Key Required)</option>
            </select>
          </div>
        </div>

        {/* Result Upload Authority & Prize Pool */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
              <Upload className="w-3 h-3" />
              Score Upload Type
            </label>
            <select
              value={resultUploadAuthority}
              onChange={(e) => setResultUploadAuthority(e.target.value as ResultUploadAuthority)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="PLAYER">Player / Manager Upload</option>
              <option value="PUBLISHER_ONLY">Only Publisher / Admin</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Prize Pool
            </label>
            <input
              type="text"
              maxLength={60}
              value={prizePool}
              onChange={(e) => setPrizePool(e.target.value)}
              placeholder="e.g., 500 BDT"
              className="w-full h-11 px-3.5 rounded-2xl nm-input text-xs font-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Reward Split
            </label>
            <select
              value={rewardSplit}
              onChange={(e) => setRewardSplit(e.target.value as RewardSplit)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="top_3">Top 3 Winners (1st, 2nd, 3rd)</option>
              <option value="winner_only">Champion Takes All</option>
            </select>
          </div>
        </div>

        {entryType === 'invited' && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="w-3.5 h-3.5" />
              An auto-generated Invite Key (INV-XXXXXX) will lock club registration.
            </span>
            <StatusBadge tone="amber">INV-AUTO</StatusBadge>
          </div>
        )}

        {/* Host Community Contact Links */}
        <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            <Globe className="w-3.5 h-3.5" />
            Support Channels & Admin Contact (Optional)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="url"
              value={messengerLink}
              onChange={(e) => setMessengerLink(e.target.value)}
              placeholder="Facebook / Messenger Group URL"
              className="h-10 px-3 rounded-xl nm-input text-xs"
            />
            <input
              type="url"
              value={whatsappLink}
              onChange={(e) => setWhatsappLink(e.target.value)}
              placeholder="WhatsApp Group URL"
              className="h-10 px-3 rounded-xl nm-input text-xs"
            />
            <input
              type="url"
              value={discordLink}
              onChange={(e) => setDiscordLink(e.target.value)}
              placeholder="Discord Server URL"
              className="h-10 px-3 rounded-xl nm-input text-xs"
            />
            <input
              type="url"
              value={telegramLink}
              onChange={(e) => setTelegramLink(e.target.value)}
              placeholder="Telegram Channel URL"
              className="h-10 px-3 rounded-xl nm-input text-xs"
            />
            <input
              type="url"
              value={otherSocialLink}
              onChange={(e) => setOtherSocialLink(e.target.value)}
              placeholder="Other Official Link / Website"
              className="h-10 px-3 rounded-xl nm-input text-xs sm:col-span-2"
            />
          </div>
          <input
            type="text"
            maxLength={300}
            value={supportNotice}
            onChange={(e) => setSupportNotice(e.target.value)}
            placeholder="Support notice shown inside the Support tab..."
            className="w-full h-10 px-3 rounded-xl nm-input text-xs"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setCreateModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={submitting}>
            <PlusCircle className="w-4 h-4" />
            Launch Club Tournament
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
