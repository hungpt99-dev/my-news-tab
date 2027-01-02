import { useEffect, useState } from "react";
import { useI18n, type TranslationKey } from "../../i18n";
import {
  DEFAULT_SHORTCUTS,
  SHORTCUT_ACTIONS,
  comboFromEvent,
  findShortcutConflict,
  normalizeShortcut,
  type ShortcutAction,
  type Shortcuts,
} from "../../settings/shortcuts";

interface Props {
  shortcuts: Shortcuts;
  onChange: (shortcuts: Shortcuts) => void;
}

const ACTION_KEYS: Record<ShortcutAction, TranslationKey> = {
  commandPalette: "settings.shortcut.commandPalette",
  focusSearch: "settings.shortcut.focusSearch",
  newTopic: "settings.shortcut.newTopic",
  refreshAll: "settings.shortcut.refreshAll",
  goFeed: "settings.shortcut.goFeed",
  goTopics: "settings.shortcut.goTopics",
  goSaved: "settings.shortcut.goSaved",
  goSettings: "settings.shortcut.goSettings",
};

function displayCombo(combo: string): string {
  const normalized = normalizeShortcut(combo);
  if (!normalized) return combo;
  return normalized
    .split("+")
    .map((part) => {
      if (part === "mod") return "Ctrl/Cmd";
      if (part === "alt") return "Alt";
      if (part === "shift") return "Shift";
      if (part === "escape") return "Esc";
      if (part === "space") return "Space";
      if (part.length === 1) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" + ");
}

export function ShortcutsSettings({ shortcuts, onChange }: Props) {
  const { t } = useI18n();
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [error, setError] = useState<{ action: ShortcutAction; message: string } | null>(null);

  useEffect(() => {
    if (!recording) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "Escape") {
        setRecording(null);
        setError(null);
        return;
      }
      const combo = comboFromEvent(event);
      if (!combo) return;
      const parts = combo.split("+");
      if (parts.length === 1 && /^[a-z0-9]$/.test(parts[0])) {
        setError({ action: recording, message: t("settings.shortcutInvalid") });
        setRecording(null);
        return;
      }
      const conflict = findShortcutConflict(shortcuts, recording, combo);
      if (conflict) {
        setError({
          action: recording,
          message: t("settings.shortcutConflict", { action: t(ACTION_KEYS[conflict]) }),
        });
        setRecording(null);
        return;
      }
      onChange({ ...shortcuts, [recording]: combo });
      setError(null);
      setRecording(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recording, shortcuts, onChange, t]);

  return (
    <section className="settings-card" id="shortcuts" aria-labelledby="settings-shortcuts-title">
      <h2 id="settings-shortcuts-title">{t("settings.shortcutsTitle")}</h2>
      <p className="widget-muted">{t("settings.shortcutsDescription")}</p>
      <div className="shortcut-list">
        {SHORTCUT_ACTIONS.map((action) => {
          const isRecording = recording === action;
          const modified = normalizeShortcut(shortcuts[action]) !== DEFAULT_SHORTCUTS[action];
          return (
            <div className="shortcut-row" key={action}>
              <div className="shortcut-info">
                <span className="settings-row-label">
                  {t(ACTION_KEYS[action])}
                  {modified && <span className="modified-badge">{t("settings.modified")}</span>}
                </span>
              </div>
              <div className="shortcut-controls">
                <kbd className="shortcut-combo">
                  {isRecording ? t("settings.shortcutRecording") : displayCombo(shortcuts[action])}
                </kbd>
                {isRecording ? (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setRecording(null);
                      setError(null);
                    }}
                  >
                    {t("settings.shortcutCancel")}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn-ghost"
                    onClick={() => {
                      setError(null);
                      setRecording(action);
                    }}
                  >
                    {t("settings.shortcutRecord")}
                  </button>
                )}
                {modified && (
                  <button
                    type="button"
                    className="btn-quiet"
                    onClick={() => {
                      onChange({ ...shortcuts, [action]: DEFAULT_SHORTCUTS[action] });
                      setError(null);
                    }}
                  >
                    {t("settings.shortcutReset")}
                  </button>
                )}
              </div>
              {error?.action === action && (
                <p className="form-error" role="alert">
                  {error.message}
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
