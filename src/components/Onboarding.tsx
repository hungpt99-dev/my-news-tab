import { useState, type FormEvent } from "react";
import { useFeed } from "../hooks/useFeed";
import {
  LANGUAGE_LABELS,
  REGIONS,
  SUPPORTED_LANGUAGES,
  createTranslator,
  useI18n,
  type Language,
  type TranslationKey,
} from "../i18n";
import { requestOriginPermission } from "../ai/http";
import { Icon } from "./Icon";
import { packOriginsForRegion } from "../sources/packs";
import { TOPICS, topicQuery } from "../sources/types";
import { defaultNewsLanguages } from "../storage/prefsStorage";
import { SkeletonCards } from "./SkeletonCards";

export interface OnboardingChoice {
  language: Language;
  region: string;
  topics: { title: string; query: string; topicId?: string }[];
}

interface Props {
  initialLanguage: Language;
  initialRegion: string;
  onComplete: (choice: OnboardingChoice) => void;
}

export function Onboarding({ initialLanguage, initialRegion, onComplete }: Props) {
  const { t } = useI18n();
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const topicT = createTranslator(language);
  const [region, setRegion] = useState(initialRegion);
  const [selected, setSelected] = useState<string[]>(["world", "technology"]);
  const [customTopics, setCustomTopics] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState("");
  const [error, setError] = useState("");

  const preview = useFeed({
    query: "",
    language,
    region,
    newsLanguages: defaultNewsLanguages(language, region),
  });
  const totalSelected = selected.length + customTopics.length;

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function addCustom(e: FormEvent) {
    e.preventDefault();
    const value = customInput.trim();
    if (!value) return;
    if (!customTopics.includes(value)) setCustomTopics((prev) => [...prev, value]);
    setCustomInput("");
  }

  function start() {
    if (totalSelected === 0) {
      setError(t("onboarding.noTopicsError"));
      return;
    }
    // Optional: ask for this region's direct publisher feeds without blocking
    // onboarding. Denial still leaves Google News RSS (the default host permission) working.
    void requestOriginPermission(packOriginsForRegion(region));
    const topics: { title: string; query: string; topicId?: string }[] = [];
    for (const id of selected) {
      const topic = TOPICS.find((x) => x.id === id);
      if (!topic) continue;
      topics.push({
        title: topicT(`topic.${topic.id}` as TranslationKey),
        query: topicQuery(topic, language),
        topicId: topic.id,
      });
    }
    for (const title of customTopics) topics.push({ title, query: title });
    onComplete({ language, region, topics });
  }

  return (
    <div className="onboarding">
      <div className="onboarding-card">
        <h1>{t("onboarding.title")}</h1>
        <p className="search-sub">{t("onboarding.subtitle")}</p>

        <div className="onboarding-row">
          <label className="field">
            <span>{t("onboarding.language")}</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
              {SUPPORTED_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {LANGUAGE_LABELS[lang]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{t("onboarding.region")}</span>
            <select value={region} onChange={(e) => setRegion(e.target.value)}>
              {REGIONS.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="onboarding-topics">
          <legend>{t("onboarding.topics")}</legend>
          <p className="empty-hint">{t("onboarding.topicsHint")}</p>
          <div className="topic-chips">
            {TOPICS.map((topic) => (
              <label key={topic.id} className={`topic-chip ${selected.includes(topic.id) ? "active" : ""}`}>
                <input
                  type="checkbox"
                  checked={selected.includes(topic.id)}
                  onChange={() => toggle(topic.id)}
                />
                {topicT(`topic.${topic.id}` as TranslationKey)}
              </label>
            ))}
            {customTopics.map((title) => (
              <span key={title} className="topic-chip active custom">
                {title}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={`${t("feed.delete", { title })}`}
                  onClick={() => setCustomTopics((prev) => prev.filter((x) => x !== title))}
                >
                  <Icon name="close" size={14} />
                </button>
              </span>
            ))}
          </div>
          <form className="onboarding-custom" onSubmit={addCustom}>
            <input
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder={t("onboarding.customPlaceholder")}
              aria-label={t("onboarding.customPlaceholder")}
            />
            <button type="submit" className="btn-ghost" disabled={!customInput.trim()}>
              {t("onboarding.addTopic")}
            </button>
          </form>
        </fieldset>

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="button" className="btn-primary onboarding-start" onClick={start}>
          {t("onboarding.start")}
        </button>
      </div>

      <div className="onboarding-preview widget-card">
        <div className="widget-header">
          <h2 className="widget-title">{t("onboarding.preview")}</h2>
        </div>
        <div className="widget-body">
          {preview.status === "loading" && <SkeletonCards count={2} />}
          {preview.status === "error" && <p className="widget-muted">{t("feed.loadError")}</p>}
          {preview.status === "success" && (
            <ul className="preview-headlines">
              {preview.articles.slice(0, 8).map((a) => (
                <li key={a.url + a.title}>
                  <a href={a.url} target="_blank" rel="noreferrer">
                    {a.title}
                  </a>
                  <span className="preview-source">{a.source}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
