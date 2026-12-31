import { BACKEND_URL, backendHeaders } from "../backend";
import { getSummary, setSummary } from "../storage/readerStore";
import type { NewsArticle } from "../types/widget";
import { articleId } from "../utils/articleId";
import { stripHtml, truncateText } from "../utils/html";

const MAX_LEN = 140;
const REQUEST_TIMEOUT_MS = 6000;

const pending = new Set<string>();

/** Meta-description or title fallback, trimmed to ~140 characters. */
export function fallbackSummary(article: NewsArticle): string {
  const desc = article.description ? stripHtml(article.description) : "";
  return truncateText(desc || article.title, MAX_LEN);
}

async function requestBackendSummary(article: NewsArticle, haveFallback: string): Promise<void> {
  const id = articleId(article);
  if (pending.has(id)) return;
  if (!article.url || article.url === "#") return;
  pending.add(id);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${BACKEND_URL}/summarize`, {
      method: "POST",
      headers: backendHeaders(),
      body: JSON.stringify({
        title: article.title,
        url: article.url,
        description: article.description ?? "",
      }),
      signal: controller.signal,
    });
    if (!res.ok) return; // older backend without /summarize, or rate limited: keep fallback
    const data = (await res.json()) as { summary?: unknown };
    if (typeof data.summary === "string") {
      const cleaned = truncateText(stripHtml(data.summary), 260);
      if (cleaned && cleaned !== haveFallback) setSummary(id, cleaned);
    }
  } catch {
    // offline / timeout / blocked: keep the cached fallback
  } finally {
    clearTimeout(timeout);
    pending.delete(id);
  }
}

/**
 * Ensure every article has a cached summary. The fallback is stored immediately
 * so cards render right away; when the backend answers, the cached summary is
 * upgraded once and never requested again on future renders/reloads.
 */
export function ensureSummaries(articles: NewsArticle[]): void {
  for (const article of articles) {
    const id = articleId(article);
    if (getSummary(id)) continue;
    const fb = fallbackSummary(article);
    if (fb) setSummary(id, fb);
    void requestBackendSummary(article, fb);
  }
}