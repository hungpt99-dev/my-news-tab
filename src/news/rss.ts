import type { Article } from "../types/news";
import { stripHtml } from "../utils/html";
import { isTinyImageDimension, normalizeHttpsImageUrl } from "../utils/image";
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

/** Some feeds double-escape their CDATA markers; unwrap the literal marker text. */
function unwrapCdata(text: string): string {
  let value = text.trim();
  for (let i = 0; i < 2; i++) {
    if (value.startsWith("<![CDATA[") && value.endsWith("]]>")) {
      value = value.slice("<![CDATA[".length, -"]]>".length).trim();
    } else {
      break;
    }
  }
  return value;
}

function htmlFieldsOf(item: Element): string[] {
  const fields: string[] = [];
  for (const name of ["description", "summary", "content:encoded", "content"]) {
    for (const el of Array.from(item.getElementsByTagName(name))) {
      const ns = el.namespaceURI ?? "";
      if (ns.includes("search.yahoo.com/mrss") || ns.includes("rss/1.0/modules/content")) {
        // content:encoded is allowed; media:content is not HTML.
        if (name !== "content:encoded") continue;
      }
      const text = el.textContent?.trim();
      if (text) fields.push(unwrapCdata(text));
    }
  }
  return fields;
}

function attr(tag: string, name: string): string | undefined {
  const match = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3];
}

/** First usable <img> in a description/content HTML fragment. */
export function firstImageInHtml(html: string): string | undefined {
  if (!html) return undefined;
  const imgTags = html.match(/<img\b[^>]*>/gi) ?? [];
  for (const tag of imgTags) {
    if (isTinyImageDimension(attr(tag, "width"), attr(tag, "height"))) continue;
    const url = normalizeHttpsImageUrl(attr(tag, "src"));
    if (url) return url;
  }
  return undefined;
}

/** Find the lead image from media:content, media:thumbnail, enclosure or embedded HTML. */
export function imageFromItem(item: Element): string | undefined {
  for (const name of ["media:content", "media:thumbnail"]) {
    for (const el of Array.from(item.getElementsByTagName(name))) {
      const medium = el.getAttribute("medium")?.toLowerCase();
      const type = el.getAttribute("type")?.toLowerCase();
      if (medium && medium !== "image") continue;
      if (type && !type.startsWith("image/")) continue;
      if (isTinyImageDimension(el.getAttribute("width"), el.getAttribute("height"))) continue;
      const url = normalizeHttpsImageUrl(el.getAttribute("url"));
      if (url) return url;
    }
  }

  for (const el of Array.from(item.getElementsByTagName("enclosure"))) {
    const type = el.getAttribute("type")?.toLowerCase() ?? "";
    const rawUrl = el.getAttribute("url") ?? "";
    const looksImage = type.startsWith("image/") || (!type && /\.(?:jpe?g|png|webp|gif|avif)(?:\?|$)/i.test(rawUrl));
    if (!looksImage) continue;
    if (isTinyImageDimension(el.getAttribute("width"), el.getAttribute("height"))) continue;
    const url = normalizeHttpsImageUrl(rawUrl);
    if (url) return url;
  }

  // Atom enclosures: <link rel="enclosure" type="image/jpeg" href="...">
  for (const el of Array.from(item.getElementsByTagName("link"))) {
    if (el.getAttribute("rel") !== "enclosure") continue;
    const type = el.getAttribute("type")?.toLowerCase() ?? "";
    if (type && !type.startsWith("image/")) continue;
    const url = normalizeHttpsImageUrl(el.getAttribute("href"));
    if (url) return url;
  }

  for (const html of htmlFieldsOf(item)) {
    const image = firstImageInHtml(html);
    if (image) return image;
  }
  return undefined;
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
    const title = stripHtml(unwrapCdata(rawTitle));
    if (!title) continue;
    const url = linkOf(item).trim();
    if (!isHttpUrl(url)) continue;
    const source = stripHtml(unwrapCdata(textOf(item, ["source"]))) || fallbackSource;
    const publishedAt = toIsoDate(textOf(item, ["pubDate", "published", "updated", "dc\\:date"]));
    const descriptionRaw = htmlFieldsOf(item)[0] ?? "";
    const description = stripHtml(descriptionRaw) || undefined;
    const imageUrl = imageFromItem(item);
    out.push({
      title,
      url,
      source,
      publishedAt,
      ...(description ? { description } : {}),
      ...(imageUrl ? { imageUrl } : {}),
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
