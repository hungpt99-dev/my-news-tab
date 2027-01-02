import { useRef, useState, type FormEvent } from "react";
import { useAIContext } from "../ai/AIContext";
import { useI18n, type TranslationKey } from "../i18n";
import { runSearch, type SearchOutcome, type SearchStage } from "../search/aiSearch";
import { addTopic, useTopicFeeds } from "../storage/readerStore";
import { NewsWidget } from "./NewsWidget";

interface Props {
  onViewFeed?: () => void;
}

const STAGE_KEYS: Record<SearchStage, TranslationKey> = {
  planning: "search.stage.planning",
  fetching: "search.stage.fetching",
  ranking: "search.stage.ranking",
  answering: "search.stage.answering",
  done: "search.stage.done",
};

/** Render validated answer text with [n] citation markers linked to the numbered article list. */
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/(\[\d+\])/g);
  return (
    <p className="search-answer-text">
      {parts.map((part, i) => {
        const match = /^\[(\d+)\]$/.exec(part);
        if (match) {
          const n = match[1];
          return (
            <a key={i} href={`#cite-${n}`} className="cite-marker">
              [{n}]
            </a>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

export function SearchPanel({ onViewFeed }: Props) {
  const { t, language, region } = useI18n();
  const { settings, ready } = useAIContext();
  const feeds = useTopicFeeds();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [stage, setStage] = useState<SearchStage | null>(null);
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const searching = stage !== null && stage !== "done";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setSubmitted(q);
    setOutcome(null);
    setError(null);
    setFollowing(false);
    setStage("planning");
    try {
      const result = await runSearch(q, {
        settings,
        language,
        region,
        signal: controller.signal,
        onStage: (next) => {
          if (!controller.signal.aborted) setStage(next);
        },
      });
      if (controller.signal.aborted) return;
      setOutcome(result);
      setStage("done");
      setFollowing(
        feeds.some((f) => f.query.toLowerCase() === q.toLowerCase() && f.language === language && f.region === region),
      );
    } catch {
      if (controller.signal.aborted) return;
      setStage("done");
      setError(t("feed.loadError"));
    }
  }

  function followTopic() {
    if (!submitted || following) return;
    const targetRegion = outcome?.plan?.region || region;
    const title = submitted.length > 80 ? `${submitted.slice(0, 77)}…` : submitted;
    addTopic({
      id: crypto.randomUUID(),
      title,
      query: submitted,
      language,
      region: targetRegion,
      createdAt: Date.now(),
    });
    setFollowing(true);
  }

  function handleClear() {
    abortRef.current?.abort();
    setQuery("");
    setSubmitted("");
    setOutcome(null);
    setError(null);
    setStage(null);
    setFollowing(false);
  }

  return (
    <section className="search-panel" aria-label={t("search.heading")}>
      <div className="search-hero">
        <h1>{t("search.heading")}</h1>
        <p className="search-sub">{t("search.subheading")}</p>
        <form className="search-form" onSubmit={handleSubmit} role="search">
          <span className="search-icon" aria-hidden>
            ⌕
          </span>
          <input
            className="search-input"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search.placeholder")}
            aria-label={t("search.heading")}
            disabled={searching}
            autoFocus
          />
          <button className="search-submit" type="submit" disabled={searching || !query.trim()}>
            {searching ? t("search.searching") : t("search.button")}
          </button>
        </form>
        <p className="search-mode" aria-live="polite">
          <span className={`mode-badge ${ready ? "ai" : ""}`}>{ready ? t("search.aiReady") : t("search.keywordMode")}</span>
          {!ready && <span className="mode-note">{t("search.keywordNote")}</span>}
        </p>
      </div>

      {searching && stage && (
        <p className="search-stage" role="status">
          <span className="spinner" aria-hidden /> {t(STAGE_KEYS[stage])}
        </p>
      )}

      {error && (
        <div className="widget-error banner" role="alert">
          <p>{error}</p>
        </div>
      )}

      {outcome && (
        <div className="search-results" aria-live="polite">
          {outcome.aiErrorCode && (
            <div className="widget-error banner" role="alert">
              <p>{t(`ai.error.${outcome.aiErrorCode}` as TranslationKey)}</p>
            </div>
          )}
          {outcome.planFallback && !outcome.aiErrorCode && (
            <div className="cache-note" role="status">
              {t("search.planFallback")}
            </div>
          )}

          {outcome.answer ? (
            <div className="search-answer card">
              <h2>{t("search.answerTitle")}</h2>
              <AnswerText text={outcome.answer} />
              {outcome.citations.length > 0 && (
                <div className="search-citations">
                  <span className="citations-label">{t("search.citationsLabel")}:</span>
                  {outcome.citations.map((n) => {
                    const article = outcome.articles[n - 1];
                    if (!article) return null;
                    return (
                      <a
                        key={n}
                        href={article.url}
                        target="_blank"
                        rel="noreferrer"
                        className="citation-chip"
                        title={article.title}
                      >
                        [{n}] {article.source}
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            outcome.answerFailed && (
              <div className="cache-note" role="status">
                {t("search.answerFailed")}
              </div>
            )
          )}

          {outcome.articles.length > 0 ? (
            <>
              <div className="search-results-head">
                <h2>{t("search.articleList")}</h2>
                <div className="search-results-actions">
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={followTopic}
                    disabled={following}
                    aria-pressed={following}
                  >
                    {following ? t("search.following") : `＋ ${t("search.followTopic")}`}
                  </button>
                  {following && onViewFeed && (
                    <button type="button" className="btn-ghost" onClick={onViewFeed}>
                      {t("search.viewFeed")}
                    </button>
                  )}
                </div>
              </div>
              <NewsWidget articles={outcome.articles} widgetId="search" numbered={outcome.mode === "ai"} />
            </>
          ) : (
            <div className="empty-state card-empty">
              <div className="empty-icon" aria-hidden>
                🔎
              </div>
              <p>{t("search.noResults")}</p>
              <p className="empty-hint">{t("search.noResultsHint")}</p>
              <button className="btn-primary" type="button" onClick={handleClear}>
                {t("search.back")}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
