import { useMemo } from "react";
import { useI18n } from "../i18n";
import { useFilterState, markAllRead, markRead, saveArticle, setFilter, unsaveArticle, useReadIds, useSavedArticles, useSummaries } from "../storage/readerStore";
import type { Article } from "../types/news";
import { articleId } from "../utils/articleId";
import { sortNewestFirst } from "../news/dedup";
import { ArticleCard } from "./ArticleCard";

interface Props {
  articles: Article[];
  widgetId: string;
  /** 1-based numbering for AI search citations; omitted for feeds. */
  numbered?: boolean;
}

export function NewsWidget({ articles, widgetId, numbered = false }: Props) {
  const { t } = useI18n();
  const readIds = useReadIds();
  const savedItems = useSavedArticles();
  const summaries = useSummaries();
  const filter = useFilterState(widgetId);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const savedSet = useMemo(() => new Set(savedItems.map((s) => s.id)), [savedItems]);

  const sources = useMemo(() => [...new Set(articles.map((a) => a.source).filter(Boolean))], [articles]);

  const filtered = useMemo(() => {
    let list = articles;
    if (filter.readFilter === "unread") list = list.filter((a) => !readSet.has(articleId(a)));
    if (filter.sourceFilter.length > 0) list = list.filter((a) => filter.sourceFilter.includes(a.source));
    if (filter.sortBy === "source") {
      list = [...list].sort((a, b) => a.source.localeCompare(b.source));
    } else if (!numbered) {
      list = sortNewestFirst(list);
    }
    return list;
  }, [articles, filter, readSet, numbered]);

  if (articles.length === 0) {
    return (
      <div className="empty-inline">
        <p className="widget-muted">{t("news.empty")}</p>
      </div>
    );
  }

  return (
    <div className="news-widget">
      <div className="news-toolbar">
        <div className="news-filters" role="group" aria-label={t("news.sortLabel")}>
          <button
            className={filter.readFilter === "all" ? "active" : ""}
            onClick={() => setFilter(widgetId, { readFilter: "all" })}
          >
            {t("news.all")}
          </button>
          <button
            className={filter.readFilter === "unread" ? "active" : ""}
            onClick={() => setFilter(widgetId, { readFilter: "unread" })}
          >
            {t("news.unreadOnly")}
          </button>
        </div>
        <div className="news-actions">
          <select
            value={filter.sortBy}
            onChange={(e) => setFilter(widgetId, { sortBy: e.target.value as "newest" | "source" })}
            aria-label={t("news.sortLabel")}
          >
            <option value="newest">{t("news.sortNewest")}</option>
            <option value="source">{t("news.sortSource")}</option>
          </select>
          <select
            multiple
            value={filter.sourceFilter}
            onChange={(e) => {
              const vals = [...e.target.selectedOptions].map((o) => o.value);
              setFilter(widgetId, { sourceFilter: vals });
            }}
            aria-label={t("news.sourceFilter")}
            className="source-multiselect"
            title={t("news.sourceFilter")}
          >
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button onClick={() => markAllRead(articles.map(articleId))}>{t("news.markAllRead")}</button>
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="empty-inline">
          <p className="widget-muted">
            {filter.readFilter === "unread" ? t("news.caughtUp") : t("news.noMatch")}
          </p>
        </div>
      ) : (
        <ul className="news-list">
          {filtered.map((a, index) => {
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
                  number={numbered ? index + 1 : undefined}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
