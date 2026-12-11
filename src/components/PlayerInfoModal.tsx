import React from 'react';
import { Copy, ExternalLink, MessageCircle, Shield, Trophy } from 'lucide-react';
import {
  formatWhatsAppHref,
  getClubPreset,
  TournamentRegistrationRecord,
} from '../types/tournament';
import { useLeague } from '../context/LeagueContext';
import { ClubCrest } from './ClubCrest';
import { Button, ModalShell, StatusBadge } from './ui/Primitives';

interface PlayerInfoModalProps {
  player: TournamentRegistrationRecord | null;
  onClose: () => void;
}

export function PlayerInfoModal({ player, onClose }: PlayerInfoModalProps) {
  const { pushToast } = useLeague();
  if (!player) return null;

  const preset = getClubPreset(player.clubId);
  const waHref = formatWhatsAppHref(player.whatsappNumber);

  const handleCopyUid = () => {
    navigator.clipboard?.writeText(player.inGameUID).catch(() => {});
    pushToast('info', `Copied UID: ${player.inGameUID}`);
  };

  return (
    <ModalShell
      open={Boolean(player)}
      onClose={onClose}
      title="Player Match Card"
      subtitle="Verified FC Mobile competitive identity & H2H contact details."
      maxWidthClass="max-w-sm"
    >
      <div className="space-y-4">
        <div className="nm-inset rounded-2xl p-4 flex items-center gap-3.5">
          <ClubCrest
            shortCode={preset.shortCode}
            accentColor={preset.accentColor}
            size="lg"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-black uppercase italic tracking-tight text-slate-900 dark:text-white truncate">
                {player.inGameName}
              </h3>
            </div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
              {preset.name}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <StatusBadge tone="amber">
                <Trophy className="w-3 h-3" />
                {player.ovr} OVR
              </StatusBadge>
              {player.groupName && (
                <StatusBadge tone="indigo">Group {player.groupName}</StatusBadge>
              )}
            </div>
          </div>
        </div>

        <div className="nm-inset rounded-2xl px-4 py-3 flex items-center justify-between gap-2">
          <div>
            <div className="text-[9.5px] font-black uppercase tracking-widest text-slate-400">
              FC Mobile UID
            </div>
            <div className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
              {player.inGameUID}
            </div>
          </div>
          <Button size="xs" variant="secondary" onClick={handleCopyUid}>
            <Copy className="w-3 h-3" />
            Copy UID
          </Button>
        </div>

        <div className="space-y-2">
          <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">
            Direct H2H Coordination
          </div>
          <div className="grid grid-cols-1 gap-2">
            {player.fbUrl ? (
              <a
                href={player.fbUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-2xl bg-indigo-600 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-between hover:brightness-110 transition-all"
              >
                <span className="inline-flex items-center gap-2">
                  <Shield className="w-4 h-4" />
                  Facebook / Messenger
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : null}

            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 rounded-2xl bg-emerald-600 text-white text-xs font-black uppercase tracking-wider inline-flex items-center justify-between hover:brightness-110 transition-all"
              >
                <span className="inline-flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp ({player.whatsappNumber})
                </span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : null}

            {!player.fbUrl && !waHref && (
              <div className="nm-inset rounded-2xl p-3 text-xs text-slate-500 dark:text-slate-400 text-center">
                Player has not added Facebook or WhatsApp contact links yet.
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalShell>
  );
}
