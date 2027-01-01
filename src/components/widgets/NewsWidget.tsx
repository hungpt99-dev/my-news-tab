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
  title: string;
  onAddTopic?: () => void;
}

function articleTime(a: { publishedAt: string }): number {
  const t = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
  return Number.isFinite(t) ? t : 0;
}

export function NewsWidget({ data, widgetId, title, onAddTopic }: Props) {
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
    return [...s].sort((a, b) => a.localeCompare(b));
  }, [data.articles]);

  const filtered = useMemo(() => {
    let list = [...data.articles];
    if (filter.readFilter === "unread") list = list.filter((a) => !readSet.has(articleId(a)));
    if (filter.sourceFilter.length > 0) {
      list = list.filter((a) => filter.sourceFilter.includes(a.source));
    }
    if (filter.sortBy === "source") {
      list.sort((a, b) => a.source.localeCompare(b.source) || articleTime(b) - articleTime(a));
    } else {
      list.sort((a, b) => articleTime(b) - articleTime(a));
    }
    return list;
  }, [data.articles, filter, readSet]);

  function toggleSource(source: string) {
    const selected = filter.sourceFilter.includes(source)
      ? filter.sourceFilter.filter((s) => s !== source)
      : [...filter.sourceFilter, source];
    setFilter(widgetId, { sourceFilter: selected });
  }

  if (data.articles.length === 0) {
    return (
      <div className="empty-state news-empty">
        <div className="empty-icon" aria-hidden>
          📰
        </div>
        <p>No articles found right now.</p>
        <p className="empty-hint">Try another source or refresh in a few minutes.</p>
        {onAddTopic && (
          <button className="btn-primary" onClick={onAddTopic}>
            Add a topic
          </button>
        )}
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
          <details className="source-filter">
            <summary aria-label="Filter by source">
              Sources
              {filter.sourceFilter.length > 0 ? ` (${filter.sourceFilter.length})` : ""}
            </summary>
            <div className="source-menu" role="group" aria-label="Filter by source">
              {sources.map((s) => (
                <label key={s} className="source-option">
                  <input
                    type="checkbox"
                    checked={filter.sourceFilter.includes(s)}
                    onChange={() => toggleSource(s)}
                  />
                  <span>{s}</span>
                </label>
              ))}
              {filter.sourceFilter.length > 0 && (
                <button
                  type="button"
                  className="source-clear"
                  onClick={() => setFilter(widgetId, { sourceFilter: [] })}
                >
                  Clear sources
                </button>
              )}
            </div>
          </details>
          <button onClick={() => markAllRead(data.articles.map(articleId))}>
            Mark all as read
          </button>
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="empty-inline">
          <p className="widget-muted">
            {filter.readFilter === "unread"
              ? "You're all caught up — no unread articles."
              : "No articles match these filters."}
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
                  topic={title}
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
