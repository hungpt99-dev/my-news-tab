import { hasOriginPermission } from "../ai/http";
import { isContentLanguage, type ContentLanguage } from "../i18n";
import { getPack } from "../sources/packs";
import type { SourcePack } from "../sources/types";
import type { Article, TimeRange } from "../types/news";
import { dedupeArticles, sortNewestFirst } from "./dedup";
import { fetchGoogleNews } from "./googleNews";
import { filterByTimeRange, matchArticlesByKeywords } from "./keywords";
import { parseFeedXml } from "./rss";

const MAX_ARTICLES = 30;
const MAX_LANGUAGES = 3;
const MAX_QUERIES_PER_LANGUAGE = 3;

function normalizeLanguages(languages: ContentLanguage[] | undefined, fallback?: ContentLanguage): ContentLanguage[] {
  const out: ContentLanguage[] = [];
  for (const language of languages ?? []) {
    if (isContentLanguage(language) && !out.includes(language)) out.push(language);
    if (out.length >= MAX_LANGUAGES) break;
  }
  if (out.length === 0) out.push(fallback && isContentLanguage(fallback) ? fallback : "en");
  return out;
}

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

export interface RegionalQuery {
  query: string;
  /** Primary/legacy content language; use `languages` for the news-language preference. */
  language: ContentLanguage;
  /** Selected news languages (up to 3); defaults to [language]. */
  languages?: ContentLanguage[];
  region: string;
  timeRange?: TimeRange;
  /** Extra keyword variants (from the AI planner) used to filter pack feeds. */
  keywords?: string[];
}

function filterPackArticles(
  packArticles: Article[],
  keywords: string[],
  timeRange: TimeRange | undefined,
): Article[] {
  const matched = keywords.length > 0 ? matchArticlesByKeywords(packArticles, keywords) : packArticles;
  return filterByTimeRange(matched, timeRange);
}

/**
 * Fetch news for region/languages: Google News RSS for each selected content
 * language plus matching direct feeds from the region's source pack (when that
 * pack's language is selected). Deduplicated, newest first, capped.
 */
export async function fetchRegionalNews(
  params: RegionalQuery,
  signal?: AbortSignal,
): Promise<Article[]> {
  const languages = normalizeLanguages(params.languages, params.language);
  const pack = getPack(params.region);
  const packAllowed = pack && languages.includes(pack.language) ? pack : undefined;
  const [googleLists, packArticles] = await Promise.all([
    Promise.all(
      languages.map((language) =>
        fetchGoogleNews(
          { query: params.query, language, region: params.region, timeRange: params.timeRange },
          signal,
        ),
      ),
    ),
    fetchPackArticles(packAllowed, signal),
  ]);

  const query = params.query.trim();
  const keywords = params.keywords?.length ? params.keywords : query ? [query] : [];
  const filteredPack = filterPackArticles(packArticles, keywords, params.timeRange);

  return sortNewestFirst(dedupeArticles([...googleLists.flat(), ...filteredPack])).slice(0, MAX_ARTICLES);
}

export interface PlannedLanguageQueries {
  language: ContentLanguage;
  queries: string[];
}

export interface PlannedFetchParams {
  region: string;
  timeRange?: TimeRange;
  /** Every planned keyword variant, used to filter direct pack feeds. */
  keywords?: string[];
  /** User's news-language preference; defaults to the planned languages. */
  newsLanguages?: ContentLanguage[];
}

/**
 * Fetch Google News for each planned language's queries (max 3 languages),
 * deduplicate per language, add permitted regional pack feeds, then interleave
 * the language streams round-robin so one language cannot fill the context.
 */
export async function fetchPlannedNews(
  planned: PlannedLanguageQueries[],
  params: PlannedFetchParams,
  signal?: AbortSignal,
): Promise<Article[]> {
  const groups: PlannedLanguageQueries[] = [];
  for (const item of planned) {
    if (!isContentLanguage(item.language)) continue;
    const queries = item.queries.map((q) => q.trim()).filter(Boolean).slice(0, MAX_QUERIES_PER_LANGUAGE);
    if (queries.length === 0) continue;
    if (groups.some((g) => g.language === item.language)) continue;
    groups.push({ language: item.language, queries });
    if (groups.length >= MAX_LANGUAGES) break;
  }

  const pack = getPack(params.region);
  const packLanguages = params.newsLanguages?.length
    ? normalizeLanguages(params.newsLanguages)
    : groups.map((g) => g.language);
  const packAllowed = pack && packLanguages.includes(pack.language) ? pack : undefined;

  const packPromise = fetchPackArticles(packAllowed, signal);
  const googleStreams = await Promise.all(
    groups.map(async (group) => {
      const lists = await Promise.all(
        group.queries.map((query) =>
          fetchGoogleNews(
            { query, language: group.language, region: params.region, timeRange: params.timeRange },
            signal,
          ).catch(() => [] as Article[]),
        ),
      );
      return sortNewestFirst(dedupeArticles(lists.flat()));
    }),
  );
  const packArticles = await packPromise;

  const keywords = params.keywords?.length ? params.keywords : groups.flatMap((g) => g.queries);
  const filteredPack = filterPackArticles(packArticles, keywords, params.timeRange);

  const streams = [...googleStreams];
  if (filteredPack.length > 0) {
    const streamIndex = pack ? groups.findIndex((g) => g.language === pack.language) : -1;
    if (streamIndex >= 0) {
      streams[streamIndex] = sortNewestFirst(dedupeArticles([...streams[streamIndex], ...filteredPack]));
    } else {
      streams.push(sortNewestFirst(filteredPack));
    }
  }

  const interleaved: Article[] = [];
  const maxLength = streams.reduce((max, stream) => Math.max(max, stream.length), 0);
  for (let i = 0; i < maxLength; i++) {
    for (const stream of streams) {
      if (stream[i]) interleaved.push(stream[i]);
    }
  }
  return dedupeArticles(interleaved).slice(0, MAX_ARTICLES);
}

export interface MultiQueryParams {
  language: ContentLanguage;
  region: string;
  timeRange?: TimeRange;
  keywords?: string[];
}

/** Single-language compatibility wrapper around fetchPlannedNews. */
export async function fetchNewsForQueries(
  queries: string[],
  params: MultiQueryParams,
  signal?: AbortSignal,
): Promise<Article[]> {
  return fetchPlannedNews(
    [{ language: params.language, queries }],
    { region: params.region, timeRange: params.timeRange, keywords: params.keywords },
    signal,
  );
}
