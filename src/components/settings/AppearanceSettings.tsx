import { useMemo, useState, type ReactNode } from "react";
import { requestOriginPermission } from "../../ai/http";
import { useI18n, type TranslationKey } from "../../i18n";
import { BUILTIN_BACKGROUNDS } from "../../services/backgrounds";
import {
  CONTENT_WIDTH_MAX,
  CONTENT_WIDTH_MIN,
  type FontScale,
  type Prefs,
} from "../../settings/schema";
import {
  THEMES,
  contrastWarnings,
  resolveThemeColors,
  systemPrefersLight,
  type ThemeColors,
} from "../../settings/themes";
import { SettingsRow } from "./SettingsRow";

interface Props {
  prefs: Prefs;
  onUpdate: (patch: Partial<Prefs>) => void;
  isModified: (key: keyof Prefs) => boolean;
  onReset: (key: keyof Prefs) => void;
  backgroundUrl?: string | null;
  onUploadBackground?: (file: File) => Promise<boolean>;
  onRemoveUploadedBackground?: () => Promise<boolean>;
}

const FONT_SCALES: { value: FontScale; labelKey: TranslationKey }[] = [
  { value: "small", labelKey: "font.small" },
  { value: "medium", labelKey: "font.medium" },
  { value: "large", labelKey: "font.large" },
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

const COLOR_FIELDS: { key: keyof ThemeColors; labelKey: TranslationKey }[] = [
  { key: "background", labelKey: "settings.colorBackground" },
  { key: "surface", labelKey: "settings.colorSurface" },
  { key: "text", labelKey: "settings.colorText" },
  { key: "accent", labelKey: "settings.colorAccent" },
];

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="settings-segment" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          className={`settings-segment-btn ${value === option.value ? "active" : ""}`}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function backgroundLabel(path: string): string {
  const file = path.split("/").pop() ?? path;
  return file.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]/g, " ");
}

export function AppearanceSettings({
  prefs,
  onUpdate,
  isModified,
  onReset,
  backgroundUrl,
  onUploadBackground,
  onRemoveUploadedBackground,
}: Props) {
  const { t } = useI18n();
  const [richPreviewError, setRichPreviewError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const timeZones = useMemo<string[]>(() => {
    try {
      return Intl.supportedValuesOf("timeZone");
    } catch {
      return FALLBACK_ZONES;
    }
  }, []);

  const prefersLight = systemPrefersLight();
  const baseColors = resolveThemeColors(prefs.theme, {}, prefersLight);
  const warnings = contrastWarnings(prefs.theme, prefs.customColors, prefersLight);

  function setCustomColor(key: keyof ThemeColors, value: string) {
    onUpdate({ customColors: { ...prefs.customColors, [key]: value } });
  }

  function setBackgroundType(type: Prefs["background"]["type"]) {
    let value = prefs.background.value;
    if (type === "builtin" && !BUILTIN_BACKGROUNDS.includes(value)) value = BUILTIN_BACKGROUNDS[0];
    if (type === "color" && !/^#[0-9a-fA-F]{6}$/.test(value)) value = "#0e1217";
    if (type === "image") value = "uploaded";
    onUpdate({ background: { ...prefs.background, type, value } });
  }

  return (
    <section className="settings-card" id="appearance" aria-labelledby="settings-appearance-title">
      <h2 id="settings-appearance-title">{t("settings.appearanceTitle")}</h2>

      <SettingsRow
        label={t("settings.themeTitle")}
        description={t("settings.themeDescription")}
        modified={isModified("theme")}
        onReset={() => onReset("theme")}
      >
        <select
          className="settings-input settings-select"
          value={prefs.theme}
          onChange={(event) => onUpdate({ theme: event.target.value as Prefs["theme"] })}
          aria-label={t("settings.themeTitle")}
        >
          {THEMES.map((theme) => (
            <option key={theme.id} value={theme.id}>
              {t(theme.labelKey)}
            </option>
          ))}
        </select>
      </SettingsRow>

      <SettingsRow
        label={t("settings.customColorsTitle")}
        modified={isModified("customColors")}
        onReset={() => onReset("customColors")}
        stacked
      >
        <div className="color-grid">
          {COLOR_FIELDS.map((field) => {
            const value = prefs.customColors[field.key];
            return (
              <div className="color-field" key={field.key}>
                <label className="field">
                  <span>{t(field.labelKey)}</span>
                  <span className="color-input-row">
                    <input
                      type="color"
                      value={value || baseColors[field.key]}
                      onChange={(event) => setCustomColor(field.key, event.target.value)}
                      aria-label={t(field.labelKey)}
                    />
                    <code>{value || t("settings.inherit")}</code>
                  </span>
                </label>
                {value && (
                  <button
                    type="button"
                    className="btn-quiet"
                    onClick={() => setCustomColor(field.key, "")}
                  >
                    {t("settings.colorClear")}
                  </button>
                )}
              </div>
            );
          })}
        </div>
        {warnings.map((warning) => (
          <p className="contrast-warning" role="status" key={warning.pair}>
            {t("settings.contrastWarning", { ratio: warning.ratio.toFixed(2) })}
          </p>
        ))}
      </SettingsRow>

      <SettingsRow
        label={t("settings.fontFamily")}
        modified={isModified("fontFamily")}
        onReset={() => onReset("fontFamily")}
      >
        <Segmented
          label={t("settings.fontFamily")}
          value={prefs.fontFamily}
          onChange={(fontFamily) => onUpdate({ fontFamily })}
          options={[
            { value: "sans", label: t("settings.font.sans") },
            { value: "serif", label: t("settings.font.serif") },
            { value: "mono", label: t("settings.font.mono") },
          ]}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.fontSize")}
        modified={isModified("fontScale")}
        onReset={() => onReset("fontScale")}
      >
        <Segmented
          label={t("settings.fontSize")}
          value={prefs.fontScale}
          onChange={(fontScale) => onUpdate({ fontScale })}
          options={FONT_SCALES.map((scale) => ({ value: scale.value, label: t(scale.labelKey) }))}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.density")}
        modified={isModified("density")}
        onReset={() => onReset("density")}
      >
        <Segmented
          label={t("settings.density")}
          value={prefs.density}
          onChange={(density) => onUpdate({ density })}
          options={[
            { value: "comfortable", label: t("settings.density.comfortable") },
            { value: "compact", label: t("settings.density.compact") },
          ]}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.radius")}
        modified={isModified("radius")}
        onReset={() => onReset("radius")}
      >
        <Segmented
          label={t("settings.radius")}
          value={prefs.radius}
          onChange={(radius) => onUpdate({ radius })}
          options={[
            { value: 8, label: t("settings.radius.small") },
            { value: 12, label: t("settings.radius.medium") },
          ]}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.contentWidth")}
        modified={isModified("contentWidth")}
        onReset={() => onReset("contentWidth")}
      >
        <div className="range-field">
          <input
            type="range"
            min={CONTENT_WIDTH_MIN}
            max={CONTENT_WIDTH_MAX}
            step={20}
            value={prefs.contentWidth}
            onChange={(event) => onUpdate({ contentWidth: Number(event.target.value) })}
            aria-label={t("settings.contentWidth")}
          />
          <span className="range-value">
            {t("settings.contentWidthValue", { width: prefs.contentWidth })}
          </span>
        </div>
      </SettingsRow>

      <SettingsRow
        label={t("settings.gridColumns")}
        modified={isModified("gridColumns")}
        onReset={() => onReset("gridColumns")}
      >
        <Segmented
          label={t("settings.gridColumns")}
          value={prefs.gridColumns}
          onChange={(gridColumns) => onUpdate({ gridColumns })}
          options={[
            { value: "auto", label: t("settings.gridAuto") },
            { value: 2, label: "2" },
            { value: 3, label: "3" },
            { value: 4, label: "4" },
          ]}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.view")}
        modified={isModified("view")}
        onReset={() => onReset("view")}
      >
        <Segmented
          label={t("settings.view")}
          value={prefs.view}
          onChange={(view) => onUpdate({ view })}
          options={[
            { value: "grid", label: t("settings.view.grid") },
            { value: "magazine", label: t("settings.view.magazine") },
            { value: "compact", label: t("settings.view.compact") },
          ]}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.backgroundTitle")}
        modified={isModified("background")}
        onReset={() => onReset("background")}
        stacked
      >
        <div className="background-controls">
          <label className="field">
            <span>{t("settings.backgroundType")}</span>
            <select
              className="settings-input settings-select"
              value={prefs.background.type}
              onChange={(event) => setBackgroundType(event.target.value as Prefs["background"]["type"])}
              aria-label={t("settings.backgroundType")}
            >
              <option value="builtin">{t("settings.backgroundType.builtin")}</option>
              <option value="color">{t("settings.backgroundType.color")}</option>
              <option value="image">{t("settings.backgroundType.image")}</option>
            </select>
          </label>

          {prefs.background.type === "builtin" && (
            <div className="background-picker">
              <span
                className="background-thumb"
                aria-hidden
                style={{ backgroundImage: `url("${prefs.background.value}")` }}
              />
              <label className="field">
                <span>{t("settings.backgroundImage")}</span>
                <select
                  className="settings-input settings-select"
                  value={prefs.background.value}
                  onChange={(event) =>
                    onUpdate({ background: { ...prefs.background, value: event.target.value } })
                  }
                  aria-label={t("settings.backgroundImage")}
                >
                  {BUILTIN_BACKGROUNDS.map((path) => (
                    <option key={path} value={path}>
                      {backgroundLabel(path)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {prefs.background.type === "color" && (
            <label className="field">
              <span>{t("settings.backgroundColor")}</span>
              <input
                type="color"
                value={prefs.background.value}
                onChange={(event) =>
                  onUpdate({ background: { ...prefs.background, value: event.target.value } })
                }
                aria-label={t("settings.backgroundColor")}
              />
            </label>
          )}

          {prefs.background.type === "image" && (
            <div className="background-upload">
              {backgroundUrl && (
                <span
                  className="background-thumb large"
                  aria-hidden
                  style={{ backgroundImage: `url("${backgroundUrl.replace(/"/g, "%22")}")` }}
                />
              )}
              <div className="settings-actions">
                <label className="btn-ghost file-label">
                  {t("settings.backgroundUpload")}
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={t("settings.backgroundUpload")}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (!file || !onUploadBackground) return;
                      setUploadError(null);
                      void onUploadBackground(file).then((ok) => {
                        if (!ok) setUploadError(t("settings.backgroundUploadFailed"));
                      });
                    }}
                  />
                </label>
                {backgroundUrl && onRemoveUploadedBackground && (
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => {
                      setUploadError(null);
                      void onRemoveUploadedBackground();
                    }}
                  >
                    {t("settings.backgroundRemove")}
                  </button>
                )}
              </div>
              <p className="widget-muted settings-row-help">{t("settings.backgroundUploadHint")}</p>
              {uploadError && (
                <p className="form-error" role="alert">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {prefs.background.type !== "color" && (
            <>
              <div className="range-field">
                <label htmlFor="background-dim">{t("settings.backgroundDim")}</label>
                <input
                  id="background-dim"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={prefs.background.dim}
                  onChange={(event) =>
                    onUpdate({
                      background: { ...prefs.background, dim: Number(event.target.value) },
                    })
                  }
                />
                <span className="range-value">{prefs.background.dim}%</span>
              </div>
              <div className="range-field">
                <label htmlFor="background-blur">{t("settings.backgroundBlur")}</label>
                <input
                  id="background-blur"
                  type="range"
                  min={0}
                  max={24}
                  step={1}
                  value={prefs.background.blur}
                  onChange={(event) =>
                    onUpdate({
                      background: { ...prefs.background, blur: Number(event.target.value) },
                    })
                  }
                />
                <span className="range-value">
                  {t("settings.backgroundBlurValue", { value: prefs.background.blur })}
                </span>
              </div>
            </>
          )}
        </div>
      </SettingsRow>

      <SettingsRow
        label={t("settings.loadImages")}
        description={t("settings.loadImagesDescription")}
        modified={isModified("loadImages")}
        onReset={() => onReset("loadImages")}
      >
        <input
          type="checkbox"
          checked={prefs.loadImages}
          onChange={(event) => onUpdate({ loadImages: event.target.checked })}
          aria-label={t("settings.loadImages")}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.richPreviews")}
        description={t("settings.richPreviewsDescription")}
        modified={isModified("richPreviews")}
        onReset={() => {
          setRichPreviewError(null);
          onReset("richPreviews");
        }}
      >
        <input
          type="checkbox"
          checked={prefs.richPreviews}
          onChange={(event) => {
            const enabled = event.target.checked;
            if (!enabled) {
              setRichPreviewError(null);
              onUpdate({ richPreviews: false });
              return;
            }
            void requestOriginPermission(["https://*/*"]).then((granted) => {
              if (granted) {
                setRichPreviewError(null);
                onUpdate({ richPreviews: true });
              } else {
                setRichPreviewError(t("settings.richPreviewsPermission"));
                onUpdate({ richPreviews: false });
              }
            });
          }}
          aria-label={t("settings.richPreviews")}
        />
      </SettingsRow>
      {richPreviewError && (
        <p className="form-error" role="alert">
          {richPreviewError}
        </p>
      )}

      <SettingsRow
        label={t("settings.timeFormat")}
        modified={isModified("hour12")}
        onReset={() => onReset("hour12")}
      >
        <Segmented
          label={t("settings.timeFormat")}
          value={prefs.hour12 ? "12" : "24"}
          onChange={(value) => onUpdate({ hour12: value === "12" })}
          options={[
            { value: "12", label: "12h" },
            { value: "24", label: "24h" },
          ]}
        />
      </SettingsRow>

      <SettingsRow
        label={t("settings.timeZone")}
        modified={isModified("timeZone")}
        onReset={() => onReset("timeZone")}
      >
        <select
          className="settings-input settings-select"
          value={prefs.timeZone}
          onChange={(event) => onUpdate({ timeZone: event.target.value })}
          aria-label={t("settings.timeZone")}
        >
          <option value="auto">{t("settings.auto")}</option>
          {timeZones.map((tz) => (
            <option key={tz} value={tz}>
              {tz.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </SettingsRow>
    </section>
  );
}
