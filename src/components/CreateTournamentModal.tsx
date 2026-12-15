import React, { useEffect, useState } from 'react';
import { Globe, Lock, PlusCircle, Shield, Trophy } from 'lucide-react';
import {
  COMPETITION_PRESETS,
  CompetitionCategory,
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
  const { authUser, userProfile, activeShard } = useLeague();
  const { createModalOpen, setCreateModalOpen, createTournament } = useTournaments();

  const [mode, setMode] = useState<'official' | 'sandbox'>(authUser ? 'official' : 'sandbox');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [organizerName, setOrganizerName] = useState('');
  const [competitionType, setCompetitionType] = useState<CompetitionCategory>('PREMIER_LEAGUE');
  const [teamSize, setTeamSize] = useState<TeamFormatSize>(5);
  const [format, setFormat] = useState<TournamentFormat>('group_knockout');
  const [maxSlots, setMaxSlots] = useState<8 | 16 | 32>(16);
  const [entryType, setEntryType] = useState<TournamentEntryType>('public');
  const [prizePool, setPrizePool] = useState('5,000 BDT');
  const [rewardSplit, setRewardSplit] = useState<RewardSplit>('winner_only');
  const [messengerLink, setMessengerLink] = useState('');
  const [whatsappLink, setWhatsappLink] = useState('');
  const [discordLink, setDiscordLink] = useState('');
  const [telegramLink, setTelegramLink] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!createModalOpen) return;
    setMode(authUser ? 'official' : 'sandbox');
    setOrganizerName(
      userProfile?.leagueName || userProfile?.inGameName || authUser?.displayName || 'BD Club Host'
    );
    setMessengerLink(userProfile?.leagueMessengerGroupLink || '');
  }, [authUser, createModalOpen, userProfile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await createTournament({
        title: title.trim(),
        description: description.trim(),
        organizerName: organizerName.trim() || 'Club Host',
        format,
        competitionType,
        teamSize,
        maxSlots,
        entryType,
        prizePool: prizePool.trim(),
        rewardSplit,
        messengerLink: messengerLink.trim() || undefined,
        whatsappLink: whatsappLink.trim() || undefined,
        discordLink: discordLink.trim() || undefined,
        telegramLink: telegramLink.trim() || undefined,
        isSandbox: mode === 'sandbox' || !authUser,
      });
      setTitle('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={createModalOpen}
      onClose={() => setCreateModalOpen(false)}
      title="Launch H2H Tournament"
      subtitle="Host an Official Cloud Cup or test brackets instantly in Sandbox Mode."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 max-h-[76vh] overflow-y-auto pr-1">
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
            Official ({activeShard.name})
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Tournament Title *
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., BD FC PRO Monsoon Cup"
              className="w-full h-12 px-4 rounded-2xl nm-input text-sm font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Organizer / League Name *
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={organizerName}
              onChange={(e) => setOrganizerName(e.target.value)}
              placeholder="e.g., Dhaka Titans Federation"
              className="w-full h-12 px-4 rounded-2xl nm-input text-sm font-bold"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            Rules & Schedule Note
          </label>
          <textarea
            rows={2}
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Match rules, OVR cap, extra-time/penalties guidelines..."
            className="w-full p-3.5 rounded-2xl nm-input text-xs font-medium resize-none"
          />
        </div>

        {/* Competition Type & Team Format (4v4 - 7v7) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Competition League / Cup
            </label>
            <select
              value={competitionType}
              onChange={(e) => setCompetitionType(e.target.value as CompetitionCategory)}
              className="w-full h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              {COMPETITION_PRESETS.map((comp) => (
                <option key={comp.id} value={comp.id}>
                  {comp.label} ({comp.shortLabel})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Team Match Format (7-Player Squad)
            </label>
            <div className="nm-inset rounded-2xl p-1 grid grid-cols-4 gap-1">
              {TEAM_FORMATS.map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setTeamSize(sz)}
                  className={`py-2.5 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                    teamSize === sz
                      ? 'bg-indigo-600 dark:bg-[#ff7a45] text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {sz}v{sz}
                </button>
              ))}
            </div>
            <p className="text-[10px] text-slate-400">
              {teamSize} Active starters + {7 - teamSize} bench reserve{7 - teamSize === 1 ? '' : 's'} per club.
            </p>
          </div>
        </div>

        {/* Format, Slots, Entry Type */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Format
            </label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as TournamentFormat)}
              className="w-full h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="group_knockout">Group + Knockout</option>
              <option value="knockout">Direct Knockout</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Player / Club Slots
            </label>
            <select
              value={maxSlots}
              onChange={(e) => setMaxSlots(Number(e.target.value) as 8 | 16 | 32)}
              className="w-full h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value={8}>8 Entries</option>
              <option value={16}>16 Entries</option>
              <option value={32}>32 Entries</option>
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Access Type
            </label>
            <select
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as TournamentEntryType)}
              className="w-full h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="public">Public Open</option>
              <option value="invited">Invited (Key Required)</option>
            </select>
          </div>
        </div>

        {entryType === 'invited' && (
          <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="w-3.5 h-3.5" />
              An auto-generated Invite Key (INV-XXXXXX) will lock player registration.
            </span>
            <StatusBadge tone="amber">INV-AUTO</StatusBadge>
          </div>
        )}

        {/* Prize Pool & Split */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Prize Pool (Optional)
            </label>
            <input
              type="text"
              maxLength={60}
              value={prizePool}
              onChange={(e) => setPrizePool(e.target.value)}
              placeholder="e.g., 5,000 BDT / $50 USDT"
              className="w-full h-12 px-4 rounded-2xl nm-input text-xs font-mono font-bold"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Reward Distribution
            </label>
            <select
              value={rewardSplit}
              onChange={(e) => setRewardSplit(e.target.value as RewardSplit)}
              className="w-full h-12 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="winner_only">Champion Winner Takes All</option>
              <option value="top_3">Top 3 Podium (1st / 2nd / 3rd)</option>
            </select>
          </div>
        </div>

        {/* Host Community Contact Links */}
        <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
            <Globe className="w-3.5 h-3.5" />
            Host Support & Group Links (Optional)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="url"
              value={messengerLink}
              onChange={(e) => setMessengerLink(e.target.value)}
              placeholder="Messenger Group URL"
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
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <Button variant="outline" size="sm" onClick={() => setCreateModalOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" size="md" disabled={submitting}>
            <PlusCircle className="w-4 h-4" />
            Launch Tournament
          </Button>
        </div>
      </form>
    </ModalShell>
  );
}
