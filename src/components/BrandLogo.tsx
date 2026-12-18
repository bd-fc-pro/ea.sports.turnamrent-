import React from 'react';

export type BrandLogoVariant = 'badge' | 'adaptive' | 'light' | 'dark';

interface BrandLogoProps {
  variant?: BrandLogoVariant;
  className?: string;
  alt?: string;
  highRes?: boolean;
}

/**
 * Renders the official BD FC PRO brand logo using resolution-matched
 * assets derived losslessly from the uploaded high-res master logo.
 */
export function BrandLogo({
  variant = 'badge',
  className = 'w-8 h-8',
  alt = 'BD FC PRO',
  highRes = false,
}: BrandLogoProps) {
  if (variant === 'badge') {
    const src = highRes
      ? '/icons/icon-512x512.png'
      : '/assets/brand/bdfc-logo-square-256.png';
    return (
      <img
        src={src}
        srcSet="/assets/brand/bdfc-logo-square-256.png 1x, /icons/icon-512x512.png 2x"
        alt={alt}
        decoding="async"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (variant === 'light') {
    return (
      <img
        src="/assets/brand/bdfc-logo-light.png"
        alt={alt}
        decoding="async"
        className={`object-contain select-none ${className}`}
      />
    );
  }

  if (variant === 'dark') {
    return (
      <img
        src="/assets/brand/bdfc-logo-dark.png"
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
        src="/assets/brand/bdfc-logo-dark.png"
        alt={alt}
        decoding="async"
        className={`dark:hidden object-contain select-none ${className}`}
      />
      <img
        src="/assets/brand/bdfc-logo-light.png"
        alt={alt}
        decoding="async"
        className={`hidden dark:block object-contain select-none ${className}`}
      />
    </>
  );
}
