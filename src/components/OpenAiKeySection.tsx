import { useEffect, useState } from "react";
import { aiClient } from "../services/aiClient";

interface Props {
  hasKey: boolean;
  onKeyChange?: (hasKey: boolean) => void;
}

export function OpenAiKeySection({ hasKey, onKeyChange }: Props) {
  const [saved, setSaved] = useState(hasKey);
  const [keyInput, setKeyInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState(false);

  useEffect(() => {
    setSaved(hasKey);
  }, [hasKey]);

  useEffect(() => {
    let alive = true;
    void aiClient.keyStatus().then((result) => {
      if (!alive || !result.ok) return;
      setSaved(result.data.hasKey);
      onKeyChange?.(result.data.hasKey);
    });
    return () => {
      alive = false;
    };
  }, [onKeyChange]);

  function showFeedback(message: string, isError: boolean) {
    setFeedback(message);
    setFeedbackError(isError);
  }

  async function handleSave() {
    if (busy) return;
    const key = keyInput.trim();
    if (!key) {
      showFeedback("Paste an OpenAI API key first.", true);
      return;
    }
    setBusy(true);
    try {
      const result = await aiClient.saveKey(key);
      if (!result.ok) {
        showFeedback(result.error.message, true);
        return;
      }
      setSaved(true);
      setKeyInput("");
      onKeyChange?.(true);
      showFeedback("Key saved on this device.", false);
    } finally {
      setBusy(false);
    }
  }

  async function handleTest() {
    if (busy) return;
    const unsaved = keyInput.trim();
    setBusy(true);
    try {
      const result = await aiClient.testKey(unsaved ? unsaved : undefined);
      if (!result.ok) {
        showFeedback(result.error.message, true);
        return;
      }
      showFeedback(unsaved ? "Key works. Save it to use AI features." : "Key works.", false);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await aiClient.deleteKey();
      if (!result.ok) {
        showFeedback(result.error.message, true);
        return;
      }
      setSaved(false);
      setKeyInput("");
      onKeyChange?.(false);
      showFeedback("Key deleted from this device.", false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="settings-card" id="openai">
      <h2>OpenAI API key</h2>
      <p className="widget-muted">
        Used for the prompt bar, any-API agent, and article summaries. Your key stays on this
        device in Chrome storage; only the extension&apos;s background worker reads it to call
        OpenAI. Set a spending limit on the key in your OpenAI account.
      </p>
      <div className="settings-row">
        <label className="openai-key-field">
          <span className="settings-row-label">Key</span>
          <input
            className="settings-input openai-key-input"
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder={saved ? "•••••••• saved (enter a new key to replace)" : "sk-..."}
            aria-label="OpenAI API key"
            autoComplete="off"
            spellCheck={false}
          />
        </label>
      </div>
      <div className="settings-actions">
        <button
          className="btn-primary"
          type="button"
          onClick={() => void handleSave()}
          disabled={busy || !keyInput.trim()}
        >
          Save
        </button>
        <button
          className="btn-ghost"
          type="button"
          onClick={() => void handleTest()}
          disabled={busy || (!saved && !keyInput.trim())}
        >
          Test
        </button>
        <button
          className="btn-danger"
          type="button"
          onClick={() => void handleDelete()}
          disabled={busy || !saved}
        >
          Delete
        </button>
      </div>
      <p className="widget-muted" role="status">
        {saved ? "A key is saved on this device." : "No key saved."}
      </p>
      {feedback && (
        <p className={feedbackError ? "form-error" : "widget-muted"} role="status">
          {feedback}
        </p>
      )}
    </section>
  );
}
