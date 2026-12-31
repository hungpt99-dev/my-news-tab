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
  saveJSON("cache." + sourceKey, { v: 1, data, fetchedAt: Date.now() });
}

export function isFresh(fetchedAt: number, ttl = CACHE_TTL_MS): boolean {
  return Date.now() - fetchedAt < ttl;
}

/** Remove every `mynews.cache.*` entry. */
export function clearAllCaches(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(NS + "cache.")) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}

export function cacheStats(): { count: number; bytes: number } {
  let count = 0;
  let bytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(NS + "cache.")) continue;
      count++;
      bytes += (localStorage.getItem(k) ?? "").length;
    }
  } catch {
    /* ignore */
  }
  return { count, bytes };
}