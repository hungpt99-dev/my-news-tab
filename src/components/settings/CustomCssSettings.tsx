import { useI18n } from "../../i18n";
import { sanitizeCustomCss } from "../../settings/customCss";

interface Props {
  value: string;
  safeMode: boolean;
  modified: boolean;
  onChange: (value: string) => void;
  onReset: () => void;
}

export function CustomCssSettings({ value, safeMode, modified, onChange, onReset }: Props) {
  const { t } = useI18n();
  return (
    <section className="settings-card" id="custom-css" aria-labelledby="settings-css-title">
      <div className="settings-card-head">
        <div>
          <h2 id="settings-css-title">
            {t("settings.customCssTitle")}
            {modified && <span className="modified-badge">{t("settings.modified")}</span>}
          </h2>
          <p className="widget-muted">{t("settings.customCssDescription")}</p>
        </div>
        {modified && !safeMode && (
          <button type="button" className="reset-item" onClick={onReset}>
            {t("settings.resetItem")}
          </button>
        )}
      </div>
      {safeMode && (
        <p className="cache-note" role="status">
          {t("settings.customCssSafeMode")}
        </p>
      )}
      <textarea
        className="css-editor"
        rows={10}
        value={value}
        onChange={(event) => onChange(sanitizeCustomCss(event.target.value))}
        disabled={safeMode}
        spellCheck={false}
        aria-label={t("settings.customCssTitle")}
        placeholder={t("settings.customCssPlaceholder")}
      />
    </section>
  );
}
