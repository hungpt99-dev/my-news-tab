import {
  REGIONS,
  detectLanguage,
  detectRegion,
  isContentLanguage,
  isLanguage,
  type ContentLanguage,
  type Language,
} from "../i18n";
import { getPack } from "../sources/packs";

export type FontScale = "small" | "medium" | "large";

export const MAX_NEWS_LANGUAGES = 3;

export interface Prefs {
  language: Language;
  /** Region code from REGIONS, e.g. "US", "VN". */
  region: string;
  /** Content languages for news feeds/search, separate from the UI language. */
  newsLanguages: ContentLanguage[];
  fontScale: FontScale;
  /** false = 24-hour */
  hour12: boolean;
  /** "auto" = browser's local zone, otherwise an IANA zone like "America/New_York" */
  timeZone: string;
  /** False until onboarding (language, region, topics) is completed. */
  onboarded: boolean;
  /** Show remote article images; off shows colored placeholders. */
  loadImages: boolean;
  /** Opt-in og:image previews from article pages (requests optional host permission). */
  richPreviews: boolean;
}

/** Default content languages: [UI language, region pack language], deduped, capped at 3. */
export function defaultNewsLanguages(language: Language, region: string): ContentLanguage[] {
  const out: ContentLanguage[] = [language];
  const packLanguage = getPack(region)?.language;
  if (packLanguage && !out.includes(packLanguage)) out.push(packLanguage);
  return out.slice(0, MAX_NEWS_LANGUAGES);
}

export function defaultPrefs(): Prefs {
  const language = detectLanguage();
  const region = detectRegion(language);
  return {
    language,
    region,
    newsLanguages: defaultNewsLanguages(language, region),
    fontScale: "medium",
    hour12: true,
    timeZone: "auto",
    onboarded: false,
    loadImages: true,
    richPreviews: false,
  };
}

const PREFS_KEY = "smart-homepage.prefs.v1";
const BG_KEY = "smart-homepage.background.v1";

/** Sanitize arbitrary stored/imported prefs; unknown fields are dropped. */
export function sanitizePrefs(raw: unknown): Prefs {
  const base = defaultPrefs();
  if (!raw || typeof raw !== "object") return base;
  const obj = raw as Record<string, unknown>;
  const language = isLanguage(obj.language) ? obj.language : base.language;
  const region =
    typeof obj.region === "string" && REGIONS.some((r) => r.code === obj.region)
      ? obj.region
      : detectRegion(language);
  const fallbackLanguages = defaultNewsLanguages(language, region);
  let newsLanguages = fallbackLanguages;
  if (Array.isArray(obj.newsLanguages)) {
    const cleaned: ContentLanguage[] = [];
    for (const value of obj.newsLanguages) {
      if (isContentLanguage(value) && !cleaned.includes(value)) cleaned.push(value);
      if (cleaned.length >= MAX_NEWS_LANGUAGES) break;
    }
    if (cleaned.length > 0) newsLanguages = cleaned;
  }
  return {
    language,
    region,
    newsLanguages,
    fontScale:
      obj.fontScale === "small" || obj.fontScale === "medium" || obj.fontScale === "large"
        ? obj.fontScale
        : base.fontScale,
    hour12: typeof obj.hour12 === "boolean" ? obj.hour12 : base.hour12,
    timeZone: typeof obj.timeZone === "string" && obj.timeZone.trim() ? obj.timeZone : base.timeZone,
    onboarded: typeof obj.onboarded === "boolean" ? obj.onboarded : base.onboarded,
    loadImages: typeof obj.loadImages === "boolean" ? obj.loadImages : base.loadImages,
    richPreviews: typeof obj.richPreviews === "boolean" ? obj.richPreviews : base.richPreviews,
  };
}

export function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaultPrefs();
    return sanitizePrefs(JSON.parse(raw));
  } catch {
    return defaultPrefs();
  }
}

export function savePrefs(prefs: Prefs): void {
  localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
}

export function loadBackgroundImage(): string | null {
  return localStorage.getItem(BG_KEY);
}

export function saveBackgroundImage(dataUrl: string): void {
  localStorage.setItem(BG_KEY, dataUrl);
}

export function clearBackgroundImage(): void {
  localStorage.removeItem(BG_KEY);
}
