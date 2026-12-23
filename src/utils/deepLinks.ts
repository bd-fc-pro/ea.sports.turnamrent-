import { NavTab } from '../types/league';

export interface ParsedDeepLink {
  tab?: NavTab;
  clubId?: string;
  playerId?: string;
  tournamentId?: string;
  matchCode?: string;
}

export function buildDeepLinkUrl(params: {
  tab?: NavTab;
  clubId?: string;
  playerId?: string;
  tournamentId?: string;
  matchCode?: string;
}): string {
  const url = new URL(window.location.href);
  url.search = '';
  if (params.tab) url.searchParams.set('tab', params.tab);
  if (params.clubId) url.searchParams.set('club', params.clubId);
  if (params.playerId) url.searchParams.set('player', params.playerId);
  if (params.tournamentId) url.searchParams.set('tournament', params.tournamentId);
  if (params.matchCode) url.searchParams.set('match', params.matchCode);
  return url.toString();
}

export function parseCurrentDeepLink(): ParsedDeepLink {
  try {
    const params = new URLSearchParams(window.location.search);
    const validTabs: NavTab[] = [
      'arena',
      'tournaments',
      'my-matches',
      'standings',
      'market',
      'my-club',
      'admin',
      'profile',
    ];
    const rawTab = params.get('tab') as NavTab | null;
    return {
      tab: rawTab && validTabs.includes(rawTab) ? rawTab : undefined,
      clubId: params.get('club') || undefined,
      playerId: params.get('player') || undefined,
      tournamentId: params.get('tournament') || undefined,
      matchCode: params.get('match') || undefined,
    };
  } catch {
    return {};
  }
}

export function clearDeepLinkParams(): void {
  try {
    const url = new URL(window.location.href);
    if (url.search) {
      url.search = '';
      window.history.replaceState({}, '', url.toString());
    }
  } catch {
    // Ignore history API restrictions in embedded frames
  }
}

export async function copyShareUrl(url: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback
  }
  try {
    const input = document.createElement('textarea');
    input.value = url;
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(input);
    return ok;
  } catch {
    return false;
  }
}
