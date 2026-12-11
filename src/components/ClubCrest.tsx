import React from 'react';

interface ClubCrestProps {
  shortCode: string;
  accentColor: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ClubCrest({ shortCode, accentColor, size = 'md' }: ClubCrestProps) {
  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-[9.5px]'
      : size === 'lg'
      ? 'w-14 h-14 text-sm'
      : 'w-10 h-10 text-[11px]';

  return (
    <div
      className={`${dims} relative shrink-0 inline-flex items-center justify-center select-none`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 40 44" className="w-full h-full drop-shadow-sm">
        <path
          d="M20 2 L37 8 V22 C37 32.5 29.5 39 20 42 C10.5 39 3 32.5 3 22 V8 Z"
          className="fill-slate-900 dark:fill-[#15182d]"
          stroke={accentColor}
          strokeWidth="2.4"
        />
        <path
          d="M20 6 L33 10.6 V21.5 C33 29.5 27.3 34.8 20 37.4 C12.7 34.8 7 29.5 7 21.5 V10.6 Z"
          fill={accentColor}
          fillOpacity="0.22"
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-black uppercase italic tracking-tight text-white">
        {shortCode}
      </span>
    </div>
  );
}
