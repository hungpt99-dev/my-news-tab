const NS = "tabit.";

export function loadJSON<T>(key: string, fallback: T): T {
  try {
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

export const CACHE_TTL_MS = 20 * 60 * 1000;

export function cacheKey(sourceKey: string): string {
  return "cache:" + sourceKey;
}

export function loadCache<T>(sourceKey: string): { data: T; fetchedAt: number } | null {
  const entry = loadJSON<{ v?: number; data: T; fetchedAt: number } | null>(
    cacheKey(sourceKey),
    null,
  );
  if (!entry || typeof entry.fetchedAt !== "number") return null;
  return { data: entry.data, fetchedAt: entry.fetchedAt };
}

export function saveCache<T>(sourceKey: string, data: T): void {
  saveJSON(cacheKey(sourceKey), { v: 1, data, fetchedAt: Date.now() });
}

export function isFresh(fetchedAt: number, ttl = CACHE_TTL_MS): boolean {
  return Date.now() - fetchedAt < ttl;
}