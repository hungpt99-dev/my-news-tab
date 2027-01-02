const REMOTE_URL_RE = /^(?:https?:|ftp:|wss?:|\/\/)/i;

/** True when the page was opened with ?safe=1 (disables custom CSS). */
export function isSafeMode(search?: string): boolean {
  const query = search ?? (typeof window !== "undefined" ? window.location.search : "");
  try {
    return new URLSearchParams(query).get("safe") === "1";
  } catch {
    return false;
  }
}

/**
 * Local-only CSS: remove @import rules and remote url() references.
 * Relative local URLs and data: URLs are kept.
 */
export function sanitizeCustomCss(css: string): string {
  if (typeof css !== "string" || !css.trim()) return "";
  let out = css.slice(0, 20_000);
  // Remove @import rules (quoted or url() forms) including any trailing semicolon.
  out = out.replace(/@import\s+(?:url\([^)]*\)|"[^"]*"|'[^']*')[^;]*(?:;|$)/gi, "");
  out = out.replace(/@import\b[^;]*(?:;|$)/gi, "");
  // Neutralize remote url() values, including protocol-relative URLs.
  out = out.replace(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi, (match, dq: string, sq: string, bare: string) => {
    const target = (dq ?? sq ?? bare ?? "").trim();
    return REMOTE_URL_RE.test(target) ? "none" : match;
  });
  return out.trim();
}
