import { useRef, useState, type FormEvent } from "react";
import { useAIContext } from "../ai/AIContext";
import { useI18n, type TranslationKey } from "../i18n";
import { runSearch, type SearchOutcome, type SearchStage } from "../search/aiSearch";
import { topicFromSearch } from "../search/followTopic";
import { addTopic, resetFilter, useTopicFeeds } from "../storage/readerStore";
import { Icon } from "./Icon";
import { NewsWidget } from "./NewsWidget";

interface Props {
  onViewFeed?: () => void;
  onOpenSettings?: () => void;
}

const STAGE_KEYS: Record<SearchStage, TranslationKey> = {
  planning: "search.stage.planning",
  fetching: "search.stage.fetching",
  ranking: "search.stage.ranking",
  answering: "search.stage.answering",
  done: "search.stage.done",
};

const CITATION_GROUP_RE = /(\[(?:\s*\d+\s*(?:,\s*\d+\s*)*)\])/g;

/** Render validated answer text with single or grouped [n] / [1, 3] citation markers. */
function AnswerText({ text, onCite }: { text: string; onCite: (n: number) => void }) {
  const parts = text.split(CITATION_GROUP_RE);
  return (
    <p className="search-answer-text">
      {parts.map((part, i) => {
        const match = /^\[([^\]]+)\]$/.exec(part);
        if (!match) return <span key={i}>{part}</span>;
        const numbers = match[1]
          .split(",")
          .map((piece) => Number(piece.trim()))
          .filter((n) => Number.isInteger(n) && n >= 1);
        if (numbers.length === 0) return <span key={i}>{part}</span>;
        return (
          <span key={i} className="cite-group">
            [
            {numbers.map((n, idx) => (
              <span key={`${n}-${idx}`}>
                {idx > 0 && ", "}
                <button type="button" className="cite-marker" onClick={() => onCite(n)}>
                  {n}
                </button>
              </span>
            ))}
            ]
          </span>
        );
      })}
    </p>
  );
}

export function SearchPanel({ onViewFeed, onOpenSettings }: Props) {
  const { t, language, region, newsLanguages, loadImages = true } = useI18n();
  const { settings, ready } = useAIContext();
  const feeds = useTopicFeeds();
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [stage, setStage] = useState<SearchStage | null>(null);
  const [outcome, setOutcome] = useState<SearchOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [reveal, setReveal] = useState<{ n: number; nonce: number } | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const revealNonce = useRef(0);

  const searching = stage !== null && stage !== "done";

  async function execute(q: string) {
    if (!q || searching) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    // Every new search starts unfiltered, using the fixed "search" widget key.
    resetFilter("search");
    setSubmitted(q);
    setOutcome(null);
    setError(null);
    setFollowing(false);
    setReveal(null);
    setStage("planning");
    try {
      const result = await runSearch(q, {
        settings,
        language,
        region,
        newsLanguages,
        signal: controller.signal,
        onStage: (next) => {
          if (!controller.signal.aborted) setStage(next);
        },
      });
      if (controller.signal.aborted) return;
      setOutcome(result);
      setStage("done");
      const candidate = topicFromSearch(q, result, language, region, "", 0);
      setFollowing(
        feeds.some(
          (feed) =>
            feed.title.toLowerCase() === candidate.title.toLowerCase() && feed.region === candidate.region,
        ),
      );
    } catch {
      if (controller.signal.aborted) return;
      setStage("done");
      setError(t("feed.loadError"));
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void execute(query.trim());
  }

  function handleCite(n: number) {
    if (!outcome || n < 1 || n > outcome.articles.length) return;
    revealNonce.current += 1;
    setReveal({ n, nonce: revealNonce.current });
  }

  function followTopic() {
    if (!submitted || following || !outcome) return;
    addTopic(topicFromSearch(submitted, outcome, language, region, crypto.randomUUID(), Date.now()));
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
    setReveal(null);
  }

  const aiFailureMessage = outcome?.aiErrorCode
    ? t(`ai.error.${outcome.aiErrorCode}` as TranslationKey)
    : outcome?.answerFailed
      ? t("search.answerFailed")
      : null;

  return (
    <section className="search-panel" aria-label={t("search.heading")}>
      <form className="search-bar" onSubmit={handleSubmit} role="search">
        <span className="search-icon" aria-hidden>
          <Icon name="search" size={20} />
        </span>
        <input
          id="news-search-input"
          className="search-input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search.placeholder")}
          aria-label={t("search.heading")}
          disabled={searching}
          autoComplete="off"
        />
        <button className="search-submit" type="submit" disabled={searching}>
          {searching ? t("search.searching") : t("search.button")}
        </button>
      </form>
      <div className="search-meta" aria-live="polite">
        <span className={`mode-badge ${ready ? "ai" : "keyword"}`}>
          {ready ? t("search.aiReady") : t("search.keywordMode")}
        </span>
        <span className="mode-note" title={ready ? t("search.aiHint") : t("search.keywordNote")}>
          {ready ? t("search.aiHint") : t("search.keywordHint")}
        </span>
      </div>

      {searching && stage && (
        <p className="search-stage" role="status">
          <span className="spinner" aria-hidden /> {t(STAGE_KEYS[stage])}
        </p>
      )}

      {error && (
        <div className="widget-error banner" role="alert">
          <p>{error}</p>
          <div className="error-actions">
            <button type="button" className="retry-btn" onClick={() => void execute(submitted)}>
              {t("action.retry")}
            </button>
            <button type="button" className="btn-ghost" onClick={() => onOpenSettings?.()}>
              {t("action.openSettings")}
            </button>
          </div>
        </div>
      )}

      {outcome && (
        <div className="search-results" aria-live="polite">
          {aiFailureMessage ? (
            <div className="widget-error banner" role="alert">
              <p>{aiFailureMessage}</p>
              <div className="error-actions">
                <button type="button" className="retry-btn" onClick={() => void execute(submitted)}>
                  {t("action.retry")}
                </button>
                <button type="button" className="btn-ghost" onClick={() => onOpenSettings?.()}>
                  {t("action.openSettings")}
                </button>
              </div>
            </div>
          ) : (
            outcome.planFallback && (
              <div className="cache-note" role="status">
                {t("search.planFallback")}
              </div>
            )
          )}

          {outcome.answer ? (
            <div className="search-answer card">
              <h2>{t("search.answerTitle")}</h2>
              <AnswerText text={outcome.answer} onCite={handleCite} />
              {outcome.citations.length > 0 && (
                <div className="search-citations">
                  <span className="citations-label">{t("search.citationsLabel")}:</span>
                  {outcome.citations.map((n) => {
                    const article = outcome.articles[n - 1];
                    if (!article) return null;
                    return (
                      <button
                        key={n}
                        type="button"
                        className="citation-chip"
                        title={article.title}
                        onClick={() => handleCite(n)}
                      >
                        [{n}] {article.source}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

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
                    <Icon name={following ? "saved" : "plus"} size={16} />
                    <span>{following ? t("search.following") : t("search.followTopic")}</span>
                  </button>
                  {following && onViewFeed && (
                    <button type="button" className="btn-ghost" onClick={onViewFeed}>
                      {t("search.viewFeed")}
                    </button>
                  )}
                </div>
              </div>
              <NewsWidget
                articles={outcome.articles}
                widgetId="search"
                numbered={outcome.mode === "ai"}
                reveal={reveal}
                loadImages={loadImages}
              />
            </>
          ) : (
            <div className="empty-state card-empty">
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
