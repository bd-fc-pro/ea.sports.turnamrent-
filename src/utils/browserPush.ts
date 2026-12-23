const PUSH_PREF_KEY = 'bd_fc_pro_browser_push_enabled';
const DELIVERED_IDS_KEY = 'bd_fc_pro_browser_push_seen_ids';

export type BrowserPushPermission = 'unsupported' | 'default' | 'granted' | 'denied';

export function getBrowserPushPermission(): BrowserPushPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as BrowserPushPermission;
}

export function isBrowserPushEnabled(): boolean {
  if (getBrowserPushPermission() !== 'granted') return false;
  try {
    return window.localStorage.getItem(PUSH_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBrowserPushPreference(enabled: boolean): void {
  try {
    window.localStorage.setItem(PUSH_PREF_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage error
  }
}

export async function requestBrowserPushPermission(): Promise<BrowserPushPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      setBrowserPushPreference(true);
    }
    return result as BrowserPushPermission;
  } catch {
    return getBrowserPushPermission();
  }
}

function getSeenIds(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(DELIVERED_IDS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function markSeenId(id: string): void {
  try {
    const seen = getSeenIds();
    seen.add(id);
    const trimmed = Array.from(seen).slice(-60);
    window.sessionStorage.setItem(DELIVERED_IDS_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore sessionStorage error
  }
}

export function dispatchBrowserNotification(params: {
  id: string;
  title: string;
  body: string;
  tag?: string;
}): boolean {
  if (!isBrowserPushEnabled()) return false;
  const seen = getSeenIds();
  if (seen.has(params.id)) return false;
  markSeenId(params.id);

  try {
    const iconPath = `${import.meta.env.BASE_URL || '/'}pwa-192x192.png`;
    new Notification(params.title, {
      body: params.body,
      icon: iconPath,
      badge: iconPath,
      tag: params.tag || params.id,
    });
    return true;
  } catch {
    return false;
  }
}
