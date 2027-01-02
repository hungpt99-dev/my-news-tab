import type { Article } from "../types/news";
import { stripHtml } from "../utils/html";
import { isHttpUrl } from "../utils/url";

/** Parse an RFC-822 / ISO date to ISO or empty string. */
export function toIsoDate(raw: string | null | undefined): string {
  if (!raw) return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString();
}

function textOf(item: Element, selectors: string[]): string {
  for (const sel of selectors) {
    const el = item.querySelector(sel);
    const text = el?.textContent?.trim();
    if (text) return text;
  }
  return "";
}

function linkOf(item: Element): string {
  const linkEl = item.querySelector("link");
  if (!linkEl) return "";
  const text = linkEl.textContent?.trim();
  if (text) return text;
  const href = linkEl.getAttribute("href")?.trim();
  return href ?? "";
}

/**
 * Parse an RSS 2.0 or Atom XML document into articles. Malformed XML yields [].
 * `fallbackSource` labels items that have no `<source>` (e.g. direct publisher feeds).
 */
export function parseFeedXml(xml: string, fallbackSource: string): Article[] {
  if (!xml || !xml.trim()) return [];
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) return [];

  const nodes: Element[] = [...doc.querySelectorAll("item")];
  if (nodes.length === 0) nodes.push(...doc.querySelectorAll("entry"));

  const out: Article[] = [];
  for (const item of nodes) {
    const rawTitle = textOf(item, ["title"]);
    const title = stripHtml(rawTitle);
    if (!title) continue;
    const url = linkOf(item).trim();
    if (!isHttpUrl(url)) continue;
    const source = stripHtml(textOf(item, ["source"])) || fallbackSource;
    const publishedAt = toIsoDate(
      textOf(item, ["pubDate", "published", "updated", "dc\\:date"]),
    );
    const descriptionRaw = textOf(item, ["description", "summary", "content"]);
    const description = stripHtml(descriptionRaw) || undefined;
    out.push({
      title,
      url,
      source,
      publishedAt,
      ...(description ? { description } : {}),
    });
  }
  return out;
}

/** Remove a trailing " - Publisher" suffix that Google News appends to titles. */
export function stripSourceSuffix(title: string, source: string): string {
  if (!source) return title;
  const suffix = ` - ${source}`;
  return title.endsWith(suffix) ? title.slice(0, -suffix.length).trim() : title;
}
