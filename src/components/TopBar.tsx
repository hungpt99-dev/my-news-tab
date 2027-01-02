import { LANGUAGE_LABELS, REGIONS, SUPPORTED_LANGUAGES, useI18n, type Language } from "../i18n";

interface Props {
  language: Language;
  region: string;
  onLanguage: (language: Language) => void;
  onRegion: (region: string) => void;
  onNewTopic: () => void;
  onRefreshAll: () => void;
  refreshing?: boolean;
}

export function TopBar({ language, region, onLanguage, onRegion, onNewTopic, onRefreshAll, refreshing = false }: Props) {
  const { t } = useI18n();
  return (
    <header className="topbar">
      <div className="topbar-locale">
        <label className="topbar-select">
          <span className="sr-only">{t("topbar.language")}</span>
          <select
            value={language}
            onChange={(e) => onLanguage(e.target.value as Language)}
            aria-label={t("topbar.language")}
            title={t("topbar.language")}
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </label>
        <label className="topbar-select">
          <span className="sr-only">{t("topbar.region")}</span>
          <select
            value={region}
            onChange={(e) => onRegion(e.target.value)}
            aria-label={t("topbar.region")}
            title={t("topbar.region")}
          >
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="topbar-actions">
        <button className="btn-primary" onClick={onNewTopic} type="button">
          <span aria-hidden>＋</span> {t("topbar.newTopic")}
        </button>
        <button
          className="btn-ghost"
          onClick={onRefreshAll}
          type="button"
          aria-label={t("topbar.refreshAll")}
          disabled={refreshing}
        >
          {refreshing ? t("topbar.refreshing") : `↻ ${t("topbar.refreshAll")}`}
        </button>
      </div>
    </header>
  );
}
