import {
  REGIONS,
  detectLanguage,
  detectRegion,
  isContentLanguage,
  isLanguage,
  type ContentLanguage,
  type Language,
  type TranslationKey,
} from "../i18n";
import { BUILTIN_BACKGROUNDS, DEFAULT_BACKGROUND } from "../services/backgrounds";
import { getPack } from "../sources/packs";
import { sanitizeCustomCss } from "./customCss";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  findShortcutConflicts,
  normalizeShortcut,
  sanitizeShortcuts,
  type ShortcutAction,
  type Shortcuts,
} from "./shortcuts";
import { THEME_IDS, isValidHexColor, type ThemeId } from "./themes";

export type FontScale = "small" | "medium" | "large";
export type FontFamily = "sans" | "serif" | "mono";
export type Density = "comfortable" | "compact";
export type GridColumns = "auto" | 2 | 3 | 4;
export type ViewMode = "grid" | "magazine" | "compact";
export type SidebarPosition = "left" | "right";
export type BackgroundType = "builtin" | "color" | "image";

export interface CustomColors {
  background: string;
  surface: string;
  text: string;
  accent: string;
}

export interface BackgroundSettings {
  type: BackgroundType;
  value: string;
  /** Overlay darkness, 0–100. */
  dim: number;
  /** Background blur in px, 0–24. */
  blur: number;
}

export const MAX_NEWS_LANGUAGES = 3;
export const CONTENT_WIDTH_MIN = 900;
export const CONTENT_WIDTH_MAX = 2000;
export const DEFAULT_CONTENT_WIDTH = 1400;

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
  theme: ThemeId;
  customColors: CustomColors;
  fontFamily: FontFamily;
  density: Density;
  radius: 8 | 12;
  contentWidth: number;
  gridColumns: GridColumns;
  view: ViewMode;
  background: BackgroundSettings;
  showHeader: boolean;
  showSearch: boolean;
  sidebarCollapsed: boolean;
  sidebarPosition: SidebarPosition;
  shortcuts: Shortcuts;
  customCss: string;
}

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
    theme: "dark",
    customColors: { background: "", surface: "", text: "", accent: "" },
    fontFamily: "sans",
    density: "comfortable",
    radius: 12,
    contentWidth: DEFAULT_CONTENT_WIDTH,
    gridColumns: "auto",
    view: "grid",
    background: { type: "builtin", value: DEFAULT_BACKGROUND, dim: 88, blur: 0 },
    showHeader: true,
    showSearch: true,
    sidebarCollapsed: false,
    sidebarPosition: "left",
    shortcuts: { ...DEFAULT_SHORTCUTS },
    customCss: "",
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function sanitizeColor(value: unknown, fallback = ""): string {
  return typeof value === "string" && value === "" ? "" : isValidHexColor(value) ? value : fallback;
}

function sanitizeCustomColors(raw: unknown, base: CustomColors): CustomColors {
  if (!isPlainObject(raw)) return { ...base };
  return {
    background: sanitizeColor(raw.background, base.background),
    surface: sanitizeColor(raw.surface, base.surface),
    text: sanitizeColor(raw.text, base.text),
    accent: sanitizeColor(raw.accent, base.accent),
  };
}

function sanitizeBackground(raw: unknown, base: BackgroundSettings): BackgroundSettings {
  if (!isPlainObject(raw)) return { ...base };
  const type: BackgroundType =
    raw.type === "builtin" || raw.type === "color" || raw.type === "image" ? raw.type : base.type;
  let value = typeof raw.value === "string" ? raw.value.trim() : base.value;
  if (type === "builtin") {
    if (!BUILTIN_BACKGROUNDS.includes(value)) value = DEFAULT_BACKGROUND;
  } else if (type === "color") {
    if (!isValidHexColor(value)) value = base.type === "color" ? base.value : "#0e1217";
  } else {
    value = "uploaded";
  }
  return {
    type,
    value,
    dim: Math.round(clampNumber(raw.dim, 0, 100, base.dim)),
    blur: Math.round(clampNumber(raw.blur, 0, 24, base.blur)),
  };
}

function sanitizeGridColumns(raw: unknown, base: GridColumns): GridColumns {
  if (raw === "auto") return "auto";
  if (raw === 2 || raw === 3 || raw === 4) return raw;
  if (raw === "2" || raw === "3" || raw === "4") return Number(raw) as 2 | 3 | 4;
  return base;
}

export function sanitizePrefs(raw: unknown, base: Prefs = defaultPrefs()): Prefs {
  if (!isPlainObject(raw)) return base;
  const language = isLanguage(raw.language) ? raw.language : base.language;
  const region =
    typeof raw.region === "string" && REGIONS.some((r) => r.code === raw.region)
      ? raw.region
      : detectRegion(language);
  const fallbackLanguages = defaultNewsLanguages(language, region);
  let newsLanguages = fallbackLanguages;
  if (Array.isArray(raw.newsLanguages)) {
    const cleaned: ContentLanguage[] = [];
    for (const value of raw.newsLanguages) {
      if (isContentLanguage(value) && !cleaned.includes(value)) cleaned.push(value);
      if (cleaned.length >= MAX_NEWS_LANGUAGES) break;
    }
    if (cleaned.length > 0) newsLanguages = cleaned;
  }
  const fontScale =
    raw.fontScale === "small" || raw.fontScale === "medium" || raw.fontScale === "large"
      ? raw.fontScale
      : base.fontScale;
  const fontFamily = raw.fontFamily === "sans" || raw.fontFamily === "serif" || raw.fontFamily === "mono"
    ? raw.fontFamily
    : base.fontFamily;
  const density = raw.density === "comfortable" || raw.density === "compact" ? raw.density : base.density;
  const view = raw.view === "grid" || raw.view === "magazine" || raw.view === "compact" ? raw.view : base.view;
  const sidebarPosition = raw.sidebarPosition === "left" || raw.sidebarPosition === "right"
    ? raw.sidebarPosition
    : base.sidebarPosition;
  const theme = typeof raw.theme === "string" && (THEME_IDS as readonly string[]).includes(raw.theme)
    ? (raw.theme as ThemeId)
    : base.theme;
  const radius = raw.radius === 8 || raw.radius === 12 ? raw.radius : base.radius;
  const shortcuts = sanitizeShortcuts(raw.shortcuts, base.shortcuts);
  return {
    language,
    region,
    newsLanguages,
    fontScale,
    hour12: typeof raw.hour12 === "boolean" ? raw.hour12 : base.hour12,
    timeZone: typeof raw.timeZone === "string" && raw.timeZone.trim() ? raw.timeZone : base.timeZone,
    onboarded: typeof raw.onboarded === "boolean" ? raw.onboarded : base.onboarded,
    loadImages: typeof raw.loadImages === "boolean" ? raw.loadImages : base.loadImages,
    richPreviews: typeof raw.richPreviews === "boolean" ? raw.richPreviews : base.richPreviews,
    theme,
    customColors: sanitizeCustomColors(raw.customColors, base.customColors),
    fontFamily,
    density,
    radius,
    contentWidth: Math.round(
      clampNumber(raw.contentWidth, CONTENT_WIDTH_MIN, CONTENT_WIDTH_MAX, base.contentWidth),
    ),
    gridColumns: sanitizeGridColumns(raw.gridColumns, base.gridColumns),
    view,
    background: sanitizeBackground(raw.background, base.background),
    showHeader: typeof raw.showHeader === "boolean" ? raw.showHeader : base.showHeader,
    showSearch: typeof raw.showSearch === "boolean" ? raw.showSearch : base.showSearch,
    sidebarCollapsed: typeof raw.sidebarCollapsed === "boolean" ? raw.sidebarCollapsed : base.sidebarCollapsed,
    sidebarPosition,
    shortcuts,
    customCss:
      typeof raw.customCss === "string" ? sanitizeCustomCss(raw.customCss) : base.customCss,
  };
}

/** Field metadata for settings search and modified/default comparisons. */
export const SETTINGS_CATEGORIES = [
  { id: "all", labelKey: "settings.category.all" },
  { id: "language", labelKey: "settings.category.language" },
  { id: "ai", labelKey: "settings.category.ai" },
  { id: "appearance", labelKey: "settings.category.appearance" },
  { id: "layout", labelKey: "settings.category.layout" },
  { id: "topics", labelKey: "settings.category.topics" },
  { id: "shortcuts", labelKey: "settings.category.shortcuts" },
  { id: "css", labelKey: "settings.category.css" },
  { id: "data", labelKey: "settings.category.data" },
] as const;

export type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number]["id"];

export interface SettingsFieldDef {
  key: keyof Prefs;
  category: Exclude<SettingsCategory, "all">;
  labelKey: TranslationKey;
}

export const SETTINGS_FIELDS: SettingsFieldDef[] = [
  { key: "language", category: "language", labelKey: "settings.languageTitle" },
  { key: "region", category: "language", labelKey: "settings.regionTitle" },
  { key: "newsLanguages", category: "language", labelKey: "settings.newsLanguagesTitle" },
  { key: "loadImages", category: "appearance", labelKey: "settings.loadImages" },
  { key: "richPreviews", category: "appearance", labelKey: "settings.richPreviews" },
  { key: "fontScale", category: "appearance", labelKey: "settings.fontSize" },
  { key: "fontFamily", category: "appearance", labelKey: "settings.fontFamily" },
  { key: "density", category: "appearance", labelKey: "settings.density" },
  { key: "radius", category: "appearance", labelKey: "settings.radius" },
  { key: "contentWidth", category: "appearance", labelKey: "settings.contentWidth" },
  { key: "gridColumns", category: "appearance", labelKey: "settings.gridColumns" },
  { key: "view", category: "appearance", labelKey: "settings.view" },
  { key: "theme", category: "appearance", labelKey: "settings.themeTitle" },
  { key: "customColors", category: "appearance", labelKey: "settings.customColorsTitle" },
  { key: "background", category: "appearance", labelKey: "settings.backgroundTitle" },
  { key: "hour12", category: "appearance", labelKey: "settings.timeFormat" },
  { key: "timeZone", category: "appearance", labelKey: "settings.timeZone" },
  { key: "showHeader", category: "layout", labelKey: "settings.showHeader" },
  { key: "showSearch", category: "layout", labelKey: "settings.showSearch" },
  { key: "sidebarCollapsed", category: "layout", labelKey: "settings.sidebarCollapsed" },
  { key: "sidebarPosition", category: "layout", labelKey: "settings.sidebarPosition" },
  { key: "shortcuts", category: "shortcuts", labelKey: "settings.shortcutsTitle" },
  { key: "customCss", category: "css", labelKey: "settings.customCssTitle" },
];

const KNOWN_KEYS = new Set<string>([
  "language",
  "region",
  "newsLanguages",
  "fontScale",
  "hour12",
  "timeZone",
  "onboarded",
  "loadImages",
  "richPreviews",
  "theme",
  "customColors",
  "fontFamily",
  "density",
  "radius",
  "contentWidth",
  "gridColumns",
  "view",
  "background",
  "showHeader",
  "showSearch",
  "sidebarCollapsed",
  "sidebarPosition",
  "shortcuts",
  "customCss",
]);

/**
 * Strict validation for "Edit as JSON": rejects unknown keys, wrong types,
 * out-of-range values and conflicting shortcuts instead of silently dropping them.
 */
export function validateSettingsPatch(raw: unknown): string[] {
  if (!isPlainObject(raw)) return ["Settings must be a JSON object."];
  const errors: string[] = [];
  for (const key of Object.keys(raw)) {
    if (!KNOWN_KEYS.has(key)) errors.push(`Unknown setting: ${key}`);
  }
  if (raw.language !== undefined && !isLanguage(raw.language)) errors.push("language: unsupported language.");
  if (
    raw.region !== undefined &&
    (typeof raw.region !== "string" || !REGIONS.some((r) => r.code === raw.region))
  ) {
    errors.push("region: unsupported region code.");
  }
  if (raw.newsLanguages !== undefined) {
    if (
      !Array.isArray(raw.newsLanguages) ||
      raw.newsLanguages.length === 0 ||
      raw.newsLanguages.length > MAX_NEWS_LANGUAGES ||
      !raw.newsLanguages.every(isContentLanguage) ||
      new Set(raw.newsLanguages).size !== raw.newsLanguages.length
    ) {
      errors.push("newsLanguages: choose 1–3 distinct supported content languages.");
    }
  }
  if (raw.fontScale !== undefined && !["small", "medium", "large"].includes(String(raw.fontScale))) {
    errors.push("fontScale: expected small, medium or large.");
  }
  for (const key of ["hour12", "onboarded", "loadImages", "richPreviews", "showHeader", "showSearch", "sidebarCollapsed"]) {
    if (raw[key] !== undefined && typeof raw[key] !== "boolean") errors.push(`${key}: expected true or false.`);
  }
  if (raw.timeZone !== undefined && (typeof raw.timeZone !== "string" || !raw.timeZone.trim())) {
    errors.push("timeZone: expected a non-empty IANA zone or auto.");
  }
  if (raw.theme !== undefined && !(THEME_IDS as readonly string[]).includes(String(raw.theme))) {
    errors.push(`theme: expected one of ${THEME_IDS.join(", ")}.`);
  }
  if (raw.customColors !== undefined) {
    if (!isPlainObject(raw.customColors)) {
      errors.push("customColors: expected an object.");
    } else {
      for (const [key, value] of Object.entries(raw.customColors)) {
        if (!["background", "surface", "text", "accent"].includes(key)) {
          errors.push(`customColors.${key}: unknown color.`);
        } else if (typeof value !== "string" || (value !== "" && !isValidHexColor(value))) {
          errors.push(`customColors.${key}: expected "" or a #rrggbb color.`);
        }
      }
    }
  }
  if (raw.fontFamily !== undefined && !["sans", "serif", "mono"].includes(String(raw.fontFamily))) {
    errors.push("fontFamily: expected sans, serif or mono.");
  }
  if (raw.density !== undefined && !["comfortable", "compact"].includes(String(raw.density))) {
    errors.push("density: expected comfortable or compact.");
  }
  if (raw.radius !== undefined && raw.radius !== 8 && raw.radius !== 12) {
    errors.push("radius: expected 8 or 12.");
  }
  if (
    raw.contentWidth !== undefined &&
    (typeof raw.contentWidth !== "number" ||
      !Number.isInteger(raw.contentWidth) ||
      raw.contentWidth < CONTENT_WIDTH_MIN ||
      raw.contentWidth > CONTENT_WIDTH_MAX)
  ) {
    errors.push(`contentWidth: expected an integer between ${CONTENT_WIDTH_MIN} and ${CONTENT_WIDTH_MAX}.`);
  }
  if (raw.gridColumns !== undefined && !["auto", 2, 3, 4].includes(raw.gridColumns as never)) {
    errors.push("gridColumns: expected auto, 2, 3 or 4.");
  }
  if (raw.view !== undefined && !["grid", "magazine", "compact"].includes(String(raw.view))) {
    errors.push("view: expected grid, magazine or compact.");
  }
  if (raw.background !== undefined) {
    if (!isPlainObject(raw.background)) {
      errors.push("background: expected an object.");
    } else {
      const bg = raw.background;
      if (!["builtin", "color", "image"].includes(String(bg.type))) {
        errors.push("background.type: expected builtin, color or image.");
      }
      if (bg.type === "builtin" && (typeof bg.value !== "string" || !BUILTIN_BACKGROUNDS.includes(bg.value))) {
        errors.push("background.value: unknown built-in background.");
      }
      if (bg.type === "color" && !isValidHexColor(bg.value)) {
        errors.push("background.value: expected a #rrggbb color.");
      }
      if (bg.type === "image" && bg.value !== "uploaded") {
        errors.push('background.value: expected "uploaded".');
      }
      if (bg.dim !== undefined && (typeof bg.dim !== "number" || bg.dim < 0 || bg.dim > 100)) {
        errors.push("background.dim: expected a number between 0 and 100.");
      }
      if (bg.blur !== undefined && (typeof bg.blur !== "number" || bg.blur < 0 || bg.blur > 24)) {
        errors.push("background.blur: expected a number between 0 and 24.");
      }
      for (const key of Object.keys(bg)) {
        if (!["type", "value", "dim", "blur"].includes(key)) errors.push(`background.${key}: unknown field.`);
      }
    }
  }
  if (raw.sidebarPosition !== undefined && !["left", "right"].includes(String(raw.sidebarPosition))) {
    errors.push("sidebarPosition: expected left or right.");
  }
  if (raw.shortcuts !== undefined) {
    if (!isPlainObject(raw.shortcuts)) {
      errors.push("shortcuts: expected an object.");
    } else {
      const normalized: Partial<Shortcuts> = {};
      for (const [action, value] of Object.entries(raw.shortcuts)) {
        if (!(SHORTCUT_ACTIONS as readonly string[]).includes(action)) {
          errors.push(`shortcuts.${action}: unknown command.`);
          continue;
        }
        const combo = typeof value === "string" ? normalizeShortcut(value) : null;
        if (!combo) {
          errors.push(`shortcuts.${action}: invalid shortcut (use e.g. "mod+k").`);
        } else {
          normalized[action as ShortcutAction] = combo;
        }
      }
      if (errors.length === 0) {
        const merged: Shortcuts = { ...DEFAULT_SHORTCUTS, ...normalized };
        for (const conflict of findShortcutConflicts(merged)) {
          errors.push(`shortcuts.${conflict.action}: conflicts with ${conflict.other} (${conflict.combo}).`);
        }
      }
    }
  }
  if (raw.customCss !== undefined && typeof raw.customCss !== "string") {
    errors.push("customCss: expected a string.");
  }
  return errors;
}

/** Serialize settings for "Edit as JSON"; Prefs never contains API keys. */
export function settingsJson(prefs: Prefs): string {
  return JSON.stringify(prefs, null, 2);
}
