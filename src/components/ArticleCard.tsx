import { useState } from "react";
import { useAIContext } from "../ai/AIContext";
import { AIError } from "../ai/types";
import { intlLocale, useI18n, type TranslationKey } from "../i18n";
import { summarizeArticle } from "../search/summarize";
import { setSummary } from "../storage/readerStore";
import type { Article } from "../types/news";
import { articleId } from "../utils/articleId";
import { formatRelativeDate } from "../utils/formatDate";
import { ArticleImage } from "./ArticleImage";
import { Icon } from "./Icon";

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
  /** First story of a topic spans two grid columns. */
  lead?: boolean;
  /** Per-topic image toggle. */
  showImages?: boolean;
  /** Global remote-image toggle (false shows placeholders instead). */
  loadImages?: boolean;
}

export function ArticleCard({
  article,
  summary,
  read,
  saved,
  onRead,
  onSave,
  onUnsave,
  number,
  highlighted = false,
  lead = false,
  showImages = true,
  loadImages = true,
}: Props) {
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
      className={`article-card ${read ? "is-read" : "is-unread"}${highlighted ? " is-highlighted" : ""}${lead ? " is-lead" : ""}`}
      id={number ? `cite-${number}` : undefined}
    >
      {showImages && (
        <a
          href={article.url}
          target="_blank"
          rel="noreferrer"
          className="article-media"
          onClick={() => onRead(id)}
          aria-hidden="true"
          tabIndex={-1}
        >
          <ArticleImage src={article.imageUrl} source={article.source} loadImages={loadImages} />
          {number !== undefined && (
            <span className="article-cite-number cite-badge">[{number}]</span>
          )}
        </a>
      )}
      <div className="article-body">
        <div className="article-row1">
          <span className="article-source">
            {number !== undefined && !showImages && (
              <span className="article-cite-number">[{number}]</span>
            )}
            <span className="article-favicon" aria-hidden>
              {article.source.charAt(0).toUpperCase() || "?"}
            </span>
            <span className="article-source-name">{article.source}</span>
            {when && <span className="article-dot"> · </span>}
            {when && <span className="article-time">{when}</span>}
          </span>
        </div>
        <a href={article.url} target="_blank" rel="noreferrer" className="article-title" onClick={() => onRead(id)}>
          {article.title}
        </a>
        {summary && <p className="article-summary">{summary}</p>}
        {summaryError && (
          <p className="article-summary-error" role="alert">
            {summaryError}
          </p>
        )}
        <div className="article-footer">
          <div className="article-footer-left">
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
          </div>
          <button
            type="button"
            className={`article-save-btn ${saved ? "saved" : ""}`}
            onClick={() => (saved ? onUnsave(id) : onSave(article))}
            aria-label={saved ? t("article.unsave") : t("article.save")}
            aria-pressed={saved}
            title={saved ? t("article.unsaveTitle") : t("article.saveTitle")}
          >
            <Icon name={saved ? "bookmarkFilled" : "bookmark"} size={16} />
            <span>{saved ? t("article.savedButton") : t("article.saveButton")}</span>
          </button>
        </div>
      </div>
    </article>
  );
}
