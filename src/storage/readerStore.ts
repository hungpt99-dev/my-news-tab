import { useSyncExternalStore } from "react";
import type { FilterState, SavedArticle, TopicFeed } from "../types/tab";
import type { NewsArticle } from "../types/widget";
import { articleId } from "../utils/articleId";
import { loadJSON, saveJSON } from "./tabStorage";

/**
 * Shared reader state backed by localStorage (`mynews.*`), exposed through
 * useSyncExternalStore so every News widget, topic feed, Saved view and Search
 * stays in sync without prop drilling or a context provider.
 *
 * Stored values use the direct JSON shapes documented in the README:
 *   mynews.readArticles      -> string[]
 *   mynews.savedArticles     -> SavedArticle[]
 *   mynews.articleSummaries  -> Record<articleId, string>
 *   mynews.topicFeeds        -> TopicFeed[]
 *   mynews.filters           -> Record<widgetId, FilterState>
 * Legacy `{ v: 1, ids/items/feeds/map/byWidget }` wrappers are still read.
 */

export const READ_ARTICLES_KEY = "readArticles";
export const SAVED_ARTICLES_KEY = "savedArticles";
export const ARTICLE_SUMMARIES_KEY = "articleSummaries";
export const TOPIC_FEEDS_KEY = "topicFeeds";
export const FILTERS_KEY = "filters";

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

function arrayField(raw: unknown, field: string): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (raw && typeof raw === "object") {
    const legacy = (raw as Record<string, unknown>)[field];
    if (Array.isArray(legacy)) return legacy;
  }
  return [];
}

export function loadReadArticles(): string[] {
  const raw = loadJSON<unknown>(READ_ARTICLES_KEY, null);
  return arrayField(raw, "ids").filter((x): x is string => typeof x === "string");
}

export function loadSavedArticles(): SavedArticle[] {
  const raw = loadJSON<unknown>(SAVED_ARTICLES_KEY, null);
  return arrayField(raw, "items").filter(
    (x): x is SavedArticle =>
      !!x && typeof x === "object" && typeof (x as SavedArticle).id === "string",
  );
}

export function loadArticleSummaries(): Record<string, string> {
  const raw = loadJSON<unknown>(ARTICLE_SUMMARIES_KEY, null);
  let source: unknown = raw;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const legacyMap = (raw as Record<string, unknown>).map;
    if (legacyMap && typeof legacyMap === "object" && !Array.isArray(legacyMap)) {
      source = legacyMap;
    }
  }
  const out: Record<string, string> = {};
  if (source && typeof source === "object" && !Array.isArray(source)) {
    for (const [key, value] of Object.entries(source as Record<string, unknown>)) {
      if (typeof value === "string") out[key] = value;
    }
  }
  return out;
}

export function loadTopicFeeds(): TopicFeed[] {
  const raw = loadJSON<unknown>(TOPIC_FEEDS_KEY, null);
  return arrayField(raw, "feeds").filter(
    (x): x is TopicFeed => !!x && typeof x === "object" && typeof (x as TopicFeed).id === "string",
  );
}

function normalizeFilter(raw: unknown): FilterState {
  if (!raw || typeof raw !== "object") return DEFAULT_FILTER;
  const value = raw as Partial<FilterState>;
  return {
    readFilter: value.readFilter === "unread" ? "unread" : "all",
    sourceFilter: Array.isArray(value.sourceFilter)
      ? value.sourceFilter.filter((x): x is string => typeof x === "string")
      : [],
    sortBy: value.sortBy === "source" ? "source" : "newest",
  };
}

export function loadFilters(): Record<string, FilterState> {
  const raw = loadJSON<unknown>(FILTERS_KEY, null);
  let source: unknown = raw;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const legacy = (raw as Record<string, unknown>).byWidget;
    if (legacy && typeof legacy === "object" && !Array.isArray(legacy)) source = legacy;
  }
  const out: Record<string, FilterState> = {};
  if (source && typeof source === "object" && !Array.isArray(source)) {
    for (const [id, value] of Object.entries(source as Record<string, unknown>)) {
      out[id] = normalizeFilter(value);
    }
  }
  return out;
}

let readIds: string[] = loadReadArticles();
let savedItems: SavedArticle[] = loadSavedArticles();
let summaries: Record<string, string> = loadArticleSummaries();
let topicFeeds: TopicFeed[] = loadTopicFeeds();
let filters: Record<string, FilterState> = loadFilters();

function reloadFromStorage(): void {
  readIds = loadReadArticles();
  savedItems = loadSavedArticles();
  summaries = loadArticleSummaries();
  topicFeeds = loadTopicFeeds();
  filters = loadFilters();
}

// Cross-tab sync.
if (typeof window !== "undefined") hookStorage();

// ---- actions ----

export function markRead(id: string): void {
  if (readIds.includes(id)) return;
  readIds = [...readIds, id];
  saveJSON(READ_ARTICLES_KEY, readIds);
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
  saveJSON(READ_ARTICLES_KEY, readIds);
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
  saveJSON(SAVED_ARTICLES_KEY, savedItems);
  emit();
}

export function unsaveArticle(id: string): void {
  if (!savedItems.some((s) => s.id === id)) return;
  savedItems = savedItems.filter((s) => s.id !== id);
  saveJSON(SAVED_ARTICLES_KEY, savedItems);
  emit();
}

export function setSummary(id: string, text: string): void {
  if (!text) return;
  if (summaries[id] === text) return;
  summaries = { ...summaries, [id]: text };
  saveJSON(ARTICLE_SUMMARIES_KEY, summaries);
  emit();
}

export function getSummary(id: string): string | undefined {
  return summaries[id];
}

export function addTopic(feed: TopicFeed): void {
  topicFeeds = [...topicFeeds, feed];
  saveJSON(TOPIC_FEEDS_KEY, topicFeeds);
  emit();
}

export function updateTopic(id: string, patch: Partial<Omit<TopicFeed, "id">>): void {
  const idx = topicFeeds.findIndex((f) => f.id === id);
  if (idx < 0) return;
  const next = [...topicFeeds];
  next[idx] = { ...next[idx], ...patch };
  topicFeeds = next;
  saveJSON(TOPIC_FEEDS_KEY, topicFeeds);
  emit();
}

export function deleteTopic(id: string): void {
  topicFeeds = topicFeeds.filter((f) => f.id !== id);
  saveJSON(TOPIC_FEEDS_KEY, topicFeeds);
  emit();
}

export function setFilter(widgetId: string, patch: Partial<FilterState>): void {
  const current = filters[widgetId] ?? DEFAULT_FILTER;
  filters = { ...filters, [widgetId]: { ...current, ...patch } };
  saveJSON(FILTERS_KEY, filters);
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
  return useSyncExternalStore(
    subscribe,
    () => filters[widgetId] ?? DEFAULT_FILTER,
    () => filters[widgetId] ?? DEFAULT_FILTER,
  );
}
