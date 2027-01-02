import { describe, expect, it } from "vitest";
import { contrastRatio, contrastTextFor, contrastWarnings, resolveThemeColors } from "./themes";

describe("themes and contrast checks", () => {
  it("computes WCAG contrast ratios", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastTextFor("#000000")).toBe("#ffffff");
    expect(contrastTextFor("#ffffff")).toBe("#000000");
  });

  it("flags low-contrast custom colors and accepts readable ones", () => {
    expect(contrastWarnings("dark", {})).toEqual([]);
    expect(contrastWarnings("light", {})).toEqual([]);
    const bad = contrastWarnings("dark", { background: "#777777", text: "#888888" });
    expect(bad.some((warning) => warning.pair === "text-background")).toBe(true);
  });

  it("resolves custom colors over theme base colors", () => {
    const colors = resolveThemeColors("dark", { accent: "#123456" });
    expect(colors.accent).toBe("#123456");
    expect(colors.background).toBe("#0e1217");
  });
});
