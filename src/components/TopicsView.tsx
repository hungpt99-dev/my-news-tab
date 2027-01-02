import { useI18n } from "../i18n";
import { useTopicFeeds } from "../storage/readerStore";
import type { TopicFeed } from "../types/news";
import { NewsFeed } from "./NewsFeed";

interface Props {
  onNewTopic: () => void;
  onEdit: (feed: TopicFeed) => void;
  onDelete: (id: string) => void;
  refreshToken?: number;
}

export function TopicsView({ onNewTopic, onEdit, onDelete, refreshToken = 0 }: Props) {
  const { t } = useI18n();
  const feeds = useTopicFeeds();

  return (
    <div className="topics-view">
      <div className="view-head">
        <div>
          <h1>{t("topics.heading")}</h1>
          <p>{t("topics.subtitle")}</p>
        </div>
        <button className="btn-primary" onClick={onNewTopic}>
          ＋ {t("topics.new")}
        </button>
      </div>
      {feeds.length === 0 ? (
        <div className="empty-state card-empty">
          <div className="empty-icon" aria-hidden>
            📰
          </div>
          <p>{t("topics.empty")}</p>
          <p className="empty-hint">{t("topics.emptyHint")}</p>
          <button className="btn-primary" onClick={onNewTopic}>
            {t("topics.new")}
          </button>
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
