import { useMemo } from "react";
import { ArticleCard } from "./ArticleCard";
import { useArticleIndex } from "../storage/articleIndex";
import {
  markRead,
  saveArticle,
  unsaveArticle,
  useReadIds,
  useSavedArticles,
  useSummaries,
} from "../storage/readerStore";
import { articleId } from "../utils/articleId";
import { stripHtml } from "../utils/html";

interface Props {
  query: string;
  onClear: () => void;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

export function SearchView({ query, onClear }: Props) {
  const articles = useArticleIndex();
  const summaries = useSummaries();
  const readIds = useReadIds();
  const savedItems = useSavedArticles();

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const savedSet = useMemo(() => new Set(savedItems.map((s) => s.id)), [savedItems]);
  const q = norm(query.trim());

  const results = useMemo(() => {
    if (!q) return [];
    return articles.filter((a) => {
      const id = articleId(a);
      const summary = summaries[id] ?? (a.description ? stripHtml(a.description) : "");
      return norm(a.title).includes(q) || norm(summary).includes(q);
    });
  }, [articles, summaries, q]);

  return (
    <div className="search-view">
      <div className="view-head">
        <div>
          <h1>Search</h1>
          <p>
            {results.length} result{results.length === 1 ? "" : "s"} for “{query.trim()}” across loaded news.
          </p>
        </div>
        <button className="btn-ghost" onClick={onClear}>
          Clear search
        </button>
      </div>
      {results.length === 0 ? (
        <div className="empty-state card-empty">
          <div className="empty-icon" aria-hidden>
            🔎
          </div>
          <p>No matching articles.</p>
          <p className="empty-hint">Search looks at article titles and summaries currently loaded from your feeds.</p>
          <button className="btn-primary" onClick={onClear}>
            Back to feed
          </button>
        </div>
      ) : (
        <ul className="news-list">
          {results.map((a) => {
            const id = articleId(a);
            return (
              <li key={id}>
                <ArticleCard
                  article={a}
                  summary={summaries[id]}
                  read={readSet.has(id)}
                  saved={savedSet.has(id)}
                  onRead={markRead}
                  onSave={(article) => saveArticle(article, summaries[articleId(article)])}
                  onUnsave={unsaveArticle}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}