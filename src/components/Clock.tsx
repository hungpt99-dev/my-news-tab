import { useEffect, useState } from "react";
import { intlLocale, useI18n, type Translate } from "../i18n";

interface Props {
  hour12: boolean;
  /** "auto" = browser's local zone, otherwise an IANA zone name. */
  timeZone: string;
}

function greeting(hour: number, t: Translate): string {
  if (hour < 5) return t("greeting.night");
  if (hour < 12) return t("greeting.morning");
  if (hour < 18) return t("greeting.afternoon");
  return t("greeting.evening");
}

export function Clock({ hour12, timeZone }: Props) {
  const { language, region, t } = useI18n();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const tz = timeZone === "auto" ? undefined : timeZone;
  const locale = intlLocale(language, region);

  const hourInZone = Number(
    new Intl.DateTimeFormat(locale, { hour: "numeric", hour12: false, timeZone: tz }).format(now),
  );

  return (
    <header className="clock">
      <h1 className="clock-time">
        {now.toLocaleTimeString(locale, {
          hour: hour12 ? "numeric" : "2-digit",
          minute: "2-digit",
          hour12,
          timeZone: tz,
        })}
      </h1>
      <p className="clock-greeting">
        {greeting(hourInZone, t)} ·{" "}
        {now.toLocaleDateString(locale, {
          weekday: "long",
          month: "long",
          day: "numeric",
          timeZone: tz,
        })}
        {tz && ` · ${tz.split("/").pop()?.replace(/_/g, " ")}`}
      </p>
    </header>
  );
}
