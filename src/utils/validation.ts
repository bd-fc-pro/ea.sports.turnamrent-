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
  MAX_ACTIVE_PLAYERS: 5,
  MAX_SQUAD_SIZE: 6,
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

export function clampMoney(val: number, min = 0.5, max = 500): number {
  const rounded = roundMoney(val);
  return Math.min(max, Math.max(min, rounded));
}

export function isValidBlueprintId(id: string, maxLen: number = BLUEPRINT_LIMITS.ID_MAX): boolean {
  return id.length >= 1 && id.length <= maxLen && BLUEPRINT_LIMITS.ID_PATTERN.test(id);
}
