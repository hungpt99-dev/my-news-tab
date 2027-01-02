import { describe, expect, it } from "vitest";
import type { Article } from "../types/news";
import { filterByTimeRange, matchArticlesByKeywords, tokenizeQuery } from "./keywords";

const article = (title: string, publishedAt = "2027-01-02T00:00:00.000Z", id = title): Article => ({
  title,
  url: `https://example.com/${encodeURIComponent(id)}`,
  source: "Test",
  publishedAt,
  description: "",
});

describe("tokenizeQuery", () => {
  it("folds Vietnamese diacritics and drops stop words", () => {
    expect(tokenizeQuery("tin tức công nghệ của Việt Nam")).toEqual(
      expect.arrayContaining(["cong", "nghe", "viet", "nam"]),
    );
    expect(tokenizeQuery("tin tức công nghệ của Việt Nam")).not.toContain("cua");
  });

  it("segments Japanese text without spaces into matching units", () => {
    const tokens = tokenizeQuery("人工知能規制");
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens).not.toContain("人工知能規制");
  });
});

describe("matchArticlesByKeywords", () => {
  it("matches tokens across diacritics and stop words instead of the whole query string", () => {
    const arts = [
      article("Công nghệ mới trong tuần"),
      article("Giá vàng hôm nay"),
      article("Thể thao Việt Nam"),
    ];
    const matched = matchArticlesByKeywords(arts, ["tin tức công nghệ của Việt Nam"]);
    expect(matched.map((a) => a.title)).toContain("Công nghệ mới trong tuần");
    expect(matched[0].title).toBe("Công nghệ mới trong tuần");
  });

  it("handles Japanese queries without spaces", () => {
    const arts = [article("人工知能の規制が強化される"), article("スポーツ速報")];
    const matched = matchArticlesByKeywords(arts, ["人工知能規制"]);
    expect(matched.map((a) => a.title)).toEqual(["人工知能の規制が強化される"]);
  });

  it("ranks by match count", () => {
    const arts = [
      article("Công nghệ và thể thao"),
      article("Công nghệ mới"),
      article("Giá vàng"),
    ];
    const matched = matchArticlesByKeywords(arts, ["công nghệ thể thao"]);
    expect(matched.map((a) => a.title)).toEqual(["Công nghệ và thể thao", "Công nghệ mới"]);
  });

  it("returns [] when there are no meaningful tokens", () => {
    expect(matchArticlesByKeywords([article("Tin tức")], ["the and of"])).toEqual([]);
  });
});

describe("filterByTimeRange", () => {
  const now = Date.parse("2027-01-01T12:00:00.000Z");

  it("keeps only recent dated articles for finite ranges and undated articles", () => {
    const arts = [
      article("Recent", "2027-01-01T00:00:00.000Z"),
      article("Old", "2026-12-30T00:00:00.000Z"),
      article("Undated", ""),
    ];
    expect(filterByTimeRange(arts, "day", now).map((a) => a.title)).toEqual(["Recent", "Undated"]);
    expect(filterByTimeRange(arts, "week", now).map((a) => a.title)).toEqual(["Recent", "Old", "Undated"]);
    expect(filterByTimeRange(arts, "any", now).map((a) => a.title)).toEqual(["Recent", "Old", "Undated"]);
  });
});
