import React from 'react';

export type BrandLogoVariant = 'badge' | 'adaptive' | 'light' | 'dark';

interface BrandLogoProps {
  variant?: BrandLogoVariant;
  className?: string;
  alt?: string;
  highRes?: boolean;
}

function resolvePublicAsset(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}

/**
 * Renders the official BD FC PRO brand logo using resolution-matched
 * assets derived losslessly from the uploaded high-res master logo,
 * resolving cleanly on root domains and GitHub Pages subpaths.
 */
export function BrandLogo({
  variant = 'badge',
  className = 'w-8 h-8',
  alt = 'BD FC PRO',
  highRes = false,
}: BrandLogoProps) {
  if (variant === 'badge') {
    const square256 = resolvePublicAsset('assets/brand/bdfc-logo-square-256.png');
    const square512 = resolvePublicAsset('icons/icon-512x512.png');
    const src = highRes ? square512 : square256;
    return (
      <img
        src={src}
        srcSet={`${square256} 1x, ${square512} 2x`}
        alt={alt}
        decoding="async"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (variant === 'light') {
    return (
      <img
        src={resolvePublicAsset('assets/brand/bdfc-logo-light.png')}
        alt={alt}
        decoding="async"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (variant === 'dark') {
    return (
      <img
        src={resolvePublicAsset('assets/brand/bdfc-logo-dark.png')}
        alt={alt}
        decoding="async"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  // Adaptive transparent mark: dark ink in light mode, crisp white in dark mode
  return (
    <>
      <img
        src={resolvePublicAsset('assets/brand/bdfc-logo-dark.png')}
        alt={alt}
        decoding="async"
        className={`dark:hidden object-contain select-none ${className}`}
      />
      <img
        src={resolvePublicAsset('assets/brand/bdfc-logo-light.png')}
        alt={alt}
        decoding="async"
        className={`hidden dark:block object-contain select-none ${className}`}
      />
    </>
  );
}
