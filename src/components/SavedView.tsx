import { useMemo } from "react";
import { useI18n } from "../i18n";
import { markRead, unsaveArticle, useReadIds, useSavedArticles, useSummaries } from "../storage/readerStore";
import type { Article } from "../types/news";
import { ArticleCard } from "./ArticleCard";

interface Props {
  onGoFeed?: () => void;
}

export function SavedView({ onGoFeed }: Props) {
  const { t, loadImages } = useI18n();
  const items = useSavedArticles();
  const readIds = useReadIds();
  const summaries = useSummaries();
  const readSet = useMemo(() => new Set(readIds), [readIds]);

  return (
    <div className="saved-view">
      <div className="view-head">
        <div>
          <h1>{t("saved.heading")}</h1>
          <p>{t("saved.subtitle")}</p>
        </div>
      </div>
      {items.length === 0 ? (
        <div className="empty-state card-empty">
          <div className="empty-icon" aria-hidden>
            🔖
          </div>
          <p>{t("saved.empty")}</p>
          <p className="empty-hint">{t("saved.emptyHint")}</p>
          {onGoFeed && (
            <button className="btn-primary" onClick={onGoFeed}>
              {t("saved.browse")}
            </button>
          )}
        </div>
      ) : (
        <ul className="news-grid saved-list">
          {items.map((a) => {
            const article: Article = {
              title: a.title,
              url: a.url,
              source: a.source,
              publishedAt: new Date(a.savedAt).toISOString(),
              ...(a.imageUrl ? { imageUrl: a.imageUrl } : {}),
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
                  loadImages={loadImages}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
