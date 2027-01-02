import { describe, expect, it } from "vitest";
import { isSafeMode, sanitizeCustomCss } from "./customCss";

describe("custom CSS sanitizer", () => {
  it("strips @import rules and remote url() values but keeps local CSS", () => {
    const css = `
      @import url("https://evil.example/x.css");
      @import "https://evil.example/y.css";
      .card { background: url("https://evil.example/pic.png"); color: red; }
      .local { background: url("/backgrounds/city.jpg"); }
      .inline { background: url(data:image/png;base64,AAAA); }
    `;
    const safe = sanitizeCustomCss(css);
    expect(safe).not.toContain("@import");
    expect(safe).not.toContain("evil.example");
    expect(safe).toContain('url("/backgrounds/city.jpg")');
    expect(safe).toContain("url(data:image/png;base64,AAAA)");
    expect(safe).toContain("color: red");
  });

  it("detects safe mode from the query string", () => {
    expect(isSafeMode("?safe=1")).toBe(true);
    expect(isSafeMode("?foo=1&safe=0")).toBe(false);
    expect(isSafeMode("")).toBe(false);
  });
});
