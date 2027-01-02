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
import { sanitizeCustomCss } from "../settings/customCss";
import {
  MAX_NEWS_LANGUAGES,
  SETTINGS_CATEGORIES,
  defaultPrefs,
  sanitizePrefs,
  settingsJson,
  validateSettingsPatch,
  type Prefs,
  type SettingsCategory,
} from "../settings/schema";
import { packOriginsForRegion } from "../sources/packs";
import { CACHE_TTL_MS, cacheStats, clearAllCaches } from "../storage/tabStorage";
import { Icon } from "./Icon";
import { AppearanceSettings } from "./settings/AppearanceSettings";
import { CustomCssSettings } from "./settings/CustomCssSettings";
import { LayoutSettings } from "./settings/LayoutSettings";
import { SettingsRow } from "./settings/SettingsRow";
import { ShortcutsSettings } from "./settings/ShortcutsSettings";
import { TopicsSettings } from "./settings/TopicsSettings";

interface Props {
  prefs: Prefs;
  onUpdatePrefs: (patch: Partial<Prefs>) => void;
  onRegionChange?: (region: string) => void;
  backgroundUrl?: string | null;
  onUploadBackground?: (file: File) => Promise<boolean>;
  onRemoveUploadedBackground?: () => Promise<boolean>;
  safeMode?: boolean;
  category?: SettingsCategory;
  onCategoryChange?: (category: SettingsCategory) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function errorText(err: unknown, t: Translate): string {
  const code = err instanceof AIError ? err.code : "unknown";
  return t(`ai.error.${code}` as TranslationKey);
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function SettingsView({
  prefs,
  onUpdatePrefs,
  onRegionChange,
  backgroundUrl,
  onUploadBackground,
  onRemoveUploadedBackground,
  safeMode = false,
  category,
  onCategoryChange,
}: Props) {
  // ---- AI provider state (preserved behavior) ----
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

  // ---- Page state ----
  const [internalCategory, setInternalCategory] = useState<SettingsCategory>("all");
  const [search, setSearch] = useState("");
  const [cacheVersion, setCacheVersion] = useState(0);
  const [importError, setImportError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<ExportBundle | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetSnapshot, setResetSnapshot] = useState<Prefs | null>(null);
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonText, setJsonText] = useState("");
  const [jsonErrors, setJsonErrors] = useState<string[]>([]);
  const [jsonMessage, setJsonMessage] = useState<string | null>(null);
  const [pendingJson, setPendingJson] = useState<Prefs | null>(null);

  const activeCategory = category ?? internalCategory;
  function selectCategory(next: SettingsCategory) {
    if (onCategoryChange) onCategoryChange(next);
    setInternalCategory(next);
  }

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
  const cacheInfo = useMemo(() => cacheStats(), [cacheVersion]);
  const defaults = useMemo(() => ({ ...defaultPrefs(), onboarded: prefs.onboarded }), [prefs.onboarded]);

  function isModified(key: keyof Prefs): boolean {
    return !sameValue(prefs[key], defaults[key]);
  }

  function resetKey(key: keyof Prefs) {
    onUpdatePrefs({ [key]: defaults[key] } as Partial<Prefs>);
  }

  function resetSettings() {
    const snapshot: Prefs = {
      ...prefs,
      newsLanguages: [...prefs.newsLanguages],
      customColors: { ...prefs.customColors },
      background: { ...prefs.background },
      shortcuts: { ...prefs.shortcuts },
    };
    setResetSnapshot(snapshot);
    onUpdatePrefs({ ...defaultPrefs(), onboarded: prefs.onboarded });
  }

  // ---- AI handlers ----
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

  // ---- Data import/export handlers ----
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

  function finishImport(bundle: ExportBundle) {
    applyImport(bundle);
    setPendingImport(null);
    window.location.reload();
  }

  // ---- JSON editor handlers ----
  function openJson() {
    setJsonText(settingsJson(prefs));
    setJsonErrors([]);
    setJsonMessage(null);
    setPendingJson(null);
    setJsonOpen(true);
  }

  function commitJson(next: Prefs) {
    onUpdatePrefs(next);
    setJsonOpen(false);
    setPendingJson(null);
    setJsonErrors([]);
    setJsonMessage(t("settings.jsonApplied"));
  }

  function applyJson() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setJsonErrors(["Invalid JSON: check commas, quotes and brackets."]);
      return;
    }
    const errors = validateSettingsPatch(parsed);
    if (errors.length > 0) {
      setJsonErrors(errors);
      return;
    }
    const next = sanitizePrefs(parsed, prefs);
    if (next.customCss !== prefs.customCss) {
      setPendingJson(next);
      setJsonErrors([]);
      return;
    }
    commitJson(next);
  }

  // ---- Section filtering/search ----
  const searchQuery = search.trim().toLowerCase();
  function showSection(sectionCategory: Exclude<SettingsCategory, "all">, corpus: string): boolean {
    if (activeCategory !== "all" && activeCategory !== sectionCategory) return false;
    if (!searchQuery) return true;
    return corpus.toLowerCase().includes(searchQuery);
  }

  const visibleSections = [
    showSection(
      "language",
      `${t("settings.category.language")} ${t("settings.languageTitle")} ${t("settings.regionTitle")} ${t("settings.newsLanguagesTitle")} language region news languages`,
    ),
    showSection("appearance", `${t("settings.category.appearance")} ${t("settings.appearanceTitle")} theme colors font density radius content width grid columns view background images load rich previews time zone format`),
    showSection("layout", `${t("settings.category.layout")} ${t("settings.layoutTitle")} header search sidebar reorder topics`),
    showSection("topics", `${t("settings.category.topics")} ${t("settings.topicsTitle")} view columns story accent images`),
    showSection("shortcuts", `${t("settings.category.shortcuts")} ${t("settings.shortcutsTitle")} keyboard shortcuts`),
    showSection("css", `${t("settings.category.css")} ${t("settings.customCssTitle")} custom css`),
    showSection("ai", `${t("settings.category.ai")} ${t("settings.aiTitle")} provider model api key`),
    showSection("data", `${t("settings.category.data")} ${t("settings.dataTitle")} ${t("settings.aboutTitle")} cache export import reset data about`),
  ].some(Boolean);

  const pendingImportCssConfirm = Boolean(
    pendingImport && pendingImport.settings.customCss && pendingImport.settings.customCss !== prefs.customCss,
  );
  const stats = pendingImport ? importStats(pendingImport) : null;

  return (
    <div className="settings-view">
      <div className="view-head settings-head">
        <div>
          <h1>{t("settings.heading")}</h1>
          <p>{t("settings.subheading")}</p>
        </div>
        <div className="settings-head-actions">
          <button type="button" className="btn-ghost" onClick={openJson}>
            <Icon name="edit" size={16} />
            <span>{t("settings.editJson")}</span>
          </button>
          <button type="button" className="btn-ghost" onClick={resetSettings}>
            <Icon name="refresh" size={16} />
            <span>{t("settings.resetSettings")}</span>
          </button>
        </div>
      </div>

      {jsonMessage && (
        <p className="settings-status" role="status">
          {jsonMessage}
        </p>
      )}
      {resetSnapshot && (
        <div className="settings-toast" role="status">
          <span>{t("settings.settingsReset")}</span>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              const snapshot = resetSnapshot;
              setResetSnapshot(null);
              onUpdatePrefs(snapshot);
            }}
          >
            {t("settings.undo")}
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setResetSnapshot(null)}
            aria-label={t("settings.close")}
          >
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      <div className="settings-layout">
        <aside className="settings-sidebar" aria-label={t("settings.category.all")}>
          <label className="settings-search">
            <span className="sr-only">{t("settings.searchPlaceholder")}</span>
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("settings.searchPlaceholder")}
              aria-label={t("settings.searchPlaceholder")}
            />
          </label>
          <nav className="settings-nav" aria-label={t("settings.category.all")}>
            {SETTINGS_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`settings-nav-item ${activeCategory === cat.id ? "active" : ""}`}
                aria-pressed={activeCategory === cat.id}
                onClick={() => selectCategory(cat.id)}
              >
                {t(cat.labelKey)}
              </button>
            ))}
          </nav>
        </aside>

        <div className="settings-sections">
          {!visibleSections && <p className="widget-muted settings-no-matches">{t("settings.noMatches")}</p>}

          {showSection(
            "language",
            `${t("settings.category.language")} ${t("settings.languageTitle")} ${t("settings.regionTitle")} ${t("settings.newsLanguagesTitle")} language region news languages`,
          ) && (
            <section className="settings-card" id="language-region">
              <h2>{t("settings.category.language")}</h2>
              <SettingsRow
                label={t("settings.languageTitle")}
                description={t("settings.languageDescription")}
                modified={isModified("language")}
                onReset={() => resetKey("language")}
              >
                <select
                  className="settings-input settings-select"
                  value={prefs.language}
                  onChange={(event) => onUpdatePrefs({ language: event.target.value as Language })}
                  aria-label={t("settings.languageTitle")}
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {LANGUAGE_LABELS[lang]}
                    </option>
                  ))}
                </select>
              </SettingsRow>
              <SettingsRow
                label={t("settings.regionTitle")}
                description={t("settings.regionDescription")}
                modified={isModified("region")}
                onReset={() => resetKey("region")}
              >
                <select
                  className="settings-input settings-select"
                  value={prefs.region}
                  onChange={(event) => {
                    const region = event.target.value;
                    if (onRegionChange) onRegionChange(region);
                    else {
                      void requestOriginPermission(packOriginsForRegion(region));
                      onUpdatePrefs({ region });
                    }
                  }}
                  aria-label={t("settings.regionTitle")}
                >
                  {REGIONS.map((region) => (
                    <option key={region.code} value={region.code}>
                      {region.name}
                    </option>
                  ))}
                </select>
              </SettingsRow>
              <SettingsRow
                label={t("settings.newsLanguagesTitle")}
                description={t("settings.newsLanguagesDescription")}
                modified={isModified("newsLanguages")}
                onReset={() => resetKey("newsLanguages")}
                stacked
              >
                <div
                  className="news-language-options"
                  role="group"
                  aria-label={t("settings.newsLanguagesTitle")}
                >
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
                              ? prefs.newsLanguages.filter((lang) => lang !== code)
                              : [...prefs.newsLanguages, code].slice(0, MAX_NEWS_LANGUAGES);
                            onUpdatePrefs({ newsLanguages: next });
                          }}
                        />
                        {CONTENT_LANGUAGE_LABELS[code]}
                      </label>
                    );
                  })}
                </div>
              </SettingsRow>
            </section>
          )}

          {showSection(
            "appearance",
            `${t("settings.category.appearance")} ${t("settings.appearanceTitle")} theme colors font density radius content width grid columns view background images load rich previews time zone format`,
          ) && (
            <AppearanceSettings
              prefs={prefs}
              onUpdate={onUpdatePrefs}
              isModified={isModified}
              onReset={resetKey}
              backgroundUrl={backgroundUrl}
              onUploadBackground={onUploadBackground}
              onRemoveUploadedBackground={onRemoveUploadedBackground}
            />
          )}

          {showSection(
            "layout",
            `${t("settings.category.layout")} ${t("settings.layoutTitle")} header search sidebar reorder topics`,
          ) && (
            <LayoutSettings prefs={prefs} onUpdate={onUpdatePrefs} isModified={isModified} onReset={resetKey} />
          )}

          {showSection(
            "topics",
            `${t("settings.category.topics")} ${t("settings.topicsTitle")} view columns story accent images`,
          ) && <TopicsSettings />}

          {showSection(
            "shortcuts",
            `${t("settings.category.shortcuts")} ${t("settings.shortcutsTitle")} keyboard shortcuts`,
          ) && (
            <ShortcutsSettings
              shortcuts={prefs.shortcuts}
              onChange={(shortcuts) => onUpdatePrefs({ shortcuts })}
            />
          )}

          {showSection("css", `${t("settings.category.css")} ${t("settings.customCssTitle")} custom css`) && (
            <CustomCssSettings
              value={prefs.customCss}
              safeMode={Boolean(safeMode)}
              modified={isModified("customCss")}
              onChange={(customCss) => onUpdatePrefs({ customCss: sanitizeCustomCss(customCss) })}
              onReset={() => resetKey("customCss")}
            />
          )}

          {showSection("ai", `${t("settings.category.ai")} ${t("settings.aiTitle")} provider model api key`) && (
            <section className="settings-card" id="ai">
              <h2>{t("settings.category.ai")}</h2>
              <h3>{t("settings.aiTitle")}</h3>
              <p className="widget-muted">{t("settings.aiDescription")}</p>
              <form className="settings-form ai-form" onSubmit={handleSave}>
                <label className="field">
                  <span>{t("settings.provider")}</span>
                  <select
                    value={providerId}
                    onChange={(event) => selectProvider(event.target.value as AIProviderId)}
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
                      onChange={(event) => setModel(event.target.value)}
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
                      onChange={(event) => setApiKeyInput(event.target.value)}
                      placeholder={
                        hasStoredKey ? t("settings.apiKeySaved") : t("settings.apiKeyPlaceholder")
                      }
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
                  <p
                    className={testResult.ok ? "settings-status ok" : "form-error"}
                    role={testResult.ok ? "status" : "alert"}
                  >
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
          )}

          {showSection(
            "data",
            `${t("settings.category.data")} ${t("settings.dataTitle")} ${t("settings.aboutTitle")} cache export import reset data about`,
          ) && (
            <>
              <section className="settings-card" id="cache">
                <h2>{t("settings.cacheTitle")}</h2>
                <p className="widget-muted">
                  {t("settings.cacheDescription", { minutes: Math.round(CACHE_TTL_MS / 60000) })}
                </p>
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
                      onChange={(event) => {
                        onPickImportFile(event.target.files?.[0]);
                        event.target.value = "";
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
            </>
          )}
        </div>
      </div>

      {pendingImport && stats && (
        <div className="modal-overlay" onClick={() => setPendingImport(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label={t("settings.importTitle")}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t("settings.importTitle")}</h2>
              <button
                className="icon-btn"
                onClick={() => setPendingImport(null)}
                aria-label={t("topics.cancel")}
              >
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
            {pendingImportCssConfirm && (
              <p className="form-error">{t("settings.importCssQuestion")}</p>
            )}
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setPendingImport(null)}>
                {t("settings.importCancel")}
              </button>
              {pendingImportCssConfirm ? (
                <>
                  <button
                    className="btn-ghost"
                    onClick={() =>
                      finishImport({
                        ...pendingImport,
                        settings: { ...pendingImport.settings, customCss: prefs.customCss },
                      })
                    }
                  >
                    {t("settings.importCssKeep")}
                  </button>
                  <button className="btn-primary" onClick={() => finishImport(pendingImport)}>
                    {t("settings.importCssApply")}
                  </button>
                </>
              ) : (
                <button className="btn-primary" onClick={() => finishImport(pendingImport)}>
                  {t("settings.importMerge")}
                </button>
              )}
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
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t("settings.resetTitle")}</h2>
              <button
                className="icon-btn"
                onClick={() => setResetOpen(false)}
                aria-label={t("settings.resetCancel")}
              >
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

      {jsonOpen && (
        <div className="modal-overlay" onClick={() => setJsonOpen(false)}>
          <div
            className="modal-card settings-json-card"
            role="dialog"
            aria-modal="true"
            aria-label={t("settings.jsonTitle")}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-head">
              <h2>{t("settings.jsonTitle")}</h2>
              <button className="icon-btn" onClick={() => setJsonOpen(false)} aria-label={t("settings.close")}>
                <Icon name="close" size={18} />
              </button>
            </div>
            <p className="widget-muted">{t("settings.jsonDescription")}</p>
            {pendingJson ? (
              <div className="json-css-confirm">
                <p>{t("settings.jsonCssConfirm")}</p>
                <div className="settings-actions">
                  <button className="btn-ghost" onClick={() => setPendingJson(null)}>
                    {t("settings.shortcutCancel")}
                  </button>
                  <button
                    className="btn-ghost"
                    onClick={() => commitJson({ ...pendingJson, customCss: prefs.customCss })}
                  >
                    {t("settings.importCssKeep")}
                  </button>
                  <button className="btn-primary" onClick={() => commitJson(pendingJson)}>
                    {t("settings.importCssApply")}
                  </button>
                </div>
              </div>
            ) : (
              <>
                <textarea
                  className="json-editor"
                  value={jsonText}
                  onChange={(event) => setJsonText(event.target.value)}
                  spellCheck={false}
                  rows={18}
                  aria-label={t("settings.jsonTitle")}
                />
                {jsonErrors.length > 0 && (
                  <div className="form-error" role="alert">
                    <p>{t("settings.jsonInvalid")}</p>
                    <ul className="json-errors">
                      {jsonErrors.map((error, index) => (
                        <li key={`${index}-${error}`}>{error}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="modal-actions">
                  <button className="btn-ghost" onClick={() => setJsonOpen(false)}>
                    {t("settings.close")}
                  </button>
                  <button className="btn-primary" onClick={applyJson}>
                    {t("settings.jsonApply")}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
