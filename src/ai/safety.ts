/** Pure safety/text helpers shared by the page and the MV3 service worker. No DOM APIs. */

function parseHttpsUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return url;
}

function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host) return true;
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".home.arpa")) return true;

  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (ipv4) {
    const parts = ipv4.slice(1).map(Number);
    if (parts.some((part) => part > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    if (a === 198 && b === 51 && parts[2] === 100) return true;
    if (a === 203 && b === 0 && parts[2] === 113) return true;
    if (a >= 224) return true;
    return false;
  }

  if (host.includes(":")) {
    const ipv6 = host.replace(/^\[|\]$/g, "");
    if (ipv6 === "::" || ipv6 === "::1" || ipv6 === "0:0:0:0:0:0:0:0" || ipv6 === "0:0:0:0:0:0:0:1") {
      return true;
    }
    if (ipv6.startsWith("fc") || ipv6.startsWith("fd")) return true;
    if (/^fe[89ab]/.test(ipv6) || ipv6.startsWith("ff")) return true;
    // Conservative: reject IPv4-mapped IPv6 literals.
    if (ipv6.startsWith("::ffff:")) return true;
    return false;
  }

  // Single-label hosts are almost always local/intranet destinations.
  if (!host.includes(".")) return true;
  return false;
}

/** Only public HTTPS URLs may be fetched or turned into host permissions. */
export function isSafeHttpsUrl(raw: string): boolean {
  const url = parseHttpsUrl(raw);
  if (!url) return false;
  return !isBlockedHostname(url.hostname);
}

/** Exact Chrome match pattern for the URL's host, e.g. https://example.com/*. */
export function originPatternForUrl(raw: string): string | null {
  if (!isSafeHttpsUrl(raw)) return null;
  const url = parseHttpsUrl(raw);
  if (!url) return null;
  return `https://${url.hostname}/*`;
}

const ENTITY_MAP: Record<string, string> = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  nbsp: " ",
  quot: '"',
};

function decodeEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity.startsWith("#")) {
      const hex = entity[1]?.toLowerCase() === "x";
      const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    return ENTITY_MAP[entity.toLowerCase()] ?? match;
  });
}

/**
 * Convert untrusted HTML into plain text. The result is only ever passed to the
 * model as data or rendered as text nodes; HTML is never injected into the page.
 */
export function extractReadableText(html: string): string {
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
    .replace(/<footer[\s\S]*?<\/footer>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}

/** Deterministic fallback used when no AI summary is available. */
export function fallbackSummaryText(title: string, description: string): string {
  const source = (description || title).replace(/\s+/g, " ").trim();
  return source.length > 140 ? source.slice(0, 140).trimEnd() + "…" : source;
}
