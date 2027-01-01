import { useTopicFeeds } from "../storage/readerStore";
import type { ApiKeys } from "../storage/apiKeyStorage";
import type { TopicFeed } from "../types/tab";
import { NewsFeed } from "./NewsFeed";

interface Props {
  apiKeys: ApiKeys;
  onNewTopic: () => void;
  onEdit: (feed: TopicFeed) => void;
  onDelete: (id: string) => void;
  refreshToken?: number;
}

export function TopicsView({ apiKeys, onNewTopic, onEdit, onDelete, refreshToken = 0 }: Props) {
  const feeds = useTopicFeeds();

  return (
    <div className="topics-view">
      <div className="view-head">
        <div>
          <h1>Topics</h1>
          <p>Independent news feeds. Rename or delete any topic.</p>
        </div>
        <button className="btn-primary" onClick={onNewTopic}>
          ＋ New topic
        </button>
      </div>
      {feeds.length === 0 ? (
        <div className="empty-state card-empty">
          <div className="empty-icon" aria-hidden>
            📰
          </div>
          <p>No topic feeds yet.</p>
          <p className="empty-hint">Create a feed for a search query, a custom RSS list, or Vietnamese news.</p>
          <button className="btn-primary" onClick={onNewTopic}>
            Add a topic
          </button>
        </div>
      ) : (
        <div className="topic-list">
          {feeds.map((feed) => (
            <NewsFeed
              key={feed.id}
              feed={feed}
              apiKeys={apiKeys}
              onEdit={onEdit}
              onDelete={onDelete}
              onNewTopic={onNewTopic}
              refreshToken={refreshToken}
            />
          ))}
        </div>
      )}
    </div>
  );
}