import { useState } from "react";
import { useAIContext } from "../ai/AIContext";
import { AIError } from "../ai/types";
import { intlLocale, useI18n, type TranslationKey } from "../i18n";
import { summarizeArticle } from "../search/summarize";
import { setSummary } from "../storage/readerStore";
import type { Article } from "../types/news";
import { articleId } from "../utils/articleId";
import { formatRelativeDate } from "../utils/formatDate";

interface Props {
  article: Article;
  summary?: string;
  read: boolean;
  saved: boolean;
  onRead: (id: string) => void;
  onSave: (article: Article) => void;
  onUnsave: (id: string) => void;
  /** 1-based citation number shown in AI search results. */
  number?: number;
  /** Highlight after a citation click revealed this article. */
  highlighted?: boolean;
}

export function ArticleCard({ article, summary, read, saved, onRead, onSave, onUnsave, number, highlighted = false }: Props) {
  const { language, region, t } = useI18n();
  const { settings, ready } = useAIContext();
  const [summarizing, setSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const id = articleId(article);
  const when = article.publishedAt ? formatRelativeDate(article.publishedAt, t, intlLocale(language, region)) : null;
  const readingTime = summary ? Math.max(1, Math.ceil(summary.split(/\s+/).length / 200)) : null;

  async function onSummarize() {
    if (summarizing) return;
    setSummarizing(true);
    setSummaryError(null);
    try {
      const text = await summarizeArticle(article, settings, language);
      setSummary(id, text);
    } catch (err) {
      const code = err instanceof AIError ? err.code : "unknown";
      setSummaryError(t(`ai.error.${code}` as TranslationKey));
    } finally {
      setSummarizing(false);
    }
  }

  return (
    <article
      className={`article-card ${read ? "is-read" : "is-unread"}${highlighted ? " is-highlighted" : ""}`}
      id={number ? `cite-${number}` : undefined}
    >
      <div className="article-row1">
        <span className="article-source">
          {number !== undefined && <span className="article-cite-number">[{number}]</span>}
          <span className="article-favicon" aria-hidden>
            {article.source.charAt(0).toUpperCase() || "?"}
          </span>
          {article.source}
          {when && <span className="article-dot"> · </span>}
          {when && <span className="article-time">{when}</span>}
        </span>
        <button
          className={`save-btn ${saved ? "saved" : ""}`}
          onClick={() => (saved ? onUnsave(id) : onSave(article))}
          aria-label={saved ? t("article.unsave") : t("article.save")}
          aria-pressed={saved}
          title={saved ? t("article.unsaveTitle") : t("article.saveTitle")}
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
      <a href={article.url} target="_blank" rel="noreferrer" className="article-title" onClick={() => onRead(id)}>
        {!read && <span className="unread-dot" aria-hidden />}
        {article.title}
      </a>
      {summary && <p className="article-summary">{summary}</p>}
      {summaryError && (
        <p className="article-summary-error" role="alert">
          {summaryError}
        </p>
      )}
      <div className="article-row4">
        <span className="article-tag">#{article.source.toLowerCase().replace(/\s+/g, "")}</span>
        {readingTime && <span className="article-readtime">{t("article.readTime", { minutes: readingTime })}</span>}
        {!summary && (
          <button
            type="button"
            className="summary-btn"
            onClick={onSummarize}
            disabled={summarizing}
            title={ready ? undefined : t("search.keywordNote")}
          >
            {summarizing ? t("article.summarizing") : t("article.summarize")}
          </button>
        )}
        {!read && <span className="article-unread-label">{t("article.unread")}</span>}
      </div>
    </article>
  );
}
