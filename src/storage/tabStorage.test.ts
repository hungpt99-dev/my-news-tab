import { describe, expect, it } from "vitest";
import { loadCache, saveCache } from "./tabStorage";

describe("feed cache eviction", () => {
  it("evicts the oldest feed caches so localStorage does not fill silently", () => {
    for (let i = 0; i < 30; i++) {
      window.localStorage.setItem(
        `mynews.cache.feed:old-${i}`,
        JSON.stringify({ v: 1, data: [{ title: `old ${i}` }], fetchedAt: 1000 + i }),
      );
    }
    window.localStorage.setItem("mynews.readArticles", JSON.stringify({ v: 1, ids: ["keep"] }));

    saveCache("feed:new", [{ title: "new" }]);

    const allKeys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k) allKeys.push(k);
    }
    const cacheKeys = allKeys.filter((k) => k.startsWith("mynews.cache."));
    expect(cacheKeys.length).toBeLessThanOrEqual(20);
    expect(cacheKeys).toContain("mynews.cache.feed:new");
    expect(cacheKeys).not.toContain("mynews.cache.feed:old-0");
    expect(window.localStorage.getItem("mynews.readArticles")).not.toBeNull();
    expect(loadCache("feed:new")?.data).toEqual([{ title: "new" }]);
  });
});
