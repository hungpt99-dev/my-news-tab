import type { NewsArticle, NewsData, NewsParams } from "../../types/widget";
import { isSafeHttpsUrl } from "../../ai/safety";
import { stripHtml } from "../../utils/html";
import { fetchVietnameseNews } from "./vietnamese";

async function parseRss(url: string, signal?: AbortSignal): Promise<NewsArticle[]> {
  if (!isSafeHttpsUrl(url)) return [];
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) return [];
    const xml = await res.text();
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    if (doc.querySelector("parsererror")) return [];
    return [...doc.querySelectorAll("item")]
      .slice(0, 8)
      .map((item) => {
        const title = item.querySelector("title")?.textContent ?? "";
        const link = item.querySelector("link")?.textContent ?? "#";
        const source = item.querySelector("source")?.textContent ?? new URL(url).hostname;
        const pubDate = item.querySelector("pubDate")?.textContent ?? "";
        const parsed = pubDate ? new Date(pubDate) : null;
        const description = stripHtml(item.querySelector("description")?.textContent ?? "");
        return {
          title,
          url: link,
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

export async function fetchNews(params: NewsParams, signal?: AbortSignal): Promise<NewsData> {
  if (params.sourceMode === "vietnamese") {
    return fetchVietnameseNews(params.viPreferred, 20, signal, params.query);
  }
  if (params.sourceMode === "rss" && params.rssFeeds?.length) {
    const results = await Promise.all(params.rssFeeds.map((u) => parseRss(u, signal)));
    const articles = results.flat().slice(0, 20);
    return { kind: "news", articles };
  }
  const url =
    `https://news.google.com/rss/search?q=${encodeURIComponent(params.query)}` +
    `&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`News request failed (${res.status})`);

  const xml = await res.text();
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  if (doc.querySelector("parsererror")) throw new Error("Couldn't parse news feed");

  const items = [...doc.querySelectorAll("item")].slice(0, 6).map((item) => {
    const rawTitle = item.querySelector("title")?.textContent ?? "";
    const source = item.querySelector("source")?.textContent ?? "";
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
  });

  return { kind: "news", articles: items.filter((a) => a.title) };
}