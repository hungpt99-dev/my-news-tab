import type { Article } from "../types/news";

export function articleId(a: Pick<Article, "url" | "source" | "title">): string {
  if (a.url && a.url !== "#") return a.url;
  return `${a.source ?? ""}:${a.title}`;
}
