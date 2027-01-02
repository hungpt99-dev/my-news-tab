import type { TranslationKey } from "../i18n";

export const THEME_IDS = ["dark", "light", "high-contrast", "system", "ocean", "forest", "sunset"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const THEMES: { id: ThemeId; labelKey: TranslationKey }[] = [
  { id: "dark", labelKey: "settings.theme.dark" },
  { id: "light", labelKey: "settings.theme.light" },
  { id: "high-contrast", labelKey: "settings.theme.highContrast" },
  { id: "system", labelKey: "settings.theme.system" },
  { id: "ocean", labelKey: "settings.theme.ocean" },
  { id: "forest", labelKey: "settings.theme.forest" },
  { id: "sunset", labelKey: "settings.theme.sunset" },
];

export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  accent: string;
}

export const THEME_BASE_COLORS: Record<Exclude<ThemeId, "system">, ThemeColors> = {
  dark: { background: "#0e1217", surface: "#171b22", text: "#e6e8eb", accent: "#a8ff35" },
  light: { background: "#f4f5f7", surface: "#ffffff", text: "#111827", accent: "#0f766e" },
  "high-contrast": { background: "#000000", surface: "#000000", text: "#ffffff", accent: "#ffea00" },
  ocean: { background: "#071a24", surface: "#0f2a36", text: "#e6f4f8", accent: "#5eead4" },
  forest: { background: "#0c1710", surface: "#14251a", text: "#e8f3ea", accent: "#86efac" },
  sunset: { background: "#1c120c", surface: "#2a1b12", text: "#f8ede3", accent: "#fdba74" },
};

export function isValidHexColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

function channel(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const r = Number.parseInt(hex.slice(1, 3), 16);
  const g = Number.parseInt(hex.slice(3, 5), 16);
  const b = Number.parseInt(hex.slice(5, 7), 16);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two #rrggbb colors (1–21). */
export function contrastRatio(foreground: string, background: string): number {
  if (!isValidHexColor(foreground) || !isValidHexColor(background)) return 1;
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Pick black or white as readable text on a solid accent background. */
export function contrastTextFor(background: string): string {
  return contrastRatio("#ffffff", background) >= contrastRatio("#000000", background) ? "#ffffff" : "#000000";
}

export function systemPrefersLight(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-color-scheme: light)").matches
    : false;
}

export function resolveThemeColors(
  theme: ThemeId,
  customColors: Partial<ThemeColors>,
  prefersLight = false,
): ThemeColors {
  const base =
    theme === "system"
      ? THEME_BASE_COLORS[prefersLight ? "light" : "dark"]
      : THEME_BASE_COLORS[theme];
  return {
    background: isValidHexColor(customColors.background) ? customColors.background : base.background,
    surface: isValidHexColor(customColors.surface) ? customColors.surface : base.surface,
    text: isValidHexColor(customColors.text) ? customColors.text : base.text,
    accent: isValidHexColor(customColors.accent) ? customColors.accent : base.accent,
  };
}

export interface ContrastWarning {
  pair: "text-background" | "text-surface" | "accent-background";
  ratio: number;
  minimum: number;
}

/** WCAG AA checks for the resolved palette (custom colors included). */
export function contrastWarnings(
  theme: ThemeId,
  customColors: Partial<ThemeColors>,
  prefersLight = false,
): ContrastWarning[] {
  const colors = resolveThemeColors(theme, customColors, prefersLight);
  const checks: { pair: ContrastWarning["pair"]; ratio: number; minimum: number }[] = [
    { pair: "text-background", ratio: contrastRatio(colors.text, colors.background), minimum: 4.5 },
    { pair: "text-surface", ratio: contrastRatio(colors.text, colors.surface), minimum: 4.5 },
    { pair: "accent-background", ratio: contrastRatio(colors.accent, colors.background), minimum: 3 },
  ];
  return checks.filter((check) => check.ratio < check.minimum);
}
