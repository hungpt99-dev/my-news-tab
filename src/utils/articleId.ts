import type { NewsArticle } from "../types/widget";

export function articleId(a: { url?: string; source?: string; title: string }): string {
  if (a.url && a.url !== "#") return a.url;
  return `${a.source ?? ""}:${a.title}`;
}

export function toArticle(a: NewsArticle): { id: string; title: string; url: string; source: string; publishedAt: string } {
  return { id: articleId(a), title: a.title, url: a.url, source: a.source, publishedAt: a.publishedAt };
}