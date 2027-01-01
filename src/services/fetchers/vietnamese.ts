import type { NewsArticle, NewsData } from "../../types/widget";
import { isSafeHttpsUrl } from "../../ai/safety";
import { stripHtml } from "../../utils/html";

export const VIETNAMESE_FEEDS: { name: string; url: string }[] = [
  { name: "VnExpress", url: "https://vnexpress.net/rss/tin-moi-nhat.rss" },
  { name: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/tin-moi-nhat.rss" },
  { name: "Dân Trí", url: "https://dantri.com.vn/rss/home.rss" },
  { name: "Thanh Niên", url: "https://thanhnien.vn/rss/home.rss" },
  { name: "VietnamNet", url: "https://vietnamnet.vn/rss/home.rss" },
  { name: "Tiền Phong", url: "https://tienphong.vn/rss/home.rss" },
];

/** Preferred priority for Vietnamese prompts; remaining slots fall back to Google News. */
export const VIETNAMESE_PRIORITY = ["VnExpress", "Tuổi Trẻ", "Dân Trí"];

const MAX_PER_FEED = 8;

function parseRssItems(xml: string, sourceName: string): NewsArticle[] {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) return [];
  return [...doc.querySelectorAll("item")]
    .slice(0, MAX_PER_FEED)
    .map((item) => {
      const title = item.querySelector("title")?.textContent ?? "";
      const link = item.querySelector("link")?.textContent ?? "#";
      const pubDate = item.querySelector("pubDate")?.textContent ?? "";
      const parsed = pubDate ? new Date(pubDate) : null;
      const description = stripHtml(
        item.querySelector("description")?.textContent ?? item.querySelector("content")?.textContent ?? "",
      );
      return {
        title,
        url: link,
        source: sourceName,
        publishedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : "",
        description: description || undefined,
      };
    })
    .filter((a) => a.title);
}

async function fetchOne(feed: { name: string; url: string }, signal?: AbortSignal): Promise<NewsArticle[]> {
  if (!isSafeHttpsUrl(feed.url)) return [];
  try {
    const res = await fetch(feed.url, { signal });
    if (!res.ok) return [];
    const xml = await res.text();
    return parseRssItems(xml, feed.name);
  } catch {
    // Unreachable feed: skip silently and keep the others.
    return [];
  }
}

/** Google News RSS used to fill remaining Vietnamese slots. */
async function fetchGoogleNewsRss(
  query: string,
  limit: number,
  signal?: AbortSignal,
): Promise<NewsArticle[]> {
  if (!query.trim() || limit <= 0) return [];
  const url =
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}` +
    `&hl=vi&gl=VN&ceid=VN:vi`;
  if (!isSafeHttpsUrl(url)) return [];
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const xml = await res.text();
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (doc.querySelector("parsererror")) return [];
    return [...doc.querySelectorAll("item")]
      .slice(0, limit)
      .map((item) => {
        const rawTitle = item.querySelector("title")?.textContent ?? "";
        const source = item.querySelector("source")?.textContent ?? "Google News";
        const title =
          source && rawTitle.endsWith(` - ${source}`)
            ? rawTitle.slice(0, -(source.length + 3))
            : rawTitle;
        const pubDate = item.querySelector("pubDate")?.textContent ?? "";
        const parsed = pubDate ? new Date(pubDate) : null;
        const description = stripHtml(item.querySelector("description")?.textContent ?? "");
        return {
          title,
          url: item.querySelector("link")?.textContent ?? "#",
          source,
          publishedAt: parsed && !Number.isNaN(parsed.getTime()) ? parsed.toISOString() : "",
          description: description || undefined,
        };
      })
      .filter((a) => a.title);
  } catch {
    return [];
  }
}

export async function fetchVietnameseNews(
  preferredNames?: string[],
  limit = 20,
  signal?: AbortSignal,
  query?: string,
): Promise<NewsData> {
  const selected = preferredNames && preferredNames.length > 0
    ? VIETNAMESE_FEEDS.filter((f) => preferredNames.includes(f.name))
    : [];
  const targetFeeds = selected.length > 0 ? selected : VIETNAMESE_FEEDS;

  const results = await Promise.all(targetFeeds.map((f) => fetchOne(f, signal)));
  const articles: NewsArticle[] = [];
  const seen = new Set<string>();

  for (const list of results) {
    for (const a of list) {
      if (seen.has(a.url)) continue;
      seen.add(a.url);
      articles.push(a);
      if (articles.length >= limit) break;
    }
    if (articles.length >= limit) break;
  }

  // Fill remaining slots from Google News when Vietnamese feeds are short.
  if (articles.length < limit && query && query.trim()) {
    const extra = await fetchGoogleNewsRss(query, limit - articles.length, signal);
    for (const a of extra) {
      if (seen.has(a.url)) continue;
      seen.add(a.url);
      articles.push(a);
      if (articles.length >= limit) break;
    }
  }

  return { kind: "news", articles };
}