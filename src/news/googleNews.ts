import { regionOption, type Language } from "../i18n";
import type { Article, TimeRange } from "../types/news";
import { parseFeedXml, stripSourceSuffix } from "./rss";

export const GOOGLE_NEWS_ORIGIN = "https://news.google.com/*";

const WHEN_BY_RANGE: Record<TimeRange, string> = {
  day: "when:1d",
  week: "when:7d",
  month: "when:30d",
  any: "",
};

export interface GoogleNewsQuery {
  query: string;
  language: Language;
  region: string;
  timeRange?: TimeRange;
}

/** Build a Google News RSS URL for a query (or top stories when empty) and locale. */
export function buildGoogleNewsUrl({ query, language, region, timeRange = "any" }: GoogleNewsQuery): string {
  const gl = regionOption(region).gl;
  // The selected UI language drives the edition language; the selected region drives the edition country.
  const hl = language;
  const ceid = `${gl}:${language}`;
  const trimmed = query.trim();
  const when = WHEN_BY_RANGE[timeRange];
  const q = [trimmed, when].filter(Boolean).join(" ");
  const base = "https://news.google.com/rss";
  const path = q ? `${base}/search?q=${encodeURIComponent(q)}` : base;
  const sep = path.includes("?") ? "&" : "?";
  return `${path}${sep}hl=${encodeURIComponent(hl)}&gl=${encodeURIComponent(gl)}&ceid=${encodeURIComponent(ceid)}`;
}

/** Parse a Google News RSS document and strip the " - Publisher" title suffix. */
export function parseGoogleNewsXml(xml: string): Article[] {
  return parseFeedXml(xml, "Google News").map((article) => ({
    ...article,
    title: stripSourceSuffix(article.title, article.source),
  }));
}

export async function fetchGoogleNews(
  params: GoogleNewsQuery,
  signal?: AbortSignal,
  timeoutMs = 15_000,
): Promise<Article[]> {
  const url = buildGoogleNewsUrl(params);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`Google News request failed (${res.status})`);
    return parseGoogleNewsXml(await res.text());
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
