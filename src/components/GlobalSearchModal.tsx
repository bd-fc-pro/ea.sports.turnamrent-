import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Search, Shield, Swords, Trophy, User, X } from 'lucide-react';
import { NavTab } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { formatMoney } from '../utils/leagueEngine';
import { ClubCrest } from './ClubCrest';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectClub: (clubId: string) => void;
  onSelectPlayer: (playerId: string, clubId: string | null) => void;
  onSelectTournament: (tournamentId: string, matchCode?: string) => void;
  onNavigateTab: (tab: NavTab) => void;
}

export function GlobalSearchModal({
  open,
  onClose,
  onSelectClub,
  onSelectPlayer,
  onSelectTournament,
  onNavigateTab,
}: GlobalSearchModalProps) {
  const { state } = useLeague();
  const { allTournaments, myMatches, allClubTies } = useTournaments();
  const [queryText, setQueryText] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQueryText('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const normalized = queryText.trim().toLowerCase();

  const results = useMemo(() => {
    const clubs = state.clubs
      .filter((c) =>
        !normalized
          ? true
          : c.name.toLowerCase().includes(normalized) ||
            c.shortCode.toLowerCase().includes(normalized) ||
            c.managerName.toLowerCase().includes(normalized)
      )
      .slice(0, normalized ? 6 : 4);

    const players = state.players
      .filter((p) =>
        !normalized
          ? true
          : p.name.toLowerCase().includes(normalized) ||
            p.shortName.toLowerCase().includes(normalized) ||
            (p.linkedUid && p.linkedUid.toLowerCase().includes(normalized)) ||
            String(p.ovr).includes(normalized)
      )
      .sort((a, b) => b.ovr - a.ovr)
      .slice(0, normalized ? 8 : 4);

    const tournaments = allTournaments
      .filter((t) =>
        !normalized
          ? true
          : t.title.toLowerCase().includes(normalized) ||
            t.shortCode.toLowerCase().includes(normalized) ||
            t.organizerName.toLowerCase().includes(normalized)
      )
      .slice(0, normalized ? 6 : 3);

    const matchHits = normalized
      ? myMatches
          .filter(
            (m) =>
              m.matchCode.toLowerCase().includes(normalized) ||
              m.homeName.toLowerCase().includes(normalized) ||
              m.awayName.toLowerCase().includes(normalized)
          )
          .slice(0, 5)
      : [];

    const tieHits = normalized
      ? allClubTies
          .filter(
            (t) =>
              t.tieCode.toLowerCase().includes(normalized) ||
              t.homeClubName.toLowerCase().includes(normalized) ||
              t.awayClubName.toLowerCase().includes(normalized)
          )
          .slice(0, 4)
      : [];

    return { clubs, players, tournaments, matchHits, tieHits };
  }, [allClubTies, allTournaments, myMatches, normalized, state.clubs, state.players]);

  if (!open) return null;

  const totalHits =
    results.clubs.length +
    results.players.length +
    results.tournaments.length +
    results.matchHits.length +
    results.tieHits.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-14 sm:pt-20 bg-slate-950/65 backdrop-blur-md animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global quick search"
    >
      <div
        className="w-full max-w-2xl nm-card rounded-[28px] overflow-hidden shadow-2xl border border-slate-200/80 dark:border-white/12"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-white/10">
          <Search className="w-5 h-5 text-indigo-600 dark:text-[#ff7a45] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Search players, clubs, tournaments (BDFP...), or match IDs (M-...)"
            className="w-full bg-transparent text-sm sm:text-base font-bold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="w-9 h-9 rounded-xl nm-chip-btn flex items-center justify-center text-slate-500 dark:text-slate-300 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Results Scroll Body */}
        <div className="max-h-[70vh] overflow-y-auto p-4 space-y-5">
          {totalHits === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <p className="text-sm font-black uppercase tracking-tight text-slate-700 dark:text-slate-200">
                No Matches Found
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Try another player IGN, club code (MUN, RMA, PSG), tournament ID, or match code.
              </p>
            </div>
          ) : (
            <>
              {/* Tournaments */}
              {results.tournaments.length > 0 && (
                <div className="space-y-2">
                  <div className="px-2 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-amber-500" />
                      Tournaments
                    </span>
                    <span>{results.tournaments.length}</span>
                  </div>
                  <div className="space-y-1.5">
                    {results.tournaments.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => {
                          onSelectTournament(t.id);
                          onClose();
                        }}
                        className="w-full px-3.5 py-2.5 rounded-2xl nm-inset hover:bg-indigo-500/10 dark:hover:bg-white/[0.06] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                            {t.title}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                            {t.shortCode} · {t.status} · {t.registeredCount}/{t.maxSlots} Clubs
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Clubs */}
              {results.clubs.length > 0 && (
                <div className="space-y-2">
                  <div className="px-2 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-indigo-500 dark:text-[#ff7a45]" />
                      Clubs
                    </span>
                    <span>{results.clubs.length}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {results.clubs.map((club) => (
                      <button
                        key={club.id}
                        type="button"
                        onClick={() => {
                          onSelectClub(club.id);
                          onClose();
                        }}
                        className="px-3.5 py-2.5 rounded-2xl nm-inset hover:bg-indigo-500/10 dark:hover:bg-white/[0.06] flex items-center gap-3 text-left transition-colors cursor-pointer"
                      >
                        <ClubCrest
                          shortCode={club.shortCode}
                          accentColor={club.accentColor}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {club.name}
                          </div>
                          <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
                            {club.points} Pts · {formatMoney(club.budget)}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Players */}
              {results.players.length > 0 && (
                <div className="space-y-2">
                  <div className="px-2 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-emerald-500" />
                      Players
                    </span>
                    <span>{results.players.length}</span>
                  </div>
                  <div className="space-y-1.5">
                    {results.players.map((p) => {
                      const club = p.clubId ? state.clubs.find((c) => c.id === p.clubId) : null;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onSelectPlayer(p.id, p.clubId);
                            onClose();
                          }}
                          className="w-full px-3.5 py-2.5 rounded-2xl nm-inset hover:bg-indigo-500/10 dark:hover:bg-white/[0.06] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-sky-500 dark:from-[#ff7a45] dark:to-[#ec4899] text-white font-mono text-xs font-black flex items-center justify-center shrink-0 tabular-nums">
                              {p.ovr}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
                                {p.name}
                              </div>
                              <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                                {club ? club.name : 'Free Agent'} · {p.winRate ?? 50}% WR · {p.goals} Goals
                              </div>
                            </div>
                          </div>
                          <span className="font-mono text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                            {formatMoney(p.marketValue)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Match Codes */}
              {(results.matchHits.length > 0 || results.tieHits.length > 0) && (
                <div className="space-y-2">
                  <div className="px-2 flex items-center justify-between text-[10px] font-black uppercase tracking-widest text-slate-400">
                    <span className="inline-flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-rose-500" />
                      Matches & Club Ties
                    </span>
                    <span>{results.matchHits.length + results.tieHits.length}</span>
                  </div>
                  <div className="space-y-1.5">
                    {results.matchHits.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          onSelectTournament(m.tournamentId, m.matchCode);
                          onClose();
                        }}
                        className="w-full px-3.5 py-2.5 rounded-2xl nm-inset hover:bg-indigo-500/10 dark:hover:bg-white/[0.06] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {m.homeName} vs {m.awayName}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                            {m.matchCode} · {m.stage} · {m.status.toUpperCase()}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                    {results.tieHits.map((tie) => (
                      <button
                        key={tie.id}
                        type="button"
                        onClick={() => {
                          onNavigateTab('my-matches');
                          onClose();
                        }}
                        className="w-full px-3.5 py-2.5 rounded-2xl nm-inset hover:bg-indigo-500/10 dark:hover:bg-white/[0.06] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {tie.homeClubName} vs {tie.awayClubName}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                            {tie.tieCode} · MD {tie.matchday} · {tie.status}
                          </div>
                        </div>
                        <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-[10.5px] font-bold text-slate-400">
          <span>Quick Navigation across BD FC PRO Arena</span>
          <span className="font-mono hidden sm:inline">ESC to close · Ctrl+K to open</span>
        </div>
      </div>
    </div>
  );
}
