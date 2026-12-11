import {
  CachedLeagueSnapshot,
  EMPTY_REVISIONS,
  LeagueRevisions,
} from '../types/infrastructure';
import { LeagueState } from '../types/league';

const IDB_NAME = 'bd_fc_pro_offline_cache';
const IDB_VERSION = 1;
const STORE_NAME = 'league_snapshots';
const LS_FALLBACK_PREFIX = 'bd_fc_pro_snapshot_v2:';

function openCacheDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'cacheKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readLocalStorageFallback(cacheKey: string): CachedLeagueSnapshot | null {
  try {
    const raw = window.localStorage.getItem(`${LS_FALLBACK_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLeagueSnapshot;
    if (!parsed || !parsed.state || !Array.isArray(parsed.state.clubs)) {
      return null;
    }
    return {
      ...parsed,
      revisions: { ...EMPTY_REVISIONS, ...(parsed.revisions || {}) },
    };
  } catch {
    return null;
  }
}

function writeLocalStorageFallback(snapshot: CachedLeagueSnapshot): void {
  try {
    window.localStorage.setItem(
      `${LS_FALLBACK_PREFIX}${snapshot.cacheKey}`,
      JSON.stringify(snapshot)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export async function readCachedLeague(cacheKey: string): Promise<CachedLeagueSnapshot | null> {
  const idb = await openCacheDb();
  if (idb) {
    try {
      const fromIdb = await new Promise<CachedLeagueSnapshot | null>((resolve) => {
        const tx = idb.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get(cacheKey);
        req.onsuccess = () => {
          const val = req.result as CachedLeagueSnapshot | undefined;
          if (val && val.state && Array.isArray(val.state.clubs)) {
            resolve({
              ...val,
              revisions: { ...EMPTY_REVISIONS, ...(val.revisions || {}) },
            });
          } else {
            resolve(null);
          }
        };
        req.onerror = () => resolve(null);
      });
      if (fromIdb) return fromIdb;
    } catch {
      // Fall through to localStorage
    }
  }
  return readLocalStorageFallback(cacheKey);
}

export async function writeCachedLeague(snapshot: CachedLeagueSnapshot): Promise<void> {
  writeLocalStorageFallback(snapshot);
  const idb = await openCacheDb();
  if (!idb) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(snapshot);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // localStorage fallback already persisted
  }
}

export async function updateCachedLeagueState(
  cacheKey: string,
  shardId: string,
  state: LeagueState,
  revisions?: Partial<LeagueRevisions>
): Promise<CachedLeagueSnapshot> {
  const prev = await readCachedLeague(cacheKey);
  const nextSnapshot: CachedLeagueSnapshot = {
    cacheKey,
    shardId,
    updatedAt: Date.now(),
    revisions: {
      ...EMPTY_REVISIONS,
      ...(prev?.revisions || {}),
      ...(revisions || {}),
    },
    state,
  };
  await writeCachedLeague(nextSnapshot);
  return nextSnapshot;
}

export async function clearCachedLeague(cacheKey: string): Promise<void> {
  try {
    window.localStorage.removeItem(`${LS_FALLBACK_PREFIX}${cacheKey}`);
  } catch {
    // Ignore
  }
  const idb = await openCacheDb();
  if (!idb) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(cacheKey);
      req.onsuccess = () => resolve();
      req.onerror = () => resolve();
    });
  } catch {
    // Ignore
  }
}
