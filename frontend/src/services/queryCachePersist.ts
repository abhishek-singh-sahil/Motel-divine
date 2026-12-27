import type { QueryClient } from '@tanstack/react-query';

const STORAGE_KEY = 'hms_query_cache_v1';
const MAX_BYTES = 512 * 1024; // Keep localStorage lean & fast (max 512 KB)
const MAX_AGE_MS = 60 * 60 * 1000; // Auto-expire persisted snapshots after 1 hour

// Only persist fast-to-render, non-secret reference & grid queries
const PERSIST_PREFIXES = [
  'dashboard',
  'admin-rooms',
  'admin-room-categories',
  'pos-meals-menu',
  'halls',
  'party-plans',
  'daily-offers-all',
];

interface CacheEntry {
  key: unknown[];
  data: unknown;
  updatedAt: number;
}

export function hydrateQueryCache(queryClient: QueryClient): void {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as CacheEntry[];
    if (!Array.isArray(parsed)) return;
    const now = Date.now();
    for (const entry of parsed) {
      if (!entry || !Array.isArray(entry.key) || now - (entry.updatedAt || 0) > MAX_AGE_MS) {
        continue;
      }
      queryClient.setQueryData(entry.key, entry.data, { updatedAt: entry.updatedAt });
    }
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

export function clearPersistedQueryCache(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function attachQueryCachePersistence(queryClient: QueryClient): () => void {
  let timer: number | null = null;

  const flush = () => {
    timer = null;
    try {
      const entries: CacheEntry[] = [];
      const cache = queryClient.getQueryCache().getAll();
      for (const q of cache) {
        if (q.state.status !== 'success' || q.state.data === undefined) continue;
        const firstKey = String(q.queryKey[0] ?? '');
        if (!PERSIST_PREFIXES.some((p) => firstKey.startsWith(p))) continue;
        entries.push({
          key: q.queryKey as unknown[],
          data: q.state.data,
          updatedAt: q.state.dataUpdatedAt || Date.now(),
        });
      }
      const serialized = JSON.stringify(entries);
      if (serialized.length <= MAX_BYTES) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
      }
    } catch {
      // Ignore storage quota errors cleanly
    }
  };

  const unsubscribe = queryClient.getQueryCache().subscribe(() => {
    if (timer !== null) window.clearTimeout(timer);
    timer = window.setTimeout(flush, 1200);
  });

  return () => {
    unsubscribe();
    if (timer !== null) window.clearTimeout(timer);
  };
}
