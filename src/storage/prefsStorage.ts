import { BUILTIN_BACKGROUNDS } from "../services/backgrounds";
import {
  MAX_NEWS_LANGUAGES,
  defaultNewsLanguages,
  defaultPrefs,
  sanitizePrefs,
  type FontScale,
  type Prefs,
} from "../settings/schema";

export { MAX_NEWS_LANGUAGES, defaultNewsLanguages, defaultPrefs, sanitizePrefs };
export type { FontScale, Prefs };

const PREFS_KEY = "smart-homepage.prefs.v1";
const BG_KEY = "smart-homepage.background.v1";

/**
 * Load settings, migrating older records that predate the typed schema:
 * missing fields get defaults and the legacy background key becomes prefs.background.
 */
export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaultPrefs();
    const parsedRaw = JSON.parse(raw) as unknown;
    const prefs = sanitizePrefs(parsedRaw);
    const isObject = Boolean(parsedRaw) && typeof parsedRaw === "object" && !Array.isArray(parsedRaw);
    if (isObject && !("background" in (parsedRaw as Record<string, unknown>))) {
      const legacy = loadBackgroundImage();
      if (legacy && BUILTIN_BACKGROUNDS.includes(legacy)) {
        prefs.background = { ...prefs.background, type: "builtin", value: legacy };
      }
    }
    return prefs;
  } catch {
    return defaultPrefs();
  }
}

/** Persist settings; returns false when browser storage is full or unavailable. */
export function savePrefs(prefs: Prefs): boolean {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

/** Legacy background key read only for migration to prefs.background. */
export function loadBackgroundImage(): string | null {
  try {
    return localStorage.getItem(BG_KEY);
  } catch {
    return null;
  }
}

export function saveBackgroundImage(dataUrl: string): void {
  try {
    localStorage.setItem(BG_KEY, dataUrl);
  } catch {
    /* best effort legacy key */
  }
}

export function clearBackgroundImage(): void {
  try {
    localStorage.removeItem(BG_KEY);
  } catch {
    /* ignore */
  }
}
