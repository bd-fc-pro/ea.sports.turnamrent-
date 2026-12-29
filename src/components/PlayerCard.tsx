import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  Check,
  Crown,
  Download,
  Link2,
  Loader2,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { Club, Player } from '../types/league';
import { useLeague } from '../context/LeagueContext';
import { useTournaments } from '../context/TournamentContext';
import { isGalleryPhotoRef, resolvePlayerPhotoUrl } from '../data/playerPhotoGallery';
import { processPlayerPortraitFile } from '../utils/imageUpload';
import { downloadPlayerCardPng } from '../utils/playerCardExport';
import { BrandLogo } from './BrandLogo';
import { ClubCrest } from './ClubCrest';
import { PlayerPhotoGalleryPicker } from './PlayerPhotoGalleryPicker';
import { Button, ModalShell } from './ui/Primitives';

export interface EsportsPlayerCardProps {
  fullName: string;
  idName: string;
  ovr: number;
  starRating: number;
  price: number;
  winRate: number;
  photoUrl?: string | null;
  clubId?: string | null;
  clubShortCode?: string;
  clubAccentColor?: string;
  clubName?: string;
  isCaptain?: boolean;
  isBench?: boolean;
  statusTag?: string | null;
  canEditPhoto?: boolean;
  onEditPhoto?: () => void;
  showDownloadButton?: boolean;
  actions?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

function formatCardBdt(value: number): string {
  const rounded = Math.max(0, Math.round(value));
  return `${rounded.toLocaleString()} ৳`;
}

function clampWinRate(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Official BD FC PRO Broadcast Player Card:
 * - Clean frost-white & pale-sky beveled outer frame with cyan halftone dot corners
 * - Vivid electric sky-blue (#29a7f3) inner structural border & horizontal data dividers
 * - Left full-bleed dark charcoal studio portrait + BD FC PRO watermark
 * - Right pure-white 5-row data stack: I'D NAME, OVR (with cyan speed bursts), STAR, PRICE, WIN RATE double-ring gauge
 * - Bottom overlapping white floating Club Crest square + angled geometric white/blue nameplate banner
 * - Built-in 1-click high-resolution PNG card export button
 */
export function EsportsPlayerCard({
  fullName,
  idName,
  ovr,
  starRating,
  price,
  winRate,
  photoUrl,
  clubId,
  clubShortCode = 'FA',
  clubAccentColor = '#1469c4',
  clubName,
  isCaptain = false,
  isBench = false,
  statusTag,
  canEditPhoto = false,
  onEditPhoto,
  showDownloadButton = true,
  actions,
  compact = false,
  className = '',
}: EsportsPlayerCardProps) {
  const uid = useId().replace(/:/g, '');
  const [photoFailed, setPhotoFailed] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const resolvedPhotoUrl = useMemo(() => resolvePlayerPhotoUrl(photoUrl), [photoUrl]);

  useEffect(() => {
    setPhotoFailed(false);
  }, [resolvedPhotoUrl]);

  const showPhoto = Boolean(resolvedPhotoUrl && !photoFailed);
  const safeWinRate = clampWinRate(winRate);
  const safeOvr = Math.max(50, Math.min(130, Math.round(ovr)));
  const safeStar = Math.max(0, Math.min(500, Math.round(starRating)));

  const innerRadius = 21;
  const innerCircumference = 2 * Math.PI * innerRadius;
  const innerOffset = innerCircumference - (safeWinRate / 100) * innerCircumference;

  const outerRadius = 26;
  const outerCircumference = 2 * Math.PI * outerRadius;
  const outerOffset = outerCircumference - (Math.min(92, safeWinRate + 6) / 100) * outerCircumference;

  const handleDownloadPng = async () => {
    if (downloading) return;
    setDownloading(true);
    try {
      await downloadPlayerCardPng({
        fullName,
        idName,
        ovr: safeOvr,
        starRating: safeStar,
        price,
        winRate: safeWinRate,
        photoUrl: showPhoto ? resolvedPhotoUrl : null,
        clubId,
        clubShortCode,
        clubAccentColor,
        clubName,
        isCaptain,
      });
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2200);
    } catch (err) {
      console.error('Failed to download player card PNG:', err);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <motion.article
      whileHover={{ y: -3 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      className={`group relative rounded-[1.45rem] p-2.5 sm:p-3 overflow-hidden select-none border ${
        isCaptain
          ? 'border-amber-400/90 shadow-[0_18px_36px_-14px_rgba(245,158,11,0.42)]'
          : 'border-sky-200/95 dark:border-sky-400/45 shadow-[0_16px_36px_-14px_rgba(15,23,42,0.24)] dark:shadow-[0_22px_44px_-14px_rgba(2,6,23,0.82)]'
      } bg-gradient-to-br from-white via-[#f3f9ff] to-[#e2f1fc] ${className}`}
    >
      {/* Subtle Pale-Sky Halftone Dot Matrix & Diagonal Sheen on Outer Frame */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern
            id={`halftone-${uid}`}
            x="0"
            y="0"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="1.1" fill="#38bdf8" fillOpacity="0.32" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="76" height="120" fill={`url(#halftone-${uid})`} />
        <rect x="0" y="84%" width="140" height="16%" fill={`url(#halftone-${uid})`} />
        <polygon
          points="240,0 320,0 180,460 100,460"
          fill="#38bdf8"
          fillOpacity="0.065"
        />
      </svg>

      {/* Inner Crisp White Outer Rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[1.45rem] ring-1 ring-inset ring-white/95"
      />

      {/* MAIN CARD POSTER BODY */}
      <div className="relative z-10">
        {/* Electric Sky-Blue Structural Frame (#29a7f3) */}
        <div
          className={`relative border-[5px] sm:border-[6px] ${
            isCaptain ? 'border-amber-400' : 'border-[#29a7f3]'
          } bg-white overflow-hidden`}
        >
          {/* 2-Column Clean Split: Portrait (57%) + Pure-White Data Stack (43%) */}
          <div className="grid grid-cols-[57%_43%]">
            {/* LEFT: Full-Bleed Charcoal Studio Portrait */}
            <div
              className={`relative ${
                compact ? 'min-h-[304px] sm:min-h-[322px]' : 'min-h-[318px] sm:min-h-[340px]'
              } bg-gradient-to-b from-[#171a23] via-[#0e1118] to-[#07090e] overflow-hidden flex items-end justify-center`}
            >
              {/* Soft Studio Smoke Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_45%_32%,rgba(148,163,184,0.22),transparent_64%)]"
              />

              {/* Top-Left Official BD FC PRO Emblem */}
              <div className="absolute top-2 left-2 z-20">
                <BrandLogo
                  variant="light"
                  className="w-7 h-7 sm:w-8 sm:h-8 opacity-90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
                />
              </div>

              {/* Top-Right Compact Role & Edit Portrait Affordance */}
              <div className="absolute top-2 right-2 z-20 flex flex-col items-end gap-1">
                {isCaptain && (
                  <span
                    title="Club Captain"
                    className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[8.5px] font-black uppercase tracking-wider shadow"
                  >
                    <Crown className="w-2.5 h-2.5" />
                    C
                  </span>
                )}
                {!isCaptain && isBench && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-900/85 border border-white/25 text-[8px] font-black uppercase tracking-wider text-slate-100">
                    SUB
                  </span>
                )}
                {statusTag && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#29a7f3] text-white text-[8px] font-black uppercase tracking-wider shadow-sm">
                    <Tag className="w-2.5 h-2.5" />
                    {statusTag}
                  </span>
                )}
                {canEditPhoto && onEditPhoto && (
                  <button
                    type="button"
                    onClick={onEditPhoto}
                    title={`Upload or change portrait for ${fullName}`}
                    aria-label={`Upload or change portrait for ${fullName}`}
                    className="w-7 h-7 rounded-lg bg-slate-950/75 hover:bg-[#29a7f3] border border-white/30 text-white flex items-center justify-center shadow transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Player Portrait Photo OR Custom Dark Studio Jersey Figure */}
              {showPhoto ? (
                <img
                  src={resolvedPhotoUrl!}
                  alt={`${fullName} portrait`}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                  className="relative z-10 w-full h-full object-cover object-top transition-transform duration-300 group-hover:scale-[1.03]"
                />
              ) : (
                <svg
                  viewBox="0 0 210 290"
                  className="relative z-10 w-full h-[92%] object-contain"
                  preserveAspectRatio="xMidYMax meet"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={`skin-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="#94a3b8" />
                      <stop offset="100%" stopColor="#64748b" />
                    </linearGradient>
                    <linearGradient id={`kitNavy-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#1b2f58" />
                      <stop offset="55%" stopColor="#0f1e3d" />
                      <stop offset="100%" stopColor="#091226" />
                    </linearGradient>
                  </defs>

                  {/* Head & Hair Silhouette */}
                  <path
                    d="M84 54 C84 30, 128 30, 128 54 C128 71, 120 85, 106 87 C92 85, 84 71, 84 54 Z"
                    fill={`url(#skin-${uid})`}
                  />
                  <path
                    d="M84 47 C86 28, 127 27, 129 47 C121 40, 92 40, 84 47 Z"
                    fill="#1e293b"
                  />
                  <path
                    d="M95 82 H117 V105 C110 112 102 112 95 105 Z"
                    fill={`url(#skin-${uid})`}
                  />

                  {/* Shoulders & Sleeves */}
                  <path
                    d="M57 107 L16 147 L26 226 L55 218 L57 156 Z"
                    fill={`url(#kitNavy-${uid})`}
                  />
                  <path
                    d="M155 107 L196 147 L186 226 L157 218 L155 156 Z"
                    fill={`url(#kitNavy-${uid})`}
                  />

                  {/* Tailored Jersey Torso */}
                  <path
                    d="M57 107 L91 95 C101 112 111 112 121 95 L155 107 L164 290 H48 Z"
                    fill={`url(#kitNavy-${uid})`}
                  />

                  {/* Shoulder Piping */}
                  <path
                    d="M28 136 L90 96 M184 136 L122 96"
                    stroke={clubAccentColor || '#29a7f3'}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M90 96 Q106 116 122 96"
                    fill="none"
                    stroke="#e11d48"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />

                  {/* Center Chest Emblem */}
                  <text
                    x="106"
                    y="174"
                    textAnchor="middle"
                    fill="#ffffff"
                    fillOpacity="0.9"
                    fontSize="16"
                    fontWeight="900"
                    fontStyle="italic"
                    letterSpacing="0.6"
                  >
                    BD FC
                  </text>
                  <text
                    x="106"
                    y="191"
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="8.5"
                    fontWeight="800"
                    letterSpacing="1.6"
                  >
                    PRO LEAGUE
                  </text>
                </svg>
              )}
            </div>

            {/* RIGHT: Pure White 5-Row Pro Data Column with Electric Blue Dividers */}
            <div
              className={`bg-white flex flex-col divide-y-[3.5px] ${
                isCaptain ? 'divide-amber-400' : 'divide-[#29a7f3]'
              } pb-12 sm:pb-14 text-center`}
            >
              {/* ROW 1: I'D NAME */}
              <div className="px-1.5 py-2 flex flex-col items-center justify-center">
                <span className="text-[8.5px] sm:text-[9.5px] font-black uppercase tracking-[0.12em] text-[#0c2d5c] leading-none">
                  I&apos;D NAME
                </span>
                <span
                  className="text-[11.5px] sm:text-[13px] font-extrabold text-[#0a0f1c] tracking-tight truncate max-w-full mt-1 leading-tight"
                  title={idName}
                >
                  {idName}
                </span>
              </div>

              {/* ROW 2: OVR WITH CYAN SPEED-BURST ACCENTS */}
              <div className="relative px-1.5 py-2 flex flex-col items-center justify-center overflow-hidden">
                {/* Left & Right Dynamic Speed Burst Accents */}
                <svg
                  viewBox="0 0 150 64"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={`burstL-${uid}`} x1="0%" y1="100%" x2="100%" y2="30%">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id={`burstR-${uid}`} x1="100%" y1="0%" x2="0%" y2="70%">
                      <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
                      <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {/* Left streaks */}
                  <polygon points="0,64 0,30 42,36" fill={`url(#burstL-${uid})`} />
                  <line x1="0" y1="58" x2="34" y2="40" stroke="#29a7f3" strokeOpacity="0.55" strokeWidth="1.2" />
                  <line x1="0" y1="44" x2="28" y2="42" stroke="#29a7f3" strokeOpacity="0.45" strokeWidth="1" />
                  {/* Right streaks */}
                  <polygon points="150,8 150,42 108,34" fill={`url(#burstR-${uid})`} />
                  <line x1="150" y1="14" x2="116" y2="32" stroke="#29a7f3" strokeOpacity="0.55" strokeWidth="1.2" />
                  <line x1="150" y1="48" x2="122" y2="46" stroke="#29a7f3" strokeOpacity="0.45" strokeWidth="1" />
                </svg>

                <span className="relative z-10 text-[9px] sm:text-[10px] font-black uppercase tracking-[0.12em] text-[#0a0f1c] leading-none">
                  OVR
                </span>
                <span className="relative z-10 text-[27px] sm:text-[31px] font-black tabular-nums leading-none text-[#18ad49] tracking-tight mt-0.5">
                  {safeOvr}
                </span>
              </div>

              {/* ROW 3: STAR */}
              <div className="px-1.5 py-2 sm:py-2.5 flex flex-col items-center justify-center">
                <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.12em] text-[#0a0f1c] leading-none">
                  STAR
                </span>
                <div className="flex items-center justify-center gap-1 mt-0.5">
                  <span className="text-[22px] sm:text-[25px] font-black tabular-nums leading-none bg-gradient-to-b from-[#f59e0b] to-[#ea580c] bg-clip-text text-transparent">
                    {safeStar}
                  </span>
                  <svg
                    viewBox="0 0 24 24"
                    className="w-5 h-5 sm:w-5.5 sm:h-5.5 shrink-0"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id={`goldStar-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="48%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#d97706" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M12 2.2l2.92 5.92 6.53.95-4.73 4.6 1.12 6.51L12 17.1l-5.84 3.08 1.12-6.51-4.73-4.6 6.53-.95L12 2.2z"
                      fill={`url(#goldStar-${uid})`}
                      stroke="#d97706"
                      strokeWidth="0.8"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              </div>

              {/* ROW 4: PRICE */}
              <div className="px-1.5 py-2 sm:py-2.5 flex flex-col items-center justify-center">
                <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.12em] text-[#0a0f1c] leading-none">
                  PRICE
                </span>
                <span className="text-[18px] sm:text-[21px] font-black tabular-nums leading-tight text-[#0f9b8e] tracking-tight mt-0.5 truncate max-w-full">
                  {formatCardBdt(price)}
                </span>
              </div>

              {/* ROW 5: WIN RATE DOUBLE-RING RADIAL GAUGE */}
              <div className="px-1.5 pt-2 pb-2 flex flex-col items-center justify-center flex-1">
                <span className="text-[9px] sm:text-[10px] font-black uppercase tracking-[0.12em] text-[#0a0f1c] leading-none mb-1">
                  WIN RATE
                </span>
                <div className="relative w-[56px] h-[56px] sm:w-[62px] sm:h-[62px] flex items-center justify-center">
                  <svg viewBox="0 0 60 60" className="w-full h-full -rotate-90" aria-hidden="true">
                    <defs>
                      <linearGradient id={`winArc-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#4cc3ff" />
                        <stop offset="55%" stopColor="#29a7f3" />
                        <stop offset="100%" stopColor="#0284c7" />
                      </linearGradient>
                    </defs>
                    {/* Outer Thin Futuristic Accent Arc */}
                    <circle
                      cx="30"
                      cy="30"
                      r={outerRadius}
                      fill="none"
                      stroke="#38bdf8"
                      strokeOpacity="0.72"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeDasharray={outerCircumference}
                      strokeDashoffset={outerOffset}
                    />
                    {/* Main Track */}
                    <circle
                      cx="30"
                      cy="30"
                      r={innerRadius}
                      fill="none"
                      stroke="#e2e8f0"
                      strokeWidth="4.5"
                    />
                    {/* Progress Arc */}
                    <circle
                      cx="30"
                      cy="30"
                      r={innerRadius}
                      fill="none"
                      stroke={`url(#winArc-${uid})`}
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={innerCircumference}
                      strokeDashoffset={innerOffset}
                      className="transition-[stroke-dashoffset] duration-500 ease-out"
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center text-[11.5px] sm:text-[13px] font-black tabular-nums text-[#0c2d5c] tracking-tight">
                    {safeWinRate}%
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* BOTTOM OVERLAPPING WHITE FLOATING CLUB SHIELD + ANGLED GEOMETRIC NAMEPLATE */}
        <div className="relative z-20 -mt-9 -mx-1 flex items-center">
          {/* Floating White Rounded-Square Club Shield */}
          <div
            title={clubName || 'Free Agent'}
            className="relative z-20 w-[52px] h-[52px] sm:w-[58px] sm:h-[58px] rounded-xl bg-white border border-sky-100 shadow-[0_6px_18px_rgba(15,23,42,0.18)] flex items-center justify-center shrink-0 p-1.5"
          >
            <ClubCrest
              clubId={clubId || undefined}
              shortCode={clubShortCode}
              accentColor={clubAccentColor}
              size="sm"
              className="!w-10 !h-10 sm:!w-11 sm:!h-11 !shadow-none"
            />
          </div>

          {/* Angled White Geometric Nameplate Ribbon */}
          <div
            className="relative -ml-2.5 flex-1 min-w-0 h-10 sm:h-11 bg-white border border-sky-200/80 shadow-[0_6px_18px_-4px_rgba(15,23,42,0.2)] flex items-center pl-4 pr-4 overflow-hidden"
            style={{
              clipPath: 'polygon(0 0, 100% 0, 100% calc(100% - 11px), calc(100% - 11px) 100%, 0 100%)',
            }}
          >
            {/* Top-left Cyan Geometric Trim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0 w-24 h-[3.5px] bg-[#5cc4ff]"
            />
            {/* Bottom-right Vivid Sky-Blue Geometric Trim */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute bottom-0 right-0 w-28 h-[4px] ${
                isCaptain ? 'bg-amber-400' : 'bg-[#29a7f3]'
              }`}
            />
            <h3
              className="w-full text-left text-[13.5px] sm:text-[15.5px] font-black italic uppercase tracking-tight text-[#1469c4] truncate pl-1"
              title={fullName}
            >
              {fullName}
            </h3>
          </div>
        </div>
      </div>

      {/* SLEEK FOOTER BAR: PNG DOWNLOAD BUTTON + OPTIONAL CLUB/MARKET ACTIONS */}
      {(showDownloadButton || actions) && (
        <div className="relative z-10 mt-2.5 space-y-2">
          {showDownloadButton && (
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPng}
              aria-label={`Download ${fullName} card as PNG image`}
              className={`w-full min-h-[38px] px-3 py-1.5 rounded-xl border text-[11px] font-black uppercase tracking-wider inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98] whitespace-nowrap ${
                downloaded
                  ? 'bg-emerald-500 border-emerald-500 text-white shadow-sm'
                  : 'bg-white/95 hover:bg-[#29a7f3] text-[#0c2d5c] hover:text-white border-sky-200/90 hover:border-[#29a7f3] shadow-xs'
              }`}
            >
              {downloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : downloaded ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Download className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>
                {downloading
                  ? 'Exporting PNG...'
                  : downloaded
                  ? 'PNG Downloaded'
                  : 'Download PNG'}
              </span>
            </button>
          )}

          {actions && (
            <div className="rounded-xl bg-white/95 dark:bg-[#131a2f]/95 border border-sky-200/80 dark:border-white/12 p-2.5 flex flex-wrap gap-2">
              {actions}
            </div>
          )}
        </div>
      )}
    </motion.article>
  );
}

interface PlayerCardProps {
  player: Player;
  club?: Club | null;
  isCaptain?: boolean;
  isBench?: boolean;
  compact?: boolean;
  actions?: React.ReactNode;
}

export function PlayerCard({
  player,
  club,
  isCaptain = false,
  isBench = false,
  compact = false,
  actions,
}: PlayerCardProps) {
  const {
    authUser,
    canManageSystem,
    canManageTournaments,
    canEditOwnProfile,
    updatePlayerPhoto,
    pushToast,
  } = useLeague();
  const { playerTournamentStatsMap } = useTournaments();
  const tournamentStats = playerTournamentStatsMap[player.id];
  const resolvedModalPhoto = useMemo(
    () => resolvePlayerPhotoUrl(player.photoUrl),
    [player.photoUrl]
  );

  const [photoModalOpen, setPhotoModalOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(player.photoUrl || '');
  const [uploading, setUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUrlInput(player.photoUrl || '');
  }, [player.photoUrl]);

  const canEditPhoto = Boolean(
    canManageTournaments ||
      (authUser && canEditOwnProfile && player.linkedUid && player.linkedUid === authUser.uid)
  );

  const derivedMetrics = useMemo(() => {
    const starRating =
      typeof player.starRating === 'number'
        ? player.starRating
        : Math.max(
            5,
            Math.min(
              99,
              (tournamentStats?.points ?? 0) +
                player.goals * 2 +
                Math.max(0, player.ovr - 95)
            )
          );

    const winRate =
      typeof player.winRate === 'number'
        ? player.winRate
        : tournamentStats && tournamentStats.played > 0
        ? Math.round((tournamentStats.won / tournamentStats.played) * 100)
        : Math.max(
            45,
            Math.min(96, Math.round(52 + (player.ovr - 90) * 1.15 + player.goals * 1.2))
          );

    const displayPrice =
      player.listedForSale && player.askingPrice
        ? player.askingPrice
        : player.clubId === null && player.signingMode === 'FIXED' && player.fixedPrice
        ? player.fixedPrice
        : player.marketValue;

    const statusTag = player.listedForSale
      ? 'LISTED'
      : player.clubId === null && player.signingMode === 'FIXED'
      ? 'FIXED'
      : player.clubId === null && player.signingMode === 'AUCTION'
      ? 'AUCTION'
      : null;

    return { starRating, winRate, displayPrice, statusTag };
  }, [player, tournamentStats]);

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
      setPhotoModalOpen(false);
    } else {
      setPhotoError(res.message);
    }
  };

  return (
    <>
      <EsportsPlayerCard
        fullName={player.name}
        idName={player.shortName}
        ovr={player.ovr}
        starRating={derivedMetrics.starRating}
        price={derivedMetrics.displayPrice}
        winRate={derivedMetrics.winRate}
        photoUrl={player.photoUrl}
        clubId={club?.id}
        clubShortCode={club?.shortCode || 'FA'}
        clubAccentColor={club?.accentColor || '#1469c4'}
        clubName={club?.name || 'Free Agent'}
        isCaptain={isCaptain}
        isBench={isBench}
        statusTag={derivedMetrics.statusTag}
        canEditPhoto={canEditPhoto}
        onEditPhoto={() => {
          setPhotoError(null);
          setUrlInput(player.photoUrl || '');
          setPhotoModalOpen(true);
        }}
        showDownloadButton
        actions={actions}
        compact={compact}
      />

      {/* Portrait Upload Modal (Admin, Master Admin, or Linked Card Owner) */}
      {canEditPhoto && (
        <ModalShell
          open={photoModalOpen}
          onClose={() => setPhotoModalOpen(false)}
          title={`Player Portrait · ${player.shortName}`}
          subtitle="Upload a portrait file from your device or paste an HTTPS image URL."
        >
          <div className="space-y-4">
            {canManageSystem && (
              <PlayerPhotoGalleryPicker
                value={player.photoUrl}
                onSelect={(galleryRef) => {
                  setPhotoError(null);
                  const res = updatePlayerPhoto(player.id, galleryRef);
                  if (res.ok) {
                    setPhotoModalOpen(false);
                  } else {
                    setPhotoError(res.message);
                  }
                }}
                onClear={() => {
                  updatePlayerPhoto(player.id, null);
                  setPhotoModalOpen(false);
                }}
                compact
              />
            )}

            <div className="flex items-center gap-4">
              <div className="w-24 h-28 rounded-2xl overflow-hidden bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/15 shrink-0 flex items-center justify-center">
                {resolvedModalPhoto ? (
                  <img
                    src={resolvedModalPhoto}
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
                  PNG, JPG, or WebP. Automatically cropped &amp; compressed for fast sync.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleSaveUrl}
              className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-white/10"
            >
              <label className="block text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">
                Or Paste Image URL (HTTPS)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Link2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="url"
                    placeholder="https://..."
                    value={urlInput.startsWith('data:') || isGalleryPhotoRef(urlInput) ? '' : urlInput}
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
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => setPhotoModalOpen(false)}
              >
                Close
              </Button>
            </div>
          </div>
        </ModalShell>
      )}
    </>
  );
}
