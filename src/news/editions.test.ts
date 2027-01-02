import { describe, expect, it } from "vitest";
import { CONTENT_LANGUAGES, REGIONS } from "../i18n";
import { GOOGLE_NEWS_EDITIONS, resolveGoogleNewsEdition } from "./editions";
import { buildGoogleNewsUrl } from "./googleNews";

describe("Google News edition table", () => {
  it("uses supported exact editions where they exist", () => {
    expect(resolveGoogleNewsEdition("en", "US")).toEqual({ hl: "en-US", gl: "US", ceid: "US:en" });
    expect(resolveGoogleNewsEdition("es", "US").ceid).toBe("US:es");
    expect(resolveGoogleNewsEdition("en", "GB")).toEqual({ hl: "en-GB", gl: "GB", ceid: "GB:en" });
    expect(resolveGoogleNewsEdition("en", "AU")).toEqual({ hl: "en-AU", gl: "AU", ceid: "AU:en" });
    expect(resolveGoogleNewsEdition("en", "CA")).toEqual({ hl: "en-CA", gl: "CA", ceid: "CA:en" });
    expect(resolveGoogleNewsEdition("fr", "CA").ceid).toBe("CA:fr");
    expect(resolveGoogleNewsEdition("en", "IN")).toEqual({ hl: "en-IN", gl: "IN", ceid: "IN:en" });
    expect(resolveGoogleNewsEdition("vi", "VN")).toEqual({ hl: "vi", gl: "VN", ceid: "VN:vi" });
    expect(resolveGoogleNewsEdition("es", "ES")).toEqual({ hl: "es", gl: "ES", ceid: "ES:es" });
    expect(resolveGoogleNewsEdition("es", "MX")).toEqual({ hl: "es", gl: "MX", ceid: "MX:es" });
    expect(resolveGoogleNewsEdition("ja", "JP")).toEqual({ hl: "ja", gl: "JP", ceid: "JP:ja" });
    expect(resolveGoogleNewsEdition("de", "DE")).toEqual({ hl: "de", gl: "DE", ceid: "DE:de" });
    expect(resolveGoogleNewsEdition("fr", "FR")).toEqual({ hl: "fr", gl: "FR", ceid: "FR:fr" });
    expect(Object.keys(GOOGLE_NEWS_EDITIONS).sort()).toEqual(
      ["AU:en", "CA:en", "CA:fr", "DE:de", "ES:es", "FR:fr", "GB:en", "IN:en", "JP:ja", "MX:es", "US:en", "US:es", "VN:vi"].sort(),
    );
  });

  it("falls back to the language home edition without changing the query language", () => {
    expect(resolveGoogleNewsEdition("en", "VN")).toEqual({ hl: "en-US", gl: "US", ceid: "US:en" });
    expect(resolveGoogleNewsEdition("en", "DE")).toEqual({ hl: "en-US", gl: "US", ceid: "US:en" });
    expect(resolveGoogleNewsEdition("vi", "US")).toEqual({ hl: "vi", gl: "VN", ceid: "VN:vi" });
    expect(resolveGoogleNewsEdition("ja", "GB")).toEqual({ hl: "ja", gl: "JP", ceid: "JP:ja" });
    expect(resolveGoogleNewsEdition("de", "US")).toEqual({ hl: "de", gl: "DE", ceid: "DE:de" });
    expect(resolveGoogleNewsEdition("fr", "US")).toEqual({ hl: "fr", gl: "FR", ceid: "FR:fr" });
  });

  it("resolves every region and content-language pair to a matching-language edition", () => {
    for (const region of REGIONS) {
      for (const language of CONTENT_LANGUAGES) {
        const edition = resolveGoogleNewsEdition(language, region.code);
        expect(edition.ceid.endsWith(`:${language}`), `${region.code}:${language}`).toBe(true);
        expect(edition.hl.startsWith(language), `${region.code}:${language}`).toBe(true);
      }
    }
  });

  it("builds Google News URLs through the edition table", () => {
    const de = buildGoogleNewsUrl({ query: "ai", language: "en", region: "DE" });
    expect(de).toContain("hl=en-US");
    expect(de).toContain("gl=US");
    expect(de).toContain("ceid=US%3Aen");
    const vn = buildGoogleNewsUrl({ query: "công nghệ", language: "vi", region: "VN" });
    expect(vn).toContain("hl=vi");
    expect(vn).toContain("gl=VN");
    expect(vn).toContain("ceid=VN%3Avi");
  });
});
