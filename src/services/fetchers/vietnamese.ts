import type { NewsArticle, NewsData } from "../../types/widget";
import { stripHtml } from "../../utils/html";

export const VIETNAMESE_FEEDS: { name: string; url: string }[] = [
  { name: "VnExpress", url: "https://vnexpress.net/rss/tin-moi-nhat.rss" },
  { name: "Tuổi Trẻ", url: "https://tuoitre.vn/rss/tin-moi-nhat.rss" },
  { name: "Dân Trí", url: "https://dantri.com.vn/rss/home.rss" },
  { name: "Thanh Niên", url: "https://thanhnien.vn/rss/home.rss" },
  { name: "VietnamNet", url: "https://vietnamnet.vn/rss/home.rss" },
  { name: "Tiền Phong", url: "https://tienphong.vn/rss/home.rss" },
];

export const VIETNAMESE_PRIORITY = ["VnExpress", "Tuổi Trẻ", "Dân Trí"];

async function fetchOne(feed: { name: string; url: string }, signal?: AbortSignal): Promise<NewsArticle[]> {
  try {
    const res = await fetch(feed.url, { signal });
    if (!res.ok) return [];
    const xml = await res.text();
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (doc.querySelector("parsererror")) return [];
    return [...doc.querySelectorAll("item")]
      .slice(0, 8)
      .map((item) => {
        const title = item.querySelector("title")?.textContent ?? "";
        const link = item.querySelector("link")?.textContent ?? "#";
        const pubDate = item.querySelector("pubDate")?.textContent ?? "";
        const parsed = pubDate ? new Date(pubDate) : null;
        const description = stripHtml(item.querySelector("description")?.textContent ?? "");
        return {
          title,
          url: link,
          source: feed.name,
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
): Promise<NewsData> {
  const feeds = preferredNames
    ? VIETNAMESE_FEEDS.filter((f) => preferredNames.includes(f.name))
    : VIETNAMESE_FEEDS;
  const targetFeeds = feeds.length ? feeds : VIETNAMESE_FEEDS;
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
  return { kind: "news", articles };
}