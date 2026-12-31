import { formatRelativeDate } from "../utils/formatDate";
import { articleId } from "../utils/articleId";
import type { NewsArticle } from "../types/widget";

interface Props {
  article: NewsArticle;
  summary?: string;
  read: boolean;
  saved: boolean;
  onRead: (id: string) => void;
  onSave: (article: NewsArticle) => void;
  onUnsave: (id: string) => void;
}

export function ArticleCard({ article, summary, read, saved, onRead, onSave, onUnsave }: Props) {
  const id = articleId(article);
  const when = article.publishedAt ? formatRelativeDate(article.publishedAt) : null;
  const readingTime = summary ? Math.max(1, Math.ceil(summary.split(/\s+/).length / 200)) : null;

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
          aria-label={saved ? "Unsave" : "Save for later"}
          title={saved ? "Saved" : "Save"}
        >
          {saved ? "★" : "☆"}
        </button>
      </div>
      <a
        href={article.url}
        target="_blank"
        rel="noreferrer"
        className="article-title"
        onClick={handleClick}
      >
        {!read && <span className="unread-dot" aria-hidden />}
        {article.title}
      </a>
      {summary && <p className="article-summary">{summary}</p>}
      <div className="article-row4">
        <span className="article-tag">#{article.source.toLowerCase().replace(/\s+/g, "")}</span>
        {readingTime && <span className="article-readtime">{readingTime} min read</span>}
        {!read && <span className="article-unread-label">Unread</span>}
      </div>
    </article>
  );
}