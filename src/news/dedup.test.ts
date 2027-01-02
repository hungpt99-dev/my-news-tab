import { describe, expect, it } from "vitest";
import { canonicalUrl, dedupeArticles, normalizeTitle, sortNewestFirst } from "./dedup";
import type { Article } from "../types/news";

const article = (over: Partial<Article>): Article => ({
  title: "Title",
  url: "https://example.com/a",
  source: "Src",
  publishedAt: "2027-01-01T00:00:00.000Z",
  ...over,
});

describe("canonicalUrl", () => {
  it("strips tracking parameters, fragments and trailing slashes", () => {
    expect(canonicalUrl("https://Example.com/path/?utm_source=x&utm_medium=y&id=7#frag")).toBe(
      "https://example.com/path?id=7",
    );
    expect(canonicalUrl("https://example.com/")).toBe("https://example.com/");
    expect(canonicalUrl("https://example.com:443/a/")).toBe("https://example.com/a");
  });

  it("handles invalid and placeholder URLs", () => {
    expect(canonicalUrl("#")).toBe("");
    expect(canonicalUrl("not a url")).toBe("not a url");
  });
});

describe("normalizeTitle", () => {
  it("ignores punctuation, case, width and accents are preserved as distinct letters", () => {
    expect(normalizeTitle("  Hello,   WORLD!! ")).toBe("hello world");
    expect(normalizeTitle("Tổng thống nói")).not.toBe(normalizeTitle("Tong thong noi"));
    expect(normalizeTitle("ＡＩ news")).toBe("ai news");
  });
});

describe("dedupeArticles", () => {
  it("dedupes by canonical URL and keeps the newest publish date and richest description", () => {
    const older = article({
      url: "https://example.com/story?utm_source=a",
      description: "short",
      publishedAt: "2027-01-01T00:00:00.000Z",
    });
    const newer = article({
      url: "https://example.com/story",
      description: "a much longer description",
      publishedAt: "2027-01-02T00:00:00.000Z",
      source: "Other",
    });
    const result = dedupeArticles([older, newer]);
    expect(result).toHaveLength(1);
    expect(result[0].publishedAt).toBe("2027-01-02T00:00:00.000Z");
    expect(result[0].description).toBe("a much longer description");
  });

  it("dedupes across sources by normalized title", () => {
    const a = article({ title: "Big Story!", url: "https://a.example/1", source: "A" });
    const b = article({ title: "  big story  ", url: "https://b.example/2", source: "B" });
    const result = dedupeArticles([a, b]);
    expect(result).toHaveLength(1);
    expect(result[0].source).toBe("A");
  });

  it("keeps the duplicate copy that carries an image", () => {
    const withImage = article({ title: "Photo story", url: "https://example.com/photo", imageUrl: "https://cdn.example.com/p.jpg" });
    const withoutImage = article({ title: "Photo story", url: "https://example.com/photo?utm_source=x" });
    const [merged] = dedupeArticles([withoutImage, withImage]);
    expect(merged.imageUrl).toBe("https://cdn.example.com/p.jpg");
    const [mergedReverse] = dedupeArticles([withImage, withoutImage]);
    expect(mergedReverse.imageUrl).toBe("https://cdn.example.com/p.jpg");
  });

  it("drops empty titles and handles placeholder URLs", () => {
    const result = dedupeArticles([
      article({ title: "   " }),
      article({ title: "Real", url: "#", source: "S" }),
    ]);
    expect(result).toHaveLength(1);
    expect(result[0].title).toBe("Real");
  });
});

describe("sortNewestFirst", () => {
  it("sorts by publish date descending with invalid dates last and stable ties", () => {
    const list = [
      article({ title: "old", publishedAt: "2027-01-01T00:00:00.000Z" }),
      article({ title: "undated", publishedAt: "" }),
      article({ title: "new", publishedAt: "2027-01-03T00:00:00.000Z" }),
      article({ title: "tie-1", publishedAt: "2027-01-02T00:00:00.000Z" }),
      article({ title: "tie-2", publishedAt: "2027-01-02T00:00:00.000Z" }),
      article({ title: "invalid", publishedAt: "not-a-date" }),
    ];
    expect(sortNewestFirst(list).map((a) => a.title)).toEqual([
      "new",
      "tie-1",
      "tie-2",
      "old",
      "undated",
      "invalid",
    ]);
  });

  it("does not mutate the input array", () => {
    const list = [article({ title: "a", publishedAt: "" }), article({ title: "b", publishedAt: "2027-01-01T00:00:00Z" })];
    sortNewestFirst(list);
    expect(list.map((a) => a.title)).toEqual(["a", "b"]);
  });
});
