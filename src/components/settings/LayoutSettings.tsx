import { useState, type DragEvent } from "react";
import { useI18n } from "../../i18n";
import { reorderTopics, useTopicFeeds } from "../../storage/readerStore";
import type { Prefs } from "../../settings/schema";
import { Icon } from "../Icon";
import { SettingsRow } from "./SettingsRow";

interface Props {
  prefs: Prefs;
  onUpdate: (patch: Partial<Prefs>) => void;
  isModified: (key: keyof Prefs) => boolean;
  onReset: (key: keyof Prefs) => void;
}

export function LayoutSettings({ prefs, onUpdate, isModified, onReset }: Props) {
  const { t } = useI18n();
  const feeds = useTopicFeeds();
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  function moveBy(index: number, delta: number) {
    const target = index + delta;
    if (target < 0 || target >= feeds.length) return;
    const ids = feeds.map((feed) => feed.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    reorderTopics(ids);
  }

  function dropOn(targetId: string) {
    setDropTarget(null);
    if (!dragId || dragId === targetId) {
      setDragId(null);
      return;
    }
    const ids = feeds.map((feed) => feed.id).filter((id) => id !== dragId);
    const targetIndex = ids.indexOf(targetId);
    if (targetIndex < 0) {
      setDragId(null);
      return;
    }
    ids.splice(targetIndex, 0, dragId);
    reorderTopics(ids);
    setDragId(null);
  }

  function handleDragStart(event: DragEvent<HTMLLIElement>, id: string) {
    setDragId(id);
    event.dataTransfer.effectAllowed = "move";
    try {
      event.dataTransfer.setData("text/plain", id);
    } catch {
      /* some environments disallow setData */
    }
  }

  return (
    <>
      <section className="settings-card" id="layout" aria-labelledby="settings-layout-title">
        <h2 id="settings-layout-title">{t("settings.layoutTitle")}</h2>
        <SettingsRow
          label={t("settings.showHeader")}
          modified={isModified("showHeader")}
          onReset={() => onReset("showHeader")}
        >
          <input
            type="checkbox"
            checked={prefs.showHeader}
            onChange={(event) => onUpdate({ showHeader: event.target.checked })}
            aria-label={t("settings.showHeader")}
          />
        </SettingsRow>
        <SettingsRow
          label={t("settings.showSearch")}
          modified={isModified("showSearch")}
          onReset={() => onReset("showSearch")}
        >
          <input
            type="checkbox"
            checked={prefs.showSearch}
            onChange={(event) => onUpdate({ showSearch: event.target.checked })}
            aria-label={t("settings.showSearch")}
          />
        </SettingsRow>
        <SettingsRow
          label={t("settings.sidebarCollapsed")}
          modified={isModified("sidebarCollapsed")}
          onReset={() => onReset("sidebarCollapsed")}
        >
          <input
            type="checkbox"
            checked={prefs.sidebarCollapsed}
            onChange={(event) => onUpdate({ sidebarCollapsed: event.target.checked })}
            aria-label={t("settings.sidebarCollapsed")}
          />
        </SettingsRow>
        <SettingsRow
          label={t("settings.sidebarPosition")}
          modified={isModified("sidebarPosition")}
          onReset={() => onReset("sidebarPosition")}
        >
          <div className="settings-segment" role="group" aria-label={t("settings.sidebarPosition")}>
            {(["left", "right"] as const).map((side) => (
              <button
                key={side}
                type="button"
                className={`settings-segment-btn ${prefs.sidebarPosition === side ? "active" : ""}`}
                aria-pressed={prefs.sidebarPosition === side}
                onClick={() => onUpdate({ sidebarPosition: side })}
              >
                {side === "left" ? t("settings.sidebarLeft") : t("settings.sidebarRight")}
              </button>
            ))}
          </div>
        </SettingsRow>

        <div className="topic-order-block">
          <div className="settings-row-info">
            <span className="settings-row-label">{t("settings.topicsTitle")}</span>
            <p className="widget-muted settings-row-help">{t("settings.reorderHint")}</p>
          </div>
          {feeds.length === 0 ? (
            <p className="widget-muted">{t("settings.topicsEmpty")}</p>
          ) : (
            <ul className="topic-order-list">
              {feeds.map((feed, index) => (
                <li
                  key={feed.id}
                  className={`topic-order-item ${dragId === feed.id ? "dragging" : ""} ${
                    dropTarget === feed.id ? "drop-target" : ""
                  }`}
                  draggable
                  onDragStart={(event) => handleDragStart(event, feed.id)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (dragId && dragId !== feed.id) setDropTarget(feed.id);
                  }}
                  onDragLeave={() => setDropTarget((current) => (current === feed.id ? null : current))}
                  onDrop={(event) => {
                    event.preventDefault();
                    dropOn(feed.id);
                  }}
                  onDragEnd={() => {
                    setDragId(null);
                    setDropTarget(null);
                  }}
                >
                  <span
                    className="drag-handle"
                    role="button"
                    tabIndex={0}
                    aria-label={t("settings.reorderHint")}
                    title={t("settings.reorderHint")}
                    onKeyDown={(event) => {
                      if (!event.altKey) return;
                      if (event.key === "ArrowUp") {
                        event.preventDefault();
                        moveBy(index, -1);
                      } else if (event.key === "ArrowDown") {
                        event.preventDefault();
                        moveBy(index, 1);
                      }
                    }}
                  >
                    <Icon name="grip" size={18} />
                  </span>
                  <span className="topic-order-title">{feed.title}</span>
                  <span className="topic-order-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => moveBy(index, -1)}
                      disabled={index === 0}
                      aria-label={t("settings.moveUp", { title: feed.title })}
                      title={t("settings.moveUp", { title: feed.title })}
                    >
                      <Icon name="arrowUp" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => moveBy(index, 1)}
                      disabled={index === feeds.length - 1}
                      aria-label={t("settings.moveDown", { title: feed.title })}
                      title={t("settings.moveDown", { title: feed.title })}
                    >
                      <Icon name="arrowDown" size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  );
}
