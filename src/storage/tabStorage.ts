const NS = "mynews.";
const LEGACY_NS = "tabit.";

/** Copy a legacy `tabit.*` key into `mynews.*` once, if the new key is absent. */
function migrateLegacy(key: string): void {
  try {
    const nsKey = NS + key;
    if (localStorage.getItem(nsKey) !== null) return;
    const legacy = localStorage.getItem(LEGACY_NS + key);
    if (legacy !== null) localStorage.setItem(nsKey, legacy);
  } catch {
    /* best-effort migration */
  }
}

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    migrateLegacy(key);
    const raw = localStorage.getItem(NS + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(NS + key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

export function removeJSON(key: string): void {
  try {
    localStorage.removeItem(NS + key);
  } catch {
    /* ignore */
  }
}

export const CACHE_TTL_MS = 20 * 60 * 1000;
/** Bounds for feed caches so localStorage cannot fill up silently. */
export const MAX_CACHE_ENTRIES = 20;
export const MAX_CACHE_BYTES = 512 * 1024;

function cacheKeys(): string[] {
  const keys: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(NS + "cache.")) keys.push(k);
    }
  } catch {
    /* ignore */
  }
  return keys;
}

/** Evict least-recently-fetched cache entries beyond count/byte limits; keeps the newest entry. */
export function evictOldCaches(
  maxEntries = MAX_CACHE_ENTRIES,
  maxBytes = MAX_CACHE_BYTES,
): number {
  const entries = cacheKeys().map((key) => {
    const raw = localStorage.getItem(key) ?? "";
    let fetchedAt = 0;
    try {
      const parsed = JSON.parse(raw) as { fetchedAt?: unknown };
      if (typeof parsed.fetchedAt === "number" && Number.isFinite(parsed.fetchedAt)) fetchedAt = parsed.fetchedAt;
    } catch {
      /* treat unreadable entries as oldest */
    }
    return { key, fetchedAt, bytes: raw.length };
  });
  entries.sort((a, b) => b.fetchedAt - a.fetchedAt);
  let kept = 0;
  let bytes = 0;
  let removed = 0;
  for (const entry of entries) {
    const fits = kept === 0 || (kept < maxEntries && bytes + entry.bytes <= maxBytes);
    if (fits) {
      kept++;
      bytes += entry.bytes;
    } else {
      try {
        localStorage.removeItem(entry.key);
        removed++;
      } catch {
        /* ignore */
      }
    }
  }
  return removed;
}

export function cacheKey(sourceKey: string): string {
  return NS + "cache." + sourceKey;
}

export function loadCache<T>(sourceKey: string): { data: T; fetchedAt: number } | null {
  const entry = loadJSON<{ v?: number; data: T; fetchedAt: number } | null>(
    "cache." + sourceKey,
    null,
  );
  if (!entry || typeof entry.fetchedAt !== "number") return null;
  return { data: entry.data, fetchedAt: entry.fetchedAt };
}

export function saveCache<T>(sourceKey: string, data: T): void {
  const key = NS + "cache." + sourceKey;
  const attempt = () => {
    try {
      localStorage.setItem(key, JSON.stringify({ v: 1, data, fetchedAt: Date.now() }));
      return true;
    } catch {
      return false;
    }
  };
  if (!attempt()) {
    // Quota hit: drop older cache entries and retry before giving up silently.
    evictOldCaches(1, 0);
    attempt();
  }
  evictOldCaches();
}

export function isFresh(fetchedAt: number, ttl = CACHE_TTL_MS): boolean {
  return Date.now() - fetchedAt < ttl;
}

/** Remove every `mynews.cache.*` entry and the og:image preview cache. */
export function clearAllCaches(): void {
  try {
    cacheKeys().forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem(NS + "ogImageCache.v1");
  } catch {
    /* ignore */
  }
}

export function cacheStats(): { count: number; bytes: number } {
  let count = 0;
  let bytes = 0;
  for (const k of cacheKeys()) {
    count++;
    bytes += (localStorage.getItem(k) ?? "").length;
  }
  return { count, bytes };
}