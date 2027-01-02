import { useSyncExternalStore } from "react";
import { isLanguage, regionOption } from "../i18n";
import type {
  ArticleSummariesStore,
  FilterState,
  FiltersStore,
  ReadArticlesStore,
  SavedArticle,
  SavedArticlesStore,
  TopicFeed,
  TopicFeedsStore,
} from "../types/tab";
import type { Article } from "../types/news";
import { articleId } from "../utils/articleId";
import { loadJSON, saveJSON } from "./tabStorage";

/**
 * Shared reader state backed by localStorage (`mynews.*`), exposed through
 * useSyncExternalStore so every feed, Saved view and search stays in sync.
 */

export const DEFAULT_FILTER: FilterState = { readFilter: "all", sourceFilter: [], sortBy: "newest" };

type Listener = () => void;
const listeners = new Set<Listener>();

function emit(): void {
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function hookStorage(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("storage", (e) => {
    if (!e.key || !e.key.startsWith("mynews.")) return;
    reloadFromStorage();
    emit();
  });
}

function loadStore<T extends { v?: number }>(key: string, fallback: T): T {
  const parsed = loadJSON<T>(key, fallback);
  if (!parsed || typeof parsed !== "object") return fallback;
  return { ...fallback, ...parsed } as T;
}

function readIdsStore(): ReadArticlesStore {
  const s = loadStore<ReadArticlesStore>("readArticles", { v: 1, ids: [] });
  return { v: 1, ids: Array.isArray(s.ids) ? s.ids.filter((x): x is string => typeof x === "string") : [] };
}

function savedStore(): SavedArticlesStore {
  const s = loadStore<SavedArticlesStore>("savedArticles", { v: 1, items: [] });
  return { v: 1, items: Array.isArray(s.items) ? s.items.filter((x) => x && typeof x.id === "string") : [] };
}

function summariesStore(): ArticleSummariesStore {
  const s = loadStore<ArticleSummariesStore>("articleSummaries", { v: 1, map: {} });
  const map: Record<string, string> = {};
  if (s.map && typeof s.map === "object") {
    for (const [k, v] of Object.entries(s.map as Record<string, unknown>)) {
      if (typeof v === "string" && v) map[k] = v;
    }
  }
  return { v: 1, map };
}

/** Accept only well-formed topic feeds; migrate legacy ones (drop sourceMode). */
export function sanitizeTopicFeed(raw: unknown): TopicFeed | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== "string" || !obj.id.trim()) return null;
  const query = typeof obj.query === "string" ? obj.query.trim() : "";
  const title =
    typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, 120) : query.slice(0, 80);
  if (!title && !query) return null;
  const legacyMode = obj.sourceMode;
  const inferredLanguage = legacyMode === "vietnamese" ? "vi" : undefined;
  const language = isLanguage(obj.language) ? obj.language : (inferredLanguage ?? ("en" as const));
  const regionRaw =
    typeof obj.region === "string" && regionOption(obj.region).code === obj.region
      ? obj.region
      : legacyMode === "vietnamese"
        ? "VN"
        : "US";
  const createdAt = typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt) ? obj.createdAt : 0;
  return { id: obj.id, title: title || query, query, language, region: regionRaw, createdAt };
}

function topicsStore(): TopicFeedsStore {
  const s = loadStore<TopicFeedsStore>("topicFeeds", { v: 1, feeds: [] });
  const feeds = Array.isArray(s.feeds)
    ? s.feeds.map(sanitizeTopicFeed).filter((f): f is TopicFeed => f !== null)
    : [];
  return { v: 1, feeds };
}

function filtersStore(): FiltersStore {
  const s = loadStore<FiltersStore>("filters", { v: 1, byWidget: {} });
  return {
    v: 1,
    byWidget: s.byWidget && typeof s.byWidget === "object" ? (s.byWidget as Record<string, FilterState>) : {},
  };
}

let readIds: string[] = readIdsStore().ids;
let savedItems: SavedArticle[] = savedStore().items;
let summaries: Record<string, string> = summariesStore().map;
let topicFeeds: TopicFeed[] = topicsStore().feeds;
let filters: Record<string, FilterState> = filtersStore().byWidget;

function reloadFromStorage(): void {
  readIds = readIdsStore().ids;
  savedItems = savedStore().items;
  summaries = summariesStore().map;
  topicFeeds = topicsStore().feeds;
  filters = filtersStore().byWidget;
}

if (typeof window !== "undefined") hookStorage();

// ---- actions ----

export function markRead(id: string): void {
  if (readIds.includes(id)) return;
  readIds = [...readIds, id];
  saveJSON("readArticles", { v: 1, ids: readIds } satisfies ReadArticlesStore);
  emit();
}

export function markAllRead(ids: string[]): void {
  const set = new Set(readIds);
  let changed = false;
  for (const id of ids) {
    if (!set.has(id)) {
      set.add(id);
      changed = true;
    }
  }
  if (!changed) return;
  readIds = [...set];
  saveJSON("readArticles", { v: 1, ids: readIds } satisfies ReadArticlesStore);
  emit();
}

export function saveArticle(article: Article, summary?: string): void {
  const id = articleId(article);
  if (savedItems.some((s) => s.id === id)) return;
  const item: SavedArticle = {
    id,
    title: article.title,
    url: article.url,
    source: article.source,
    summary,
    savedAt: Date.now(),
  };
  savedItems = [item, ...savedItems];
  saveJSON("savedArticles", { v: 1, items: savedItems } satisfies SavedArticlesStore);
  emit();
}

export function unsaveArticle(id: string): void {
  if (!savedItems.some((s) => s.id === id)) return;
  savedItems = savedItems.filter((s) => s.id !== id);
  saveJSON("savedArticles", { v: 1, items: savedItems } satisfies SavedArticlesStore);
  emit();
}

/** Store a successful AI summary. Only call with a validated, successful result. */
export function setSummary(id: string, text: string): void {
  if (!text) return;
  if (summaries[id] === text) return;
  summaries = { ...summaries, [id]: text };
  saveJSON("articleSummaries", { v: 1, map: summaries } satisfies ArticleSummariesStore);
  emit();
}

export function getSummary(id: string): string | undefined {
  return summaries[id];
}

export function addTopic(feed: TopicFeed): void {
  if (topicFeeds.some((f) => f.id === feed.id)) return;
  topicFeeds = [...topicFeeds, feed];
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  emit();
}

export function updateTopic(id: string, patch: Partial<Omit<TopicFeed, "id">>): void {
  const idx = topicFeeds.findIndex((f) => f.id === id);
  if (idx < 0) return;
  const next = [...topicFeeds];
  next[idx] = { ...next[idx], ...patch };
  topicFeeds = next;
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  emit();
}

export function deleteTopic(id: string): void {
  topicFeeds = topicFeeds.filter((f) => f.id !== id);
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  emit();
}

export function setFilter(widgetId: string, patch: Partial<FilterState>): void {
  const current = filters[widgetId] ?? DEFAULT_FILTER;
  filters = { ...filters, [widgetId]: { ...current, ...patch } };
  saveJSON("filters", { v: 1, byWidget: filters } satisfies FiltersStore);
  emit();
}

/** Replace all reader stores (used by import apply). */
export function replaceReaderStores(next: {
  readIds: string[];
  savedItems: SavedArticle[];
  summaries: Record<string, string>;
  topicFeeds: TopicFeed[];
  filters: Record<string, FilterState>;
}): void {
  readIds = next.readIds;
  savedItems = next.savedItems;
  summaries = next.summaries;
  topicFeeds = next.topicFeeds;
  filters = next.filters;
  saveJSON("readArticles", { v: 1, ids: readIds } satisfies ReadArticlesStore);
  saveJSON("savedArticles", { v: 1, items: savedItems } satisfies SavedArticlesStore);
  saveJSON("articleSummaries", { v: 1, map: summaries } satisfies ArticleSummariesStore);
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  saveJSON("filters", { v: 1, byWidget: filters } satisfies FiltersStore);
  emit();
}

export function getReaderSnapshot() {
  return { readIds, savedItems, summaries, topicFeeds, filters };
}

// ---- hooks ----

export function useReadIds(): string[] {
  return useSyncExternalStore(subscribe, () => readIds, () => readIds);
}

export function useSavedArticles(): SavedArticle[] {
  return useSyncExternalStore(subscribe, () => savedItems, () => savedItems);
}

export function useSummaries(): Record<string, string> {
  return useSyncExternalStore(subscribe, () => summaries, () => summaries);
}

export function useTopicFeeds(): TopicFeed[] {
  return useSyncExternalStore(subscribe, () => topicFeeds, () => topicFeeds);
}

export function useFilterState(widgetId: string): FilterState {
  return useSyncExternalStore(
    subscribe,
    () => filters[widgetId] ?? DEFAULT_FILTER,
    () => filters[widgetId] ?? DEFAULT_FILTER,
  );
}
