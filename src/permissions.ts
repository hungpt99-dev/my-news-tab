import { originPatternForUrl } from "./ai/safety";

function api(): typeof chrome.permissions | null {
  return typeof chrome !== "undefined" && chrome.permissions ? chrome.permissions : null;
}

function patternsFor(target: string | string[]): string[] {
  const targets = Array.isArray(target) ? target : [target];
  const patterns = new Set<string>();
  for (const value of targets) {
    // Accept an existing match pattern (https://host/*) as well as a full URL.
    const candidate = value.endsWith("/*") ? value.slice(0, -2) + "/" : value;
    const pattern = originPatternForUrl(candidate);
    if (pattern) patterns.add(pattern);
  }
  return [...patterns];
}

/** True when the extension already has host access for this URL's exact origin. */
export async function hasOriginPermission(target: string | string[]): Promise<boolean> {
  const p = api();
  if (!p) return true; // Vite preview has no chrome APIs; fetches rely on browser CORS.
  const patterns = patternsFor(target);
  if (patterns.length === 0) return false;
  try {
    for (const pattern of patterns) {
      if (await p.contains({ origins: [pattern] })) continue;
      if (pattern === "https://*/*") return false;
      if (!(await p.contains({ origins: ["https://*/*"] }))) return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Must be called from a user gesture in an extension page (e.g. a click or form
 * submit). Requests only the exact https origins needed, never an open wildcard.
 */
export async function requestOriginPermission(target: string | string[]): Promise<boolean> {
  const p = api();
  if (!p) return true;
  const patterns = patternsFor(target);
  if (patterns.length === 0) return false;
  try {
    return await p.request({ origins: patterns });
  } catch {
    return false;
  }
}
