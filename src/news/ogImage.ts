import type { Article } from "../types/news";
import { decodeHtmlEntities, normalizeHttpsImageUrl } from "../utils/image";

const CACHE_KEY = "mynews.ogImageCache.v1";
const MAX_CACHE_ENTRIES = 300;
const SUCCESS_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 60 * 60 * 1000;
const MAX_TEXT_BYTES = 512 * 1024;

interface CacheEntry {
  imageUrl?: string;
  at: number;
}

type CacheMap = Record<string, CacheEntry>;

interface FetchOptions {
  signal?: AbortSignal;
  fetcher?: typeof fetch;
  concurrency?: number;
}

function loadCache(): CacheMap {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: CacheMap = {};
    for (const [url, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object") continue;
      const obj = value as Record<string, unknown>;
      if (typeof obj.at !== "number") continue;
      const imageUrl = typeof obj.imageUrl === "string" ? normalizeHttpsImageUrl(obj.imageUrl) : undefined;
      out[url] = imageUrl ? { imageUrl, at: obj.at } : { at: obj.at };
    }
    return out;
  } catch {
    return {};
  }
}

function saveCache(cache: CacheMap): void {
  try {
    const entries = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_CACHE_ENTRIES);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* quota or unavailable storage: preview cache is best-effort */
  }
}

export function clearOgImageCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    /* ignore */
  }
}

/** Google News RSS links are redirect shells; previews are intentionally not scraped from them. */
export function isGoogleNewsUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "news.google.com" || host.endsWith(".news.google.com");
  } catch {
    return false;
  }
}

function metaAttrs(tag: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(tag))) {
    const name = match[1].toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[name] = decodeHtmlEntities(value);
  }
  return attrs;
}

/** Extract the first usable og:image / twitter:image from an HTML document. */
export function extractOgImage(html: string, pageUrl?: string): string | undefined {
  if (!html) return undefined;
  // Limit scanning to the head when present; meta tags belong there.
  const headEnd = html.search(/<\/head>/i);
  const scope = headEnd > 0 ? html.slice(0, headEnd) : html.slice(0, 100_000);
  const tags = scope.match(/<meta\b[^>]*>/gi) ?? [];
  const keys = [
    "og:image",
    "og:image:url",
    "og:image:secure_url",
    "twitter:image",
    "twitter:image:src",
  ];
  for (const tag of tags) {
    const attrs = metaAttrs(tag);
    const key = (attrs.property ?? attrs.name ?? attrs.itemprop ?? "").toLowerCase();
    if (!keys.includes(key)) continue;
    const content = attrs.content?.trim();
    if (!content) continue;
    let candidate = content;
    if (pageUrl && !/^(?:https?:)?\/\//i.test(candidate) && !/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
      try {
        candidate = new URL(candidate, pageUrl).toString();
      } catch {
        continue;
      }
    }
    const normalized = normalizeHttpsImageUrl(candidate);
    if (normalized) return normalized;
  }
  return undefined;
}

/**
 * Fetch one article page and extract its og:image. Google News links are
 * skipped because their redirect/consent behavior is unreliable.
 */
export async function fetchOgImage(articleUrl: string, options: FetchOptions = {}): Promise<string | undefined> {
  if (!/^https:\/\//i.test(articleUrl) || isGoogleNewsUrl(articleUrl)) return undefined;
  const fetcher = options.fetcher ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const res = await fetcher(articleUrl, {
      signal: controller.signal,
      credentials: "omit",
      redirect: "follow",
      headers: { Accept: "text/html,application/xhtml+xml" },
    });
    if (!res.ok) return undefined;
    const type = res.headers.get("content-type") ?? "";
    if (type && !type.toLowerCase().includes("html")) return undefined;
    const text = (await res.text()).slice(0, MAX_TEXT_BYTES);
    return extractOgImage(text, res.url || articleUrl);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", onAbort);
  }
}

function isFresh(entry: CacheEntry): boolean {
  const ttl = entry.imageUrl ? SUCCESS_TTL_MS : MISS_TTL_MS;
  return Date.now() - entry.at < ttl;
}

/**
 * Enrich articles that lack imageUrl by reading og:image from their pages,
 * capped at four concurrent requests, with a local cache.
 */
export async function enrichArticleImages(
  articles: Article[],
  options: FetchOptions = {},
): Promise<Article[]> {
  const concurrency = Math.max(1, Math.min(options.concurrency ?? 4, 4));
  const cache = loadCache();
  const out = articles.map((article) => ({ ...article }));
  const pending: { index: number; url: string }[] = [];
  let cacheDirty = false;

  out.forEach((article, index) => {
    if (article.imageUrl) return;
    if (!/^https:\/\//i.test(article.url) || isGoogleNewsUrl(article.url)) return;
    const cached = cache[article.url];
    if (cached && isFresh(cached)) {
      if (cached.imageUrl) out[index] = { ...article, imageUrl: cached.imageUrl };
      return;
    }
    pending.push({ index, url: article.url });
  });

  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, pending.length) }, async () => {
    while (cursor < pending.length) {
      if (options.signal?.aborted) return;
      const item = pending[cursor++];
      const imageUrl = await fetchOgImage(item.url, options);
      cache[item.url] = imageUrl ? { imageUrl, at: Date.now() } : { at: Date.now() };
      cacheDirty = true;
      if (imageUrl && out[item.index]) out[item.index] = { ...out[item.index], imageUrl };
    }
  });
  await Promise.all(workers);
  if (cacheDirty) saveCache(cache);
  return out;
}
