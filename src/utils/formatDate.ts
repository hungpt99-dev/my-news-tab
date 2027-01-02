import type { Translate } from "../i18n";

const DAY_MS = 86_400_000;

function parseDate(input: string): Date | null {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (dateOnly) {
    return new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]));
  }
  const date = new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Relative publish date: Today / Yesterday / N days ago / localized short date. */
export function formatRelativeDate(input: string, t: Translate, locale: string): string | null {
  const date = parseDate(input);
  if (!date) return null;
  const now = new Date();
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diffDays = Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);

  if (diffDays === 0) return t("article.today");
  if (diffDays === 1) return t("article.yesterday");
  if (diffDays > 1 && diffDays < 7) return t("article.daysAgo", { count: diffDays });
  return date.toLocaleDateString(locale, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

/** Compact "time since" label for cache timestamps: "just now", "5m ago", "2h ago". */
export function formatUpdatedAgo(ts: number, t: Translate, locale: string): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return t("time.justNow");
  if (mins < 60) return t("time.minutesAgo", { count: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t("time.hoursAgo", { count: hours });
  return new Date(ts).toLocaleDateString(locale, { month: "short", day: "numeric" });
}
