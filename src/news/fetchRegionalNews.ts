import { hasOriginPermission } from "../ai/http";
import type { Language } from "../i18n";
import { getPack } from "../sources/packs";
import type { SourcePack } from "../sources/types";
import type { Article, TimeRange } from "../types/news";
import { dedupeArticles, sortNewestFirst } from "./dedup";
import { fetchGoogleNews } from "./googleNews";
import { parseFeedXml } from "./rss";

const MAX_ARTICLES = 30;

async function fetchDirectSource(
  source: { name: string; url: string },
  signal: AbortSignal | undefined,
  timeoutMs: number,
): Promise<Article[]> {
  try {
    const origin = `${new URL(source.url).origin}/*`;
    if (!(await hasOriginPermission(origin))) return [];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const res = await fetch(source.url, { signal: controller.signal });
      if (!res.ok) return [];
      return parseFeedXml(await res.text(), source.name);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  } catch {
    return [];
  }
}

/** Fetch all permitted direct feeds in a pack. Unreachable/unpermitted feeds are skipped. */
export async function fetchPackArticles(
  pack: SourcePack | undefined,
  signal?: AbortSignal,
  timeoutMs = 12_000,
): Promise<Article[]> {
  if (!pack || pack.sources.length === 0) return [];
  const lists = await Promise.all(pack.sources.map((s) => fetchDirectSource(s, signal, timeoutMs)));
  return lists.flat();
}

function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase();
}

function matchesAnyKeyword(articles: Article[], keywords: string[]): Article[] {
  const needles = keywords.map((k) => normalizeForMatch(k.trim())).filter((k) => k.length >= 2);
  if (needles.length === 0) return [];
  return articles.filter((a) => {
    const haystack = normalizeForMatch(`${a.title} ${a.description ?? ""}`);
    return needles.some((n) => haystack.includes(n));
  });
}

export interface RegionalQuery {
  query: string;
  language: Language;
  region: string;
  timeRange?: TimeRange;
  /** Extra keyword variants (from the AI planner) used to filter pack feeds. */
  keywords?: string[];
}

/**
 * Fetch news for a region/language: Google News RSS plus matching direct feeds
 * from the region's source pack. Deduplicated, newest first, capped.
 */
export async function fetchRegionalNews(
  params: RegionalQuery,
  signal?: AbortSignal,
): Promise<Article[]> {
  const pack = getPack(params.region);
  const packAllowed = pack && pack.language === params.language ? pack : undefined;
  const [google, packArticles] = await Promise.all([
    fetchGoogleNews(
      {
        query: params.query,
        language: params.language,
        region: params.region,
        timeRange: params.timeRange,
      },
      signal,
    ),
    fetchPackArticles(packAllowed, signal),
  ]);

  const query = params.query.trim();
  const keywords = params.keywords?.length ? params.keywords : query ? [query] : [];
  const filteredPack = query || keywords.length > 0 ? matchesAnyKeyword(packArticles, keywords) : packArticles;

  return sortNewestFirst(dedupeArticles([...google, ...filteredPack])).slice(0, MAX_ARTICLES);
}

export interface MultiQueryParams {
  language: Language;
  region: string;
  timeRange?: TimeRange;
  keywords?: string[];
}

/**
 * Fetch Google News for several planned queries in parallel plus the region's
 * permitted pack feeds filtered by every keyword. Deduplicated, newest first.
 */
export async function fetchNewsForQueries(
  queries: string[],
  params: MultiQueryParams,
  signal?: AbortSignal,
): Promise<Article[]> {
  const pack = getPack(params.region);
  const packAllowed = pack && pack.language === params.language ? pack : undefined;
  const effectiveQueries = queries.map((q) => q.trim()).filter(Boolean);
  const keywords = params.keywords?.length
    ? params.keywords
    : effectiveQueries;

  const [googleLists, packArticles] = await Promise.all([
    Promise.all(
      (effectiveQueries.length > 0 ? effectiveQueries : [""])
        .slice(0, 4)
        .map((query) =>
          fetchGoogleNews(
            { query, language: params.language, region: params.region, timeRange: params.timeRange },
            signal,
          ).catch(() => [] as Article[]),
        ),
    ),
    fetchPackArticles(packAllowed, signal),
  ]);

  const google = googleLists.flat();
  const filteredPack = keywords.length > 0 ? matchesAnyKeyword(packArticles, keywords) : packArticles;
  if (google.length === 0 && filteredPack.length === 0 && effectiveQueries.length > 0) {
    // Every planned query failed independently; surface the failure.
    throw new Error("News fetch failed");
  }
  return sortNewestFirst(dedupeArticles([...google, ...filteredPack])).slice(0, MAX_ARTICLES);
}
