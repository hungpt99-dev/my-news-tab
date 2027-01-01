import { extractReadableText, isSafeHttpsUrl, originPatternForUrl } from "../ai/safety";

const ARTICLE_FETCH_TIMEOUT_MS = 8000;

async function hasHostPermission(url: string): Promise<boolean> {
  if (typeof chrome === "undefined" || !chrome.permissions) return false;
  const pattern = originPatternForUrl(url);
  if (!pattern) return false;
  try {
    if (await chrome.permissions.contains({ origins: [pattern] })) return true;
    return await chrome.permissions.contains({ origins: ["https://*/*"] });
  } catch {
    return false;
  }
}

/**
 * Fetch an article page directly from the extension only when its safe https
 * origin is already allowed. The service worker has no DOMParser, so extraction
 * is regex/text based and returns plain text (never HTML). Fetched content is
 * untrusted data and is only passed to the summarizer as text.
 */
export async function fetchArticleText(url?: string): Promise<string> {
  if (!url || !isSafeHttpsUrl(url)) return "";
  if (!(await hasHostPermission(url))) return "";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ARTICLE_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.8,*/*;q=0.5",
      },
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    if (!res.ok) return "";
    if (res.url && !isSafeHttpsUrl(res.url)) return "";
    const html = (await res.text()).slice(0, 200_000);
    return extractReadableText(html).slice(0, 4000);
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}
