import { describe, expect, it } from "vitest";
import type { Article } from "../types/news";
import { enrichArticleImages, extractOgImage } from "./ogImage";

function article(url: string): Article {
  return { title: "Story", url, source: "Example", publishedAt: "" };
}

describe("extractOgImage", () => {
  it("reads og:image and resolves relative URLs against the page", () => {
    const html = `<html><head>
      <meta name="twitter:card" content="summary_large_image">
      <meta property="og:image" content="/images/hero.jpg">
    </head><body></body></html>`;
    expect(extractOgImage(html, "https://example.com/news/a")).toBe("https://example.com/images/hero.jpg");
  });

  it("rejects HTTP images, tracking pixels and missing metadata", () => {
    expect(
      extractOgImage('<meta property="og:image" content="http://example.com/a.jpg">', "https://example.com/"),
    ).toBeUndefined();
    expect(
      extractOgImage('<meta property="og:image" content="https://cdn.example.com/pixel.gif">', "https://example.com/"),
    ).toBeUndefined();
    expect(extractOgImage("<html><head><title>x</title></head></html>")).toBeUndefined();
  });
});

describe("enrichArticleImages", () => {
  it("fetches og:image with at most four concurrent requests and caches results", async () => {
    const html = '<html><head><meta property="og:image" content="https://cdn.example.com/og.jpg"></head></html>';
    let active = 0;
    let maxActive = 0;
    let calls = 0;
    const fetcher = (async () => {
      calls++;
      active++;
      maxActive = Math.max(maxActive, active);
      // Yield one microtask so concurrent workers overlap deterministically.
      await Promise.resolve();
      active--;
      return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
    }) as unknown as typeof fetch;

    const articles = Array.from({ length: 10 }, (_, i) => article(`https://example.com/story-${i}`));
    const enriched = await enrichArticleImages(articles, { fetcher });
    expect(calls).toBe(10);
    expect(maxActive).toBeLessThanOrEqual(4);
    expect(enriched.every((a) => a.imageUrl === "https://cdn.example.com/og.jpg")).toBe(true);

    // Second pass restores images from the cache without any new request.
    const cached = await enrichArticleImages(articles, { fetcher });
    expect(calls).toBe(10);
    expect(cached.every((a) => a.imageUrl === "https://cdn.example.com/og.jpg")).toBe(true);
  });

  it("skips Google News redirect links", async () => {
    let calls = 0;
    const fetcher = (async () => {
      calls++;
      return new Response("", { status: 200 });
    }) as unknown as typeof fetch;
    const articles = [article("https://news.google.com/rss/articles/abc")];
    const result = await enrichArticleImages(articles, { fetcher });
    expect(calls).toBe(0);
    expect(result[0].imageUrl).toBeUndefined();
  });
});
