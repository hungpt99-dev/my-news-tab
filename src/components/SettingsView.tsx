import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ApiKeys } from "../storage/apiKeyStorage";
import type { FontScale, Prefs } from "../storage/prefsStorage";
import { CACHE_TTL_MS, cacheStats, clearAllCaches } from "../storage/tabStorage";
import { VIETNAMESE_FEEDS, VIETNAMESE_PRIORITY } from "../services/fetchers/vietnamese";
import {
  clearApiKey,
  loadAISettings,
  saveAISettings,
  saveApiKey,
  type AISettings,
} from "../ai/settings";
import { AIError, type AIProviderId, type KeyedProviderId } from "../ai/types";
import {
  LANGUAGE_LABELS,
  REGIONS,
  SUPPORTED_LANGUAGES,
  useI18n,
  type Language,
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
import type { FontScale, Prefs } from "../storage/prefsStorage";
import { CACHE_TTL_MS, cacheStats, clearAllCaches } from "../storage/tabStorage";

interface Props {
  prefs: Prefs;
  onUpdatePrefs: (patch: Partial<Prefs>) => void;
}

const FONT_SCALES: { value: FontScale; label: string }[] = [
  { value: "small", label: "Small" },
  { value: "medium", label: "Medium" },
  { value: "large", label: "Large" },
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

export function SettingsView({ apiKeys, prefs, prefillName, onSaveKeys, onUpdatePrefs }: Props) {
  const [name, setName] = useState(prefillName ?? "");
  const [value, setValue] = useState("");
  const [importError, setImportError] = useState("");
  const [pendingImport, setPendingImport] = useState<ExportBundle | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [cacheVersion, setCacheVersion] = useState(0);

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

      <section className="settings-card" id="general">
        <h2>General</h2>
        <div className="settings-row">
          <span className="settings-row-label">Font size</span>
          <div className="settings-segment">
            {FONT_SCALES.map((s) => (
              <button
                key={s.value}
                className={`settings-segment-btn ${prefs.fontScale === s.value ? "active" : ""}`}
                onClick={() => onUpdatePrefs({ fontScale: s.value })}
                type="button"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <div className="settings-row">
          <span className="settings-row-label">Time format</span>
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
          <span className="settings-row-label">Time zone</span>
          <select
            className="settings-input settings-select"
            value={prefs.timeZone}
            onChange={(e) => onUpdatePrefs({ timeZone: e.target.value })}
          >
            <option value="auto">Auto (local)</option>
            {timeZones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replace(/_/g, " ")}
              </option>
            ))}
          </select>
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
            {t("settings.aboutRepo")} ↗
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
                ×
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
                ×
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
