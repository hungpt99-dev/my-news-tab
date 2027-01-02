import type { ContentLanguage } from "../i18n";

export interface GoogleNewsEdition {
  hl: string;
  gl: string;
  ceid: string;
}

/**
 * Supported Google News editions for the regions and content languages this
 * extension supports. Checked live against news.google.com/rss — an
 * unsupported pair still returns HTTP 200, but silently serves a different
 * edition, so only exact pairs live in this table.
 */
export const GOOGLE_NEWS_EDITIONS: Record<string, GoogleNewsEdition> = {
  "US:en": { hl: "en-US", gl: "US", ceid: "US:en" },
  "US:es": { hl: "es-419", gl: "US", ceid: "US:es" },
  "GB:en": { hl: "en-GB", gl: "GB", ceid: "GB:en" },
  "AU:en": { hl: "en-AU", gl: "AU", ceid: "AU:en" },
  "CA:en": { hl: "en-CA", gl: "CA", ceid: "CA:en" },
  "CA:fr": { hl: "fr-CA", gl: "CA", ceid: "CA:fr" },
  "IN:en": { hl: "en-IN", gl: "IN", ceid: "IN:en" },
  "VN:vi": { hl: "vi", gl: "VN", ceid: "VN:vi" },
  "ES:es": { hl: "es", gl: "ES", ceid: "ES:es" },
  "MX:es": { hl: "es", gl: "MX", ceid: "MX:es" },
  "JP:ja": { hl: "ja", gl: "JP", ceid: "JP:ja" },
  "DE:de": { hl: "de", gl: "DE", ceid: "DE:de" },
  "FR:fr": { hl: "fr", gl: "FR", ceid: "FR:fr" },
};

/** Home edition per content language (fallback step 2, never changes the query language). */
const HOME_EDITION: Record<ContentLanguage, string> = {
  en: "US:en",
  vi: "VN:vi",
  es: "ES:es",
  ja: "JP:ja",
  de: "DE:de",
  fr: "FR:fr",
};

/** Region primary edition (fallback step 3 for languages without a home edition). */
const REGION_PRIMARY_EDITION: Record<string, string> = {
  US: "US:en",
  GB: "GB:en",
  AU: "AU:en",
  CA: "CA:en",
  IN: "IN:en",
  VN: "VN:vi",
  ES: "ES:es",
  MX: "MX:es",
  JP: "JP:ja",
  DE: "DE:de",
  FR: "FR:fr",
};

/** Resolve (content language, region) to a supported edition: exact → language home → region primary → US:en. */
export function resolveGoogleNewsEdition(language: ContentLanguage, region: string): GoogleNewsEdition {
  const exact = GOOGLE_NEWS_EDITIONS[`${region}:${language}`];
  if (exact) return exact;
  const home = GOOGLE_NEWS_EDITIONS[HOME_EDITION[language]];
  if (home) return home;
  const regionKey = REGION_PRIMARY_EDITION[region];
  const primary = regionKey ? GOOGLE_NEWS_EDITIONS[regionKey] : undefined;
  if (primary) return primary;
  return GOOGLE_NEWS_EDITIONS["US:en"];
}
