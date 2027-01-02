import { beforeEach, describe, expect, it } from "vitest";
import { addTopic, getReaderSnapshot, replaceReaderStores, sanitizeTopicFeed, updateTopic } from "./readerStore";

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
});
