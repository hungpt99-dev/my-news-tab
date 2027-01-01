import { useMemo } from "react";
import { useWidgetData } from "../hooks/useWidgetData";
import type { ApiKeys } from "../storage/apiKeyStorage";
import type { TopicFeed } from "../types/tab";
import type { WidgetConfig } from "../types/widget";
import { formatUpdatedAgo } from "../utils/formatDate";
import { searchLinkFor } from "../utils/searchLink";
import { NewsWidget } from "./widgets/NewsWidget";
import { SkeletonCards } from "./SkeletonCards";

interface Props {
  feed: TopicFeed;
  apiKeys: ApiKeys;
  onEdit: (feed: TopicFeed) => void;
  onDelete: (id: string) => void;
  onNewTopic?: () => void;
  refreshToken?: number;
}

const MODE_LABEL: Record<TopicFeed["sourceMode"], string> = {
  google: "Google News",
  rss: "RSS",
  vietnamese: "Vietnamese",
};

export function NewsFeed({
  feed,
  apiKeys,
  onEdit,
  onDelete,
  onNewTopic,
  refreshToken = 0,
}: Props) {
  const config = useMemo<WidgetConfig>(
    () => ({
      id: feed.id,
      type: "news",
      title: feed.title,
      createdAt: feed.createdAt,
      params: {
        query: feed.query,
        sourceMode: feed.sourceMode,
        rssFeeds: feed.rssFeeds,
        viPreferred: feed.viPreferred,
      },
    }),
    [feed],
  );
  const state = useWidgetData(config, { apiKeys, refreshToken });

  let body;
  if (state.status === "loading") {
    body = <SkeletonCards />;
  } else if (state.status === "error") {
    body = (
      <div className="widget-error banner" role="alert">
        <p>{state.message}</p>
        <button className="retry-btn" onClick={state.retry}>
          Retry
        </button>
      </div>
    );
  } else if (state.data.kind === "news") {
    body = (
      <>
        {state.stale && (
          <div className="cache-note" role="status">
            <span>
              {state.error ? `${state.error}. ` : ""}Showing cached data from{" "}
              {formatUpdatedAgo(state.fetchedAt)}.
            </span>
            <button className="retry-btn" onClick={state.retry}>
              Retry
            </button>
          </div>
        )}
        <NewsWidget
          data={state.data}
          widgetId={feed.id}
          title={feed.title}
          onAddTopic={onNewTopic}
        />
      </>
    );
  } else {
    body = <p className="widget-muted">No data.</p>;
  }

  const link = searchLinkFor(config);

  return (
    <section className="widget-card widget-news topic-feed" aria-label={feed.title}>
      <div className="widget-header">
        <span className="widget-type">
          Topic · {MODE_LABEL[feed.sourceMode]}
          {state.status === "success" && (
            <span className="widget-updated"> · updated {formatUpdatedAgo(state.fetchedAt)}</span>
          )}
        </span>
        <h2 className="widget-title">{feed.title}</h2>
        <div className="widget-header-actions">
          <button
            className="icon-btn"
            onClick={state.retry}
            disabled={state.status === "loading"}
            aria-label={`Refresh ${feed.title}`}
            title="Refresh (bypass cache)"
          >
            ↻
          </button>
          <button
            className="icon-btn"
            onClick={() => onEdit(feed)}
            aria-label={`Rename ${feed.title}`}
            title="Rename topic"
          >
            ✎
          </button>
          <button
            className="icon-btn danger"
            onClick={() => {
              if (confirm(`Delete topic "${feed.title}"?`)) onDelete(feed.id);
            }}
            aria-label={`Delete ${feed.title}`}
            title="Delete topic"
          >
            ×
          </button>
        </div>
      </div>
      <div className="widget-body">{body}</div>
      {state.status !== "loading" && (
        <a className="widget-more" href={link.url} target="_blank" rel="noreferrer">
          {link.label} <span aria-hidden>›</span>
        </a>
      )}
    </section>
  );
}