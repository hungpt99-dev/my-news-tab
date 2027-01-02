import { beforeEach, describe, expect, it } from "vitest";
import { addTopic, getReaderSnapshot, replaceReaderStores, reorderTopics, sanitizeTopicFeed, updateTopic } from "./readerStore";

beforeEach(() => {
  replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
});

describe("topic feeds", () => {
  it("loads legacy topics without plan fields and accepts de/fr content languages", () => {
    expect(sanitizeTopicFeed({ id: "t", title: "Old", query: "công nghệ", language: "vi", region: "VN" })).toMatchObject({
      id: "t",
      title: "Old",
      query: "công nghệ",
      language: "vi",
      region: "VN",
    });
    expect(sanitizeTopicFeed({ id: "de", title: "AI", query: "KI", language: "de", region: "DE" })?.language).toBe("de");
    expect(sanitizeTopicFeed({ id: "bad", title: "x", query: "x", keywords: { nope: ["x"] } })).toBeNull();
  });

  it("clears a followed plan when the query is edited but keeps it on title-only edits", () => {
    addTopic({
      id: "plan",
      title: "Gold",
      query: "giá vàng",
      language: "vi",
      region: "VN",
      createdAt: 1,
      keywords: { vi: ["giá vàng"], en: ["gold price"] },
      timeRange: "day",
    });
    updateTopic("plan", { title: "Gold price" });
    expect(getReaderSnapshot().topicFeeds[0].keywords).toEqual({ vi: ["giá vàng"], en: ["gold price"] });
    updateTopic("plan", { query: "bạc" });
    expect(getReaderSnapshot().topicFeeds[0].keywords).toBeUndefined();
    expect(getReaderSnapshot().topicFeeds[0].timeRange).toBeUndefined();
    expect(getReaderSnapshot().topicFeeds[0].query).toBe("bạc");
  });

  it("reorders topics and sanitizes per-topic appearance fields", () => {
    addTopic({ id: "a", title: "A", query: "a", language: "en", region: "US", createdAt: 1 });
    addTopic({ id: "b", title: "B", query: "b", language: "en", region: "US", createdAt: 2 });
    addTopic({ id: "c", title: "C", query: "c", language: "en", region: "US", createdAt: 3 });
    reorderTopics(["c", "a"]);
    expect(getReaderSnapshot().topicFeeds.map((f) => f.id)).toEqual(["c", "a", "b"]);

    const feed = sanitizeTopicFeed({
      id: "styled",
      title: "Styled",
      query: "styled",
      language: "en",
      region: "US",
      view: "magazine",
      columns: 3,
      storyCount: 99,
      accentColor: "#ff8800",
      showImages: false,
    });
    expect(feed).toMatchObject({
      view: "magazine",
      columns: 3,
      storyCount: 30,
      accentColor: "#ff8800",
      showImages: false,
    });
    const invalid = sanitizeTopicFeed({
      id: "bad",
      title: "Bad",
      query: "bad",
      language: "en",
      region: "US",
      view: "nope",
      columns: 8,
      accentColor: "red",
    });
    expect(invalid).not.toHaveProperty("view");
    expect(invalid).not.toHaveProperty("columns");
    expect(invalid).not.toHaveProperty("accentColor");
  });
});
