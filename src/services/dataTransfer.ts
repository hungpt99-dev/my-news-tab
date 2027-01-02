import { isContentLanguage, regionOption, type ContentLanguage } from "../i18n";
import {
  getReaderSnapshot,
  replaceReaderStores,
  sanitizeTopicFeed,
} from "../storage/readerStore";
import { clearBackgroundImage, loadPrefs, sanitizePrefs, savePrefs, type Prefs } from "../storage/prefsStorage";
import { clearAllApiKeys, saveAISettings } from "../ai/settings";
import { isHttpUrl } from "../utils/url";
import { normalizeHttpsImageUrl } from "../utils/image";
import type { FilterState, SavedArticle, TopicFeed } from "../types/tab";

export const EXPORT_APP_ID = "my-news-tab";
export const EXPORT_VERSION = 2;

export interface ExportBundle {
  app: typeof EXPORT_APP_ID;
  v: typeof EXPORT_VERSION;
  exportedAt: string;
  topicFeeds: TopicFeed[];
  savedArticles: SavedArticle[];
  readArticles: string[];
  articleSummaries: Record<string, string>;
  filters: Record<string, FilterState>;
  settings: Prefs;
}

export type ImportErrorCode =
  | "invalid_json"
  | "not_object"
  | "wrong_app"
  | "unsupported_version"
  | "invalid_data";

export const MAX_EXPORT_BYTES = 2 * 1024 * 1024;
const LIMITS = { topics: 100, saved: 5000, read: 20000, summaries: 5000, filters: 500 };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

function sanitizeFilters(raw: unknown): Record<string, FilterState> | null {
  if (raw === undefined) return {};
  if (!isPlainObject(raw)) return null;
  const entries = Object.entries(raw);
  if (entries.length > LIMITS.filters) return null;
  const out: Record<string, FilterState> = {};
  for (const [id, value] of entries) {
    if (!isPlainObject(value)) return null;
    const readFilter = value.readFilter === "unread" ? "unread" : "all";
    const sortBy =
      value.sortBy === "source" || value.sortBy === "newest" || value.sortBy === "relevance"
        ? value.sortBy
        : "relevance";
    const sourceFilter = Array.isArray(value.sourceFilter)
      ? value.sourceFilter.filter((s): s is string => typeof s === "string")
      : [];
    out[id] = { readFilter, sourceFilter, sortBy };
  }
  return out;
}

function sanitizeSavedArticles(raw: unknown): SavedArticle[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > LIMITS.saved) return null;
  const out: SavedArticle[] = [];
  for (const item of raw) {
    if (!isPlainObject(item)) return null;
    if (typeof item.id !== "string" || !item.id) return null;
    if (typeof item.title !== "string" || typeof item.url !== "string") return null;
    if (!isHttpUrl(item.url)) return null;
    const imageUrl = typeof item.imageUrl === "string" ? normalizeHttpsImageUrl(item.imageUrl) : undefined;
    out.push({
      id: item.id,
      title: item.title,
      url: item.url,
      source: typeof item.source === "string" ? item.source : "",
      ...(typeof item.summary === "string" && item.summary ? { summary: item.summary } : {}),
      ...(imageUrl ? { imageUrl } : {}),
      savedAt: typeof item.savedAt === "number" && Number.isFinite(item.savedAt) ? item.savedAt : 0,
    });
  }
  return out;
}

function sanitizeSummaries(raw: unknown): Record<string, string> | null {
  if (raw === undefined) return {};
  if (!isPlainObject(raw)) return null;
  const entries = Object.entries(raw);
  if (entries.length > LIMITS.summaries) return null;
  const out: Record<string, string> = {};
  for (const [id, value] of entries) {
    if (typeof value !== "string") return null;
    if (value) out[id] = value.slice(0, 2000);
  }
  return out;
}

/**
 * Validate an export file. Only known fields are copied; anything else
 * (including API-key-like fields) is dropped, and malformed data rejects the file.
 */
export function parseExportFile(text: string): { bundle?: ExportBundle; error?: ImportErrorCode } {
  if (typeof text !== "string" || text.length > MAX_EXPORT_BYTES) return { error: "invalid_data" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "invalid_json" };
  }
  if (!isPlainObject(raw)) return { error: "not_object" };
  if (raw.app !== EXPORT_APP_ID) return { error: "wrong_app" };
  if (typeof raw.v !== "number" || !Number.isInteger(raw.v) || raw.v < 1 || raw.v > EXPORT_VERSION) {
    return { error: "unsupported_version" };
  }

  // topicFeeds: accept legacy (v1) feed shapes via sanitizeTopicFeed, but reject non-arrays / malformed entries.
  let topicFeeds: TopicFeed[] = [];
  if (raw.topicFeeds !== undefined) {
    if (!Array.isArray(raw.topicFeeds) || raw.topicFeeds.length > LIMITS.topics) {
      return { error: "invalid_data" };
    }
    for (const item of raw.topicFeeds) {
      if (!isPlainObject(item) || typeof item.id !== "string" || typeof item.title !== "string") {
        return { error: "invalid_data" };
      }
      if (item.language !== undefined && !isContentLanguage(item.language)) return { error: "invalid_data" };
      if (item.region !== undefined && (typeof item.region !== "string" || regionOption(item.region).code !== item.region)) {
        return { error: "invalid_data" };
      }
      const feed = sanitizeTopicFeed({ ...item, language: item.language ?? ("en" as ContentLanguage) });
      if (!feed) return { error: "invalid_data" };
      topicFeeds.push(feed);
    }
  }

  const savedArticles = sanitizeSavedArticles(raw.savedArticles);
  if (savedArticles === null) return { error: "invalid_data" };

  let readArticles: string[] = [];
  if (raw.readArticles !== undefined) {
    if (!Array.isArray(raw.readArticles) || raw.readArticles.length > LIMITS.read) {
      return { error: "invalid_data" };
    }
    for (const id of raw.readArticles) {
      if (typeof id !== "string") return { error: "invalid_data" };
      readArticles.push(id);
    }
  }

  const articleSummaries = sanitizeSummaries(raw.articleSummaries);
  if (articleSummaries === null) return { error: "invalid_data" };

  const filters = sanitizeFilters(raw.filters);
  if (filters === null) return { error: "invalid_data" };

  if (raw.settings !== undefined && !isPlainObject(raw.settings)) return { error: "invalid_data" };
  const settings = sanitizePrefs(raw.settings);

  return {
    bundle: {
      app: EXPORT_APP_ID,
      v: EXPORT_VERSION,
      exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
      topicFeeds,
      savedArticles,
      readArticles,
      articleSummaries,
      filters,
      settings,
    },
  };
}

export function exportData(): ExportBundle {
  const snapshot = getReaderSnapshot();
  return {
    app: EXPORT_APP_ID,
    v: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    topicFeeds: snapshot.topicFeeds,
    savedArticles: snapshot.savedItems,
    readArticles: snapshot.readIds,
    articleSummaries: snapshot.summaries,
    filters: snapshot.filters,
    settings: loadPrefs(),
  };
}

export function downloadExport(): void {
  const bundle = exportData();
  const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `my-news-tab-export-${bundle.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export interface ImportStats {
  topicFeeds: number;
  savedArticles: number;
  readArticles: number;
  articleSummaries: number;
}

export function importStats(bundle: ExportBundle): ImportStats {
  return {
    topicFeeds: bundle.topicFeeds.length,
    savedArticles: bundle.savedArticles.length,
    readArticles: bundle.readArticles.length,
    articleSummaries: Object.keys(bundle.articleSummaries).length,
  };
}

/** Merge a validated bundle into local storage (union by id; incoming wins ties). */
export function applyImport(bundle: ExportBundle): void {
  const prev = getReaderSnapshot();

  const readIds = [...new Set([...prev.readIds, ...bundle.readArticles])];

  const savedMap = new Map<string, SavedArticle>();
  for (const a of [...prev.savedItems, ...bundle.savedArticles]) savedMap.set(a.id, a);
  const savedItems = [...savedMap.values()].sort((a, b) => b.savedAt - a.savedAt);

  const summaries = { ...prev.summaries, ...bundle.articleSummaries };

  const topicMap = new Map<string, TopicFeed>();
  for (const f of [...prev.topicFeeds, ...bundle.topicFeeds]) topicMap.set(f.id, f);

  const filters = { ...prev.filters, ...bundle.filters };

  replaceReaderStores({
    readIds,
    savedItems,
    summaries,
    topicFeeds: [...topicMap.values()],
    filters,
  });

  savePrefs(sanitizePrefs({ ...loadPrefs(), ...bundle.settings }));
}

/** Remove every piece of extension-owned data (including API keys). */
export async function resetAllData(): Promise<void> {
  await clearAllApiKeys();
  try {
    await saveAISettings({ provider: "gemini", models: {} });
  } catch {
    /* best effort */
  }
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("mynews.") || k.startsWith("smart-homepage.") || k.startsWith("tabit."))) {
        keys.push(k);
      }
    }
    keys.forEach((k) => localStorage.removeItem(k));
    clearBackgroundImage();
  } catch {
    /* ignore */
  }
}
