import { useI18n } from "../i18n";
import { useTopicFeeds } from "../storage/readerStore";
import type { TopicFeed } from "../types/news";
import { NewsFeed } from "./NewsFeed";

interface Props {
  onEdit: (feed: TopicFeed) => void;
  onDelete: (id: string) => void;
  refreshToken?: number;
}

export function TopicsView({ onEdit, onDelete, refreshToken = 0 }: Props) {
  const { t } = useI18n();
  const feeds = useTopicFeeds();

  return (
    <div className="topics-view">
      <div className="view-head">
        <div>
          <h1>{t("topics.heading")}</h1>
          <p>{t("topics.subtitle")}</p>
        </div>
      </div>
      {feeds.length === 0 ? (
        <div className="empty-state card-empty">
          <p>{t("topics.empty")}</p>
          <p className="empty-hint">{t("topics.emptyHint")}</p>
        </div>
      ) : (
        <div className="topic-list">
          {feeds.map((feed) => (
            <NewsFeed
              key={feed.id}
              feed={feed}
              onEdit={onEdit}
              onDelete={onDelete}
              refreshToken={refreshToken}
            />
          ))}
        </div>
      )}
    </div>
  );
}
