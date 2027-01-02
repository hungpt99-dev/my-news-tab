import { describe, expect, it } from "vitest";
import { defaultPrefs, sanitizePrefs, settingsJson, validateSettingsPatch } from "./schema";
import { loadPrefs } from "../storage/prefsStorage";

describe("typed settings schema", () => {
  it("provides defaults for every new setting", () => {
    const prefs = defaultPrefs();
    expect(prefs).toMatchObject({
      theme: "dark",
      fontFamily: "sans",
      density: "comfortable",
      radius: 12,
      contentWidth: 1400,
      gridColumns: "auto",
      view: "grid",
      showHeader: true,
      showSearch: true,
      sidebarCollapsed: false,
      sidebarPosition: "left",
      loadImages: true,
      richPreviews: false,
      customCss: "",
    });
    expect(prefs.customColors).toEqual({ background: "", surface: "", text: "", accent: "" });
    expect(prefs.background.type).toBe("builtin");
    expect(prefs.shortcuts.commandPalette).toBe("mod+k");
  });

  it("migrates legacy prefs and validates invalid fields", () => {
    const migrated = sanitizePrefs({ language: "vi", region: "VN", fontScale: "large", hour12: false });
    expect(migrated.language).toBe("vi");
    expect(migrated.fontScale).toBe("large");
    expect(migrated.theme).toBe("dark");
    expect(migrated.background.type).toBe("builtin");

    const cleaned = sanitizePrefs({
      theme: "neon",
      radius: 99,
      contentWidth: 5000,
      gridColumns: "9",
      view: "magazine",
      background: { type: "builtin", value: "/etc/passwd", dim: 400, blur: -3 },
      customColors: { background: "red", surface: "#112233" },
      shortcuts: { commandPalette: "Ctrl+K", focusSearch: "mod+" },
      customCss: '@import "https://evil.example/x.css"; body { color: red; }',
    });
    expect(cleaned.theme).toBe("dark");
    expect(cleaned.radius).toBe(12);
    expect(cleaned.contentWidth).toBe(2000);
    expect(cleaned.gridColumns).toBe("auto");
    expect(cleaned.view).toBe("magazine");
    expect(cleaned.background.value).not.toContain("passwd");
    expect(cleaned.background.dim).toBe(100);
    expect(cleaned.background.blur).toBe(0);
    expect(cleaned.customColors).toEqual({ background: "", surface: "#112233", text: "", accent: "" });
    expect(cleaned.shortcuts.commandPalette).toBe("mod+k");
    expect(cleaned.shortcuts.focusSearch).toBe("/");
    expect(cleaned.customCss).not.toContain("@import");
    expect(cleaned.customCss).toContain("color: red");
  });

  it("migrates the legacy background key into prefs.background on load", () => {
    localStorage.setItem(
      "smart-homepage.prefs.v1",
      JSON.stringify({ language: "en", region: "US", fontScale: "medium", hour12: true, timeZone: "auto", onboarded: true }),
    );
    localStorage.setItem("smart-homepage.background.v1", "/backgrounds/forest-rain.jpg");
    const loaded = loadPrefs();
    expect(loaded.background).toMatchObject({ type: "builtin", value: "/backgrounds/forest-rain.jpg" });
    expect(loaded.theme).toBe("dark");
  });

  it("validates JSON edits and rejects unknown or conflicting values", () => {
    expect(validateSettingsPatch({ theme: "light", radius: 8 })).toEqual([]);
    expect(validateSettingsPatch({ theme: "neon" }).join(" ")).toContain("theme");
    expect(validateSettingsPatch({ unknownKey: true }).join(" ")).toContain("Unknown setting");
    expect(validateSettingsPatch({ contentWidth: 10 }).join(" ")).toContain("contentWidth");
    expect(validateSettingsPatch({ shortcuts: { commandPalette: "mod+k", focusSearch: "ctrl+k" } }).join(" ")).toContain(
      "conflicts",
    );
    expect(validateSettingsPatch({ shortcuts: { commandPalette: "mod+" } }).join(" ")).toContain("invalid shortcut");
    expect(validateSettingsPatch({ background: { type: "builtin", value: "/nope.jpg", dim: 50, blur: 0 } }).join(" ")).toContain(
      "background.value",
    );
  });

  it("serializes settings without any API key fields", () => {
    const json = settingsJson({ ...defaultPrefs(), theme: "light" });
    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed.theme).toBe("light");
    expect(json.toLowerCase()).not.toContain("apikey");
    expect(json.toLowerCase()).not.toContain("api_key");
  });
});
