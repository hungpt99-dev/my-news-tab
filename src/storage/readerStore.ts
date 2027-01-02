import { useSyncExternalStore } from "react";
import { isContentLanguage, regionOption, type ContentLanguage } from "../i18n";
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
import { normalizeHttpsImageUrl } from "../utils/image";
import { findTopic } from "../sources/types";
import { loadJSON, saveJSON } from "./tabStorage";

/**
 * Shared reader state backed by localStorage (`mynews.*`), exposed through
 * useSyncExternalStore so every feed, Saved view and search stays in sync.
 */

export const DEFAULT_FILTER: FilterState = { readFilter: "all", sourceFilter: [], sortBy: "relevance" };

const VALID_SORT: FilterState["sortBy"][] = ["relevance", "newest", "source"];
const VALID_RANGES = ["day", "week", "month", "any"] as const;

function sanitizePlanKeywords(raw: unknown): Partial<Record<ContentLanguage, string[]>> | null | undefined {
  if (raw === undefined) return undefined;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Partial<Record<ContentLanguage, string[]>> = {};
  for (const [lang, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!isContentLanguage(lang)) return null;
    if (!Array.isArray(value) || value.length > 12) return null;
    const cleaned: string[] = [];
    for (const item of value) {
      if (typeof item !== "string") return null;
      const trimmed = item.replace(/\s+/g, " ").trim();
      if (!trimmed) continue;
      if (trimmed.length > 80) return null;
      if (!cleaned.includes(trimmed)) cleaned.push(trimmed);
      if (cleaned.length >= 6) break;
    }
    if (cleaned.length > 0) out[lang] = cleaned;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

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
  if (!Array.isArray(s.items)) return { v: 1, items: [] };
  const items: SavedArticle[] = [];
  for (const raw of s.items) {
    if (!raw || typeof raw.id !== "string") continue;
    const imageUrl = normalizeHttpsImageUrl(raw.imageUrl);
    if (imageUrl) {
      items.push({ ...raw, imageUrl });
    } else {
      const copy = { ...raw };
      delete copy.imageUrl;
      items.push(copy);
    }
  }
  return { v: 1, items };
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
  const language = isContentLanguage(obj.language) ? obj.language : (inferredLanguage ?? ("en" as const));
  const regionRaw =
    typeof obj.region === "string" && regionOption(obj.region).code === obj.region
      ? obj.region
      : legacyMode === "vietnamese"
        ? "VN"
        : "US";
  const createdAt = typeof obj.createdAt === "number" && Number.isFinite(obj.createdAt) ? obj.createdAt : 0;
  const keywords = sanitizePlanKeywords(obj.keywords);
  if (keywords === null) return null;
  let timeRange: TopicFeed["timeRange"];
  if (obj.timeRange !== undefined) {
    if (typeof obj.timeRange !== "string" || !(VALID_RANGES as readonly string[]).includes(obj.timeRange)) return null;
    timeRange = obj.timeRange as TopicFeed["timeRange"];
  }
  const topicId =
    typeof obj.topicId === "string" && findTopic(obj.topicId) ? obj.topicId : undefined;
  const view =
    obj.view === "grid" || obj.view === "magazine" || obj.view === "compact" ? obj.view : undefined;
  const columns =
    obj.columns === "auto" || obj.columns === 2 || obj.columns === 3 || obj.columns === 4
      ? obj.columns
      : undefined;
  const storyCount =
    typeof obj.storyCount === "number" && Number.isFinite(obj.storyCount)
      ? Math.min(30, Math.max(1, Math.round(obj.storyCount)))
      : undefined;
  const accentColor =
    typeof obj.accentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(obj.accentColor)
      ? obj.accentColor
      : undefined;
  const showImages = typeof obj.showImages === "boolean" ? obj.showImages : undefined;
  return {
    id: obj.id,
    title: title || query,
    query,
    language,
    region: regionRaw,
    createdAt,
    ...(topicId ? { topicId } : {}),
    ...(keywords ? { keywords } : {}),
    ...(timeRange ? { timeRange } : {}),
    ...(view ? { view } : {}),
    ...(columns ? { columns } : {}),
    ...(storyCount ? { storyCount } : {}),
    ...(accentColor ? { accentColor } : {}),
    ...(showImages !== undefined ? { showImages } : {}),
  };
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
  const byWidget: Record<string, FilterState> = {};
  if (s.byWidget && typeof s.byWidget === "object") {
    for (const [id, raw] of Object.entries(s.byWidget as Record<string, unknown>)) {
      if (!raw || typeof raw !== "object") continue;
      const val = raw as Partial<FilterState>;
      byWidget[id] = {
        readFilter: val.readFilter === "unread" ? "unread" : "all",
        sourceFilter: Array.isArray(val.sourceFilter)
          ? val.sourceFilter.filter((v): v is string => typeof v === "string")
          : [],
        sortBy: VALID_SORT.includes(val.sortBy as FilterState["sortBy"])
          ? (val.sortBy as FilterState["sortBy"])
          : "relevance",
      };
    }
  }
  return { v: 1, byWidget };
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
  const imageUrl = normalizeHttpsImageUrl(article.imageUrl);
  const item: SavedArticle = {
    id,
    title: article.title,
    url: article.url,
    source: article.source,
    summary,
    ...(imageUrl ? { imageUrl } : {}),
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
  const merged: TopicFeed = { ...next[idx], ...patch };
  // Editing the query invalidates a followed search plan.
  if (patch.query !== undefined && patch.query !== next[idx].query) {
    delete merged.keywords;
    delete merged.timeRange;
  }
  next[idx] = merged;
  topicFeeds = next;
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  emit();
}

export function deleteTopic(id: string): void {
  topicFeeds = topicFeeds.filter((f) => f.id !== id);
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  emit();
}

/** Persist a new topic order (ids not present are kept at the end). */
export function reorderTopics(ids: string[]): void {
  const byId = new Map(topicFeeds.map((f) => [f.id, f]));
  const next: TopicFeed[] = [];
  for (const id of ids) {
    const feed = byId.get(id);
    if (feed) {
      next.push(feed);
      byId.delete(id);
    }
  }
  for (const feed of topicFeeds) {
    if (byId.has(feed.id)) next.push(feed);
  }
  if (next.length === topicFeeds.length && next.every((f, i) => f.id === topicFeeds[i].id)) return;
  topicFeeds = next;
  saveJSON("topicFeeds", { v: 1, feeds: topicFeeds } satisfies TopicFeedsStore);
  emit();
}

export function setFilter(widgetId: string, patch: Partial<FilterState>): void {
  const current = filters[widgetId] ?? DEFAULT_FILTER;
  filters = { ...filters, [widgetId]: { ...current, ...patch } };
  saveJSON("filters", { v: 1, byWidget: filters } satisfies FiltersStore);
  emit();
}

/** Reset one widget's filters (clears read/source filters and sort) without creating new keys. */
export function resetFilter(widgetId: string): void {
  setFilter(widgetId, { readFilter: "all", sourceFilter: [], sortBy: "relevance" });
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
