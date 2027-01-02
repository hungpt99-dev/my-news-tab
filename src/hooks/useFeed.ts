import { useCallback, useEffect, useRef, useState } from "react";
import type { Language } from "../i18n";
import { fetchRegionalNews } from "../news/fetchRegionalNews";
import { CACHE_TTL_MS, loadCache, saveCache } from "../storage/tabStorage";
import type { Article } from "../types/news";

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
  language: Language;
  region: string;
  /** Bump to force a refresh that bypasses the TTL (keeps current data visible). */
  refreshToken?: number;
}

function cacheSourceKey(params: FeedParams): string {
  return `feed:${params.language}:${params.region}:${params.query.trim().toLowerCase()}`;
}

/**
 * Load news for a topic feed or region. Cached articles are shown immediately
 * (even when stale) and stay visible while a refresh is in flight; a failed
 * refresh keeps the cached articles and surfaces a non-destructive error.
 */
export function useFeed(params: FeedParams): FeedState & { refresh: () => void } {
  const { query, language, region, refreshToken = 0 } = params;
  const key = cacheSourceKey({ query, language, region });
  const [state, setState] = useState<FeedState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const stateRef = useRef<FeedState>(state);
  stateRef.current = state;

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

    fetchRegionalNews({ query, language, region }, controller.signal)
      .then((articles) => {
        if (controller.signal.aborted) return;
        const fetchedAt = Date.now();
        saveCache(key, articles);
        setState({ status: "success", articles, fetchedAt, stale: false, refreshing: false });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, language, region, query, refreshToken, attempt]);

  return { ...state, refresh };
}
