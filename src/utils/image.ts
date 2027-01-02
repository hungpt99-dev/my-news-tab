/** Decode the handful of HTML entities that appear in feed image URLs. */
export function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x2f;|&#47;/gi, "/")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

const TRACKING_FILE_RE =
  /(?:^|[/_.-])(?:1x1|pixel|pixels|tracker|tracking|beacon|spacer|transparent|blank)(?:[/_.-]|\.(?:gif|png|jpe?g|webp|avif|svg)$)/i;

/** True for obvious tracking pixels / beacons. */
export function isTrackingPixelUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.toLowerCase();
    if (TRACKING_FILE_RE.test(path)) return true;
    if (/(^|[?&])(?:width|w)=(?:1|2)(?:&|$)/.test(parsed.search) && /(height|h)=(?:1|2)/.test(parsed.search)) return true;
    return false;
  } catch {
    return true;
  }
}

/** Reject tiny explicit dimensions from media elements or <img> attributes. */
export function isTinyImageDimension(width?: string | null, height?: string | null): boolean {
  if (!width && !height) return false;
  const w = width ? Number.parseFloat(width) : undefined;
  const h = height ? Number.parseFloat(height) : undefined;
  if (w !== undefined && Number.isFinite(w) && w > 0 && w <= 2) return true;
  if (h !== undefined && Number.isFinite(h) && h > 0 && h <= 2) return true;
  return false;
}

/**
 * Normalize an image URL: HTTPS only, absolute, not a tracking pixel.
 * Protocol-relative URLs are resolved to HTTPS.
 */
export function normalizeHttpsImageUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  let value = decodeHtmlEntities(raw.trim());
  if (!value) return undefined;
  value = value.replace(/^["']|["']$/g, "");
  if (value.startsWith("//")) value = `https:${value}`;
  if (!/^https:\/\//i.test(value)) return undefined;
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || !parsed.hostname) return undefined;
    if (isTrackingPixelUrl(parsed.toString())) return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}
