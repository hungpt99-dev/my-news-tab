import { beforeEach, describe, expect, it } from "vitest";
import { getApiKey, saveApiKey } from "../ai/settings";
import { getReaderSnapshot, replaceReaderStores, addTopic, setSummary, saveArticle } from "../storage/readerStore";
import { MAX_EXPORT_BYTES, applyImport, exportData, parseExportFile } from "./dataTransfer";

const validBundle = {
  app: "my-news-tab",
  v: 2,
  exportedAt: "2027-01-02T00:00:00.000Z",
  topicFeeds: [
    { id: "t1", title: "Công nghệ", query: "công nghệ", language: "vi", region: "VN", createdAt: 100 },
  ],
  savedArticles: [
    { id: "https://example.com/a", title: "A", url: "https://example.com/a", source: "Src", savedAt: 123 },
  ],
  readArticles: ["https://example.com/a"],
  articleSummaries: { "https://example.com/a": "Short summary" },
  filters: { t1: { readFilter: "unread", sourceFilter: ["Src"], sortBy: "source" } },
  settings: { language: "ja", region: "JP", fontScale: "large", hour12: false, timeZone: "UTC", onboarded: true },
};

beforeEach(() => {
  replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
});

describe("parseExportFile", () => {
  it("accepts a valid bundle and copies only whitelisted fields", () => {
    const raw = { ...validBundle, apiKeys: { gemini: "SECRET_KEY" }, unknownWidget: { type: "stocks" } };
    const { bundle, error } = parseExportFile(JSON.stringify(raw));
    expect(error).toBeUndefined();
    expect(bundle).toBeDefined();
    expect(bundle!.topicFeeds).toHaveLength(1);
    expect(bundle!.settings.language).toBe("ja");
    expect(JSON.stringify(bundle)).not.toContain("SECRET_KEY");
    expect(Object.keys(bundle!)).not.toContain("apiKeys");
  });

  it("rejects invalid JSON, non-objects, wrong app and unsupported versions", () => {
    expect(parseExportFile("{nope").error).toBe("invalid_json");
    expect(parseExportFile("[]").error).toBe("not_object");
    expect(parseExportFile('"text"').error).toBe("not_object");
    expect(parseExportFile(JSON.stringify({ ...validBundle, app: "other" })).error).toBe("wrong_app");
    expect(parseExportFile(JSON.stringify({ ...validBundle, v: 99 })).error).toBe("unsupported_version");
    expect(parseExportFile(JSON.stringify({ ...validBundle, v: "2" })).error).toBe("unsupported_version");
  });

  it("rejects malformed nested data", () => {
    const bad = (patch: Record<string, unknown>) => parseExportFile(JSON.stringify({ ...validBundle, ...patch })).error;
    expect(bad({ topicFeeds: "nope" })).toBe("invalid_data");
    expect(bad({ topicFeeds: [{ id: 1 }] })).toBe("invalid_data");
    expect(bad({ topicFeeds: [{ id: "x", title: "x", query: "", language: "xx", region: "US" }] })).toBe("invalid_data");
    expect(bad({ topicFeeds: [{ id: "x", title: "x", query: "", language: "en", region: "ZZ" }] })).toBe("invalid_data");
    expect(bad({ savedArticles: [{ id: "x", title: 5, url: "u" }] })).toBe("invalid_data");
    expect(bad({ savedArticles: "nope" })).toBe("invalid_data");
    expect(bad({ readArticles: [5] })).toBe("invalid_data");
    expect(bad({ readArticles: "x" })).toBe("invalid_data");
    expect(bad({ articleSummaries: { a: 5 } })).toBe("invalid_data");
    expect(bad({ articleSummaries: [] })).toBe("invalid_data");
    expect(bad({ filters: { f: "bad" } })).toBe("invalid_data");
    expect(bad({ settings: "bad" })).toBe("invalid_data");
    expect(bad({ topicFeeds: Array.from({ length: 101 }, (_, i) => ({ ...validBundle.topicFeeds[0], id: `t${i}` })) })).toBe(
      "invalid_data",
    );
  });

  it("rejects saved articles with non-http(s) URLs", () => {
    const badUrl = (url: string) =>
      parseExportFile(
        JSON.stringify({ ...validBundle, savedArticles: [{ id: "x", title: "X", url, source: "S", savedAt: 1 }] }),
      ).error;
    expect(badUrl("javascript:alert(1)")).toBe("invalid_data");
    expect(badUrl("ftp://example.com/file")).toBe("invalid_data");
    expect(badUrl("/relative")).toBe("invalid_data");
    expect(badUrl("https://example.com/ok")).toBeUndefined();
  });

  it("round-trips followed topic plans and keeps legacy topics", () => {
    const raw = {
      ...validBundle,
      topicFeeds: [
        { id: "legacy", title: "Old topic", query: "công nghệ", language: "vi", region: "VN", createdAt: 1 },
        {
          id: "plan",
          title: "Giá vàng hôm nay",
          query: "giá vàng",
          language: "vi",
          region: "VN",
          createdAt: 2,
          keywords: { vi: ["giá vàng"], en: ["gold price"] },
          timeRange: "day",
        },
      ],
    };
    const parsed = parseExportFile(JSON.stringify(raw));
    expect(parsed.error).toBeUndefined();
    expect(parsed.bundle!.topicFeeds[0]).not.toHaveProperty("keywords");
    expect(parsed.bundle!.topicFeeds[1]).toMatchObject({
      title: "Giá vàng hôm nay",
      query: "giá vàng",
      keywords: { vi: ["giá vàng"], en: ["gold price"] },
      timeRange: "day",
    });
  });

  it("keeps HTTPS saved image URLs and drops insecure image URLs on import", () => {
    const raw = {
      ...validBundle,
      savedArticles: [
        {
          id: "https://example.com/with-image",
          title: "With image",
          url: "https://example.com/with-image",
          source: "Src",
          imageUrl: "https://cdn.example.com/photo.jpg",
          savedAt: 1,
        },
        {
          id: "https://example.com/bad-image",
          title: "Bad image",
          url: "https://example.com/bad-image",
          source: "Src",
          imageUrl: "http://cdn.example.com/photo.jpg",
          savedAt: 2,
        },
      ],
    };
    const parsed = parseExportFile(JSON.stringify(raw));
    expect(parsed.error).toBeUndefined();
    expect(parsed.bundle!.savedArticles[0].imageUrl).toBe("https://cdn.example.com/photo.jpg");
    expect(parsed.bundle!.savedArticles[1].imageUrl).toBeUndefined();
  });

  it("round-trips theme and appearance settings and sanitizes imported custom CSS", () => {
    const raw = {
      ...validBundle,
      settings: {
        ...validBundle.settings,
        theme: "ocean",
        fontFamily: "serif",
        density: "compact",
        radius: 8,
        contentWidth: 1300,
        gridColumns: 3,
        view: "magazine",
        background: { type: "color", value: "#101820", dim: 50, blur: 0 },
        customColors: { background: "", surface: "#112233", text: "", accent: "#5eead4" },
        shortcuts: { commandPalette: "mod+p" },
        customCss: '@import "https://evil.example/x.css"; .card { color: red; background: url("https://evil.example/x.png"); }',
        showHeader: false,
      },
    };
    const parsed = parseExportFile(JSON.stringify(raw));
    expect(parsed.error).toBeUndefined();
    const settings = parsed.bundle!.settings;
    expect(settings).toMatchObject({
      theme: "ocean",
      fontFamily: "serif",
      density: "compact",
      radius: 8,
      contentWidth: 1300,
      gridColumns: 3,
      view: "magazine",
      background: { type: "color", value: "#101820", dim: 50, blur: 0 },
      customColors: { background: "", surface: "#112233", text: "", accent: "#5eead4" },
      showHeader: false,
    });
    expect(settings.shortcuts.commandPalette).toBe("mod+p");
    expect(settings.customCss).not.toContain("@import");
    expect(settings.customCss).not.toContain("evil.example");
    expect(settings.customCss).toContain("color: red");
  });

  it("rejects oversized files", () => {
    expect(parseExportFile("{" + " ".repeat(MAX_EXPORT_BYTES)).error).toBe("invalid_data");
  });

  it("sanitizes settings from untrusted input (unknown keys and bad values dropped)", () => {
    const { bundle } = parseExportFile(
      JSON.stringify({ ...validBundle, settings: { language: "xx", region: "ZZ", fontScale: "huge", extra: "x" } }),
    );
    expect(bundle!.settings.language).toBe("en");
    expect(bundle!.settings.fontScale).toBe("medium");
    expect(bundle!.settings).not.toHaveProperty("extra");
  });
});

describe("applyImport", () => {
  it("merges imported data with existing reader state", () => {
    addTopic({ id: "existing", title: "Existing", query: "existing", language: "en", region: "US", createdAt: 1 });
    saveArticle({ title: "Old", url: "https://example.com/old", source: "S", publishedAt: "" });
    const { bundle } = parseExportFile(JSON.stringify(validBundle));
    applyImport(bundle!);
    const snap = getReaderSnapshot();
    expect(snap.topicFeeds.map((f) => f.id).sort()).toEqual(["existing", "t1"]);
    expect(snap.savedItems).toHaveLength(2);
    expect(snap.readIds).toEqual(["https://example.com/a"]);
    expect(snap.summaries["https://example.com/a"]).toBe("Short summary");
    expect(snap.filters.t1.readFilter).toBe("unread");
  });

  it("does not import any API key fields", async () => {
    await saveApiKey("gemini", "SECRET_KEY");
    setSummary("x", "y");
    const raw = JSON.stringify({ ...validBundle, settings: { ...validBundle.settings }, keys: { gemini: "EVIL" } });
    const { bundle } = parseExportFile(raw);
    applyImport(bundle!);
    expect(exportData()).toBeDefined();
    expect(JSON.stringify(exportData())).not.toContain("SECRET_KEY");
    expect(JSON.stringify(exportData())).not.toContain("EVIL");
    expect(await getApiKey("gemini")).toBe("SECRET_KEY");
  });
});
