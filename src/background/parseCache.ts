/** 1-hour session cache for validated /parse results (mirrors the retired Worker KV cache). */

const PREFIX = "mynews.parse.v1:";
const TTL_MS = 60 * 60 * 1000;
const memory = new Map<string, { content: string; expiresAt: number }>();

function hashString(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

function cacheKey(prompt: string, keyNames: string[]): string {
  const normalizedPrompt = prompt.trim().toLowerCase();
  const sortedNames = [...keyNames].sort().join(",");
  return `${PREFIX}${hashString(`${normalizedPrompt}\u0000${sortedNames}`)}`;
}

function sessionArea(): chrome.storage.StorageArea | null {
  if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.session) return null;
  return chrome.storage.session;
}

export async function getCachedParse(prompt: string, keyNames: string[]): Promise<string | null> {
  const key = cacheKey(prompt, keyNames);
  const area = sessionArea();
  if (area) {
    try {
      const record = await area.get(key);
      const entry = record[key];
      if (!entry || typeof entry !== "object") return null;
      if (!("content" in entry) || !("expiresAt" in entry)) return null;
      if (typeof entry.content !== "string" || typeof entry.expiresAt !== "number") return null;
      if (entry.expiresAt <= Date.now()) {
        await area.remove(key);
        return null;
      }
      return entry.content;
    } catch {
      // fall through to memory cache
    }
  }
  const entry = memory.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memory.delete(key);
    return null;
  }
  return entry.content;
}

export async function setCachedParse(
  prompt: string,
  keyNames: string[],
  content: string,
): Promise<void> {
  const key = cacheKey(prompt, keyNames);
  const expiresAt = Date.now() + TTL_MS;
  const area = sessionArea();
  if (area) {
    try {
      await area.set({ [key]: { content, expiresAt } });
      return;
    } catch {
      // fall through to memory cache
    }
  }
  memory.set(key, { content, expiresAt });
}

export async function clearParseCache(): Promise<void> {
  memory.clear();
  const area = sessionArea();
  if (!area) return;
  try {
    const record = await area.get(null);
    const keys = Object.keys(record).filter((key) => key.startsWith(PREFIX));
    if (keys.length > 0) await area.remove(keys);
  } catch {
    // session cache is best-effort
  }
}
