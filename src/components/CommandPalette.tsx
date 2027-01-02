import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { Icon } from "./Icon";

export interface Command {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

interface Props {
  open: boolean;
  commands: Command[];
  onClose: () => void;
}

/** Ctrl/Cmd+K command palette with type-to-filter and keyboard navigation. */
export function CommandPalette({ open, commands, onClose }: Props) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((command) => `${command.label} ${command.hint ?? ""}`.toLowerCase().includes(q));
  }, [commands, query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  useEffect(() => {
    setActiveIndex((index) => (filtered.length === 0 ? 0 : Math.min(index, filtered.length - 1)));
  }, [filtered.length]);

  if (!open) return null;

  const runIndex = (index: number) => {
    const command = filtered[index];
    if (!command) return;
    onClose();
    command.run();
  };

  return (
    <div className="modal-overlay palette-overlay" onClick={onClose}>
      <div
        className="modal-card palette-card"
        role="dialog"
        aria-modal="true"
        aria-label={t("palette.title")}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="palette-search">
          <Icon name="command" size={18} />
          <input
            ref={inputRef}
            className="palette-input"
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                onClose();
              } else if (event.key === "ArrowDown") {
                event.preventDefault();
                setActiveIndex((index) => (filtered.length === 0 ? 0 : (index + 1) % filtered.length));
              } else if (event.key === "ArrowUp") {
                event.preventDefault();
                setActiveIndex((index) =>
                  filtered.length === 0 ? 0 : (index - 1 + filtered.length) % filtered.length,
                );
              } else if (event.key === "Enter") {
                event.preventDefault();
                runIndex(activeIndex);
              }
            }}
            placeholder={t("palette.placeholder")}
            aria-label={t("palette.title")}
            aria-controls="palette-list"
            aria-activedescendant={filtered[activeIndex] ? `palette-option-${filtered[activeIndex].id}` : undefined}
            autoComplete="off"
            spellCheck={false}
          />
          <button type="button" className="icon-btn" onClick={onClose} aria-label={t("palette.close")}>
            <Icon name="close" size={16} />
          </button>
        </div>
        <div className="palette-list" id="palette-list" role="listbox" aria-label={t("palette.title")}>
          {filtered.length === 0 ? (
            <p className="palette-empty">{t("palette.empty")}</p>
          ) : (
            filtered.map((command, index) => (
              <button
                key={command.id}
                id={`palette-option-${command.id}`}
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                className={`palette-option ${index === activeIndex ? "active" : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => runIndex(index)}
              >
                <span>{command.label}</span>
                {command.hint && <kbd className="palette-hint">{command.hint}</kbd>}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
