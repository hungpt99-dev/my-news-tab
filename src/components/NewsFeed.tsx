import { useFeed } from "../hooks/useFeed";
import { intlLocale, useI18n } from "../i18n";
import type { TopicFeed } from "../types/news";
import { formatUpdatedAgo } from "../utils/formatDate";
import { Icon } from "./Icon";
import { NewsWidget } from "./NewsWidget";
import { SkeletonCards } from "./SkeletonCards";
import { TopicHeader } from "./TopicHeader";

interface Props {
  feed: TopicFeed;
  onEdit?: (feed: TopicFeed) => void;
  onDelete?: (id: string) => void;
  refreshToken?: number;
}

export function NewsFeed({ feed, onEdit, onDelete, refreshToken = 0 }: Props) {
  const { t, language, region, newsLanguages, loadImages = true, richPreviews = false } = useI18n();
  const state = useFeed({
    query: feed.query,
    language: feed.language,
    region: feed.region,
    newsLanguages,
    keywords: feed.keywords,
    timeRange: feed.timeRange,
    topicId: feed.topicId,
    richPreviews: Boolean(richPreviews && loadImages),
    loadImages,
    refreshToken,
  });
  const locale = intlLocale(language, region);

  const actions = (
    <>
      <button
        type="button"
        className="icon-btn"
        onClick={state.refresh}
        disabled={state.status === "loading" || (state.status === "success" && state.refreshing)}
        aria-label={t("feed.refresh", { title: feed.title })}
        title={t("feed.refresh", { title: feed.title })}
      >
        <Icon name="refresh" size={17} />
      </button>
      {onEdit && (
        <button
          type="button"
          className="icon-btn"
          onClick={() => onEdit(feed)}
          aria-label={t("feed.edit", { title: feed.title })}
          title={t("feed.edit", { title: feed.title })}
        >
          <Icon name="edit" size={17} />
        </button>
      )}
      {onDelete && (
        <button
          type="button"
          className="icon-btn danger"
          onClick={() => {
            if (confirm(t("feed.deleteConfirm", { title: feed.title }))) onDelete(feed.id);
          }}
          aria-label={t("feed.delete", { title: feed.title })}
          title={t("feed.delete", { title: feed.title })}
        >
          <Icon name="close" size={17} />
        </button>
      )}
    </>
  );

  const updated =
    state.status === "success"
      ? t("feed.updatedAgo", { time: formatUpdatedAgo(state.fetchedAt, t, locale) })
      : undefined;

  let body;
  if (state.status === "loading") {
    body = (
      <>
        <TopicHeader title={feed.title} actions={actions} />
        <SkeletonCards />
      </>
    );
  } else if (state.status === "error") {
    body = (
      <>
        <TopicHeader title={feed.title} actions={actions} />
        <div className="widget-error banner" role="alert">
          <p>{t("feed.loadError")}</p>
          <button className="retry-btn" onClick={state.refresh}>
            {t("feed.retry")}
          </button>
        </div>
      </>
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
        <NewsWidget
          articles={state.articles}
          widgetId={feed.id}
          title={feed.title}
          updated={updated}
          actions={actions}
          lead
          storyLimit={7}
          loadImages={loadImages}
        />
      </>
    );
  }

  return (
    <section className="topic-feed" aria-label={feed.title}>
      {body}
    </section>
  );
}
