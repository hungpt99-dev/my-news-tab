import { useState, type FormEvent } from "react";
import type { TopicFeed } from "../types/tab";
import { VIETNAMESE_FEEDS } from "../services/fetchers/vietnamese";
import { isSafeHttpsUrl } from "../ai/safety";
import { requestOriginPermission } from "../permissions";

export interface TopicInput {
  title: string;
  query: string;
  sourceMode: "google" | "rss" | "vietnamese";
  rssFeeds?: string[];
  viPreferred?: string[];
}

interface Props {
  initial?: TopicFeed | null;
  onSave: (input: TopicInput) => void;
  onClose: () => void;
}

export function TopicEditor({ initial, onSave, onClose }: Props) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [query, setQuery] = useState(initial?.query ?? "");
  const [sourceMode, setSourceMode] = useState<TopicFeed["sourceMode"]>(initial?.sourceMode ?? "google");
  const [rssText, setRssText] = useState((initial?.rssFeeds ?? []).join("\n"));
  const [viPreferred, setViPreferred] = useState<string[]>(
    initial?.viPreferred ?? VIETNAMESE_FEEDS.map((f) => f.name),
  );
  const [error, setError] = useState("");

  function toggleVi(name: string) {
    setViPreferred((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    const q = query.trim();
    const t = title.trim() || q.slice(0, 60) || "Untitled topic";
    if (sourceMode !== "rss" && !q) {
      setError("Add a search query for this topic.");
      return;
    }
    const feeds = rssText
      .split(/\s*\n\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (sourceMode === "rss") {
      if (feeds.length === 0) {
        setError("Add at least one RSS/Atom URL (one per line).");
        return;
      }
      if (!feeds.every(isSafeHttpsUrl)) {
        setError("Use public HTTPS RSS/Atom URLs only (no localhost or private IPs).");
        return;
      }
      const granted = await requestOriginPermission(feeds);
      if (!granted) {
        setError("Permission to access these RSS hosts was not granted.");
        return;
      }
    }
    const input: TopicInput = {
      title: t,
      query: q || t,
      sourceMode,
      rssFeeds: sourceMode === "rss" ? feeds : undefined,
      viPreferred:
        sourceMode === "vietnamese"
          ? viPreferred.length
            ? viPreferred
            : VIETNAMESE_FEEDS.map((f) => f.name)
          : undefined,
    };
    onSave(input);
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={initial ? "Rename topic" : "New topic"}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2>{initial ? "Rename topic" : "New topic"}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <form className="modal-form" onSubmit={submit}>
          <label className="field">
            <span>Title</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Vietnamese economy"
              autoFocus
            />
          </label>
          <label className="field">
            <span>Query</span>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. kinh tế Việt Nam"
            />
          </label>
          <label className="field">
            <span>Source mode</span>
            <select
              value={sourceMode}
              onChange={(e) => setSourceMode(e.target.value as TopicFeed["sourceMode"])}
            >
              <option value="google">Google News</option>
              <option value="vietnamese">Vietnamese RSS (+ Google fallback)</option>
              <option value="rss">Custom RSS feeds</option>
            </select>
          </label>
          {sourceMode === "rss" && (
            <label className="field">
              <span>RSS URLs (one per line)</span>
              <textarea
                rows={3}
                value={rssText}
                onChange={(e) => setRssText(e.target.value)}
                placeholder="https://example.com/feed.xml"
              />
            </label>
          )}
          {sourceMode === "vietnamese" && (
            <fieldset className="field">
              <legend>Vietnamese sources</legend>
              <div className="check-grid">
                {VIETNAMESE_FEEDS.map((f) => (
                  <label key={f.name} className="check-row">
                    <input
                      type="checkbox"
                      checked={viPreferred.includes(f.name)}
                      onChange={() => toggleVi(f.name)}
                    />
                    {f.name}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              {initial ? "Save changes" : "Add topic"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}