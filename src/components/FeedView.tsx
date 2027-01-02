import { useI18n } from "../i18n";
import { useTopicFeeds } from "../storage/readerStore";
import type { Prefs } from "../storage/prefsStorage";
import type { TopicFeed } from "../types/news";
import { Clock } from "./Clock";
import { NewsFeed } from "./NewsFeed";
import { SearchPanel } from "./SearchPanel";

interface Props {
  prefs: Prefs;
  refreshToken: number;
  onNewTopic: () => void;
  onEditTopic: (feed: TopicFeed) => void;
  onDeleteTopic: (id: string) => void;
  onOpenSettings: () => void;
}

export function FeedView({ prefs, refreshToken, onNewTopic, onEditTopic, onDeleteTopic, onOpenSettings }: Props) {
  const { t } = useI18n();
  const feeds = useTopicFeeds();

  return (
    <div className="feed-view">
      <Clock hour12={prefs.hour12} timeZone={prefs.timeZone} />
      <SearchPanel
        onViewFeed={() => document.getElementById("feed-topics")?.scrollIntoView({ behavior: "smooth" })}
        onOpenSettings={onOpenSettings}
      />
      <section className="feed-topics" id="feed-topics" aria-label={t("feed.yourTopics")}>
        <div className="feed-topics-head">
          <h2 className="section-title">{t("feed.yourTopics")}</h2>
          <button className="btn-ghost" type="button" onClick={onNewTopic}>
            ＋ {t("topbar.newTopic")}
          </button>
        </div>
        {feeds.length === 0 ? (
          <div className="empty-state card-empty">
            <p>{t("feed.noTopics")}</p>
            <button className="btn-primary" type="button" onClick={onNewTopic}>
              {t("topics.new")}
            </button>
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
