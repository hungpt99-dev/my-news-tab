import {
  loadPrefs,
  savePrefs,
  type Prefs,
} from "../storage/prefsStorage";
import {
  loadActiveProfile,
  loadLocalCity,
  loadProfileWidgets,
  saveActiveProfile,
  saveLocalCity,
  saveProfileWidgets,
  type ProfileWidgets,
} from "../storage/profileStorage";
import {
  ARTICLE_SUMMARIES_KEY,
  FILTERS_KEY,
  READ_ARTICLES_KEY,
  SAVED_ARTICLES_KEY,
  TOPIC_FEEDS_KEY,
  loadArticleSummaries,
  loadFilters,
  loadReadArticles,
  loadSavedArticles,
  loadTopicFeeds,
} from "../storage/readerStore";
import { saveJSON } from "../storage/tabStorage";
import type { FilterState, SavedArticle, TopicFeed } from "../types/tab";
import type { WidgetConfig } from "../types/widget";

export const EXPORT_APP_ID = "my-news-tab";
export const EXPORT_VERSION = 1;

export interface ExportBundle {
  app: typeof EXPORT_APP_ID;
  v: typeof EXPORT_VERSION;
  exportedAt: string;
  /** Widgets of the active profile. */
  widgets: WidgetConfig[];
  /** Every profile's widgets, keyed by profile id. */
  profiles: ProfileWidgets;
  activeProfile: string;
  localCity: string;
  topicFeeds: TopicFeed[];
  savedArticles: SavedArticle[];
  readArticles: string[];
  articleSummaries: Record<string, string>;
  filters: Record<string, FilterState>;
  settings: Prefs;
}

export function exportData(): ExportBundle {
  const profileWidgets = loadProfileWidgets();
  const activeProfile = loadActiveProfile() ?? "custom";

  return {
    app: EXPORT_APP_ID,
    v: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    widgets: profileWidgets[activeProfile as keyof ProfileWidgets] ?? [],
    profiles: profileWidgets,
    activeProfile,
    localCity: loadLocalCity(),
    topicFeeds: loadTopicFeeds(),
    savedArticles: loadSavedArticles(),
    readArticles: loadReadArticles(),
    articleSummaries: loadArticleSummaries(),
    filters: loadFilters(),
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

export function parseExportFile(text: string): { bundle?: ExportBundle; error?: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "That file is not valid JSON." };
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: "The export file must be a JSON object." };
  }
  const obj = raw as Partial<ExportBundle>;
  if (obj.app !== EXPORT_APP_ID) {
    return { error: "This doesn't look like a My News Tab export." };
  }
  return { bundle: obj as ExportBundle };
}

export interface ImportStats {
  topicFeeds: number;
  savedArticles: number;
  readArticles: number;
  articleSummaries: number;
  profiles: number;
}

export function importStats(bundle: ExportBundle): ImportStats {
  return {
    topicFeeds: Array.isArray(bundle.topicFeeds) ? bundle.topicFeeds.length : 0,
    savedArticles: Array.isArray(bundle.savedArticles) ? bundle.savedArticles.length : 0,
    readArticles: Array.isArray(bundle.readArticles) ? bundle.readArticles.length : 0,
    articleSummaries:
      bundle.articleSummaries && typeof bundle.articleSummaries === "object"
        ? Object.keys(bundle.articleSummaries).length
        : 0,
    profiles: bundle.profiles && typeof bundle.profiles === "object" ? Object.keys(bundle.profiles).length : 0,
  };
}

function asArray<T>(v: unknown): T[] {
  return Array.isArray(v) ? (v as T[]) : [];
}

function stringMap(v: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return out;
  for (const [key, value] of Object.entries(v as Record<string, unknown>)) {
    if (typeof value === "string") out[key] = value;
  }
  return out;
}

/** Merge an export bundle into localStorage (union by id; incoming wins ties). */
export function applyImport(bundle: ExportBundle): void {
  // readArticles: union
  const prevRead = loadReadArticles();
  const readIds = [...new Set([...prevRead, ...asArray<string>(bundle.readArticles)])].filter(
    (id): id is string => typeof id === "string",
  );
  saveJSON(READ_ARTICLES_KEY, readIds);

  // savedArticles: merge by id
  const prevSaved = loadSavedArticles();
  const savedMap = new Map<string, SavedArticle>();
  for (const a of [...prevSaved, ...asArray<SavedArticle>(bundle.savedArticles)]) {
    if (a && typeof a.id === "string") savedMap.set(a.id, a);
  }
  saveJSON(
    SAVED_ARTICLES_KEY,
    [...savedMap.values()].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0)),
  );

  // articleSummaries: merge
  const prevSummaries = loadArticleSummaries();
  const incomingSummaries = stringMap(bundle.articleSummaries);
  saveJSON(ARTICLE_SUMMARIES_KEY, { ...prevSummaries, ...incomingSummaries });

  // topicFeeds: merge by id
  const prevTopics = loadTopicFeeds();
  const topicMap = new Map<string, TopicFeed>();
  for (const f of [...prevTopics, ...asArray<TopicFeed>(bundle.topicFeeds)]) {
    if (f && typeof f.id === "string") topicMap.set(f.id, f);
  }
  saveJSON(TOPIC_FEEDS_KEY, [...topicMap.values()]);

  // filters: merge by widget id
  const prevFilters = loadFilters();
  const incomingFilters =
    bundle.filters && typeof bundle.filters === "object" ? bundle.filters : {};
  saveJSON(FILTERS_KEY, { ...prevFilters, ...incomingFilters });

  // profiles / widgets: merge per profile by widget id
  const prevProfiles = loadProfileWidgets();
  const incomingProfiles =
    bundle.profiles && typeof bundle.profiles === "object" ? bundle.profiles : {};
  const mergedProfiles: ProfileWidgets = { ...prevProfiles };
  for (const [pid, list] of Object.entries(incomingProfiles)) {
    const key = pid as keyof ProfileWidgets;
    const existing = prevProfiles[key] ?? [];
    const map = new Map<string, WidgetConfig>();
    for (const w of [...existing, ...asArray<WidgetConfig>(list)]) {
      if (w && typeof w.id === "string") map.set(w.id, w);
    }
    mergedProfiles[key] = [...map.values()];
  }
  // Back-compat: a bundle with only `widgets` (no `profiles`).
  if (Object.keys(incomingProfiles).length === 0 && asArray<WidgetConfig>(bundle.widgets).length > 0) {
    const pid = (bundle.activeProfile ?? loadActiveProfile() ?? "custom") as keyof ProfileWidgets;
    const existing = prevProfiles[pid] ?? [];
    const map = new Map<string, WidgetConfig>();
    for (const w of [...existing, ...asArray<WidgetConfig>(bundle.widgets)]) {
      if (w && typeof w.id === "string") map.set(w.id, w);
    }
    mergedProfiles[pid] = [...map.values()];
  }
  saveProfileWidgets(mergedProfiles);

  if (typeof bundle.activeProfile === "string" && bundle.activeProfile) {
    saveActiveProfile(bundle.activeProfile as Parameters<typeof saveActiveProfile>[0]);
  }
  if (typeof bundle.localCity === "string") saveLocalCity(bundle.localCity);

  if (bundle.settings && typeof bundle.settings === "object") {
    savePrefs({ ...loadPrefs(), ...bundle.settings });
  }
}

/** Remove every key owned by this extension and reload to defaults. */
export function resetAllData(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith("mynews.") || k.startsWith("smart-homepage.") || k.startsWith("tabit."))) {
        keys.push(k);
      }
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* ignore */
  }
}
