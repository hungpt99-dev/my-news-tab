import { useEffect, useMemo } from "react";
import type { NewsData } from "../../types/widget";
import { ArticleCard } from "../ArticleCard";
import { articleId } from "../../utils/articleId";
import { ensureSummaries } from "../../services/summarize";
import { indexArticles } from "../../storage/articleIndex";
import {
  markAllRead,
  markRead,
  saveArticle,
  setFilter,
  unsaveArticle,
  useFilterState,
  useReadIds,
  useSavedArticles,
  useSummaries,
} from "../../storage/readerStore";

interface Props {
  data: NewsData;
  widgetId: string;
}

export function NewsWidget({ data, widgetId }: Props) {
  const readIds = useReadIds();
  const savedItems = useSavedArticles();
  const summaries = useSummaries();
  const filter = useFilterState(widgetId);

  useEffect(() => {
    indexArticles(data.articles);
    ensureSummaries(data.articles);
  }, [data.articles]);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const savedSet = useMemo(() => new Set(savedItems.map((s) => s.id)), [savedItems]);

  const sources = useMemo(() => {
    const s = new Set(data.articles.map((a) => a.source).filter(Boolean));
    return [...s];
  }, [data.articles]);

  const filtered = useMemo(() => {
    let list = data.articles;
    if (filter.readFilter === "unread") list = list.filter((a) => !readSet.has(articleId(a)));
    if (filter.sourceFilter.length > 0) {
      list = list.filter((a) => filter.sourceFilter.includes(a.source));
    }
    if (filter.sortBy === "source") {
      list = [...list].sort((a, b) => a.source.localeCompare(b.source));
    }
    return list;
  }, [data.articles, filter, readSet]);

  if (data.articles.length === 0) {
    return (
      <div className="empty-inline">
        <p className="widget-muted">No articles found right now.</p>
      </div>
    );
  }

  return (
    <div className="news-widget">
      <div className="news-toolbar">
        <div className="news-filters" role="group" aria-label="Read filter">
          <button
            className={filter.readFilter === "all" ? "active" : ""}
            onClick={() => setFilter(widgetId, { readFilter: "all" })}
          >
            All
          </button>
          <button
            className={filter.readFilter === "unread" ? "active" : ""}
            onClick={() => setFilter(widgetId, { readFilter: "unread" })}
          >
            Unread only
          </button>
        </div>
        <div className="news-actions">
          <select
            value={filter.sortBy}
            onChange={(e) => setFilter(widgetId, { sortBy: e.target.value as "newest" | "source" })}
            aria-label="Sort articles"
          >
            <option value="newest">Newest</option>
            <option value="source">Source</option>
          </select>
          <select
            multiple
            value={filter.sourceFilter}
            onChange={(e) => {
              const vals = [...e.target.selectedOptions].map((o) => o.value);
              setFilter(widgetId, { sourceFilter: vals });
            }}
            aria-label="Filter by source"
            className="source-multiselect"
            title="Filter by source (Ctrl/Cmd-click to select multiple)"
          >
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button onClick={() => markAllRead(data.articles.map(articleId))}>Mark all as read</button>
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="empty-inline">
          <p className="widget-muted">
            {filter.readFilter === "unread" ? "You're all caught up — no unread articles." : "No articles match these filters."}
          </p>
        </div>
      ) : (
        <ul className="news-list">
          {filtered.map((a) => {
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