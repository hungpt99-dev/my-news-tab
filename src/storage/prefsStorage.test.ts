import { describe, expect, it } from "vitest";
import { CONTENT_LANGUAGES, isContentLanguage } from "../i18n";
import { PACKS, getPack } from "../sources/packs";
import { defaultNewsLanguages, sanitizePrefs } from "./prefsStorage";

describe("content languages and news languages preference", () => {
  it("declares German and French packs with their real content languages", () => {
    expect(CONTENT_LANGUAGES).toEqual(["en", "vi", "es", "ja", "de", "fr"]);
    expect(isContentLanguage("de")).toBe(true);
    expect(isContentLanguage("fr")).toBe(true);
    expect(getPack("DE")?.language).toBe("de");
    expect(getPack("FR")?.language).toBe("fr");
    for (const pack of PACKS) expect(isContentLanguage(pack.language), pack.region).toBe(true);
  });

  it("defaults news languages to [UI language, region pack language], deduped", () => {
    expect(defaultNewsLanguages("en", "VN")).toEqual(["en", "vi"]);
    expect(defaultNewsLanguages("vi", "VN")).toEqual(["vi"]);
    expect(defaultNewsLanguages("en", "DE")).toEqual(["en", "de"]);
    expect(defaultNewsLanguages("ja", "US")).toEqual(["ja", "en"]);
  });

  it("sanitizes stored newsLanguages, dedupes, caps at 3 and falls back to defaults", () => {
    const base = { language: "en", region: "VN" };
    expect(sanitizePrefs(base).newsLanguages).toEqual(["en", "vi"]);
    expect(sanitizePrefs({ ...base, newsLanguages: ["vi", "vi", "en", "es", "ja"] }).newsLanguages).toEqual([
      "vi",
      "en",
      "es",
    ]);
    expect(sanitizePrefs({ ...base, newsLanguages: ["xx", 5, "de"] }).newsLanguages).toEqual(["de"]);
    expect(sanitizePrefs({ ...base, newsLanguages: [] }).newsLanguages).toEqual(["en", "vi"]);
    expect(sanitizePrefs({ ...base, newsLanguages: "vi" }).newsLanguages).toEqual(["en", "vi"]);
  });
});
