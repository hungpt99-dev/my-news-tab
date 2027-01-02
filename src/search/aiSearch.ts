import { completeWithSettings } from "../ai/complete";
import type { AISettings } from "../ai/settings";
import { getProvider } from "../ai/providers";
import { AIError, type AIErrorCode } from "../ai/types";
import { REGIONS, type ContentLanguage, type Language } from "../i18n";
import { fetchPlannedNews, fetchRegionalNews } from "../news/fetchRegionalNews";
import type { Article } from "../types/news";
import { answerMessages, planMessages, rankMessages } from "./prompts";
import { selectPlanQueries } from "./planQueries";
import {
  LLMValidationError,
  extractJsonValue,
  validateAnswer,
  validateRanking,
  validateSearchPlan,
  type SearchPlan,
} from "./validate";

export type SearchMode = "ai" | "keyword";
export type SearchStage = "planning" | "fetching" | "ranking" | "answering" | "done";

export interface SearchOutcome {
  mode: SearchMode;
  /** Articles in the order they should be displayed (1-based citations index into this). */
  articles: Article[];
  /** Short cited answer; present only in AI mode when generation succeeded. */
  answer?: string;
  /** 1-based article numbers cited by the answer. */
  citations: number[];
  plan?: SearchPlan;
  /** Planner returned invalid JSON and a query-derived plan was used. */
  planFallback?: boolean;
  /** Articles were found but the answer/ranking step failed or produced no valid answer. */
  answerFailed?: boolean;
  /** AI was selected but failed; results came from the plain RSS keyword fallback. */
  aiErrorCode?: AIErrorCode;
}

export interface SearchOptions {
  settings: AISettings;
  language: Language;
  region: string;
  /** Content languages selected for news (defaults to the UI language). */
  newsLanguages?: ContentLanguage[];
  signal?: AbortSignal;
  onStage?: (stage: SearchStage) => void;
}

const MAX_CONTEXT_ARTICLES = 20;
const MAX_ANSWER_ARTICLES = 8;

export function fallbackPlan(query: string, language: Language): SearchPlan {
  const trimmed = query.trim();
  return { keywords: { [language]: [trimmed] }, region: "", timeRange: "any" };
}

/** Plain RSS keyword search with no AI involvement. */
export async function keywordSearch(query: string, opts: SearchOptions): Promise<SearchOutcome> {
  opts.onStage?.("fetching");
  const articles = await fetchRegionalNews(
    {
      query,
      language: opts.language,
      languages: opts.newsLanguages?.length ? opts.newsLanguages : [opts.language],
      region: opts.region,
    },
    opts.signal,
  );
  opts.onStage?.("done");
  return { mode: "keyword", articles, citations: [] };
}

async function aiIsUsable(settings: AISettings, language: Language): Promise<boolean> {
  const provider = getProvider(settings.provider);
  if (!provider.requiresKey) {
    return provider.isAvailable ? provider.isAvailable(language) : false;
  }
  return Boolean(settings.hasKey[provider.id as keyof typeof settings.hasKey]);
}

function allKeywords(plan: SearchPlan): string[] {
  return Object.values(plan.keywords).flat();
}

/**
 * AI search flow: query → validated JSON plan → RSS fetch → dedupe →
 * validated ranking → cited answer. Falls back to keyword RSS search when no
 * AI provider/key is available or the provider call fails.
 */
export async function runSearch(query: string, opts: SearchOptions): Promise<SearchOutcome> {
  const trimmed = query.trim();
  if (!trimmed) {
    opts.onStage?.("done");
    return { mode: "keyword", articles: [], citations: [] };
  }

  if (!(await aiIsUsable(opts.settings, opts.language))) {
    return keywordSearch(trimmed, opts);
  }

  // ---- 1. Plan ----
  opts.onStage?.("planning");
  let plan: SearchPlan;
  let planFallback = false;
  try {
    const raw = await completeWithSettings(opts.settings, planMessages(trimmed, opts.language, opts.region), {
      signal: opts.signal,
      json: true,
      language: opts.language,
    });
    plan = validateSearchPlan(extractJsonValue(raw));
  } catch (err) {
    if (err instanceof LLMValidationError) {
      plan = fallbackPlan(trimmed, opts.language);
      planFallback = true;
    } else if (err instanceof AIError) {
      if (err.code === "missing_key" || err.code === "unavailable") {
        const outcome = await keywordSearch(trimmed, opts);
        return { ...outcome, aiErrorCode: err.code };
      }
      const outcome = await keywordSearch(trimmed, opts);
      return { ...outcome, aiErrorCode: err.code, planFallback: true };
    } else {
      const outcome = await keywordSearch(trimmed, opts);
      return { ...outcome, aiErrorCode: "unknown", planFallback: true };
    }
  }

  // ---- 2. Fetch RSS ----
  opts.onStage?.("fetching");
  const targetRegion =
    plan.region && REGIONS.some((r) => r.code === plan.region) ? plan.region : opts.region;
  const planned = selectPlanQueries(plan.keywords, opts.language);
  let fetched: Article[];
  try {
    if (planned.length === 0) {
      planFallback = true;
      fetched = await fetchRegionalNews(
        {
          query: trimmed,
          language: opts.language,
          languages: opts.newsLanguages?.length ? opts.newsLanguages : [opts.language],
          region: targetRegion,
          timeRange: plan.timeRange,
        },
        opts.signal,
      );
    } else {
      fetched = await fetchPlannedNews(
        planned,
        {
          region: targetRegion,
          timeRange: plan.timeRange,
          keywords: allKeywords(plan),
          newsLanguages: opts.newsLanguages,
        },
        opts.signal,
      );
    }
  } catch {
    // Fetch failed: fall back to the user's raw query.
    fetched = await fetchRegionalNews(
      {
        query: trimmed,
        language: opts.language,
        languages: opts.newsLanguages?.length ? opts.newsLanguages : [opts.language],
        region: targetRegion,
        timeRange: plan.timeRange,
      },
      opts.signal,
    );
    planFallback = true;
  }

  if (fetched.length === 0) {
    opts.onStage?.("done");
    return { mode: "ai", articles: [], citations: [], plan, planFallback };
  }

  const context = fetched.slice(0, MAX_CONTEXT_ARTICLES);

  // ---- 3. Rank ----
  opts.onStage?.("ranking");
  let order: number[];
  try {
    const raw = await completeWithSettings(opts.settings, rankMessages(trimmed, context, opts.language), {
      signal: opts.signal,
      json: true,
      language: opts.language,
    });
    order = validateRanking(extractJsonValue(raw), context.length);
  } catch (err) {
    order = validateRanking(null, context.length);
    if (err instanceof AIError) {
      // Provider failed mid-search (e.g. rate limit): keep date-ranked articles, no answer.
      opts.onStage?.("done");
      return {
        mode: "ai",
        articles: context,
        citations: [],
        plan,
        planFallback,
        answerFailed: true,
        aiErrorCode: err.code,
      };
    }
  }
  const ranked = order.map((i) => context[i]);

  // ---- 4. Answer ----
  opts.onStage?.("answering");
  const answerContext = ranked.slice(0, MAX_ANSWER_ARTICLES);
  try {
    const raw = await completeWithSettings(opts.settings, answerMessages(trimmed, answerContext, opts.language), {
      signal: opts.signal,
      json: true,
      language: opts.language,
    });
    const validated = validateAnswer(extractJsonValue(raw), answerContext.length);
    opts.onStage?.("done");
    return {
      mode: "ai",
      articles: ranked,
      answer: validated.answer,
      citations: validated.citations,
      plan,
      planFallback,
    };
  } catch (err) {
    opts.onStage?.("done");
    return {
      mode: "ai",
      articles: ranked,
      citations: [],
      plan,
      planFallback,
      answerFailed: true,
      ...(err instanceof AIError ? { aiErrorCode: err.code } : {}),
    };
  }
}
