import { afterEach, describe, expect, it, vi } from "vitest";
import { installChromeStorageMock, installFetchMock, rssXml, textResponse } from "../test/helpers";
import { fetchRegionalNews } from "./fetchRegionalNews";

const VNEXPRESS_URL = "https://vnexpress.net/rss/tin-moi-nhat.rss";

function installFeeds(packItems: Parameters<typeof rssXml>[0], googleItems: Parameters<typeof rssXml>[0] = []) {
  installChromeStorageMock();
  return installFetchMock((url) => {
    if (url === VNEXPRESS_URL) return textResponse(rssXml(packItems));
    if (url.startsWith("https://news.google.com/rss")) return textResponse(rssXml(googleItems));
    return textResponse(rssXml([]));
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchRegionalNews pack keyword matching and time ranges", () => {
  it("matches diacritic-folded tokens with stop words instead of the whole query", async () => {
    installFeeds([
      {
        title: "Công nghệ mới trong tuần",
        link: "https://vnexpress.net/cong-nghe",
        pubDate: "Sat, 02 Jan 2027 08:00:00 GMT",
      },
    ]);
    const articles = await fetchRegionalNews({
      query: "tin tức công nghệ của Việt Nam",
      language: "vi",
      region: "VN",
    });
    expect(articles.map((a) => a.url)).toContain("https://vnexpress.net/cong-nghe");
  });

  it("matches Japanese text without spaces", async () => {
    installFeeds([
      {
        title: "人工知能の規制が強化される",
        link: "https://vnexpress.net/jp-ai",
        pubDate: "Sat, 02 Jan 2027 08:00:00 GMT",
      },
    ]);
    const articles = await fetchRegionalNews({
      query: "人工知能規制",
      language: "ja",
      languages: ["ja", "vi"],
      region: "VN",
    });
    expect(articles.map((a) => a.url)).toContain("https://vnexpress.net/jp-ai");
  });

  it("applies timeRange to source-pack articles", async () => {
    installFeeds([
      {
        title: "Công nghệ cũ",
        link: "https://vnexpress.net/old",
        pubDate: "Mon, 01 Jan 2024 08:00:00 GMT",
      },
      {
        title: "Công nghệ mới",
        link: "https://vnexpress.net/new",
        pubDate: new Date().toUTCString(),
      },
    ]);
    const articles = await fetchRegionalNews({
      query: "công nghệ",
      language: "vi",
      region: "VN",
      timeRange: "day",
    });
    expect(articles.map((a) => a.url)).toEqual(["https://vnexpress.net/new"]);
  });
});

describe("preset topic publisher feeds", () => {
  it("uses the topic category feed with images without calling Google News when it has enough stories", async () => {
    installChromeStorageMock();
    const items = Array.from({ length: 7 }, (_, i) => ({
      title: `Tech ${i}`,
      link: `https://example.com/tech-${i}`,
      pubDate: new Date(Date.UTC(2027, 0, 2, i)).toUTCString(),
      image: `https://cdn.example.com/tech-${i}.jpg`,
    }));
    const calls = installFetchMock((url) => {
      if (url === "https://feeds.npr.org/1019/rss.xml") return textResponse(rssXml(items));
      if (url.startsWith("https://news.google.com/rss")) return textResponse(rssXml([]));
      return textResponse(rssXml([]));
    });
    const articles = await fetchRegionalNews({
      query: "technology",
      language: "en",
      region: "US",
      topicId: "technology",
    });
    expect(articles).toHaveLength(7);
    expect(articles[0].imageUrl).toMatch(/^https:\/\/cdn\.example\.com\//);
    expect(calls.map((c) => c.url)).toContain("https://feeds.npr.org/1019/rss.xml");
    expect(calls.some((c) => c.url.startsWith("https://news.google.com/rss"))).toBe(false);
  });

  it("falls back to Google News when the topic publisher feeds are unavailable", async () => {
    installChromeStorageMock();
    const googleItems = [
      {
        title: "Fallback story - Example",
        link: "https://news.google.com/rss/articles/1",
        source: "Example",
        pubDate: new Date(Date.UTC(2027, 0, 2)).toUTCString(),
      },
    ];
    const calls = installFetchMock((url) => {
      if (url.startsWith("https://news.google.com/rss")) return textResponse(rssXml(googleItems));
      return textResponse(rssXml([]));
    });
    const articles = await fetchRegionalNews({
      query: "technology",
      language: "en",
      region: "US",
      topicId: "technology",
    });
    expect(articles.map((a) => a.url)).toContain("https://news.google.com/rss/articles/1");
    expect(calls.some((c) => c.url.startsWith("https://news.google.com/rss"))).toBe(true);
  });
});

describe("fetchRegionalNews news languages", () => {
  it("includes the Vietnamese pack when VN is selected with an English UI language and vi news language", async () => {
    installFeeds([
      {
        title: "Tin Việt Nam mới",
        link: "https://vnexpress.net/vn-news",
        pubDate: "Sat, 02 Jan 2027 08:00:00 GMT",
      },
    ]);
    const query = { query: "", language: "en", region: "VN", languages: ["vi"] };
    const articles = await fetchRegionalNews(query as Parameters<typeof fetchRegionalNews>[0]);
    expect(articles.map((a) => a.url)).toContain("https://vnexpress.net/vn-news");
  });
});
