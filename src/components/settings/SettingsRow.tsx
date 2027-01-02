import type { ReactNode } from "react";
import { useI18n } from "../../i18n";
import { Icon } from "../Icon";

interface Props {
  label: ReactNode;
  description?: ReactNode;
  modified?: boolean;
  onReset?: () => void;
  children: ReactNode;
  stacked?: boolean;
  id?: string;
}

/** One settings row: label/help, control, Modified badge and per-item Reset. */
export function SettingsRow({ label, description, modified = false, onReset, children, stacked = false, id }: Props) {
  const { t } = useI18n();
  return (
    <div className={`settings-row ${stacked ? "is-stacked" : ""}`} id={id}>
      <div className="settings-row-info">
        <span className="settings-row-label">
          {label}
          {modified && <span className="modified-badge">{t("settings.modified")}</span>}
        </span>
        {description && <p className="widget-muted settings-row-help">{description}</p>}
      </div>
      <div className="settings-row-control">
        {children}
        {modified && onReset && (
          <button type="button" className="reset-item" onClick={onReset} title={t("settings.resetItem")}>
            <Icon name="refresh" size={14} />
            <span>{t("settings.resetItem")}</span>
          </button>
        )}
      </div>
    </div>
  );
}
