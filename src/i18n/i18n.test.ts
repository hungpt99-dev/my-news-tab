import { describe, expect, it } from "vitest";
import { SUPPORTED_LANGUAGES, createTranslator, detectRegion, interpolate, isLanguage, translate } from "./index";
import { en } from "./en";
import { vi } from "./vi";
import { es } from "./es";
import { ja } from "./ja";
import { buildGoogleNewsUrl } from "../news/googleNews";
import { PACKS, getPack, packOrigins } from "../sources/packs";
import { TOPICS, topicQuery } from "../sources/types";

describe("i18n dictionaries", () => {
  it("has identical key sets across all locales", () => {
    const enKeys = Object.keys(en).sort();
    for (const lang of SUPPORTED_LANGUAGES) {
      const dict = { en, vi, es, ja }[lang];
      expect(Object.keys(dict).sort(), lang).toEqual(enKeys);
      for (const key of enKeys) {
        expect(typeof dict[key as keyof typeof en], `${lang}:${key}`).toBe("string");
        expect(dict[key as keyof typeof en].length, `${lang}:${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("interpolates variables and leaves unknown placeholders untouched", () => {
    expect(interpolate("{count} items at {time}", { count: 3, time: "now" })).toBe("3 items at now");
    expect(interpolate("{missing}", {})).toBe("{missing}");
    expect(translate("vi", "time.minutesAgo", { count: 5 })).toBe("5 phút trước");
    expect(translate("ja", "article.today")).toBe("今日");
  });

  it("falls back cleanly for unknown keys at runtime", () => {
    const t = createTranslator("es");
    expect(t("nav.feed")).toBe("Fuentes");
    // @ts-expect-error runtime fallback check
    expect(t("does.not.exist")).toBe("does.not.exist");
  });

  it("validates language tags and derives regions", () => {
    expect(isLanguage("vi")).toBe(true);
    expect(isLanguage("fr")).toBe(false);
    expect(detectRegion("ja")).toBeTruthy();
    expect(detectRegion("vi")).toMatch(/^[A-Z]{2}$/);
  });
});

describe("Google News locale parameters", () => {
  it("builds localized URLs from language/region instead of hardcoded en-US/US", () => {
    const vn = buildGoogleNewsUrl({ query: "công nghệ", language: "vi", region: "VN" });
    expect(vn).toContain("hl=vi");
    expect(vn).toContain("gl=VN");
    expect(vn).toContain("ceid=VN%3Avi");
    expect(vn).not.toContain("hl=en-US");

    const jp = buildGoogleNewsUrl({ query: "", language: "ja", region: "JP" });
    expect(jp).toContain("hl=ja");
    expect(jp).toContain("gl=JP");

    const de = buildGoogleNewsUrl({ query: "ai", language: "en", region: "DE" });
    // No English edition for Germany: falls back to the English home edition, language unchanged.
    expect(de).toContain("gl=US");
    expect(de).toContain("hl=en-US");
    expect(de).toContain("ceid=US%3Aen");
  });

  it("maps time ranges to Google News when: operators", () => {
    expect(buildGoogleNewsUrl({ query: "x", language: "en", region: "US", timeRange: "day" })).toContain(
      encodeURIComponent("x when:1d"),
    );
    expect(buildGoogleNewsUrl({ query: "x", language: "en", region: "US", timeRange: "week" })).toContain(
      encodeURIComponent("x when:7d"),
    );
    expect(buildGoogleNewsUrl({ query: "x", language: "en", region: "US", timeRange: "month" })).toContain(
      encodeURIComponent("x when:30d"),
    );
    expect(buildGoogleNewsUrl({ query: "x", language: "en", region: "US", timeRange: "any" })).toContain(
      encodeURIComponent("x"),
    );
  });
});

describe("source packs", () => {
  it("keeps the Vietnamese feeds together in one pack with unique ids", () => {
    const vn = getPack("VN");
    expect(vn).toBeDefined();
    expect(vn?.language).toBe("vi");
    const names = vn!.sources.map((s) => s.name);
    expect(names).toEqual(expect.arrayContaining(["VnExpress", "Tuổi Trẻ", "Dân Trí", "Thanh Niên", "Tiền Phong"]));
    const allUrls = PACKS.flatMap((p) => p.sources.map((s) => s.url));
    expect(new Set(allUrls).size).toBe(allUrls.length);
  });

  it("declares each pack with its real content language", () => {
    expect(getPack("DE")?.language).toBe("de");
    expect(getPack("FR")?.language).toBe("fr");
  });

  it("covers every region with exactly one pack and exposes https origins", () => {
    const regions = PACKS.map((p) => p.region);
    expect(new Set(regions).size).toBe(regions.length);
    for (const origin of packOrigins()) expect(origin).toMatch(/^https:\/\/[^/]+\/\*$/);
  });

  it("defines topic queries for every supported language with English fallback", () => {
    for (const topic of TOPICS) {
      for (const lang of SUPPORTED_LANGUAGES) {
        expect(topicQuery(topic, lang).length).toBeGreaterThan(0);
      }
      expect(topic.queries.en.length).toBeGreaterThan(0);
    }
  });
});
