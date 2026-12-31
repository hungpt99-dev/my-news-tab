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
import { loadJSON, saveJSON } from "../storage/tabStorage";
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
  const read = loadJSON<ReadArticlesStore>("readArticles", { v: 1, ids: [] });
  const saved = loadJSON<SavedArticlesStore>("savedArticles", { v: 1, items: [] });
  const summaries = loadJSON<ArticleSummariesStore>("articleSummaries", { v: 1, map: {} });
  const topics = loadJSON<TopicFeedsStore>("topicFeeds", { v: 1, feeds: [] });
  const filters = loadJSON<FiltersStore>("filters", { v: 1, byWidget: {} });

  return {
    app: EXPORT_APP_ID,
    v: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    widgets: profileWidgets[activeProfile as keyof ProfileWidgets] ?? [],
    profiles: profileWidgets,
    activeProfile,
    localCity: loadLocalCity(),
    topicFeeds: Array.isArray(topics.feeds) ? topics.feeds : [],
    savedArticles: Array.isArray(saved.items) ? saved.items : [],
    readArticles: Array.isArray(read.ids) ? read.ids : [],
    articleSummaries: summaries.map && typeof summaries.map === "object" ? summaries.map : {},
    filters: filters.byWidget && typeof filters.byWidget === "object" ? filters.byWidget : {},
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

/** Merge an export bundle into localStorage (union by id; incoming wins ties). */
export function applyImport(bundle: ExportBundle): void {
  // readArticles: union
  const prevRead = loadJSON<ReadArticlesStore>("readArticles", { v: 1, ids: [] }).ids ?? [];
  const readIds = [...new Set([...prevRead, ...asArray<string>(bundle.readArticles)])];
  saveJSON("readArticles", { v: 1, ids: readIds } satisfies ReadArticlesStore);

  // savedArticles: merge by id
  const prevSaved = loadJSON<SavedArticlesStore>("savedArticles", { v: 1, items: [] }).items ?? [];
  const savedMap = new Map<string, SavedArticle>();
  for (const a of [...prevSaved, ...asArray<SavedArticle>(bundle.savedArticles)]) {
    if (a && typeof a.id === "string") savedMap.set(a.id, a);
  }
  saveJSON("savedArticles", {
    v: 1,
    items: [...savedMap.values()].sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0)),
  } satisfies SavedArticlesStore);

  // articleSummaries: merge
  const prevSummaries = loadJSON<ArticleSummariesStore>("articleSummaries", { v: 1, map: {} }).map ?? {};
  const incomingSummaries =
    bundle.articleSummaries && typeof bundle.articleSummaries === "object"
      ? bundle.articleSummaries
      : {};
  saveJSON("articleSummaries", {
    v: 1,
    map: { ...prevSummaries, ...incomingSummaries },
  } satisfies ArticleSummariesStore);

  // topicFeeds: merge by id
  const prevTopics = loadJSON<TopicFeedsStore>("topicFeeds", { v: 1, feeds: [] }).feeds ?? [];
  const topicMap = new Map<string, TopicFeed>();
  for (const f of [...prevTopics, ...asArray<TopicFeed>(bundle.topicFeeds)]) {
    if (f && typeof f.id === "string") topicMap.set(f.id, f);
  }
  saveJSON("topicFeeds", { v: 1, feeds: [...topicMap.values()] } satisfies TopicFeedsStore);

  // filters: merge by widget id
  const prevFilters = loadJSON<FiltersStore>("filters", { v: 1, byWidget: {} }).byWidget ?? {};
  const incomingFilters =
    bundle.filters && typeof bundle.filters === "object" ? bundle.filters : {};
  saveJSON("filters", {
    v: 1,
    byWidget: { ...prevFilters, ...incomingFilters },
  } satisfies FiltersStore);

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