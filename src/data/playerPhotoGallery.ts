/**
 * Local Player Photo Gallery Registry
 *
 * Stores high-resolution player portrait photos directly in `public/player-gallery/`.
 * Firestore player profiles and pool records save only the compact gallery Photo ID
 * reference (e.g., `gallery:PLR-001`), keeping database reads/writes tiny and preserving
 * original HD image quality without hitting Firestore document size or quota limits.
 *
 * To add more player photos:
 * 1. Place the image file in `public/player-gallery/` (e.g., `PLR-002.jpg`).
 * 2. Add a new entry to `PLAYER_PHOTO_GALLERY` below with a unique `id`.
 */

export interface PlayerGalleryPhoto {
  /** Unique uppercase ID saved in Firestore as `gallery:<id>` (e.g., "PLR-001") */
  id: string;
  /** Friendly label to help Master Admin identify the photo */
  label: string;
  /** Relative path under `public/` (e.g., "player-gallery/PLR-001.jpg") */
  filePath: string;
  /** Optional tag or category for filtering */
  tag?: string;
}

export const GALLERY_REF_PREFIX = 'gallery:';

export const PLAYER_PHOTO_GALLERY: PlayerGalleryPhoto[] = [
  {
    id: 'PLR-001',
    label: 'Demo Player 01',
    filePath: 'player-gallery/PLR-001.jpg',
    tag: 'HD Portrait',
  },
];

const GALLERY_BY_ID = new Map<string, PlayerGalleryPhoto>(
  PLAYER_PHOTO_GALLERY.map((item) => [item.id.toUpperCase(), item])
);

function resolvePublicGalleryPath(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

/** Formats a gallery Photo ID into the compact Firestore reference string (`gallery:PLR-001`). */
export function toGalleryPhotoRef(photoId: string): string {
  const cleanId = photoId.trim().toUpperCase();
  return `${GALLERY_REF_PREFIX}${cleanId}`;
}

/** Returns true if a stored `photoUrl` value is a local gallery reference. */
export function isGalleryPhotoRef(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  return raw.trim().toLowerCase().startsWith(GALLERY_REF_PREFIX);
}

/**
 * Extracts the normalized gallery Photo ID from either a `gallery:PLR-001` reference
 * or a bare gallery ID (`PLR-001`) if it matches an entry in `PLAYER_PHOTO_GALLERY`.
 */
export function extractGalleryPhotoId(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.toLowerCase().startsWith(GALLERY_REF_PREFIX)) {
    const id = trimmed.slice(GALLERY_REF_PREFIX.length).trim().toUpperCase();
    return id || null;
  }

  const upper = trimmed.toUpperCase();
  if (GALLERY_BY_ID.has(upper)) {
    return upper;
  }

  return null;
}

/** Looks up a gallery photo record by ID (accepts either `PLR-001` or `gallery:PLR-001`). */
export function getGalleryPhotoById(idOrRef?: string | null): PlayerGalleryPhoto | null {
  const id = extractGalleryPhotoId(idOrRef);
  if (!id) return null;
  return GALLERY_BY_ID.get(id) ?? null;
}

/** Builds the renderable image `src` URL for a `PlayerGalleryPhoto` entry. */
export function getGalleryPhotoSrc(photo: PlayerGalleryPhoto): string {
  return resolvePublicGalleryPath(photo.filePath);
}

/**
 * Resolves any player `photoUrl` value into a browser-loadable image URL:
 * - `gallery:PLR-001` (or bare `PLR-001`) -> local HD file `/player-gallery/PLR-001.jpg`
 * - `https://...` or `data:image/...` -> passed through unchanged for backward compatibility
 * - missing or unknown gallery ID -> `null`
 */
export function resolvePlayerPhotoUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const galleryPhoto = getGalleryPhotoById(trimmed);
  if (galleryPhoto) {
    return getGalleryPhotoSrc(galleryPhoto);
  }

  if (trimmed.toLowerCase().startsWith(GALLERY_REF_PREFIX)) {
    // Unknown gallery ID — avoid passing an unresolvable `gallery:...` string to <img src>
    return null;
  }

  return trimmed;
}
