import { useMemo, useState } from "react";
import type { NewsData } from "../../types/widget";
import { ArticleCard } from "../ArticleCard";
import { articleId } from "../../utils/articleId";
import { loadJSON, saveJSON } from "../../storage/tabStorage";
import type { SavedArticle } from "../../types/tab";

const READ_KEY = "readArticles";
const SAVED_KEY = "savedArticles";
const SUMMARIES_KEY = "articleSummaries";

function loadRead(): Set<string> {
  const store = loadJSON<{ v: number; ids: string[] }>(READ_KEY, { v: 1, ids: [] });
  return new Set(store.ids ?? []);
}

function saveRead(ids: Set<string>) {
  saveJSON(READ_KEY, { v: 1, ids: [...ids] });
}

function loadSaved(): SavedArticle[] {
  const store = loadJSON<{ v: number; items: SavedArticle[] }>(SAVED_KEY, { v: 1, items: [] });
  return store.items ?? [];
}

function saveSaved(items: SavedArticle[]) {
  saveJSON(SAVED_KEY, { v: 1, items });
}

function loadSummaries(): Record<string, string> {
  const store = loadJSON<{ v: number; map: Record<string, string> }>(SUMMARIES_KEY, { v: 1, map: {} });
  return store.map ?? {};
}

function saveSummaries(map: Record<string, string>) {
  saveJSON(SUMMARIES_KEY, { v: 1, map });
}

function trimSummary(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length > 140 ? t.slice(0, 140) + "…" : t;
}

export function NewsWidget({ data }: { data: NewsData }) {
  const [read, setRead] = useState<Set<string>>(() => loadRead());
  const [saved, setSaved] = useState<SavedArticle[]>(() => loadSaved());
  const [summaries, setSummaries] = useState<Record<string, string>>(() => loadSummaries());
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [sourceFilter, setSourceFilter] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"newest" | "source">("newest");

  const savedIds = useMemo(() => new Set(saved.map((s) => s.id)), [saved]);

  const sources = useMemo(() => {
    const s = new Set(data.articles.map((a) => a.source));
    return [...s];
  }, [data.articles]);

  const filtered = useMemo(() => {
    let list = data.articles.map((a) => {
      const id = articleId(a);
      // ensure summary cached (fallback)
      if (!summaries[id]) {
        const fallback = trimSummary(a.title);
        const next = { ...summaries, [id]: fallback };
        setSummaries(next);
        saveSummaries(next);
      }
      return a;
    });
    if (filter === "unread") list = list.filter((a) => !read.has(articleId(a)));
    if (sourceFilter.length) list = list.filter((a) => sourceFilter.includes(a.source));
    if (sortBy === "source") list = [...list].sort((a, b) => a.source.localeCompare(b.source));
    return list;
  }, [data.articles, filter, sourceFilter, sortBy, read, summaries]);

  function markRead(id: string) {
    setRead((prev) => {
      const next = new Set(prev);
      next.add(id);
      saveRead(next);
      return next;
    });
  }

  function markAllRead() {
    setRead((prev) => {
      const next = new Set(prev);
      data.articles.forEach((a) => next.add(articleId(a)));
      saveRead(next);
      return next;
    });
  }

  function saveArticle(article: (typeof data.articles)[number]) {
    const id = articleId(article);
    const item: SavedArticle = {
      v: 1,
      id,
      title: article.title,
      url: article.url,
      source: article.source,
      summary: summaries[id],
      savedAt: Date.now(),
    };
    const next = [...saved, item];
    setSaved(next);
    saveSaved(next);
  }

  function unsave(id: string) {
    const next = saved.filter((s) => s.id !== id);
    setSaved(next);
    saveSaved(next);
  }

  if (data.articles.length === 0) {
    return <p className="widget-muted">No recent articles found.</p>;
  }

  return (
    <div className="news-widget">
      <div className="news-toolbar">
        <div className="news-filters">
          <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>
            All
          </button>
          <button className={filter === "unread" ? "active" : ""} onClick={() => setFilter("unread")}>
            Unread only
          </button>
        </div>
        <div className="news-actions">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "newest" | "source")}
            aria-label="Sort"
          >
            <option value="newest">Newest</option>
            <option value="source">Source</option>
          </select>
          <select
            multiple
            value={sourceFilter}
            onChange={(e) => {
              const vals = [...e.target.selectedOptions].map((o) => o.value);
              setSourceFilter(vals);
            }}
            aria-label="Source filter"
            className="source-multiselect"
          >
            {sources.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button onClick={markAllRead}>Mark all as read</button>
        </div>
      </div>
      <ul className="news-list">
        {filtered.map((a) => {
          const id = articleId(a);
          return (
            <li key={id}>
              <ArticleCard
                article={a}
                summary={summaries[id]}
                read={read.has(id)}
                saved={savedIds.has(id)}
                onRead={markRead}
                onSave={saveArticle}
                onUnsave={unsave}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}