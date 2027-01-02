import { useI18n } from "../../i18n";
import { updateTopic, useTopicFeeds } from "../../storage/readerStore";
import { Icon } from "../Icon";

/** Per-topic view, columns, story count, accent color and image toggle. */
export function TopicsSettings() {
  const { t } = useI18n();
  const feeds = useTopicFeeds();

  return (
    <section className="settings-card" id="topics" aria-labelledby="settings-topics-title">
      <h2 id="settings-topics-title">{t("settings.topicsTitle")}</h2>
      <p className="widget-muted">{t("settings.topicsDescription")}</p>
      {feeds.length === 0 ? (
        <p className="widget-muted">{t("settings.topicsEmpty")}</p>
      ) : (
        <div className="topic-settings-list">
          {feeds.map((feed) => {
            const modified =
              feed.view !== undefined ||
              feed.columns !== undefined ||
              feed.storyCount !== undefined ||
              feed.accentColor !== undefined ||
              feed.showImages !== undefined;
            return (
              <div className="topic-settings-card" key={feed.id}>
                <div className="topic-settings-head">
                  <h3>{feed.title}</h3>
                  {modified && (
                    <button
                      type="button"
                      className="reset-item"
                      onClick={() =>
                        updateTopic(feed.id, {
                          view: undefined,
                          columns: undefined,
                          storyCount: undefined,
                          accentColor: undefined,
                          showImages: undefined,
                        })
                      }
                    >
                      <Icon name="refresh" size={14} />
                      <span>{t("settings.resetItem")}</span>
                    </button>
                  )}
                </div>
                <div className="topic-settings-grid">
                  <label className="field">
                    <span>{t("settings.topicView")}</span>
                    <select
                      value={feed.view ?? ""}
                      onChange={(event) =>
                        updateTopic(feed.id, {
                          view: (event.target.value || undefined) as typeof feed.view,
                        })
                      }
                    >
                      <option value="">{t("settings.inherit")}</option>
                      <option value="grid">{t("settings.view.grid")}</option>
                      <option value="magazine">{t("settings.view.magazine")}</option>
                      <option value="compact">{t("settings.view.compact")}</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("settings.topicColumns")}</span>
                    <select
                      value={feed.columns === undefined ? "" : String(feed.columns)}
                      onChange={(event) => {
                        const raw = event.target.value;
                        const columns =
                          raw === ""
                            ? undefined
                            : raw === "auto"
                              ? ("auto" as const)
                              : (Number(raw) as 2 | 3 | 4);
                        updateTopic(feed.id, { columns });
                      }}
                    >
                      <option value="">{t("settings.inherit")}</option>
                      <option value="auto">{t("settings.gridAuto")}</option>
                      <option value="2">2</option>
                      <option value="3">3</option>
                      <option value="4">4</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{t("settings.topicStoryCount")}</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={feed.storyCount ?? 7}
                      onChange={(event) => {
                        const value = Number.parseInt(event.target.value, 10);
                        if (!Number.isFinite(value)) return;
                        updateTopic(feed.id, { storyCount: Math.min(30, Math.max(1, value)) });
                      }}
                    />
                  </label>
                  <label className="field">
                    <span>{t("settings.topicImages")}</span>
                    <select
                      value={feed.showImages === false ? "off" : "on"}
                      onChange={(event) =>
                        updateTopic(feed.id, { showImages: event.target.value === "on" })
                      }
                    >
                      <option value="on">{t("settings.topicImagesOn")}</option>
                      <option value="off">{t("settings.topicImagesOff")}</option>
                    </select>
                  </label>
                  <div className="field topic-accent-field">
                    <span>{t("settings.topicAccent")}</span>
                    <span className="color-input-row">
                      <input
                        type="color"
                        value={feed.accentColor ?? "#a8ff35"}
                        onChange={(event) =>
                          updateTopic(feed.id, { accentColor: event.target.value })
                        }
                        aria-label={t("settings.topicAccent")}
                      />
                      {feed.accentColor ? (
                        <button
                          type="button"
                          className="btn-quiet"
                          onClick={() => updateTopic(feed.id, { accentColor: undefined })}
                        >
                          {t("settings.colorClear")}
                        </button>
                      ) : (
                        <span className="widget-muted">{t("settings.inherit")}</span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
