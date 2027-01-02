import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const manifest = JSON.parse(readFileSync(join(root, "public/manifest.json"), "utf8")) as {
  manifest_version: number;
  name: string;
  description: string;
  default_locale: string;
  permissions: string[];
  host_permissions: string[];
  optional_host_permissions: string[];
  chrome_url_overrides: Record<string, string>;
};

describe("manifest and _locales", () => {
  it("uses MV3 with localized name/description and valid _locales messages", () => {
    expect(manifest.manifest_version).toBe(3);
    expect(manifest.name).toBe("__MSG_appName__");
    expect(manifest.description).toBe("__MSG_appDescription__");
    expect(manifest.chrome_url_overrides.newtab).toBe("index.html");
    for (const locale of ["en", "vi", "es", "ja"]) {
      const messages = JSON.parse(readFileSync(join(root, "public/_locales", locale, "messages.json"), "utf8")) as Record<
        string,
        { message: string }
      >;
      expect(messages.appName?.message, locale).toBeTruthy();
      expect(messages.appDescription?.message, locale).toBeTruthy();
    }
    expect(manifest.default_locale).toBe("en");
  });

  it("requests the narrowest host permissions and keeps providers/packs optional", () => {
    expect(manifest.permissions).toEqual(["storage"]);
    expect(manifest.host_permissions).toEqual(["https://news.google.com/*"]);
    expect(manifest.optional_host_permissions).toEqual(expect.arrayContaining([
      "https://generativelanguage.googleapis.com/*",
      "https://api.openai.com/*",
      "https://openrouter.ai/*",
      "https://vnexpress.net/*",
      "https://tuoitre.vn/*",
      "https://dantri.com.vn/*",
    ]));
    expect(manifest.optional_host_permissions).not.toContain("https://*/*");
    const serialized = JSON.stringify(manifest);
    expect(serialized).not.toContain("workers.dev");
    expect(serialized).not.toContain("open-meteo");
    expect(serialized).not.toContain("yahoo");
    expect(serialized).not.toContain("espn");
  });
});
