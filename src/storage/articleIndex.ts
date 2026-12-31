import { useSyncExternalStore } from "react";
import type { NewsArticle } from "../types/widget";
import { articleId } from "../utils/articleId";

/** Session index of every News article loaded by any widget or topic feed. */
const byId = new Map<string, NewsArticle>();
let snapshot: NewsArticle[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  snapshot = [...byId.values()];
  for (const l of listeners) l();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function indexArticles(articles: NewsArticle[]): void {
  let changed = false;
  for (const a of articles) {
    const id = articleId(a);
    const prev = byId.get(id);
    if (!prev) {
      byId.set(id, a);
      changed = true;
    } else if (!prev.description && a.description) {
      byId.set(id, a);
      changed = true;
    }
  }
  if (changed) emit();
}

export function useArticleIndex(): NewsArticle[] {
  return useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
}