import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "../i18n";
import { Icon } from "./Icon";

interface Props {
  sources: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}

/**
 * Multi-select source picker: checkbox menu with selected count, Clear,
 * arrow-key navigation, Escape and click-outside dismissal.
 */
export function SourcesDropdown({ sources, selected, onChange }: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLLabelElement | null)[]>([]);
  const menuId = useId();
  const selectedSet = new Set(selected);

  const close = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [open, close]);

  useEffect(() => {
    if (!open) return;
    const target = itemRefs.current[Math.min(activeIndex, sources.length - 1)];
    (target?.querySelector("input") as HTMLInputElement | null)?.focus();
  }, [open, activeIndex, sources.length]);

  const toggle = (source: string) => {
    if (selectedSet.has(source)) onChange(selected.filter((s) => s !== source));
    else onChange([...selected, source]);
  };

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(event.key === "ArrowDown" ? 0 : Math.max(0, sources.length - 1));
      setOpen(true);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close(true);
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (sources.length === 0 ? 0 : (i + 1) % sources.length));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (sources.length === 0 ? 0 : (i - 1 + sources.length) % sources.length));
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(Math.max(0, sources.length - 1));
    } else if (event.key === "Tab") {
      close(false);
    }
  }

  const count = selected.length;
  const buttonLabel = count > 0 ? `${t("news.sources")} (${count})` : t("news.sources");

  return (
    <div className="sources-dropdown" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`sources-trigger ${open ? "open" : ""} ${count > 0 ? "has-selection" : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={onButtonKeyDown}
        title={t("news.sourceFilter")}
      >
        <span>{buttonLabel}</span>
        <Icon name="chevronDown" size={16} />
      </button>
      {open && (
        <div
          id={menuId}
          className="sources-menu"
          role="group"
          aria-label={t("news.sourceFilter")}
          onKeyDown={onMenuKeyDown}
        >
          <div className="sources-menu-head">
            <span>{t("news.selectedCount", { count })}</span>
            <button
              type="button"
              className="sources-clear"
              onClick={() => onChange([])}
              disabled={count === 0}
            >
              {t("news.clearSources")}
            </button>
          </div>
          <div className="sources-options">
            {sources.length === 0 && <p className="sources-empty">{t("news.noSources")}</p>}
            {sources.map((source, index) => (
              <label
                key={source}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                className={`sources-option ${index === activeIndex ? "active" : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
              >
                <input
                  type="checkbox"
                  checked={selectedSet.has(source)}
                  onChange={() => toggle(source)}
                  onFocus={() => setActiveIndex(index)}
                />
                <span>{source}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
