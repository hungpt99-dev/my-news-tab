/** True only for absolute http(s) URLs (used for RSS links and imports). */
export function isHttpUrl(raw: string): boolean {
  if (!raw || typeof raw !== "string") return false;
  try {
    const url = new URL(raw.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
