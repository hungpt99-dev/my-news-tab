import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { SourcesDropdown } from "./SourcesDropdown";
import { TopicHeader } from "./TopicHeader";

interface Props {
  articles: Article[];
  widgetId: string;
  /** 1-based fixed numbering for AI search citations; omitted for feeds. */
  numbered?: boolean;
  /** Ask to reveal a numbered article (clears hiding filters, scrolls, highlights). */
  reveal?: { n: number; nonce: number } | null;
  title?: string;
  updated?: ReactNode;
  actions?: ReactNode;
  /** First visible story spans two columns (topic feeds). */
  lead?: boolean;
  /** Show this many stories, then a Show more button. Omit to show all. */
  storyLimit?: number;
  /** Per-topic image toggle. */
  showImages?: boolean;
  /** Global remote-image toggle. */
  loadImages?: boolean;
  /** Per-topic view override; omitted = global setting. */
  view?: "grid" | "magazine" | "compact";
  /** Per-topic column override; omitted = global setting. */
  columns?: "auto" | 2 | 3 | 4;
}

const SORT_OPTIONS: Record<FilterState["sortBy"], "news.sortRelevance" | "news.sortNewest" | "news.sortSource"> = {
  relevance: "news.sortRelevance",
  newest: "news.sortNewest",
  source: "news.sortSource",
};

export function NewsWidget({
  articles,
  widgetId,
  numbered = false,
  reveal = null,
  title,
  updated,
  actions,
  lead = false,
  storyLimit,
  showImages = true,
  loadImages = true,
  view,
  columns,
}: Props) {
  const { t } = useI18n();
  const readIds = useReadIds();
  const savedItems = useSavedArticles();
  const summaries = useSummaries();
  const filter = useFilterState(widgetId);
  const [highlight, setHighlight] = useState<{ n: number; nonce: number } | null>(null);
  const [extra, setExtra] = useState(0);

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

  const sourceFilterKey = filter.sourceFilter.join("|");
  useEffect(() => {
    setExtra(0);
  }, [widgetId, storyLimit, filter.readFilter, filter.sortBy, sourceFilterKey]);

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

  const sortValues: FilterState["sortBy"][] = numbered ? ["relevance", "newest", "source"] : ["newest", "source"];
  const hasHeader = Boolean(title || updated || actions);

  if (articles.length === 0) {
    return (
      <div className="news-widget">
        {hasHeader && <TopicHeader title={title} updated={updated} actions={actions} />}
        <div className="empty-inline">
          <p className="widget-muted">{t("news.empty")}</p>
        </div>
      </div>
    );
  }

  const controls = (
    <>
      <div className="news-filters" role="group" aria-label={t("news.sortLabel")}>
        <button
          type="button"
          className={filter.readFilter === "all" ? "active" : ""}
          aria-pressed={filter.readFilter === "all"}
          onClick={() => setFilter(widgetId, { readFilter: "all" })}
        >
          {t("news.all")}
        </button>
        <button
          type="button"
          className={filter.readFilter === "unread" ? "active" : ""}
          aria-pressed={filter.readFilter === "unread"}
          onClick={() => setFilter(widgetId, { readFilter: "unread" })}
        >
          {t("news.unreadOnly")}
        </button>
      </div>
      <select
        className="sort-select"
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
      <SourcesDropdown
        sources={sources}
        selected={filter.sourceFilter}
        onChange={(sourceFilter) => setFilter(widgetId, { sourceFilter })}
      />
      <button type="button" className="btn-quiet" onClick={() => markAllRead(articles.map(articleId))}>
        {t("news.markAllRead")}
      </button>
    </>
  );

  const baseLimit = storyLimit ?? filtered.length;
  const visible = filtered.slice(0, baseLimit + extra);
  const hasMore = visible.length < filtered.length;

  return (
    <div className="news-widget" data-view={view} data-columns={columns}>
      <TopicHeader title={title} updated={updated} controls={controls} actions={actions} />
      {filtered.length === 0 ? (
        <div className="empty-inline">
          <p className="widget-muted">
            {filter.readFilter === "unread" ? t("news.caughtUp") : t("news.noMatch")}
          </p>
        </div>
      ) : (
        <>
          <ul className="news-grid">
            {visible.map((a, index) => {
              const id = articleId(a);
              const number = numbered ? numbers.get(id) : undefined;
              return (
                <li key={id} className={lead && index === 0 ? "is-lead" : undefined}>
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
                    lead={lead && index === 0}
                    showImages={showImages}
                    loadImages={loadImages}
                  />
                </li>
              );
            })}
          </ul>
          {hasMore && storyLimit !== undefined && (
            <div className="news-more">
              <button type="button" className="btn-ghost" onClick={() => setExtra((n) => n + storyLimit)}>
                {t("news.showMore")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
