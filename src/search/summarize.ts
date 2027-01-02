import { completeWithSettings } from "../ai/complete";
import type { AISettings } from "../ai/settings";
import { AIError } from "../ai/types";
import type { Language } from "../i18n";
import type { Article } from "../types/news";
import { stripHtml, truncateText } from "../utils/html";
import { summaryMessages } from "./prompts";

const MAX_SUMMARY_LEN = 300;

/**
 * Summarize one article with the configured AI provider. Called only on demand.
 * Never caches failures; the caller stores successful results via setSummary.
 */
export async function summarizeArticle(
  article: Article,
  settings: AISettings,
  language: Language,
  signal?: AbortSignal,
): Promise<string> {
  const raw = await completeWithSettings(settings, summaryMessages(article, language), {
    signal,
    language,
    timeoutMs: 30_000,
  });
  const cleaned = truncateText(stripHtml(raw).replace(/^["“]|["”]$/g, ""), MAX_SUMMARY_LEN);
  if (!cleaned) throw new AIError("invalid_response");
  return cleaned;
}
