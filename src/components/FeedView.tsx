import { useI18n } from "../i18n";
import { useTopicFeeds } from "../storage/readerStore";
import type { TopicFeed } from "../types/news";
import { NewsFeed } from "./NewsFeed";
import { SearchPanel } from "./SearchPanel";

interface Props {
  refreshToken: number;
  showSearch?: boolean;
  onEditTopic: (feed: TopicFeed) => void;
  onDeleteTopic: (id: string) => void;
  onOpenSettings: () => void;
}

export function FeedView({
  refreshToken,
  showSearch = true,
  onEditTopic,
  onDeleteTopic,
  onOpenSettings,
}: Props) {
  const { t } = useI18n();
  const feeds = useTopicFeeds();

  return (
    <div className="feed-view">
      {showSearch && (
        <SearchPanel
          onViewFeed={() => document.getElementById("feed-topics")?.scrollIntoView({ behavior: "smooth" })}
          onOpenSettings={onOpenSettings}
        />
      )}
      <section className="feed-topics" id="feed-topics" aria-label={t("feed.yourTopics")}>
        <h2 className="sr-only">{t("feed.yourTopics")}</h2>
        {feeds.length === 0 ? (
          <div className="empty-state card-empty">
            <p>{t("feed.noTopics")}</p>
          </div>
        ) : (
          feeds.map((feed) => (
            <NewsFeed
              key={feed.id}
              feed={feed}
              onEdit={onEditTopic}
              onDelete={onDeleteTopic}
              refreshToken={refreshToken}
            />
          ))
        )}
      </section>
    </div>
  );
}
