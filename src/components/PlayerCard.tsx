import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Camera, Crown, Link2, Loader2, Tag, Trash2, Upload } from 'lucide-react';
import { Club, Player, Position } from '../types/league';
import { formatMoney } from '../utils/leagueEngine';
import { useLeague } from '../context/LeagueContext';
import { processPlayerPortraitFile } from '../utils/imageUpload';
import { ClubCrest } from './ClubCrest';
import { Button, ModalShell } from './ui/Primitives';

interface PlayerCardProps {
  player: Player;
  club?: Club | null;
  isCaptain?: boolean;
  isBench?: boolean;
  compact?: boolean;
  actions?: React.ReactNode;
}

type StatTab = 'DEFENCE' | 'DISTRIBUTION' | 'ATTACK' | 'VALUE';

const STAT_TABS: StatTab[] = ['DEFENCE', 'DISTRIBUTION', 'ATTACK', 'VALUE'];

const POSITION_FULL_NAME: Record<Position, string> = {
  ATT: 'Forward',
  MID: 'Midfielder',
  DEF: 'Defender',
  GK: 'Goalkeeper',
};

const PITCH_DOT_COORDS: Record<Position, { cx: number; cy: number }> = {
  ATT: { cx: 80, cy: 29 },
  MID: { cx: 50, cy: 29 },
  DEF: { cx: 24, cy: 29 },
  GK: { cx: 10, cy: 29 },
};

function defaultTabForPosition(position: Position): StatTab {
  if (position === 'ATT') return 'ATTACK';
  if (position === 'MID') return 'DISTRIBUTION';
  return 'DEFENCE';
}

function splitPlayerName(fullName: string, shortName: string): { upper: string; primary: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return {
      upper: parts.slice(0, -1).join(' '),
      primary: parts[parts.length - 1],
    };
  }
  return {
    upper: shortName,
    primary: fullName,
  };
}

function clampPct(value: number): number {
  return Math.max(8, Math.min(98, Math.round(value)));
}

function padTwo(value: number): string {
  return String(Math.max(0, Math.round(value))).padStart(2, '0');
}

interface RadialGaugeProps {
  valueLabel: string;
  caption: string;
  percent: number;
  gradientId: string;
}

function RadialGauge({ valueLabel, caption, percent, gradientId }: RadialGaugeProps) {
  const radius = 29;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(6, Math.min(100, percent));
  const strokeDashoffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center gap-1.5">
      <div className="relative w-[72px] h-[72px] flex items-center justify-center">
        <svg viewBox="0 0 72 72" className="w-full h-full -rotate-90" aria-hidden="true">
          <defs>
            <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#67e8f9" />
              <stop offset="55%" stopColor="#38bdf8" />
              <stop offset="100%" stopColor="#2563eb" />
            </linearGradient>
          </defs>
          <circle
            cx="36"
            cy="36"
            r={radius - 6}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
            strokeDasharray="2 4"
          />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="6"
          />
          <circle
            cx="36"
            cy="36"
            r={radius}
            fill="none"
            stroke={`url(#${gradientId})`}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset] duration-500 ease-out"
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-[13px] font-bold tabular-nums text-white tracking-tight">
          {valueLabel}
        </span>
      </div>
      <span className="text-[9.5px] font-medium text-sky-100/75 text-center leading-tight">
        {caption}
      </span>
    </div>
  );
}

export function PlayerCard({
  player,
  club,
  isCaptain = false,
  isBench = false,
  compact = false,
  actions,
}: PlayerCardProps) {
  const uid = useId().replace(/:/g, '');
  const { canManageTournaments, updatePlayerPhoto, pushToast } = useLeague();

  const [activeTab, setActiveTab] = useState<StatTab>(() => defaultTabForPosition(player.position));
  const [photoFailed, setPhotoFailed] = useState(false);
  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(player.photoUrl || '');
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPhotoFailed(false);
    setUrlInput(player.photoUrl || '');
  }, [player.photoUrl]);

  const nameParts = useMemo(
    () => splitPlayerName(player.name, player.shortName),
    [player.name, player.shortName]
  );

  const delta = Math.round(player.marketValue - player.baseValue);
  const dot = PITCH_DOT_COORDS[player.position];
  const kitAccent = club?.accentColor || '#2563eb';
  const showPhoto = Boolean(player.photoUrl && !photoFailed);

  const tabMetrics = useMemo(() => {
    const matches = Math.max(1, player.matchesPlayed);
    const goalsPerMatch = player.goals / matches;
    const minsPerGoal = player.goals > 0 ? Math.max(18, Math.round((matches * 90) / player.goals)) : 90;
    const growthPct =
      player.baseValue > 0
        ? Math.round(((player.marketValue - player.baseValue) / player.baseValue) * 100)
        : 0;

    const attackRate =
      player.position === 'ATT'
        ? clampPct(player.ovr * 0.62 + player.goals * 4.5)
        : player.position === 'MID'
        ? clampPct(player.ovr * 0.52 + player.goals * 4)
        : clampPct(player.ovr * 0.34 + player.goals * 3.5);

    const passRating =
      player.position === 'MID'
        ? clampPct(player.ovr * 0.96)
        : player.position === 'ATT'
        ? clampPct(player.ovr * 0.87)
        : clampPct(player.ovr * 0.84);

    const defIndex =
      player.position === 'DEF' || player.position === 'GK'
        ? clampPct(player.ovr * 0.96)
        : player.position === 'MID'
        ? clampPct(player.ovr * 0.72)
        : clampPct(player.ovr * 0.44);

    const ovrPct = clampPct(player.ovr);

    if (activeTab === 'ATTACK') {
      return {
        gauges: [
          {
            valueLabel: player.goals > 0 ? `${minsPerGoal}` : `${player.ovr}`,
            caption: player.goals > 0 ? 'mins per goal' : 'attack rating',
            percent: attackRate,
          },
          {
            valueLabel: `${clampPct(player.goals > 0 ? 22 + goalsPerMatch * 36 : player.ovr * 0.42)}%`,
            caption: 'conversion rate',
            percent: clampPct(player.goals > 0 ? 22 + goalsPerMatch * 36 : player.ovr * 0.42),
          },
        ],
        bottomStats: [
          { value: padTwo(player.goals), label: 'season goals' },
          { value: padTwo(player.matchesPlayed), label: 'matches played' },
          {
            value: delta >= 0 ? `+${formatMoney(delta)}` : `-${formatMoney(Math.abs(delta))}`,
            label: 'value change',
          },
        ],
      };
    }

    if (activeTab === 'DISTRIBUTION') {
      return {
        gauges: [
          {
            valueLabel: `${passRating}%`,
            caption: 'pass accuracy',
            percent: passRating,
          },
          {
            valueLabel: `${clampPct(player.ovr * 0.88 + (isCaptain ? 6 : 0))}%`,
            caption: 'linkup index',
            percent: clampPct(player.ovr * 0.88 + (isCaptain ? 6 : 0)),
          },
        ],
        bottomStats: [
          { value: `${player.ovr}`, label: 'overall rating' },
          { value: player.tier, label: 'card tier' },
          { value: isCaptain ? '1.5x' : '1.0x', label: 'goal boost' },
        ],
      };
    }

    if (activeTab === 'DEFENCE') {
      return {
        gauges: [
          {
            valueLabel: `${defIndex}%`,
            caption: player.position === 'GK' ? 'save command' : 'duel strength',
            percent: defIndex,
          },
          {
            valueLabel: `${clampPct(defIndex * 0.9 + matches * 1.4)}%`,
            caption: 'tactical shape',
            percent: clampPct(defIndex * 0.9 + matches * 1.4),
          },
        ],
        bottomStats: [
          { value: player.position, label: 'pitch zone' },
          { value: padTwo(player.matchesPlayed), label: 'appearances' },
          { value: isBench ? 'RES' : 'XI', label: isBench ? 'bench role' : 'active five' },
        ],
      };
    }

    return {
      gauges: [
        {
          valueLabel: `${ovrPct}`,
          caption: 'ovr index',
          percent: ovrPct,
        },
        {
          valueLabel: `${growthPct >= 0 ? '+' : ''}${growthPct}%`,
          caption: 'market delta',
          percent: clampPct(50 + growthPct),
        },
      ],
      bottomStats: [
        { value: formatMoney(player.marketValue), label: 'market value' },
        { value: formatMoney(player.baseValue), label: 'base value' },
        {
          value:
            player.listedForSale && player.askingPrice
              ? formatMoney(player.askingPrice)
              : isCaptain
              ? 'CAP'
              : 'HOLD',
          label: player.listedForSale && player.askingPrice ? 'asking price' : 'contract status',
        },
      ],
    };
  }, [activeTab, delta, isBench, isCaptain, player]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setPhotoError(null);
    setUploading(true);
    try {
      const dataUri = await processPlayerPortraitFile(file);
      const res = updatePlayerPhoto(player.id, dataUri);
      if (res.ok) {
        setPhotoFailed(false);
        setPhotoModalOpen(false);
      } else {
        setPhotoError(res.message);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process image.';
      setPhotoError(msg);
      pushToast('error', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setPhotoError(null);
    const trimmed = urlInput.trim();
    if (!trimmed) {
      updatePlayerPhoto(player.id, null);
      setPhotoModalOpen(false);
      return;
    }
    const res = updatePlayerPhoto(player.id, trimmed);
    if (res.ok) {
      setPhotoFailed(false);
      setPhotoModalOpen(false);
    } else {
      setPhotoError(res.message);
    }
  };

  return (
    <>
      <motion.article
        whileHover={{ y: -3 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className={`group relative rounded-[1.75rem] overflow-hidden border bg-[#091845] flex flex-col sm:flex-row ${
          isCaptain
            ? 'border-amber-400/75 shadow-[0_22px_48px_-14px_rgba(245,158,11,0.34)]'
            : 'border-sky-400/35 shadow-[0_22px_48px_-14px_rgba(7,19,54,0.68)]'
        }`}
      >
        {/* LEFT/TOP WHITE STUDIO PORTRAIT COLUMN */}
        <div className="sm:w-[34%] shrink-0 bg-gradient-to-br from-white via-[#f7f9fc] to-[#e9eef6] text-slate-900 relative flex flex-row sm:flex-col justify-between overflow-hidden border-b sm:border-b-0 sm:border-r border-slate-200/80 min-h-[144px] sm:min-h-[296px]">
          {/* Subtle Architectural Studio Grid Lines */}
          <svg
            viewBox="0 0 200 320"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.45]"
            aria-hidden="true"
          >
            <line x1="0" y1="78" x2="200" y2="38" stroke="#cbd5e1" strokeOpacity="0.35" strokeWidth="1" />
            <line x1="0" y1="220" x2="200" y2="140" stroke="#cbd5e1" strokeOpacity="0.3" strokeWidth="1" />
            <circle cx="150" cy="250" r="95" fill={kitAccent} fillOpacity="0.06" />
          </svg>

          {/* Left/Top Metadata + Admin Photo Action */}
          <div className="relative z-10 flex-1 sm:flex-none p-3.5 sm:p-4 flex flex-col justify-between sm:justify-start gap-2.5 min-w-0">
            <div className="flex items-center gap-2.5">
              <ClubCrest
                shortCode={club?.shortCode || 'FA'}
                accentColor={kitAccent}
                clubId={club?.id}
                size="sm"
              />
              <div className="w-px h-7 bg-slate-300/90 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[8.5px] font-black uppercase tracking-wider leading-[1.2] text-slate-900 line-clamp-2">
                  {club ? club.name : 'BD FC PRO · FREE AGENT'}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] font-bold tracking-tight">
                {isCaptain ? (
                  <span className="inline-flex items-center gap-1 text-amber-600">
                    <Crown className="w-3 h-3 shrink-0" />
                    Captain [C]
                  </span>
                ) : isBench ? (
                  <span className="text-slate-600">Bench Reserve</span>
                ) : (
                  <span className="text-sky-700">
                    {club ? 'Matchday Starter' : 'Available Agent'}
                  </span>
                )}
                {player.listedForSale && (
                  <span className="inline-flex items-center gap-0.5 text-rose-600">
                    <Tag className="w-2.5 h-2.5" />
                    Listed
                  </span>
                )}
                {player.clubId === null && player.signingMode === 'FIXED' && (
                  <span className="inline-flex items-center gap-0.5 text-emerald-700">
                    <Tag className="w-2.5 h-2.5" />
                    Fixed {formatMoney(player.fixedPrice || player.marketValue)}
                  </span>
                )}
                {player.clubId === null && player.signingMode === 'AUCTION' && (
                  <span className="inline-flex items-center gap-0.5 text-amber-600">
                    Auction Pool
                  </span>
                )}
              </div>

              {canManageTournaments && (
                <button
                  type="button"
                  onClick={() => {
                    setPhotoError(null);
                    setUrlInput(player.photoUrl || '');
                    setPhotoModalOpen(true);
                  }}
                  aria-label={`Upload or change portrait for ${player.name}`}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-300/90 bg-white/90 text-[9.5px] font-bold text-slate-700 hover:border-sky-500 hover:text-sky-700 shadow-xs transition-colors cursor-pointer min-h-[28px]"
                >
                  <Camera className="w-3 h-3 shrink-0" />
                  <span>{showPhoto ? 'Edit Photo' : 'Upload Photo'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Portrait Zone: Real Uploaded Image OR Pro Broadcast Kit Silhouette */}
          <div
            className={`relative z-10 w-[132px] sm:w-full ${
              compact ? 'h-[144px] sm:h-[205px]' : 'h-[150px] sm:h-[220px]'
            } shrink-0 sm:mt-auto flex items-end justify-center overflow-hidden select-none`}
          >
            {showPhoto ? (
              <>
                <img
                  src={player.photoUrl!}
                  alt={`${player.name} portrait`}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                  className="w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-900/20 to-transparent"
                />
              </>
            ) : (
              <svg
                viewBox="0 0 220 230"
                className="w-full h-full object-contain drop-shadow-[0_14px_20px_rgba(15,23,42,0.22)]"
                preserveAspectRatio="xMidYMax meet"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={`jerseyBody-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#162d66" />
                    <stop offset="55%" stopColor="#0f1f4a" />
                    <stop offset="100%" stopColor="#08122d" />
                  </linearGradient>
                  <linearGradient id={`sleeveAccent-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={kitAccent} />
                    <stop offset="100%" stopColor="#1e40af" />
                  </linearGradient>
                  <linearGradient id={`silhouetteTone-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#94a3b8" />
                    <stop offset="100%" stopColor="#64748b" />
                  </linearGradient>
                </defs>

                {/* Subtle Floor Spotlight */}
                <ellipse cx="110" cy="216" rx="76" ry="18" fill={kitAccent} fillOpacity="0.14" />

                {/* Sculpted Athletic Head & Jawline Silhouette */}
                <path
                  d="M89 48 C89 29, 131 29, 131 48 C131 62, 124 74, 110 76 C96 74, 89 62, 89 48 Z"
                  fill={`url(#silhouetteTone-${uid})`}
                />
                <path
                  d="M90 42 C92 27, 128 26, 130 42 C123 36, 97 36, 90 42 Z"
                  fill="#475569"
                />
                <path d="M98 71 H122 V94 C114 101 106 101 98 94 Z" fill={`url(#silhouetteTone-${uid})`} />

                {/* Athletic Shoulders & Sleeves */}
                <path
                  d="M62 96 L18 134 L28 190 L58 184 L62 138 Z"
                  fill={`url(#sleeveAccent-${uid})`}
                />
                <path
                  d="M158 96 L202 134 L192 190 L162 184 L158 138 Z"
                  fill={`url(#sleeveAccent-${uid})`}
                />

                {/* Tailored Torso & Diagonal Kit Weave */}
                <path
                  d="M62 96 L94 84 C104 99 116 99 126 84 L158 96 L166 230 H54 Z"
                  fill={`url(#jerseyBody-${uid})`}
                />
                <path
                  d="M62 142 L158 106 L160 124 L60 160 Z"
                  fill={kitAccent}
                  fillOpacity="0.22"
                />

                {/* Crisp V-Collar & Sleeve Cuffs */}
                <path
                  d="M92 85 L110 105 L128 85"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.88"
                  strokeWidth="4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path d="M25 182 L58 176" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="3.5" />
                <path d="M195 182 L162 176" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="3.5" />

                {/* Club Crest Accent + Bold Chest OVR */}
                <circle cx="137" cy="134" r="10.5" fill={kitAccent} />
                <circle cx="137" cy="134" r="6" fill="#ffffff" fillOpacity="0.92" />
                <text
                  x="76"
                  y="157"
                  fill="#ffffff"
                  fillOpacity="0.95"
                  fontSize="30"
                  fontWeight="900"
                  fontFamily="ui-monospace, monospace"
                  letterSpacing="-1.5"
                >
                  {player.ovr}
                </text>
              </svg>
            )}
          </div>

          {/* Subtle Vertical Seam Shadow into Royal-Blue Panel */}
          <div
            aria-hidden="true"
            className="hidden sm:block pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-l from-slate-900/12 to-transparent z-20"
          />
        </div>

        {/* RIGHT/BOTTOM DEEP ROYAL-BLUE ANALYTICS PANEL */}
        <div className="relative flex-1 min-w-0 bg-gradient-to-br from-[#2155d6] via-[#133282] to-[#071336] text-white p-4 sm:p-5 flex flex-col justify-between overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(56,189,248,0.18),transparent_58%)]"
          />

          <div className="relative z-10">
            {/* Top Header: Split Name + OVR Badge + Pitch Mini-Map */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="text-[11px] sm:text-xs font-light tracking-[0.22em] uppercase text-sky-100/80 truncate">
                    {nameParts.upper}
                  </span>
                  <span
                    className="text-[11px] font-mono font-semibold tracking-wider text-sky-100 border border-white/20 bg-white/[0.06] px-1.5 py-0.5 rounded-md tabular-nums shrink-0"
                    title="Player Overall Rating"
                  >
                    {player.ovr}
                  </span>
                </div>
                <h3 className="text-[23px] sm:text-[26px] font-black uppercase tracking-tight leading-[1.04] text-white truncate mt-1">
                  {nameParts.primary}
                </h3>
              </div>

              {/* Minimal Wireframe Pitch Mini-Map */}
              <svg
                viewBox="0 0 100 58"
                className="w-[74px] h-[44px] sm:w-[84px] sm:h-[50px] shrink-0"
                aria-label={`Position zone: ${POSITION_FULL_NAME[player.position]}`}
              >
                <rect
                  x="2"
                  y="2"
                  width="96"
                  height="54"
                  rx="2"
                  fill="rgba(255,255,255,0.02)"
                  stroke="rgba(255,255,255,0.24)"
                  strokeWidth="1.2"
                />
                <line x1="50" y1="2" x2="50" y2="56" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                <circle cx="50" cy="29" r="9" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                <rect x="2" y="14" width="14" height="30" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                <rect x="84" y="14" width="14" height="30" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
                <rect x="2" y="21" width="5" height="16" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                <rect x="93" y="21" width="5" height="16" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
                <circle cx={dot.cx} cy={dot.cy} r="7" fill="#38bdf8" fillOpacity="0.25" />
                <circle cx={dot.cx} cy={dot.cy} r="3" fill="#ffffff" />
              </svg>
            </div>

            {/* 3-Column Bio Strip */}
            <div className="grid grid-cols-3 gap-2.5 pt-3 pb-3 border-b border-white/12">
              <div className="min-w-0">
                <div className="text-[9px] font-medium text-sky-200/60 lowercase tracking-wide">
                  club / nation
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-white truncate mt-0.5">
                  {club ? club.shortCode : 'Free'} · {player.nationality}
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[9px] font-medium text-sky-200/60 lowercase tracking-wide">
                  position
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-white truncate mt-0.5">
                  {POSITION_FULL_NAME[player.position]}
                </div>
              </div>

              <div className="min-w-0">
                <div className="text-[9px] font-medium text-sky-200/60 lowercase tracking-wide">
                  market value
                </div>
                <div className="text-[11px] sm:text-xs font-semibold text-white tabular-nums truncate mt-0.5">
                  {formatMoney(player.marketValue)}
                </div>
              </div>
            </div>

            {/* Interactive Category Tabs + Dual Donut Gauges + Bottom 3-Stat Breakdown */}
            <div className="grid grid-cols-12 border-b border-white/12">
              <div
                role="tablist"
                aria-label={`${player.name} stat categories`}
                className="col-span-4 py-3 pr-2 border-r border-white/12 flex flex-col justify-center gap-1.5"
              >
                {STAT_TABS.map((tab) => {
                  const isActive = activeTab === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setActiveTab(tab)}
                      className={`group/tab flex items-center gap-1.5 text-left text-[9px] sm:text-[10px] tracking-[0.13em] uppercase transition-colors cursor-pointer min-h-[26px] rounded focus-visible:outline-2 focus-visible:outline-sky-300 ${
                        isActive
                          ? 'font-bold text-white'
                          : 'font-medium text-sky-200/45 hover:text-sky-100/85'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-0.5 h-3 rounded-full transition-opacity shrink-0 ${
                          isActive ? 'bg-sky-300 opacity-100' : 'opacity-0'
                        }`}
                      />
                      <span className="truncate">{tab}</span>
                    </button>
                  );
                })}
              </div>

              <div className="col-span-8 flex flex-col">
                <div className="grid grid-cols-2 gap-2 py-3 pl-3 border-b border-white/12">
                  {tabMetrics.gauges.map((gauge, index) => (
                    <RadialGauge
                      key={`${activeTab}-gauge-${index}`}
                      valueLabel={gauge.valueLabel}
                      caption={gauge.caption}
                      percent={gauge.percent}
                      gradientId={`ring-${uid}-${index}`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 pb-3 pl-3">
                  {tabMetrics.bottomStats.map((stat, index) => (
                    <div key={`${activeTab}-stat-${index}`} className="min-w-0">
                      <div className="text-base sm:text-lg font-medium tabular-nums text-white leading-none truncate">
                        {stat.value}
                      </div>
                      <div className="text-[8.5px] sm:text-[9px] font-medium text-sky-200/65 lowercase leading-tight mt-1 truncate">
                        {stat.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Actions Footer */}
          {actions && (
            <div className="royal-card-actions relative z-10 pt-3 flex flex-wrap gap-2">
              {actions}
            </div>
          )}
        </div>
      </motion.article>

      {/* Admin Portrait Upload Modal */}
      {canManageTournaments && (
        <ModalShell
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          title={`Player Portrait · ${player.shortName}`}
          subtitle="Upload a portrait file from your device or paste an HTTPS image URL."
        >
          <div className="space-y-4">
            <div className="flex items-center gap-4">
              <div className="w-24 h-28 rounded-2xl overflow-hidden bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/15 shrink-0 flex items-center justify-center">
                {showPhoto ? (
                  <img
                    src={player.photoUrl!}
                    alt={player.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <Camera className="w-7 h-7 text-slate-400" />
                )}
              </div>

              <div className="flex-1 space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={uploading}
                  onClick={() => fileInputRef.current?.click()}
                  fullWidth
                >
                  {uploading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  {uploading ? 'Optimizing Portrait...' : 'Choose Image File'}
                </Button>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  PNG, JPG, or WebP. Automatically cropped & compressed for fast sync.
                </p>
              </div>
            </div>

            <form onSubmit={handleSaveUrl} className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/10">
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Or Paste Image URL (HTTPS)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={urlInput.startsWith('data:') ? '' : urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    className="w-full h-10 pl-8 pr-3 rounded-xl nm-input text-xs font-medium"
                  />
                </div>
                <Button type="submit" size="sm" variant="secondary">
                  Save URL
                </Button>
              </div>
            </form>

            {photoError && (
              <p className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                {photoError}
              </p>
            )}

            <div className="flex items-center justify-between pt-2">
              {player.photoUrl ? (
                <Button
                  type="button"
                  size="xs"
                  variant="danger"
                  onClick={() => {
                    updatePlayerPhoto(player.id, null);
                    setPhotoModalOpen(false);
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove Photo
                </Button>
              ) : (
                <span />
              )}
              <Button type="button" size="xs" variant="outline" onClick={() => setPhotoModalOpen(false)}>
                Close
              </Button>
            </div>
          </div>
        </ModalShell>
      )}
    </>
  );
}
