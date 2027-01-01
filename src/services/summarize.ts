import { aiClient } from "./aiClient";
import { getSummary, setSummary } from "../storage/readerStore";
import type { NewsArticle } from "../types/widget";
import { articleId } from "../utils/articleId";
import { stripHtml, truncateText } from "../utils/html";

const MAX_LEN = 140;

const pending = new Set<string>();

/** Meta-description or title fallback, trimmed to ~140 characters. */
export function fallbackSummary(article: NewsArticle): string {
  const desc = article.description ? stripHtml(article.description) : "";
  return truncateText(desc || article.title, MAX_LEN);
}

async function requestAiSummary(article: NewsArticle, haveFallback: string): Promise<void> {
  const id = articleId(article);
  if (pending.has(id)) return;
  if (!article.url || article.url === "#") return;
  pending.add(id);
  try {
    const result = await aiClient.summarize({
      title: article.title,
      url: article.url,
      description: article.description ?? "",
    });
    if (!result.ok) return; // no key / offline / rate limited / invalid: keep fallback
    const cleaned = truncateText(stripHtml(result.data.summary), 260);
    if (cleaned && cleaned !== haveFallback) setSummary(id, cleaned);
  } catch {
    // offline / timeout / blocked: keep the cached fallback
  } finally {
    pending.delete(id);
  }
}

/**
 * Ensure every article has a cached summary. The fallback is stored immediately
 * so cards render right away; when the service worker answers, the cached summary
 * is upgraded once and never requested again on future renders/reloads.
 */
export function ensureSummaries(articles: NewsArticle[]): void {
  for (const article of articles) {
    const id = articleId(article);
    if (getSummary(id)) continue;
    const fb = fallbackSummary(article);
    if (fb) setSummary(id, fb);
    void requestAiSummary(article, fb);
  }
}