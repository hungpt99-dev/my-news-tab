import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useAIContext } from "../ai/AIContext";
import { testProviderConnection } from "../ai/complete";
import { requestOriginPermission } from "../ai/http";
import { ALL_PROVIDERS, getProvider } from "../ai/providers";
import {
  clearApiKey,
  loadAISettings,
  saveAISettings,
  saveApiKey,
  type AISettings,
} from "../ai/settings";
import { AIError, type AIProviderId, type KeyedProviderId } from "../ai/types";
import {
  CONTENT_LANGUAGES,
  CONTENT_LANGUAGE_LABELS,
  LANGUAGE_LABELS,
  REGIONS,
  SUPPORTED_LANGUAGES,
  useI18n,
  type ContentLanguage,
  type Language,
  type Translate,
  type TranslationKey,
} from "../i18n";
import {
  applyImport,
  downloadExport,
  importStats,
  parseExportFile,
  resetAllData,
  type ExportBundle,
  type ImportErrorCode,
} from "../services/dataTransfer";
import { MAX_NEWS_LANGUAGES, type FontScale, type Prefs } from "../storage/prefsStorage";
import { packOriginsForRegion } from "../sources/packs";
import { CACHE_TTL_MS, cacheStats, clearAllCaches } from "../storage/tabStorage";
import { Icon } from "./Icon";

interface Props {
  prefs: Prefs;
  onUpdatePrefs: (patch: Partial<Prefs>) => void;
  background?: string;
  onChangeBackground?: () => void;
  onRegionChange?: (region: string) => void;
}

const FONT_SCALES: { value: FontScale; labelKey: TranslationKey }[] = [
  { value: "small", labelKey: "font.small" },
  { value: "medium", labelKey: "font.medium" },
  { value: "large", labelKey: "font.large" },
];

const FALLBACK_ZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Paris",
  "Asia/Tokyo",
  "Asia/Kolkata",
  "Australia/Sydney",
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function errorText(err: unknown, t: Translate): string {
  const code = err instanceof AIError ? err.code : "unknown";
  return t(`ai.error.${code}` as TranslationKey);
}

export function SettingsView({
  prefs,
  onUpdatePrefs,
  background,
  onChangeBackground,
  onRegionChange,
}: Props) {
  const { t, language } = useI18n();
  const { settings, setSettings } = useAIContext();

  const [providerId, setProviderId] = useState<AIProviderId>(settings.provider);
  const [model, setModel] = useState(() => settings.models[settings.provider] ?? "");
  const [apiKeyInput, setApiKeyInput] = useState("");
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [chromeAvailable, setChromeAvailable] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ExportBundle | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [cacheVersion, setCacheVersion] = useState(0);
  const [richPreviewError, setRichPreviewError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const available = await getProvider("chrome").isAvailable?.(language);
      if (active) setChromeAvailable(Boolean(available));
    };
    void check();
    return () => {
      active = false;
    };
  }, [language]);

  const provider = getProvider(providerId);
  const isKeyed = provider.requiresKey;
  const keyedId = providerId as KeyedProviderId;
  const hasStoredKey = isKeyed ? Boolean(settings.hasKey[keyedId]) : false;

  const timeZones = useMemo<string[]>(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return FALLBACK_ZONES;
    }
  }, []);

  const cacheInfo = useMemo(() => cacheStats(), [cacheVersion]);

  const providerOptions = ALL_PROVIDERS.filter((p) => p.id !== "chrome" || chromeAvailable || providerId === "chrome");

  function selectProvider(id: AIProviderId) {
    setProviderId(id);
    setModel(settings.models[id] ?? "");
    setApiKeyInput("");
    setSaveStatus(null);
    setSaveError(null);
    setTestResult(null);
  }

  async function requestProviderPermission(id: AIProviderId): Promise<boolean> {
    const origin = getProvider(id).origin;
    if (!origin) return true;
    return requestOriginPermission([origin]);
  }

  async function persistSettings(): Promise<AISettings> {
    const nextModels = { ...settings.models };
    const trimmedModel = model.trim();
    if (trimmedModel && trimmedModel !== provider.defaultModel) nextModels[providerId] = trimmedModel;
    else delete nextModels[providerId];
    await saveAISettings({ provider: providerId, models: nextModels });
    if (isKeyed && apiKeyInput.trim()) {
      await saveApiKey(keyedId, apiKeyInput.trim());
    }
    const reloaded = await loadAISettings();
    setSettings(reloaded);
    return reloaded;
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaveStatus(null);
    setSaveError(null);
    const granted = await requestProviderPermission(providerId);
    if (!granted) {
      setSaveError(t("ai.error.permission"));
      return;
    }
    try {
      await persistSettings();
      setApiKeyInput("");
      setSaveStatus(t("settings.saved"));
    } catch {
      setSaveError(t("settings.saveFailed"));
    }
  }

  async function handleTest() {
    if (testing) return;
    setTestResult(null);
    setTesting(true);
    try {
      const granted = await requestProviderPermission(providerId);
      if (!granted) {
        setTestResult({ ok: false, message: t("ai.error.permission") });
        return;
      }
      await testProviderConnection({
        providerId,
        apiKey: apiKeyInput.trim() || undefined,
        model: model.trim() || provider.defaultModel,
        language,
      });
      setTestResult({ ok: true, message: t("settings.testOk") });
    } catch (err) {
      setTestResult({ ok: false, message: `${t("settings.testFailed")} ${errorText(err, t)}` });
    } finally {
      setTesting(false);
    }
  }

  async function handleRemoveKey() {
    if (!isKeyed) return;
    await clearApiKey(keyedId);
    setApiKeyInput("");
    const reloaded = await loadAISettings();
    setSettings(reloaded);
    setSaveStatus(t("settings.keyRemoved"));
    setTestResult(null);
  }

  function onPickImportFile(file: File | undefined) {
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseExportFile(String(reader.result ?? ""));
      if (parsed.error || !parsed.bundle) {
        const code: ImportErrorCode = parsed.error ?? "invalid_data";
        setImportError(t(`settings.importError.${code}` as TranslationKey));
        return;
      }
      setPendingImport(parsed.bundle);
    };
    reader.onerror = () => setImportError(t("settings.importError.invalid_data"));
    reader.readAsText(file);
  }

  const stats = pendingImport ? importStats(pendingImport) : null;

  return (
    <div className="settings-view">
      <div className="view-head">
        <div>
          <h1>{t("settings.heading")}</h1>
          <p>{t("settings.subheading")}</p>
        </div>
      </div>

      {/* ---- Language & region ---- */}
      <section className="settings-card" id="language-region">
        <h2>{t("settings.languageTitle")}</h2>
        <p className="widget-muted">{t("settings.languageDescription")}</p>
        <div className="settings-row">
          <span className="settings-row-label">{t("settings.languageTitle")}</span>
          <select
            className="settings-input settings-select"
            value={prefs.language}
            onChange={(e) => onUpdatePrefs({ language: e.target.value as Language })}
            aria-label={t("settings.languageTitle")}
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang} value={lang}>
                {LANGUAGE_LABELS[lang]}
              </option>
            ))}
          </select>
        </div>
        <h2>{t("settings.regionTitle")}</h2>
        <p className="widget-muted">{t("settings.regionDescription")}</p>
        <div className="settings-row">
          <span className="settings-row-label">{t("settings.regionTitle")}</span>
          <select
            className="settings-input settings-select"
            value={prefs.region}
            onChange={(e) => {
              const region = e.target.value;
              if (onRegionChange) onRegionChange(region);
              else {
                void requestOriginPermission(packOriginsForRegion(region));
                onUpdatePrefs({ region });
              }
            }}
            aria-label={t("settings.regionTitle")}
          >
            {REGIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="settings-row settings-row-multiselect">
          <div>
            <span className="settings-row-label">{t("settings.newsLanguagesTitle")}</span>
            <p className="widget-muted">{t("settings.newsLanguagesDescription")}</p>
          </div>
          <div className="news-language-options" role="group" aria-label={t("settings.newsLanguagesTitle")}>
            {CONTENT_LANGUAGES.map((code) => {
              const checked = prefs.newsLanguages.includes(code);
              const atMax = prefs.newsLanguages.length >= MAX_NEWS_LANGUAGES;
              return (
                <label key={code} className={`news-language-option ${checked ? "checked" : ""}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={(!checked && atMax) || (checked && prefs.newsLanguages.length === 1)}
                    onChange={() => {
                      const next: ContentLanguage[] = checked
                        ? prefs.newsLanguages.filter((l) => l !== code)
                        : [...prefs.newsLanguages, code].slice(0, MAX_NEWS_LANGUAGES);
                      onUpdatePrefs({ newsLanguages: next });
                    }}
                  />
                  {CONTENT_LANGUAGE_LABELS[code]}
                </label>
              );
            })}
          </div>
        </div>
      </section>

      {/* ---- AI provider ---- */}
      <section className="settings-card" id="ai">
        <h2>{t("settings.aiTitle")}</h2>
        <p className="widget-muted">{t("settings.aiDescription")}</p>
        <form className="settings-form ai-form" onSubmit={handleSave}>
          <label className="field">
            <span>{t("settings.provider")}</span>
            <select
              value={providerId}
              onChange={(e) => selectProvider(e.target.value as AIProviderId)}
              aria-label={t("settings.provider")}
            >
              {providerOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {t(`settings.provider.${p.id}` as TranslationKey)}
                </option>
              ))}
            </select>
          </label>

          {isKeyed && (
            <label className="field">
              <span>{t("settings.model")}</span>
              <input
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={t("settings.modelPlaceholder", { model: provider.defaultModel })}
                aria-label={t("settings.model")}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          )}

          {isKeyed && (
            <label className="field">
              <span>{t("settings.apiKey")}</span>
              <input
                type="password"
                value={apiKeyInput}
                onChange={(e) => setApiKeyInput(e.target.value)}
                placeholder={hasStoredKey ? t("settings.apiKeySaved") : t("settings.apiKeyPlaceholder")}
                aria-label={t("settings.apiKey")}
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          )}

          {providerId === "chrome" && !chromeAvailable && (
            <p className="form-error" role="alert">
              {t("settings.chromeUnavailable")}
            </p>
          )}

          <div className="settings-actions ai-actions">
            <button className="btn-primary" type="submit">
              {t("settings.save")}
            </button>
            <button
              className="btn-ghost"
              type="button"
              onClick={handleTest}
              disabled={testing || (providerId === "chrome" && !chromeAvailable)}
            >
              {testing ? t("settings.testing") : t("settings.testKey")}
            </button>
            {isKeyed && hasStoredKey && (
              <button className="btn-danger" type="button" onClick={handleRemoveKey}>
                {t("settings.removeKey")}
              </button>
            )}
          </div>
          {saveStatus && (
            <p className="settings-status" role="status">
              {saveStatus}
            </p>
          )}
          {saveError && (
            <p className="form-error" role="alert">
              {saveError}
            </p>
          )}
          {testResult && (
            <p className={testResult.ok ? "settings-status ok" : "form-error"} role={testResult.ok ? "status" : "alert"}>
              {testResult.message}
            </p>
          )}
          <p className="widget-muted settings-key-help">{t("settings.keyHelp")}</p>
        </form>

        <div className="ai-help">
          <h3>{t("settings.helpTitle")}</h3>
          <p>{t(`settings.help.${providerId}` as TranslationKey)}</p>
          {provider.keyUrl && (
            <p>
              <a href={provider.keyUrl} target="_blank" rel="noreferrer">
                {t("settings.keyLink")} <Icon name="external" size={14} />
              </a>
            </p>
          )}
        </div>
      </section>

      {/* ---- General display prefs ---- */}
      <section className="settings-card" id="general">
        <h2>{t("settings.generalTitle")}</h2>
        <div className="settings-row">
          <span className="settings-row-label">{t("settings.fontSize")}</span>
          <div className="settings-segment">
            {FONT_SCALES.map((s) => (
              <button
                key={s.value}
                className={`settings-segment-btn ${prefs.fontScale === s.value ? "active" : ""}`}
                onClick={() => onUpdatePrefs({ fontScale: s.value })}
                type="button"
              >
                {t(s.labelKey)}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-row">
          <span className="settings-row-label">{t("settings.timeFormat")}</span>
          <div className="settings-segment">
            <button
              type="button"
              className={`settings-segment-btn ${prefs.hour12 ? "active" : ""}`}
              onClick={() => onUpdatePrefs({ hour12: true })}
            >
              12h
            </button>
            <button
              type="button"
              className={`settings-segment-btn ${!prefs.hour12 ? "active" : ""}`}
              onClick={() => onUpdatePrefs({ hour12: false })}
            >
              24h
            </button>
          </div>
        </div>
        <div className="settings-row">
          <span className="settings-row-label">{t("settings.timeZone")}</span>
          <select
            className="settings-input settings-select"
            value={prefs.timeZone}
            onChange={(e) => onUpdatePrefs({ timeZone: e.target.value })}
          >
            <option value="auto">{t("settings.auto")}</option>
            {timeZones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, " ")}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* ---- Images ---- */}
      <section className="settings-card" id="images">
        <h2>{t("settings.imagesTitle")}</h2>
        <p className="widget-muted">{t("settings.imagesDescription")}</p>
        <label className="settings-row settings-toggle">
          <span>
            <span className="settings-row-label">{t("settings.loadImages")}</span>
            <span className="widget-muted settings-row-help">{t("settings.loadImagesDescription")}</span>
          </span>
          <input
            type="checkbox"
            checked={prefs.loadImages}
            onChange={(e) => onUpdatePrefs({ loadImages: e.target.checked })}
          />
        </label>
        <label className="settings-row settings-toggle">
          <span>
            <span className="settings-row-label">{t("settings.richPreviews")}</span>
            <span className="widget-muted settings-row-help">{t("settings.richPreviewsDescription")}</span>
          </span>
          <input
            type="checkbox"
            checked={prefs.richPreviews}
            onChange={(e) => {
              const enabled = e.target.checked;
              if (!enabled) {
                setRichPreviewError(null);
                onUpdatePrefs({ richPreviews: false });
                return;
              }
              void requestOriginPermission(["https://*/*"]).then((granted) => {
                if (granted) {
                  setRichPreviewError(null);
                  onUpdatePrefs({ richPreviews: true });
                } else {
                  setRichPreviewError(t("settings.richPreviewsPermission"));
                  onUpdatePrefs({ richPreviews: false });
                }
              });
            }}
          />
        </label>
        {richPreviewError && (
          <p className="form-error" role="alert">
            {richPreviewError}
          </p>
        )}
      </section>

      {/* ---- Background ---- */}
      <section className="settings-card" id="background">
        <h2>{t("settings.backgroundTitle")}</h2>
        <p className="widget-muted">{t("settings.backgroundDescription")}</p>
        <div className="settings-row">
          <span className="settings-row-label">{t("app.changeBackground")}</span>
          <div className="background-row">
            {background && (
              <span
                className="background-thumb"
                aria-hidden
                style={{ backgroundImage: `url("${background.replace(/"/g, "%22")}")` }}
              />
            )}
            <button type="button" className="btn-ghost" onClick={onChangeBackground}>
              <Icon name="refresh" size={16} />
              <span>{t("app.changeBackground")}</span>
            </button>
          </div>
        </div>
      </section>

      {/* ---- Cache ---- */}
      <section className="settings-card" id="cache">
        <h2>{t("settings.cacheTitle")}</h2>
        <p className="widget-muted">{t("settings.cacheDescription", { minutes: Math.round(CACHE_TTL_MS / 60000) })}</p>
        <div className="settings-row">
          <span className="settings-row-label">
            {cacheInfo.count > 0
              ? t("settings.cacheStats", { count: cacheInfo.count, size: formatBytes(cacheInfo.bytes) })
              : t("settings.cacheEmpty")}
          </span>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => {
              clearAllCaches();
              setCacheVersion((n) => n + 1);
            }}
          >
            {t("settings.clearCache")}
          </button>
        </div>
      </section>

      {/* ---- Data ---- */}
      <section className="settings-card" id="data">
        <h2>{t("settings.dataTitle")}</h2>
        <p className="widget-muted">{t("settings.dataDescription")}</p>
        <div className="settings-actions">
          <button className="btn-primary" type="button" onClick={downloadExport}>
            {t("settings.export")}
          </button>
          <label className="btn-ghost file-label">
            {t("settings.import")}
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                onPickImportFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button className="btn-danger" type="button" onClick={() => setResetOpen(true)}>
            {t("settings.reset")}
          </button>
        </div>
        {importError && (
          <p className="form-error" role="alert">
            {importError}
          </p>
        )}
      </section>

      {/* ---- About ---- */}
      <section className="settings-card" id="about">
        <h2>{t("settings.aboutTitle")}</h2>
        <p className="widget-muted">{t("settings.aboutDescription")}</p>
        <p className="widget-muted">{t("settings.aboutAttribution")}</p>
        <p className="widget-muted">{t("settings.aboutLicense")}</p>
        <p className="widget-muted">{t("settings.aboutToU")}</p>
        <p className="widget-muted">
          <a href="https://github.com/hungpt99-dev/my-news-tab" target="_blank" rel="noreferrer">
            {t("settings.aboutRepo")} <Icon name="external" size={14} />
          </a>
        </p>
      </section>

      {pendingImport && stats && (
        <div className="modal-overlay" onClick={() => setPendingImport(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={t("settings.importTitle")}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t("settings.importTitle")}</h2>
              <button className="icon-btn" onClick={() => setPendingImport(null)} aria-label={t("topics.cancel")}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <p>{t("settings.importBody")}</p>
            <ul className="modal-list">
              <li>{t("settings.importFeeds", { count: stats.topicFeeds })}</li>
              <li>{t("settings.importSaved", { count: stats.savedArticles })}</li>
              <li>{t("settings.importRead", { count: stats.readArticles })}</li>
              <li>{t("settings.importSummaries", { count: stats.articleSummaries })}</li>
            </ul>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setPendingImport(null)}>
                {t("settings.importCancel")}
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  applyImport(pendingImport);
                  setPendingImport(null);
                  window.location.reload();
                }}
              >
                {t("settings.importMerge")}
              </button>
            </div>
          </div>
        </div>
      )}

      {resetOpen && (
        <div className="modal-overlay" onClick={() => setResetOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={t("settings.resetTitle")}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t("settings.resetTitle")}</h2>
              <button className="icon-btn" onClick={() => setResetOpen(false)} aria-label={t("settings.resetCancel")}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <p>{t("settings.resetBody")}</p>
            <p className="form-error">{t("settings.resetDanger")}</p>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setResetOpen(false)}>
                {t("settings.resetCancel")}
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  void resetAllData().then(() => window.location.reload());
                }}
              >
                {t("settings.resetConfirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
