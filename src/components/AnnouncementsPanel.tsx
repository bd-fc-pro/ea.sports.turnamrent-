import React, { useState } from 'react';
import { Megaphone, Radio } from 'lucide-react';
import { AnnouncementTone } from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { Button, StatusBadge, SurfaceCard } from './ui/Primitives';

export function AnnouncementsPanel() {
  const { canManageSystem } = useLeague();
  const { announcements, postAnnouncement, toggleAnnouncement } = useTournaments();

  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [tone, setTone] = useState<AnnouncementTone>('live');
  const [posting, setPosting] = useState(false);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) return;
    setPosting(true);
    try {
      await postAnnouncement(title.trim(), body.trim(), tone);
      setTitle('');
      setBody('');
    } finally {
      setPosting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <SurfaceCard className="lg:col-span-5 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-2xl nm-chip-btn flex items-center justify-center text-indigo-600 dark:text-[#ff7a45]">
            <Megaphone className="w-4 h-4" />
          </div>
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Platform Broadcast
            </span>
            <h2 className="text-lg font-black uppercase italic text-slate-900 dark:text-white leading-none">
              Publish Arena Alert
            </h2>
          </div>
        </div>

        <form onSubmit={handlePublish} className="space-y-3.5">
          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Alert Title
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Season 4 Finals Live Tonight"
              className="w-full h-11 px-4 rounded-2xl nm-input text-xs font-bold"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Banner Tone
            </label>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as AnnouncementTone)}
              className="w-full h-11 px-3 rounded-2xl nm-input text-xs font-bold cursor-pointer"
            >
              <option value="live">Live Matchday (Rose)</option>
              <option value="trophy">Championship / Prize (Emerald)</option>
              <option value="warning">Deadline Warning (Amber)</option>
              <option value="info">General Notice (Indigo)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Message
            </label>
            <textarea
              rows={3}
              required
              maxLength={300}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Broadcast schedule updates, deadline reminders, or cup announcements..."
              className="w-full p-3.5 rounded-2xl nm-input text-xs resize-none"
            />
          </div>

          <Button
            type="submit"
            fullWidth
            size="md"
            variant="primary"
            disabled={!canManageSystem || posting}
          >
            <Radio className="w-4 h-4" />
            {canManageSystem ? 'Broadcast Live Banner' : 'Super Admin Only'}
          </Button>
        </form>
      </SurfaceCard>

      <SurfaceCard className="lg:col-span-7 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              Broadcast History
            </span>
            <h2 className="text-lg font-black uppercase italic text-slate-900 dark:text-white">
              Active & Past Banners ({announcements.length})
            </h2>
          </div>
        </div>

        {announcements.length === 0 ? (
          <div className="nm-inset rounded-2xl p-8 text-center text-xs text-slate-400">
            No global announcements published yet.
          </div>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="nm-inset rounded-2xl p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <StatusBadge tone={ann.active ? 'emerald' : 'slate'}>
                      {ann.active ? 'LIVE' : 'ARCHIVED'}
                    </StatusBadge>
                    <span className="text-[10px] font-bold uppercase text-slate-400">
                      {ann.tone}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                    {ann.title}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {ann.body}
                  </div>
                </div>
                {canManageSystem && (
                  <Button
                    size="xs"
                    variant={ann.active ? 'outline' : 'success'}
                    onClick={() => toggleAnnouncement(ann.id, !ann.active)}
                  >
                    {ann.active ? 'Archive' : 'Activate'}
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
