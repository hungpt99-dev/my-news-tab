import { useEffect, useState } from "react";
import { intlLocale, useI18n, type Translate } from "../i18n";
import { Icon } from "./Icon";

interface Props {
  hour12: boolean;
  timeZone: string;
  refreshing?: boolean;
  onNewTopic: () => void;
  onRefreshAll: () => void;
  showActions?: boolean;
}

function greeting(hour: number, t: Translate): string {
  if (hour < 5) return t("greeting.night");
  if (hour < 12) return t("greeting.morning");
  if (hour < 18) return t("greeting.afternoon");
  return t("greeting.evening");
}

/** Compact one-row header: greeting, date, clock, and the two primary actions. */
export function AppHeader({
  hour12,
  timeZone,
  refreshing = false,
  onNewTopic,
  onRefreshAll,
  showActions = true,
}: Props) {
  const { language, region, t } = useI18n();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  const tz = timeZone === "auto" ? undefined : timeZone;
  const locale = intlLocale(language, region);
  const hour = Number(
    new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: false, timeZone: tz }).format(now),
  );

  return (
    <header className="app-header">
      <div className="app-header-meta">
        <p className="app-header-greeting">{greeting(hour, t)}</p>
        <p className="app-header-date">
          {now.toLocaleDateString(locale, {
            weekday: "short",
            month: "short",
            day: "numeric",
            timeZone: tz,
          })}
        </p>
        <time className="app-header-time" dateTime={now.toISOString()}>
          {now.toLocaleTimeString(locale, {
            hour: hour12 ? "numeric" : "2-digit",
            minute: "2-digit",
            hour12,
            timeZone: tz,
          })}
        </time>
      </div>
      {showActions && (
        <div className="app-header-actions">
          <button
            className="btn-ghost"
            type="button"
            onClick={onRefreshAll}
            disabled={refreshing}
            aria-label={t("topbar.refreshAll")}
            title={t("topbar.refreshAll")}
          >
            <Icon name="refresh" size={16} />
            <span>{refreshing ? t("topbar.refreshing") : t("topbar.refreshAll")}</span>
          </button>
          <button className="btn-primary" onClick={onNewTopic} type="button">
            <Icon name="plus" size={16} />
            <span>{t("topbar.newTopic")}</span>
          </button>
        </div>
      )}
    </header>
  );
}
