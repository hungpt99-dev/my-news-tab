import { createContext, useContext } from "react";
import { en, type TranslationKey } from "./en";
import { vi } from "./vi";
import { es } from "./es";
import { ja } from "./ja";

export type { TranslationKey };
export const SUPPORTED_LANGUAGES = ["en", "vi", "es", "ja"] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

export const LANGUAGE_LABELS: Record<Language, string> = {
  en: "English",
  vi: "Tiếng Việt",
  es: "Español",
  ja: "日本語",
};

const DICTIONARIES: Record<Language, Record<TranslationKey, string>> = { en, vi, es, ja };

export interface RegionOption {
  code: string;
  name: string;
  /** Google News language edition, e.g. "en-US" */
  hl: string;
  /** Google News country code, e.g. "US" */
  gl: string;
}

export const REGIONS: RegionOption[] = [
  { code: "US", name: "United States", hl: "en-US", gl: "US" },
  { code: "GB", name: "United Kingdom", hl: "en-GB", gl: "GB" },
  { code: "AU", name: "Australia", hl: "en-AU", gl: "AU" },
  { code: "CA", name: "Canada", hl: "en-CA", gl: "CA" },
  { code: "IN", name: "India", hl: "en-IN", gl: "IN" },
  { code: "VN", name: "Việt Nam", hl: "vi", gl: "VN" },
  { code: "ES", name: "España", hl: "es", gl: "ES" },
  { code: "MX", name: "México", hl: "es-419", gl: "MX" },
  { code: "JP", name: "日本", hl: "ja", gl: "JP" },
  { code: "DE", name: "Deutschland", hl: "de", gl: "DE" },
  { code: "FR", name: "France", hl: "fr", gl: "FR" },
];

export function regionOption(code: string): RegionOption {
  return REGIONS.find((r) => r.code === code) ?? REGIONS[0];
}

/** Browser language if supported, otherwise English. */
export function detectLanguage(): Language {
  if (typeof navigator === "undefined") return "en";
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const raw of langs) {
    if (!raw) continue;
    const base = raw.toLowerCase().split("-")[0];
    if ((SUPPORTED_LANGUAGES as readonly string[]).includes(base)) return base as Language;
  }
  return "en";
}

/** Browser region if supported, otherwise derived from language, otherwise US. */
export function detectRegion(language: Language = detectLanguage()): string {
  if (typeof navigator !== "undefined") {
    const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
    for (const raw of langs) {
      if (!raw) continue;
      const parts = raw.split("-");
      const region = parts.length > 1 ? parts[parts.length - 1].toUpperCase() : "";
      if (REGIONS.some((r) => r.code === region)) return region;
    }
  }
  const byLanguage: Record<Language, string> = { en: "US", vi: "VN", es: "ES", ja: "JP" };
  return byLanguage[language] ?? "US";
}

export function isLanguage(value: unknown): value is Language {
  return typeof value === "string" && (SUPPORTED_LANGUAGES as readonly string[]).includes(value);
}

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : match,
  );
}

export type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export function translate(language: Language, key: TranslationKey, vars?: Record<string, string | number>): string {
  const dict = DICTIONARIES[language] ?? en;
  return interpolate(dict[key] ?? en[key] ?? key, vars);
}

export interface I18nValue {
  language: Language;
  region: string;
  setLanguage?: (language: Language) => void;
  t: Translate;
}

export const I18nContext = createContext<I18nValue>({
  language: "en",
  region: "US",
  t: (key, vars) => translate("en", key, vars),
});

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}

export function createTranslator(language: Language): Translate {
  return (key, vars) => translate(language, key, vars);
}

/** Locale tag for Intl date formatting, e.g. "vi" or "ja". */
export function intlLocale(language: Language, region: string): string {
  return `${language}-${region}`;
}
