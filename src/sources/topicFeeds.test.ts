import { describe, expect, it } from "vitest";
import type { ContentLanguage } from "../i18n";
import { PACKS } from "./packs";
import { TOPIC_FEEDS, allTopicFeedOrigins, topicFeedsFor, topicPublisherSourcesFor } from "./topicFeeds";
import { TOPICS } from "./types";

const keyOf = (region: string, language: string) => `${region}:${language}`;

describe("preset topic publisher feeds", () => {
  it("defines own HTTPS feeds for every topic in every region/language combination", () => {
    for (const pack of PACKS) {
      const key = keyOf(pack.region, pack.language);
      expect(TOPIC_FEEDS[key], key).toBeDefined();
    }
    expect(TOPIC_FEEDS["CA:fr"]).toBeDefined();

    for (const key of Object.keys(TOPIC_FEEDS)) {
      const [region, language] = key.split(":") as [string, ContentLanguage];
      for (const topic of TOPICS) {
        const feeds = topicFeedsFor(region, language, topic.id);
        expect(feeds.length, `${key}/${topic.id}`).toBeGreaterThan(0);
        for (const feed of feeds) {
          expect(feed.url).toMatch(/^https:\/\//);
          expect(feed.id).toBeTruthy();
          expect(feed.name).toBeTruthy();
        }
        expect(new Set(feeds.map((f) => f.id)).size).toBe(feeds.length);
      }
    }
  });

  it("deduplicates publisher sources for custom topic matching and exposes HTTPS origins", () => {
    const us = topicPublisherSourcesFor("US", "en");
    expect(us.length).toBeGreaterThanOrEqual(10);
    expect(new Set(us.map((s) => s.url)).size).toBe(us.length);
    expect(topicPublisherSourcesFor("US", "vi")).toEqual([]);
    for (const origin of allTopicFeedOrigins()) expect(origin).toMatch(/^https:\/\/[^/]+\/\*$/);
  });
});
