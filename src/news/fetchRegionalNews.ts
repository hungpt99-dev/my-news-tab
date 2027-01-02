import { hasOriginPermission } from "../ai/http";
import { isContentLanguage, type ContentLanguage } from "../i18n";
import { getPack } from "../sources/packs";
import { topicFeedsFor, topicPublisherSourcesFor } from "../sources/topicFeeds";
import type { NewsSource, SourcePack } from "../sources/types";
import type { Article, TimeRange } from "../types/news";
import { dedupeArticles, sortNewestFirst } from "./dedup";
import { fetchGoogleNews } from "./googleNews";
import { filterByTimeRange, matchArticlesByKeywords } from "./keywords";
import { parseFeedXml } from "./rss";

const MAX_ARTICLES = 30;
const MAX_LANGUAGES = 3;
const MAX_QUERIES_PER_LANGUAGE = 3;
const PUBLISHER_CONCURRENCY = 3;
const PRESET_FALLBACK_THRESHOLD = 7;

function normalizeLanguages(languages: ContentLanguage[] | undefined, fallback?: ContentLanguage): ContentLanguage[] {
  const out: ContentLanguage[] = [];
  for (const language of languages ?? []) {
    if (isContentLanguage(language) && !out.includes(language)) out.push(language);
    if (out.length >= MAX_LANGUAGES) break;
  }
  if (out.length === 0) out.push(fallback && isContentLanguage(fallback) ? fallback : "en");
  return out;
}

async function mapPool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await run(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchDirectSource(
  source: NewsSource,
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

/** Fetch a batch of direct feeds, bounded to avoid hammering publishers. */
export async function fetchSourceArticles(
  sources: NewsSource[],
  signal?: AbortSignal,
  timeoutMs = 12_000,
): Promise<Article[]> {
  if (sources.length === 0) return [];
  const lists = await mapPool(sources, PUBLISHER_CONCURRENCY, (source) =>
    fetchDirectSource(source, signal, timeoutMs),
  );
  return lists.flat();
}

/** Fetch all permitted direct feeds in a pack. Unreachable/unpermitted feeds are skipped. */
export async function fetchPackArticles(
  pack: SourcePack | undefined,
  signal?: AbortSignal,
  timeoutMs = 12_000,
): Promise<Article[]> {
  if (!pack || pack.sources.length === 0) return [];
  return fetchSourceArticles(pack.sources, signal, timeoutMs);
}

function customPublisherSources(region: string, languages: ContentLanguage[]): NewsSource[] {
  const out: NewsSource[] = [];
  const seen = new Set<string>();
  const add = (source: NewsSource) => {
    if (seen.has(source.url)) return;
    seen.add(source.url);
    out.push(source);
  };
  const pack = getPack(region);
  if (pack && languages.includes(pack.language)) {
    for (const source of pack.sources) add(source);
  } else {
    // Region/language without a top-news pack (e.g. French Canada): use its topic feeds.
    for (const language of languages) {
      for (const source of topicPublisherSourcesFor(region, language)) add(source);
    }
  }
  return out;
}

export interface RegionalQuery {
  query: string;
  /** Primary/legacy content language; use `languages` for the news-language preference. */
  language: ContentLanguage;
  /** Selected news languages (up to 3); defaults to [language]. */
  languages?: ContentLanguage[];
  region: string;
  timeRange?: TimeRange;
  /** Extra keyword variants (from the AI planner) used to filter publisher feeds. */
  keywords?: string[];
  /** Preset topic id: use that topic's publisher category feeds instead of keyword-filtering. */
  topicId?: string;
}

function filterPackArticles(
  packArticles: Article[],
  keywords: string[],
  timeRange: TimeRange | undefined,
): Article[] {
  const matched = keywords.length > 0 ? matchArticlesByKeywords(packArticles, keywords) : packArticles;
  return filterByTimeRange(matched, timeRange);
}

async function fetchPresetTopicNews(
  params: RegionalQuery,
  topicId: string,
  signal?: AbortSignal,
): Promise<Article[]> {
  const languages = normalizeLanguages(params.languages, params.language);
  const sources = topicFeedsFor(params.region, params.language, topicId);
  const direct = filterByTimeRange(await fetchSourceArticles(sources, signal), params.timeRange);
  if (direct.length >= PRESET_FALLBACK_THRESHOLD) {
    return sortNewestFirst(dedupeArticles(direct)).slice(0, MAX_ARTICLES);
  }

  // Unpermitted/empty publisher feeds fall back to Google News; fill with it.
  let google: Article[] = [];
  try {
    const lists = await Promise.all(
      languages.map((language) =>
        fetchGoogleNews(
          { query: params.query, language, region: params.region, timeRange: params.timeRange },
          signal,
        ),
      ),
    );
    google = lists.flat();
  } catch (err) {
    if (direct.length > 0) return sortNewestFirst(dedupeArticles(direct)).slice(0, MAX_ARTICLES);
    throw err;
  }
  return sortNewestFirst(dedupeArticles([...direct, ...google])).slice(0, MAX_ARTICLES);
}

/**
 * Fetch news for region/languages: publisher category feeds for preset topics,
 * or Google News plus keyword-matched publisher feeds for custom topics.
 */
export async function fetchRegionalNews(
  params: RegionalQuery,
  signal?: AbortSignal,
): Promise<Article[]> {
  if (params.topicId) return fetchPresetTopicNews(params, params.topicId, signal);

  const languages = normalizeLanguages(params.languages, params.language);
  const [googleLists, packArticles] = await Promise.all([
    Promise.all(
      languages.map((language) =>
        fetchGoogleNews(
          { query: params.query, language, region: params.region, timeRange: params.timeRange },
          signal,
        ),
      ),
    ),
    fetchSourceArticles(customPublisherSources(params.region, languages), signal),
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
  /** Every planned keyword variant, used to filter publisher feeds. */
  keywords?: string[];
  /** User's news-language preference; defaults to the planned languages. */
  newsLanguages?: ContentLanguage[];
}

/**
 * Fetch Google News for each planned language's queries (max 3 languages),
 * deduplicate per language, add keyword-matched publisher feeds, then
 * interleave the language streams round-robin so one language cannot fill the context.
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

  const publisherPromise = fetchSourceArticles(
    customPublisherSources(params.region, packLanguages),
    signal,
  );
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
  const packArticles = await publisherPromise;

  const keywords = params.keywords?.length ? params.keywords : groups.flatMap((g) => g.queries);
  const filteredPack = filterPackArticles(packArticles, keywords, params.timeRange);

  const streams = [...googleStreams];
  if (filteredPack.length > 0) {
    const streamIndex = pack ? groups.findIndex((g) => g.language === pack.language) : -1;
    if (streamIndex >= 0) {
      streams[streamIndex] = sortNewestFirst(dedupeArticles([...streams[streamIndex], ...filteredPack]));
    } else {
      streams.push(sortNewestFirst(dedupeArticles(filteredPack)));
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
