import { isContentLanguage, type ContentLanguage, type Language } from "../i18n";

export interface PlannedLanguageQueries {
  language: ContentLanguage;
  queries: string[];
}

const MAX_PLAN_LANGUAGES = 3;
const MAX_QUERIES_PER_LANGUAGE = 3;

/**
 * Pick up to 3 planned languages, prioritizing the UI language, preserving the
 * planner's order for the rest. Unsupported language keys are ignored.
 */
export function selectPlanQueries(
  keywords: Record<string, string[]>,
  uiLanguage: Language,
): PlannedLanguageQueries[] {
  const entries = Object.entries(keywords).filter(
    (entry): entry is [ContentLanguage, string[]] =>
      isContentLanguage(entry[0]) && Array.isArray(entry[1]) && entry[1].length > 0,
  );
  const ordered: [ContentLanguage, string[]][] = [];
  const own = entries.find(([lang]) => lang === uiLanguage);
  if (own) ordered.push(own);
  for (const entry of entries) {
    if (entry[0] === uiLanguage) continue;
    ordered.push(entry);
  }
  return ordered.slice(0, MAX_PLAN_LANGUAGES).map(([language, queries]) => ({
    language,
    queries: queries.map((q) => q.trim()).filter(Boolean).slice(0, MAX_QUERIES_PER_LANGUAGE),
  }));
}

/** The planned keywords limited to the languages an AI search actually selected. */
export function selectedPlanKeywords(
  keywords: Record<string, string[]>,
  uiLanguage: Language,
): Partial<Record<ContentLanguage, string[]>> {
  const out: Partial<Record<ContentLanguage, string[]>> = {};
  for (const { language, queries } of selectPlanQueries(keywords, uiLanguage)) {
    if (queries.length > 0) out[language] = queries;
  }
  return out;
}
