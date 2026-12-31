import { useMemo } from "react";
import { ArticleCard } from "./ArticleCard";
import {
  markRead,
  unsaveArticle,
  useReadIds,
  useSavedArticles,
  useSummaries,
} from "../storage/readerStore";

interface Props {
  onGoFeed?: () => void;
}

export function SavedView({ onGoFeed }: Props) {
  const items = useSavedArticles();
  const readIds = useReadIds();
  const summaries = useSummaries();

  const readSet = useMemo(() => new Set(readIds), [readIds]);

  return (
    <div className="saved-view">
      <div className="view-head">
        <div>
          <h1>Saved</h1>
          <p>Articles you bookmarked to read later.</p>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="empty-state card-empty">
          <div className="empty-icon" aria-hidden>
            🔖
          </div>
          <p>Nothing saved yet.</p>
          <p className="empty-hint">Tap the bookmark icon on any article to keep it here.</p>
          {onGoFeed && (
            <button className="btn-primary" onClick={onGoFeed}>
              Browse feed
            </button>
          )}
        </div>
      ) : (
        <ul className="news-list saved-list">
          {items.map((a) => {
            const article = {
              title: a.title,
              url: a.url,
              source: a.source,
              publishedAt: new Date(a.savedAt).toISOString(),
            };
            return (
              <li key={a.id}>
                <ArticleCard
                  article={article}
                  summary={summaries[a.id] ?? a.summary}
                  read={readSet.has(a.id)}
                  saved
                  onRead={markRead}
                  onSave={() => {
                    /* already saved */
                  }}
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