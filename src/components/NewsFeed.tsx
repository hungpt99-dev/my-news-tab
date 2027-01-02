import { useFeed } from "../hooks/useFeed";
import { intlLocale, useI18n } from "../i18n";
import type { TopicFeed } from "../types/news";
import { formatUpdatedAgo } from "../utils/formatDate";
import { NewsWidget } from "./NewsWidget";
import { SkeletonCards } from "./SkeletonCards";

interface Props {
  feed: TopicFeed;
  onEdit?: (feed: TopicFeed) => void;
  onDelete?: (id: string) => void;
  refreshToken?: number;
}

export function NewsFeed({ feed, onEdit, onDelete, refreshToken = 0 }: Props) {
  const { t, language, region, newsLanguages } = useI18n();
  const state = useFeed({
    query: feed.query,
    language: feed.language,
    region: feed.region,
    newsLanguages,
    keywords: feed.keywords,
    timeRange: feed.timeRange,
    refreshToken,
  });
  const locale = intlLocale(language, region);

  let body;
  if (state.status === "loading") {
    body = <SkeletonCards />;
  } else if (state.status === "error") {
    body = (
      <div className="widget-error banner" role="alert">
        <p>{t("feed.loadError")}</p>
        <button className="retry-btn" onClick={state.refresh}>
          {t("feed.retry")}
        </button>
      </div>
    );
  } else {
    body = (
      <>
        {state.stale && (
          <div className="cache-note" role="status">
            {t("feed.cachedNote", { time: formatUpdatedAgo(state.fetchedAt, t, locale) })}
          </div>
        )}
        {state.error && (
          <div className="widget-error banner" role="alert">
            <p>{t("feed.loadError")}</p>
          </div>
        )}
        <NewsWidget articles={state.articles} widgetId={feed.id} />
      </>
    );
  }

  return (
    <section className="widget-card widget-news topic-feed" aria-label={feed.title}>
      <div className="widget-header">
        <span className="widget-type">
          {t("topics.heading")}
          {state.status === "success" && (
            <span className="widget-updated">
              {" "}
              · {t("feed.updatedAgo", { time: formatUpdatedAgo(state.fetchedAt, t, locale) })}
            </span>
          )}
        </span>
        <h2 className="widget-title">{feed.title}</h2>
        <div className="widget-header-actions">
          <button
            className="icon-btn"
            onClick={state.refresh}
            disabled={state.status === "loading" || (state.status === "success" && state.refreshing)}
            aria-label={t("feed.refresh", { title: feed.title })}
            title={t("feed.refresh", { title: feed.title })}
          >
            ↻
          </button>
          {onEdit && (
            <button
              className="icon-btn"
              onClick={() => onEdit(feed)}
              aria-label={t("feed.edit", { title: feed.title })}
              title={t("feed.edit", { title: feed.title })}
            >
              ✎
            </button>
          )}
          {onDelete && (
            <button
              className="icon-btn danger"
              onClick={() => {
                if (confirm(t("feed.deleteConfirm", { title: feed.title }))) onDelete(feed.id);
              }}
              aria-label={t("feed.delete", { title: feed.title })}
              title={t("feed.delete", { title: feed.title })}
            >
              ×
            </button>
          )}
        </div>
      </div>
      <div className="widget-body">{body}</div>
    </section>
  );
}
