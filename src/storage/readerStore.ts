import { useSyncExternalStore } from "react";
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
import type { NewsArticle } from "../types/widget";
import { articleId } from "../utils/articleId";
import { loadJSON, saveJSON } from "./tabStorage";

/**
 * Shared reader state backed by localStorage (`mynews.*`), exposed through
 * useSyncExternalStore so every News widget, topic feed, Saved view and Search
 * stays in sync without prop drilling or a context provider.
 */

export const DEFAULT_FILTER: FilterState = {
  readFilter: "all",
  sourceFilter: [],
  sortBy: "newest",
};

type Listener = () => void;
const listeners = new Set<Listener>();

function emit(): void {
  for (const l of listeners) l();
}

function subscribe(listener: Listener): () => void {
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
  return {
    v: 1,
    map: s.map && typeof s.map === "object" ? (s.map as Record<string, string>) : {},
  };
}

function topicsStore(): TopicFeedsStore {
  const s = loadStore<TopicFeedsStore>("topicFeeds", { v: 1, feeds: [] });
  return { v: 1, feeds: Array.isArray(s.feeds) ? s.feeds.filter((x) => x && typeof x.id === "string") : [] };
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

// Cross-tab sync.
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

export function saveArticle(article: NewsArticle, summary?: string): void {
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
  return useSyncExternalStore(subscribe, () => filters[widgetId] ?? DEFAULT_FILTER, () => filters[widgetId] ?? DEFAULT_FILTER);
}