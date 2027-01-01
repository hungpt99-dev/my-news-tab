import { useEffect, useMemo, useState, type FormEvent } from "react";
import type { ApiKeys } from "../storage/apiKeyStorage";
import type { FontScale, Prefs } from "../storage/prefsStorage";
import { CACHE_TTL_MS, cacheStats, clearAllCaches } from "../storage/tabStorage";
import { VIETNAMESE_FEEDS, VIETNAMESE_PRIORITY } from "../services/fetchers/vietnamese";
import { aiClient } from "../services/aiClient";
import { OpenAiKeySection } from "./OpenAiKeySection";
import {
  applyImport,
  downloadExport,
  importStats,
  parseExportFile,
  resetAllData,
  type ExportBundle,
} from "../services/dataTransfer";

interface Props {
  apiKeys: ApiKeys;
  prefs: Prefs;
  prefillName?: string;
  openAiKeySaved: boolean;
  onOpenAiKeyChange?: (hasKey: boolean) => void;
  onSaveKeys: (keys: ApiKeys) => void;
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

export function SettingsView({
  apiKeys,
  prefs,
  prefillName,
  openAiKeySaved,
  onOpenAiKeyChange,
  onSaveKeys,
  onUpdatePrefs,
}: Props) {
  const [name, setName] = useState(prefillName ?? "");
  const [value, setValue] = useState("");
  const [importError, setImportError] = useState("");
  const [pendingImport, setPendingImport] = useState<ExportBundle | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [cacheVersion, setCacheVersion] = useState(0);

  useEffect(() => {
    if (prefillName) setName(prefillName);
  }, [prefillName]);

  const timeZones = useMemo<string[]>(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return FALLBACK_ZONES;
    }
  }, []);

  const cacheInfo = useMemo(() => cacheStats(), [cacheVersion]);
  const entries = Object.entries(apiKeys);

  function addKey(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || !value.trim()) return;
    onSaveKeys({ ...apiKeys, [trimmed]: value.trim() });
    setName("");
    setValue("");
  }

  function removeKey(key: string) {
    const next = { ...apiKeys };
    delete next[key];
    onSaveKeys(next);
  }

  function onPickImportFile(file: File | undefined) {
    if (!file) return;
    setImportError("");
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseExportFile(String(reader.result ?? ""));
      if (parsed.error || !parsed.bundle) {
        setImportError(parsed.error ?? "Could not read that export.");
        return;
      }
      setPendingImport(parsed.bundle);
    };
    reader.onerror = () => setImportError("Could not read that file.");
    reader.readAsText(file);
  }

  const stats = pendingImport ? importStats(pendingImport) : null;

  return (
    <div className="settings-view">
      <div className="view-head">
        <div>
          <h1>Settings</h1>
          <p>Preferences, sources, cache, and your local data.</p>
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
              className={`settings-segment-btn ${prefs.hour12 ? "active" : ""}`}
              onClick={() => onUpdatePrefs({ hour12: true })}
            >
              12-hour
            </button>
            <button
              className={`settings-segment-btn ${!prefs.hour12 ? "active" : ""}`}
              onClick={() => onUpdatePrefs({ hour12: false })}
            >
              24-hour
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

      <OpenAiKeySection hasKey={openAiKeySaved} onKeyChange={onOpenAiKeyChange} />

      <section className="settings-card" id="sources">
        <h2>Sources</h2>
        <p className="widget-muted">
          Built-in widgets fetch from keyless public endpoints: Google News RSS, Yahoo Finance,
          ESPN, Open-Meteo, and the agent&apos;s anchored APIs (Coinbase, Frankfurter, GitHub,
          Wikipedia, REST Countries).
        </p>
        <h3>Third-party API keys</h3>
        <p className="widget-muted">
          Optional keys for gated APIs. The agent references a key by name (e.g.{" "}
          <code>{"{{NAME}}"}</code>) when building a request. These keys are stored locally in
          localStorage and are never sent to OpenAI.</p>
        {entries.length > 0 && (
          <ul className="settings-keys">
            {entries.map(([key, val]) => (
              <li key={key} className="settings-key">
                <span className="settings-key-name">{key}</span>
                <span className="settings-key-value">{"•".repeat(Math.min(val.length, 12))}</span>
                <button className="settings-key-remove" onClick={() => removeKey(key)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        <form className="settings-form" onSubmit={addKey}>
          <input
            className="settings-input"
            placeholder="Key name (e.g. FINNHUB)"
            value={name}
            onChange={(e) => setName(e.target.value.toUpperCase())}
            autoFocus={!!prefillName}
            aria-label="API key name"
          />
          <input
            className="settings-input"
            placeholder="Key value"
            type="password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            aria-label="API key value"
          />
          <button className="settings-add" type="submit" disabled={!name.trim() || !value.trim()}>
            Add
          </button>
        </form>
      </section>

      <section className="settings-card" id="vietnamese">
        <h2>Vietnamese News</h2>
        <p className="widget-muted">
          Vietnamese prompts prefer <strong>{VIETNAMESE_PRIORITY.join(", ")}</strong>, then fill
          remaining slots from Google News (vi / VN). Unreachable feeds are skipped silently.
        </p>
        <ul className="feed-list">
          {VIETNAMESE_FEEDS.map((f) => (
            <li key={f.name}>
              <span className="feed-name">{f.name}</span>
              <a href={f.url} target="_blank" rel="noreferrer" className="feed-url">
                {f.url}
              </a>
            </li>
          ))}
        </ul>
      </section>

      <section className="settings-card" id="cache">
        <h2>Cache</h2>
        <p className="widget-muted">
          Per-source smart cache with a {Math.round(CACHE_TTL_MS / 60000)}-minute TTL. Manual
          refresh buttons and <strong>Refresh all</strong> bypass the TTL.
        </p>
        <div className="settings-row">
          <span className="settings-row-label">
            Stored entries: {cacheInfo.count} · {formatBytes(cacheInfo.bytes)}
          </span>
          <button
            className="btn-ghost"
            onClick={() => {
              clearAllCaches();
              setCacheVersion((n) => n + 1);
            }}
          >
            Clear cache
          </button>
        </div>
      </section>

      <section className="settings-card" id="data">
        <h2>Data</h2>
        <p className="widget-muted">
          Export includes widgets, profiles, topic feeds, saved articles, read state, summaries,
          filters, and settings. The OpenAI key, third-party API keys, and cached fetches are
          excluded.
        </p>
        <div className="settings-actions">
          <button className="btn-primary" onClick={downloadExport}>
            Export data
          </button>
          <label className="btn-ghost file-label">
            Import data
            <input
              type="file"
              accept="application/json,.json"
              onChange={(e) => {
                onPickImportFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          <button className="btn-danger" onClick={() => setResetOpen(true)}>
            Reset to defaults
          </button>
        </div>
        {importError && (
          <p className="form-error" role="alert">
            {importError}
          </p>
        )}
      </section>

      <section className="settings-card" id="about">
        <h2>About</h2>
        <p className="widget-muted">
          My News Tab — an AI-powered news reader that replaces your Chrome new tab. Manifest V3,
          React, TypeScript.
        </p>
        <p className="widget-muted">
          Based on <a href="https://github.com/atinm12/TailorTab" target="_blank" rel="noreferrer">TailorTab by atinm12</a>.
          License pending review (no LICENSE file in the upstream repository); see <code>NOTICE</code>.
        </p>
        <p className="widget-muted">
          <a href="https://github.com/hungpt99-dev/my-news-tab" target="_blank" rel="noreferrer">
            github.com/hungpt99-dev/my-news-tab
          </a>
        </p>
      </section>

      {pendingImport && stats && (
        <div className="modal-overlay" onClick={() => setPendingImport(null)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-label="Confirm import"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Import data?</h2>
              <button className="icon-btn" onClick={() => setPendingImport(null)} aria-label="Close">
                ×
              </button>
            </div>
            <p>This will merge into your current local data:</p>
            <ul className="modal-list">
              <li>{stats.topicFeeds} topic feeds</li>
              <li>{stats.savedArticles} saved articles</li>
              <li>{stats.readArticles} read article IDs</li>
              <li>{stats.articleSummaries} cached summaries</li>
              <li>{stats.profiles} profiles with widgets</li>
            </ul>
            <p className="widget-muted">
              Existing items are kept; matching IDs are overwritten by the import. The page reloads
              after import.
            </p>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setPendingImport(null)}>
                Cancel
              </button>
              <button
                className="btn-primary"
                onClick={() => {
                  applyImport(pendingImport);
                  setPendingImport(null);
                  window.location.reload();
                }}
              >
                Merge data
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
            aria-label="Confirm reset"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <h2>Reset to defaults?</h2>
              <button className="icon-btn" onClick={() => setResetOpen(false)} aria-label="Close">
                ×
              </button>
            </div>
            <p>
              This clears all local My News Tab data: profiles, widgets, topic feeds, saved
              articles, read state, summaries, filters, cache, settings, third-party API keys, and
              the saved OpenAI API key.
            </p>
            <p className="form-error">This cannot be undone.</p>
            <div className="modal-actions">
              <button className="btn-ghost" onClick={() => setResetOpen(false)}>
                Cancel
              </button>
              <button
                className="btn-danger"
                onClick={() => {
                  resetAllData();
                  void aiClient.deleteKey().finally(() => window.location.reload());
                }}
              >
                Reset everything
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}