import { formatRelativeTime } from "../utils/formatDate";
import { articleId } from "../utils/articleId";
import type { NewsArticle } from "../types/widget";

interface Props {
  article: NewsArticle;
  summary?: string;
  read: boolean;
  saved: boolean;
  /** Topic label for the row-4 pill; falls back to the article source. */
  topic?: string;
  onRead: (id: string) => void;
  onSave: (article: NewsArticle) => void;
  onUnsave: (id: string) => void;
}

export function ArticleCard({
  article,
  summary,
  read,
  saved,
  topic,
  onRead,
  onSave,
  onUnsave,
}: Props) {
  const id = articleId(article);
  const when = article.publishedAt ? formatRelativeTime(article.publishedAt) : null;
  const readingTime = summary ? Math.max(1, Math.ceil(summary.split(/\s+/).length / 200)) : null;
  const topicLabel = (topic || article.source || "news").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

  function handleClick() {
    onRead(id);
  }

  return (
    <article className={`article-card ${read ? "is-read" : "is-unread"}`}>
      <div className="article-row1">
        <span className="article-source">
          <span className="article-favicon" aria-hidden>
            {article.source.charAt(0).toUpperCase()}
          </span>
          {article.source}
          {when && <span className="article-dot"> · </span>}
          {when && <span className="article-time">{when}</span>}
        </span>
        <button
          className={`save-btn ${saved ? "saved" : ""}`}
          onClick={() => (saved ? onUnsave(id) : onSave(article))}
          aria-label={saved ? "Unsave article" : "Save article for later"}
          aria-pressed={saved}
          title={saved ? "Saved — click to remove" : "Save for later"}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path
              d="M6 3.5h12a1 1 0 0 1 1 1V21l-7-4.2L5 21V4.5a1 1 0 0 1 1-1Z"
              fill={saved ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      <a
        href={article.url}
        target="_blank"
        rel="noreferrer"
        className="article-title"
        onClick={handleClick}
        onAuxClick={(e) => {
          if (e.button === 1) handleClick();
        }}
      >
        {article.title}
      </a>
      {summary && <p className="article-summary">{summary}</p>}
      <div className="article-row4">
        <span className="article-tag">#{topicLabel || "news"}</span>
        {readingTime && <span className="article-readtime">{readingTime} min read</span>}
        {!read && (
          <span className="unread-dot" role="img" aria-label="Unread" title="Unread" />
        )}
      </div>
    </article>
  );
}
