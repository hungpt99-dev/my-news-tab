import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../i18n";
import {
  useFilterState,
  markAllRead,
  markRead,
  saveArticle,
  setFilter,
  unsaveArticle,
  useReadIds,
  useSavedArticles,
  useSummaries,
} from "../storage/readerStore";
import type { FilterState } from "../types/tab";
import type { Article } from "../types/news";
import { articleId } from "../utils/articleId";
import { sortNewestFirst } from "../news/dedup";
import { ArticleCard } from "./ArticleCard";

interface Props {
  articles: Article[];
  widgetId: string;
  /** 1-based fixed numbering for AI search citations; omitted for feeds. */
  numbered?: boolean;
  /** Ask to reveal a numbered article (clears hiding filters, scrolls, highlights). */
  reveal?: { n: number; nonce: number } | null;
}

const SORT_OPTIONS: Record<FilterState["sortBy"], "news.sortRelevance" | "news.sortNewest" | "news.sortSource"> = {
  relevance: "news.sortRelevance",
  newest: "news.sortNewest",
  source: "news.sortSource",
};

export function NewsWidget({ articles, widgetId, numbered = false, reveal = null }: Props) {
  const { t } = useI18n();
  const readIds = useReadIds();
  const savedItems = useSavedArticles();
  const summaries = useSummaries();
  const filter = useFilterState(widgetId);
  const [highlight, setHighlight] = useState<{ n: number; nonce: number } | null>(null);

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const savedSet = useMemo(() => new Set(savedItems.map((s) => s.id)), [savedItems]);
  const numbers = useMemo(() => {
    const map = new Map<string, number>();
    articles.forEach((article, index) => map.set(articleId(article), index + 1));
    return map;
  }, [articles]);

  const sources = useMemo(() => [...new Set(articles.map((a) => a.source).filter(Boolean))], [articles]);

  const effectiveSort: FilterState["sortBy"] = numbered
    ? filter.sortBy
    : filter.sortBy === "relevance"
      ? "newest"
      : filter.sortBy;

  const filtered = useMemo(() => {
    let list = articles;
    if (filter.readFilter === "unread") list = list.filter((a) => !readSet.has(articleId(a)));
    if (filter.sourceFilter.length > 0) list = list.filter((a) => filter.sourceFilter.includes(a.source));
    if (effectiveSort === "source") {
      list = [...list].sort((a, b) => a.source.localeCompare(b.source));
    } else if (effectiveSort === "newest") {
      list = sortNewestFirst(list);
    }
    return list;
  }, [articles, filter.readFilter, filter.sourceFilter, readSet, effectiveSort]);

  useEffect(() => {
    if (!reveal || !numbered) return;
    const target = articles[reveal.n - 1];
    if (!target) return;
    const id = articleId(target);
    const hiddenRead = filter.readFilter === "unread" && readSet.has(id);
    const hiddenSource = filter.sourceFilter.length > 0 && !filter.sourceFilter.includes(target.source);
    if (hiddenSource) setFilter(widgetId, { sourceFilter: [] });
    if (hiddenRead) setFilter(widgetId, { readFilter: "all" });
    setHighlight(reveal);
    const timer = window.setTimeout(() => setHighlight(null), 2500);
    return () => window.clearTimeout(timer);
    // Only react to a new reveal click; current filters are read inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal?.nonce]);

  useEffect(() => {
    if (!highlight || !numbered) return;
    const el = document.getElementById(`cite-${highlight.n}`);
    el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [highlight, filtered, numbered]);

  if (articles.length === 0) {
    return (
      <div className="empty-inline">
        <p className="widget-muted">{t("news.empty")}</p>
      </div>
    );
  }

  const sortValues: FilterState["sortBy"][] = numbered ? ["relevance", "newest", "source"] : ["newest", "source"];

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
            value={effectiveSort}
            onChange={(e) => setFilter(widgetId, { sortBy: e.target.value as FilterState["sortBy"] })}
            aria-label={t("news.sortLabel")}
          >
            {sortValues.map((value) => (
              <option key={value} value={value}>
                {t(SORT_OPTIONS[value])}
              </option>
            ))}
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
          {filtered.map((a) => {
            const id = articleId(a);
            const number = numbered ? numbers.get(id) : undefined;
            return (
              <li key={id}>
                <ArticleCard
                  article={a}
                  summary={summaries[id]}
                  read={readSet.has(id)}
                  saved={savedSet.has(id)}
                  highlighted={numbered && highlight?.n === number}
                  onRead={markRead}
                  onSave={(article) => saveArticle(article, summaries[articleId(article)])}
                  onUnsave={unsaveArticle}
                  number={number}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
