/**
 * Validation Synchronicity Layer — mirrors firebase-blueprint.json and firestore.rules
 * verbatim for maxLength limits and regex patterns before executing Firestore mutations.
 */

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  SHORT_CODE_PATTERN: /^[A-Z0-9]+$/,
  ACCENT_HEX_PATTERN: /^#[0-9A-Fa-f]{6}$/,
  NATIONALITY_PATTERN: /^[A-Z]+$/,
  ID_MAX: 128,
  SHORT_ID_MAX: 64,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MAX: 160,
  SEASON_NAME_MAX: 64,
  CLUB_NAME_MAX: 60,
  CITY_MAX: 40,
  MANAGER_NAME_MAX: 60,
  PLAYER_NAME_MAX: 60,
  PLAYER_SHORT_NAME_MAX: 24,
  HEADLINE_MAX: 140,
  DETAIL_MAX: 280,
  TIMESTAMP_MAX: 40,
  HIGHLIGHT_MAX: 40,
  PLAYER_PHOTO_URL_MAX: 280000,
  MAX_ACTIVE_PLAYERS: 7,
  MAX_BENCH_PLAYERS: 2,
  MAX_SQUAD_SIZE: 7,
  MAX_FORM_ENTRIES: 5,
  MAX_GOALSCORERS: 25,
} as const;

export function sanitizeId(id: string, maxLen: number = BLUEPRINT_LIMITS.SHORT_ID_MAX): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, maxLen);
  return cleaned || 'id-default';
}

export function truncateString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

export function clampMoney(val: number, min = 1, max = 50000): number {
  const rounded = roundMoney(val);
  return Math.min(max, Math.max(min, rounded));
}

export function isValidBlueprintId(id: string, maxLen: number = BLUEPRINT_LIMITS.ID_MAX): boolean {
  return id.length >= 1 && id.length <= maxLen && BLUEPRINT_LIMITS.ID_PATTERN.test(id);
}

export function sanitizePlayerPhotoUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > BLUEPRINT_LIMITS.PLAYER_PHOTO_URL_MAX) return null;
  if (/^gallery:[A-Za-z0-9_\-]{1,48}$/i.test(trimmed)) {
    const id = trimmed.slice('gallery:'.length).toUpperCase();
    return `gallery:${id}`;
  }
  if (
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed) ||
    /^https:\/\/[^\s"'<>]+$/i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}
