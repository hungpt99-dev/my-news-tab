import {
  REGIONS,
  detectLanguage,
  detectRegion,
  isLanguage,
  type Language,
} from "../i18n";

export type FontScale = "small" | "medium" | "large";

export interface Prefs {
  language: Language;
  /** Region code from REGIONS, e.g. "US", "VN". */
  region: string;
  fontScale: FontScale;
  /** false = 24-hour */
  hour12: boolean;
  /** "auto" = browser's local zone, otherwise an IANA zone like "America/New_York" */
  timeZone: string;
  /** False until onboarding (language, region, topics) is completed. */
  onboarded: boolean;
}

export function defaultPrefs(): Prefs {
  const language = detectLanguage();
  return {
    language,
    region: detectRegion(language),
    fontScale: "medium",
    hour12: true,
    timeZone: "auto",
    onboarded: false,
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
  return {
    language,
    region,
    fontScale:
      obj.fontScale === "small" || obj.fontScale === "medium" || obj.fontScale === "large"
        ? obj.fontScale
        : base.fontScale,
    hour12: typeof obj.hour12 === "boolean" ? obj.hour12 : base.hour12,
    timeZone: typeof obj.timeZone === "string" && obj.timeZone.trim() ? obj.timeZone : base.timeZone,
    onboarded: typeof obj.onboarded === "boolean" ? obj.onboarded : base.onboarded,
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
