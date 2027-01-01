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

function parseRssItems(xml: string, sourceName: string): NewsArticle[] | null {
  try {
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (doc.querySelector("parsererror")) return null;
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
  } catch {
    return null;
  }
}

interface FeedResult {
  articles: NewsArticle[];
  failed: boolean;
}

async function fetchOne(feed: { name: string; url: string }, signal?: AbortSignal): Promise<FeedResult> {
  if (!isSafeHttpsUrl(feed.url)) return { articles: [], failed: true };
  try {
    const res = await fetch(feed.url, { signal });
    if (!res.ok) return { articles: [], failed: true };
    const xml = await res.text();
    const parsed = parseRssItems(xml, feed.name);
    // An unreachable or malformed feed is skipped so the others can still render.
    return parsed === null ? { articles: [], failed: true } : { articles: parsed, failed: false };
  } catch {
    return { articles: [], failed: true };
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
  let failedCount = 0;

  for (const result of results) {
    if (result.failed) failedCount++;
    for (const a of result.articles) {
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

  // Individual unreachable feeds are skipped silently, but if every Vietnamese
  // feed failed and Google filled nothing, surface an error so the widget can
  // keep showing stale cached data (or its inline retry state) instead of
  // overwriting a good cache with an empty list.
  if (articles.length === 0 && targetFeeds.length > 0 && failedCount === targetFeeds.length) {
    throw new Error("Vietnamese news feeds are unreachable");
  }

  return { kind: "news", articles };
}