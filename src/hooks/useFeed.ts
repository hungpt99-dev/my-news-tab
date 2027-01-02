import { useCallback, useEffect, useState } from "react";
import { isContentLanguage, type ContentLanguage } from "../i18n";
import { fetchPlannedNews, fetchRegionalNews } from "../news/fetchRegionalNews";
import { enrichArticleImages } from "../news/ogImage";
import { CACHE_TTL_MS, loadCache, saveCache } from "../storage/tabStorage";
import type { Article, TimeRange } from "../types/news";

export type FeedState =
  | { status: "loading" }
  | {
      status: "success";
      articles: Article[];
      fetchedAt: number;
      stale: boolean;
      refreshing: boolean;
      error?: string;
    }
  | { status: "error"; message: string };

export interface FeedParams {
  query: string;
  language: ContentLanguage;
  region: string;
  newsLanguages?: ContentLanguage[];
  /** Followed AI search plan keywords per content language. */
  keywords?: Partial<Record<ContentLanguage, string[]>>;
  timeRange?: TimeRange;
  /** Preset topic id, which uses its publisher category feeds. */
  topicId?: string;
  /** Opt-in: read og:image from article pages when images are enabled. */
  richPreviews?: boolean;
  loadImages?: boolean;
  /** Bump to force a refresh that bypasses the TTL (keeps current data visible). */
  refreshToken?: number;
}

function cacheSourceKey(params: FeedParams): string {
  const base = `feed:${params.language}:${params.region}:${params.query.trim().toLowerCase()}${params.topicId ? `:topic=${params.topicId}` : ""}`;
  const languages = params.newsLanguages?.length ? params.newsLanguages : [params.language];
  const planEntries = Object.entries(params.keywords ?? {}).filter(
    (entry): entry is [ContentLanguage, string[]] =>
      isContentLanguage(entry[0]) && Array.isArray(entry[1]) && entry[1].length > 0,
  );
  const isDefaultLanguages = languages.length === 1 && languages[0] === params.language;
  const range = params.timeRange ?? "any";
  if (planEntries.length === 0 && range === "any" && isDefaultLanguages) return base;
  const planPart = planEntries.map(([lang, queries]) => `${lang}=${queries.join("|")}`).join(";");
  return `${base}:${languages.join("+")}:${range}:${planPart}`;
}

function plannedGroups(
  keywords: Partial<Record<ContentLanguage, string[]>> | undefined,
): { language: ContentLanguage; queries: string[] }[] {
  const groups: { language: ContentLanguage; queries: string[] }[] = [];
  for (const [language, queries] of Object.entries(keywords ?? {})) {
    if (!isContentLanguage(language) || !Array.isArray(queries)) continue;
    const cleaned = queries.map((q) => q.trim()).filter(Boolean).slice(0, 3);
    if (cleaned.length > 0) groups.push({ language, queries: cleaned });
    if (groups.length >= 3) break;
  }
  return groups;
}

/**
 * Load news for a topic feed. Cached articles are shown immediately (even
 * when stale) and stay visible while a refresh is in flight; a failed refresh
 * keeps the cached articles and surfaces a non-destructive error.
 */
export function useFeed(params: FeedParams): FeedState & { refresh: () => void } {
  const {
    query,
    language,
    region,
    newsLanguages,
    keywords,
    timeRange,
    topicId,
    richPreviews = false,
    loadImages = true,
    refreshToken = 0,
  } = params;
  const key = cacheSourceKey(params);
  const [state, setState] = useState<FeedState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    const cached = loadCache<Article[]>(key);
    const hasCache = cached !== null && Array.isArray(cached.data);

    if (hasCache && Date.now() - cached.fetchedAt < CACHE_TTL_MS && refreshToken === 0 && attempt === 0) {
      setState({ status: "success", articles: cached.data, fetchedAt: cached.fetchedAt, stale: false, refreshing: false });
      return;
    }

    if (hasCache) {
      setState({
        status: "success",
        articles: cached.data,
        fetchedAt: cached.fetchedAt,
        stale: true,
        refreshing: true,
      });
    } else {
      setState({ status: "loading" });
    }

    const groups = plannedGroups(keywords);
    const request = (signal: AbortSignal): Promise<Article[]> => {
      if (groups.length > 0) {
        const planKeywords = groups.flatMap((g) => g.queries);
        return fetchPlannedNews(
          groups,
          {
            region,
            timeRange,
            keywords: planKeywords,
            newsLanguages: newsLanguages?.length ? newsLanguages : groups.map((g) => g.language),
          },
          signal,
        );
      }
      return fetchRegionalNews(
        {
          query,
          language,
          languages: newsLanguages?.length ? newsLanguages : [language],
          region,
          timeRange,
          topicId,
        },
        signal,
      );
    };

    request(controller.signal)
      .then((articles) => {
        if (controller.signal.aborted) return;
        const fetchedAt = Date.now();
        saveCache(key, articles);
        setState({ status: "success", articles, fetchedAt, stale: false, refreshing: false });

        if (richPreviews && loadImages) {
          void enrichArticleImages(articles, { signal: controller.signal }).then((enriched) => {
            if (controller.signal.aborted) return;
            const changed = enriched.some((article, index) => article.imageUrl !== articles[index]?.imageUrl);
            if (!changed) return;
            saveCache(key, enriched);
            setState((prev) =>
              prev.status === "success" ? { ...prev, articles: enriched } : prev,
            );
          });
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const message = err instanceof Error ? err.message : "News request failed";
        const latest = loadCache<Article[]>(key);
        if (latest && Array.isArray(latest.data)) {
          setState({
            status: "success",
            articles: latest.data,
            fetchedAt: latest.fetchedAt,
            stale: true,
            refreshing: false,
            error: message,
          });
        } else {
          setState({ status: "error", message });
        }
      });

    return () => controller.abort();
    // `key` includes query/language/region/newsLanguages/keywords/timeRange.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, refreshToken, attempt]);

  return { ...state, refresh };
}
