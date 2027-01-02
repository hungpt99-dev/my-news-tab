import type { Language } from "../i18n";
import type { SearchOutcome } from "./aiSearch";
import { selectPlanQueries, selectedPlanKeywords } from "./planQueries";
import type { TopicFeed } from "../types/news";

/**
 * Convert a search into a followed topic: short trimmed title plus the image
 * of the AI plan (planned keywords per language, region, time range). Without a
 * plan (keyword search) it falls back to a plain query topic.
 */
export function topicFromSearch(
  submitted: string,
  outcome: SearchOutcome,
  uiLanguage: Language,
  fallbackRegion: string,
  id: string,
  createdAt: number,
): TopicFeed {
  const title = submitted.trim().slice(0, 60);
  const plan = outcome.plan;
  const region = plan?.region || fallbackRegion;
  if (!plan) {
    return { id, title, query: title, language: uiLanguage, region, createdAt };
  }
  const selected = selectPlanQueries(plan.keywords, uiLanguage).filter((item) => item.queries.length > 0);
  const keywords = selectedPlanKeywords(plan.keywords, uiLanguage);
  const first = selected[0];
  return {
    id,
    title,
    query: first?.queries[0] ?? title,
    language: first?.language ?? uiLanguage,
    region,
    createdAt,
    ...(Object.keys(keywords).length > 0 ? { keywords } : {}),
    ...(plan.timeRange ? { timeRange: plan.timeRange } : {}),
  };
}
