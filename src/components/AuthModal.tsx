import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LogIn,
  Shield,
  UserPlus,
  X,
} from 'lucide-react';
import { useLeague } from '../context/LeagueContext';

function StadiumPaperCutArtwork({ idPrefix }: { idPrefix: string }) {
  const gradCavityId = `${idPrefix}-cavity`;
  const gradWaveBackId = `${idPrefix}-wave-back`;
  const gradWaveMidId = `${idPrefix}-wave-mid`;
  const gradCrestId = `${idPrefix}-crest`;
  const gradGoldId = `${idPrefix}-gold`;
  const floodLeftId = `${idPrefix}-flood-l`;
  const floodRightId = `${idPrefix}-flood-r`;
  const shadowWaveId = `${idPrefix}-paper-shadow`;
  const shadowCardId = `${idPrefix}-crest-shadow`;

  return (
    <svg
      viewBox="0 0 420 540"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full select-none pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradCavityId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0e4234" />
          <stop offset="48%" stopColor="#072a21" />
          <stop offset="100%" stopColor="#031510" />
        </linearGradient>

        <linearGradient id={gradWaveBackId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1b5948" />
          <stop offset="100%" stopColor="#0c3329" />
        </linearGradient>

        <linearGradient id={gradWaveMidId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#266e5b" />
          <stop offset="100%" stopColor="#124538" />
        </linearGradient>

        <linearGradient id={gradCrestId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#17614e" />
          <stop offset="55%" stopColor="#0b3b2f" />
          <stop offset="100%" stopColor="#041e18" />
        </linearGradient>

        <linearGradient id={gradGoldId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="50%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#b45309" />
        </linearGradient>

        <radialGradient id={floodLeftId} cx="28%" cy="8%" r="72%">
          <stop offset="0%" stopColor="#34d399" stopOpacity="0.28" />
          <stop offset="55%" stopColor="#10b981" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#031510" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={floodRightId} cx="88%" cy="14%" r="65%">
          <stop offset="0%" stopColor="#6ee7b7" stopOpacity="0.22" />
          <stop offset="60%" stopColor="#059669" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#031510" stopOpacity="0" />
        </radialGradient>

        <filter id={shadowWaveId} x="-25%" y="-10%" width="150%" height="125%">
          <feDropShadow dx="10" dy="6" stdDeviation="9" floodColor="#010b08" floodOpacity="0.58" />
        </filter>

        <filter id={shadowCardId} x="-25%" y="-20%" width="155%" height="150%">
          <feDropShadow dx="0" dy="14" stdDeviation="12" floodColor="#010907" floodOpacity="0.65" />
        </filter>
      </defs>

      {/* Deep Recessed Stadium Night Cavern */}
      <rect x="0" y="0" width="420" height="540" fill={`url(#${gradCavityId})`} />

      {/* Diagonal Mowed Turf Stripes */}
      <g opacity="0.16" fill="#34d399">
        <polygon points="80,0 145,0 35,540 -30,540" />
        <polygon points="210,0 275,0 165,540 100,540" />
        <polygon points="340,0 405,0 295,540 230,540" />
      </g>

      {/* Stadium Floodlight Beams */}
      <rect x="0" y="0" width="420" height="540" fill={`url(#${floodLeftId})`} />
      <rect x="0" y="0" width="420" height="540" fill={`url(#${floodRightId})`} />

      {/* Tactical Pitch Markings Inside Cutout */}
      <g stroke="#6ee7b7" strokeOpacity="0.22" strokeWidth="1.6" fill="none">
        <line x1="120" y1="270" x2="420" y2="270" />
        <circle cx="295" cy="270" r="64" />
        <circle cx="295" cy="270" r="4" fill="#6ee7b7" fillOpacity="0.35" />
        <rect x="210" y="42" width="170" height="78" rx="4" />
        <rect x="252" y="42" width="86" height="32" rx="2" />
        <path d="M 262 120 A 42 42 0 0 0 328 120" />
        <rect x="210" y="420" width="170" height="78" rx="4" />
        <rect x="252" y="466" width="86" height="32" rx="2" />
        <path d="M 262 420 A 42 42 0 0 1 328 420" />
      </g>

      {/* Subtle Stadium Hex Mesh Texture */}
      <g stroke="#a7f3d0" strokeOpacity="0.08" strokeWidth="1" fill="none">
        <polygon points="335,70 355,82 355,105 335,117 315,105 315,82" />
        <polygon points="375,93 395,105 395,128 375,140 355,128 355,105" />
        <polygon points="335,117 355,129 355,152 335,164 315,152 315,129" />
        <polygon points="325,388 345,400 345,423 325,435 305,423 305,400" />
        <polygon points="365,411 385,423 385,446 365,458 345,446 345,423" />
      </g>

      {/* FC Mobile Pro Crest Shield Emblem */}
      <g transform="translate(262, 232) rotate(-6)" filter={`url(#${shadowCardId})`}>
        {/* Outer Shield Frame */}
        <path
          d="M -62 -82 L 0 -100 L 62 -82 L 62 18 C 62 66 24 94 0 108 C -24 94 -62 66 -62 18 Z"
          fill={`url(#${gradCrestId})`}
          stroke={`url(#${gradGoldId})`}
          strokeWidth="2.4"
        />
        {/* Inner Recessed Shield Rim */}
        <path
          d="M -50 -70 L 0 -85 L 50 -70 L 50 15 C 50 56 18 79 0 91 C -18 79 -50 56 -50 15 Z"
          fill="none"
          stroke="#6ee7b7"
          strokeOpacity="0.32"
          strokeWidth="1.2"
        />
        {/* Diagonal Highlight Sheen */}
        <path
          d="M -50 -70 L 6 -83 L -28 65 C -41 49 -50 32 -50 15 Z"
          fill="#ffffff"
          fillOpacity="0.06"
        />
        {/* Top Rating Pill */}
        <rect x="-32" y="-62" width="64" height="19" rx="9.5" fill="#041e18" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="1" />
        <text
          x="0"
          y="-49"
          textAnchor="middle"
          fill="#fde68a"
          fontSize="9.5"
          fontWeight="800"
          letterSpacing="1.6"
        >
          OVR 99
        </text>

        {/* Central Geometric Football / Trophy Star */}
        <circle cx="0" cy="-6" r="24" fill="#031510" stroke="#34d399" strokeOpacity="0.55" strokeWidth="1.4" />
        <polygon
          points="0,-20 13,-10 8,7 -8,7 -13,-10"
          fill="#34d399"
          fillOpacity="0.22"
          stroke="#6ee7b7"
          strokeWidth="1.2"
        />
        <line x1="0" y1="-20" x2="0" y2="-30" stroke="#6ee7b7" strokeOpacity="0.6" strokeWidth="1.2" />
        <line x1="13" y1="-10" x2="22" y2="-13" stroke="#6ee7b7" strokeOpacity="0.6" strokeWidth="1.2" />
        <line x1="-13" y1="-10" x2="-22" y2="-13" stroke="#6ee7b7" strokeOpacity="0.6" strokeWidth="1.2" />
        <line x1="8" y1="7" x2="15" y2="14" stroke="#6ee7b7" strokeOpacity="0.6" strokeWidth="1.2" />
        <line x1="-8" y1="7" x2="-15" y2="14" stroke="#6ee7b7" strokeOpacity="0.6" strokeWidth="1.2" />

        {/* Club Typography */}
        <text
          x="0"
          y="40"
          textAnchor="middle"
          fill="#ffffff"
          fontSize="16"
          fontWeight="900"
          letterSpacing="1.5"
        >
          BD FC
        </text>
        <text
          x="0"
          y="55"
          textAnchor="middle"
          fill="#6ee7b7"
          fontSize="7.5"
          fontWeight="700"
          letterSpacing="2.2"
        >
          PRO ARENA
        </text>
        {/* Bottom Stars */}
        <g fill="#fbbf24">
          <circle cx="-14" cy="70" r="2.2" />
          <circle cx="0" cy="73" r="2.8" />
          <circle cx="14" cy="70" r="2.2" />
        </g>
      </g>

      {/* Secondary Right-Corner Paper Cut Leaf/Wave Accent (Matching Reference Silhouette) */}
      <path
        d="M 420 278 C 365 266 320 296 290 342 C 260 388 302 440 250 472 C 218 492 232 522 252 540 L 420 540 Z"
        fill={`url(#${gradWaveBackId})`}
        fillOpacity="0.72"
        filter={`url(#${shadowWaveId})`}
      />

      {/* Sculpted 3D Paper-Cut Wave Layers Along Left Seam */}
      {/* Layer 3: Deep Emerald Paper Wave */}
      <path
        d="M 0 0 L 182 0 C 162 46 218 76 196 124 C 174 172 118 184 126 232 C 134 278 192 292 178 342 C 164 392 108 408 112 454 C 116 492 156 516 128 540 L 0 540 Z"
        fill={`url(#${gradWaveBackId})`}
        filter={`url(#${shadowWaveId})`}
      />

      {/* Layer 2: Mid Emerald/Slate Paper Wave */}
      <path
        d="M 0 0 L 154 0 C 136 48 186 78 166 126 C 146 172 94 186 104 236 C 114 282 164 298 150 348 C 136 396 86 412 92 460 C 98 498 134 518 106 540 L 0 540 Z"
        fill={`url(#${gradWaveMidId})`}
        filter={`url(#${shadowWaveId})`}
      />

      {/* Layer 1: Soft Off-White Inner Paper Lip */}
      <path
        d="M 0 0 L 128 0 C 112 52 158 82 140 128 C 122 176 74 190 84 240 C 94 286 142 302 128 352 C 114 398 68 416 74 464 C 80 500 112 520 88 540 L 0 540 Z"
        className="fill-slate-200 dark:fill-slate-800"
        filter={`url(#${shadowWaveId})`}
      />

      {/* Layer 0: Foreground Form Surface Lip */}
      <path
        d="M 0 0 L 106 0 C 90 54 134 86 116 132 C 98 178 52 194 64 244 C 76 290 120 306 106 356 C 92 402 50 420 56 468 C 62 502 90 522 68 540 L 0 540 Z"
        className="fill-white dark:fill-[#0e1726]"
        filter={`url(#${shadowWaveId})`}
      />
    </svg>
  );
}

export function AuthModal() {
  const {
    authModalOpen,
    setAuthModalOpen,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    cloudBusy,
  } = useLeague();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!authModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAuthModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [authModalOpen, setAuthModalOpen]);

  if (!authModalOpen) return null;

  const switchMode = (nextMode: 'signin' | 'signup') => {
    setMode(nextMode);
    setFormError(null);
    setFormNotice(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormNotice(null);

    if (!email.trim() || !password) {
      setFormError('Please enter your email and password.');
      return;
    }

    if (mode === 'signin') {
      const res = await signInWithEmail(email.trim(), password);
      if (!res.ok && res.error) setFormError(res.error);
    } else {
      if (password.length < 6) {
        setFormError('Password must be at least 6 characters.');
        return;
      }
      const res = await signUpWithEmail(
        email.trim(),
        password,
        displayName.trim() || email.trim().split('@')[0],
      );
      if (!res.ok && res.error) setFormError(res.error);
    }
  };

  const handleForgotPassword = async () => {
    setFormError(null);
    setFormNotice(null);
    if (!email.trim()) {
      setFormError('Enter your email address above first to reset your password.');
      return;
    }
    const res = await resetPassword(email.trim());
    if (res.ok) {
      setFormNotice('Password reset link sent. Check your inbox.');
    } else if (res.error) {
      setFormError(res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-md animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
      onClick={() => setAuthModalOpen(false)}
    >
      <div
        className="relative w-full max-w-[400px] md:max-w-[790px] rounded-[2rem] overflow-hidden shadow-[0_30px_80px_rgba(2,12,10,0.65)] border border-white/25 dark:border-white/10 bg-[#072a21] md:bg-white md:dark:bg-[#0e1726]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Full-Card Layered Paper-Cut Stadium Background (Hidden on Desktop) */}
        <div className="absolute inset-0 md:hidden">
          <StadiumPaperCutArtwork idPrefix="auth-mob" />
        </div>

        {/* Desktop Right-Side Sculpted Paper-Cut Stadium Panel */}
        <div className="hidden md:block absolute inset-y-0 right-0 w-[52%] pointer-events-none">
          <StadiumPaperCutArtwork idPrefix="auth-desk" />
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => setAuthModalOpen(false)}
          aria-label="Close login modal"
          className="absolute top-3.5 right-3.5 z-30 min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center bg-black/35 hover:bg-black/55 text-white border border-white/25 backdrop-blur-md transition-all cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Main Form Surface: Floating Frosted Glass on Mobile, Clean Left Column on Desktop */}
        <div className="relative z-20 p-4 pt-12 pb-6 md:p-0">
          <div className="w-full md:w-[53%] mx-auto md:mx-0 rounded-[1.75rem] md:rounded-none bg-white/90 dark:bg-[#0e1726]/88 md:bg-transparent md:dark:bg-transparent backdrop-blur-xl md:backdrop-blur-none border border-white/75 dark:border-white/15 md:border-0 shadow-[0_20px_50px_rgba(2,18,14,0.45)] md:shadow-none px-5 py-6 sm:px-7 sm:py-7 md:px-10 md:py-9">
            {/* FC Mobile Kicker & Centered Heading */}
            <div className="text-center space-y-2 mb-5">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 dark:bg-emerald-400/15 border border-emerald-600/20 dark:border-emerald-400/25 text-emerald-800 dark:text-emerald-300 text-[10px] font-black uppercase tracking-[0.18em]">
                <Shield className="w-3 h-3" />
                BD FC PRO · Matchday Portal
              </div>
              <h2
                id="auth-modal-heading"
                className="text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-slate-900 dark:text-white"
              >
                {mode === 'signin' ? 'Log in' : 'Register'}
              </h2>
            </div>

            {/* Clean Mode Switcher */}
            <div className="mb-4 p-1 rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`py-1.5 rounded-full text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-gradient-to-r from-[#1a4d3e] to-[#0c3329] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-1.5 rounded-full text-[11px] font-bold tracking-wide transition-all cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-[#1a4d3e] to-[#0c3329] text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div className="space-y-1">
                  <label
                    htmlFor="auth-display-name"
                    className="block pl-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                  >
                    Manager / Club Tag
                  </label>
                  <input
                    id="auth-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., BD_Striker"
                    className="w-full h-11 px-4 rounded-full border border-slate-300/90 dark:border-white/20 bg-white/95 dark:bg-white/[0.06] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-600/20 transition-all"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label
                  htmlFor="auth-email"
                  className="block pl-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="manager@bdfcpro.com"
                  className="w-full h-11 px-4 rounded-full border border-slate-300/90 dark:border-white/20 bg-white/95 dark:bg-white/[0.06] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-600/20 transition-all"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="auth-password"
                  className="block pl-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'signin' ? 'Enter password' : 'Min. 6 characters'}
                    className="w-full h-11 pl-4 pr-11 rounded-full border border-slate-300/90 dark:border-white/20 bg-white/95 dark:bg-white/[0.06] text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-emerald-700 dark:focus:border-emerald-400 focus:ring-2 focus:ring-emerald-600/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {formError && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-300 leading-snug">
                  {formError}
                </div>
              )}

              {formNotice && (
                <div className="px-3.5 py-2.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center gap-2 leading-snug">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{formNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={cloudBusy}
                className="w-full h-11 rounded-full bg-gradient-to-r from-[#235243] via-[#174236] to-[#0b3127] hover:brightness-110 active:scale-[0.99] text-white text-sm font-bold tracking-wide shadow-[0_10px_24px_rgba(11,49,39,0.35)] flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {cloudBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : mode === 'signin' ? (
                  <LogIn className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                {mode === 'signin' ? 'Log in' : 'Create account'}
              </button>
            </form>

            {/* Hairline Divider */}
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-300/80 dark:bg-white/15" />
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                or log in with
              </span>
              <div className="h-px flex-1 bg-slate-300/80 dark:bg-white/15" />
            </div>

            {/* Social Login Square Button + Label */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={signInWithGoogle}
                aria-label="Continue with Google"
                title="Continue with Google"
                className="group inline-flex items-center gap-2.5 h-11 px-4 rounded-xl bg-white dark:bg-white/10 border border-slate-200 dark:border-white/20 shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all cursor-pointer disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-100">
                  Google
                </span>
              </button>
            </div>

            {/* Forgot Password Action */}
            <div className="mt-4 text-center">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={handleForgotPassword}
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 dark:text-emerald-300 dark:hover:text-emerald-200 underline-offset-4 hover:underline transition-colors cursor-pointer disabled:opacity-60"
              >
                Forgot password?
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
