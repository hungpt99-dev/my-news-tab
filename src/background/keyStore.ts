/**
 * Service-worker-only access to the user's OpenAI API key.
 *
 * The key lives in chrome.storage.local and is never copied into localStorage,
 * exported with reader data, or returned in a message to the page.
 */

export const OPENAI_KEY_STORAGE_KEY = "mynews.openaiApiKey";

function storageArea(): chrome.storage.StorageArea | null {
  if (typeof chrome === "undefined" || !chrome.storage || !chrome.storage.local) return null;
  return chrome.storage.local;
}

export async function getApiKey(): Promise<string | null> {
  const area = storageArea();
  if (!area) return null;
  try {
    const record = await area.get(OPENAI_KEY_STORAGE_KEY);
    const value = record[OPENAI_KEY_STORAGE_KEY];
    return typeof value === "string" && value.trim() ? value : null;
  } catch {
    return null;
  }
}

export async function hasApiKey(): Promise<boolean> {
  return (await getApiKey()) !== null;
}

export async function saveApiKey(key: string): Promise<void> {
  const area = storageArea();
  if (!area) throw new Error("storage unavailable");
  await area.set({ [OPENAI_KEY_STORAGE_KEY]: key });
}

export async function deleteApiKey(): Promise<void> {
  const area = storageArea();
  if (!area) throw new Error("storage unavailable");
  await area.remove(OPENAI_KEY_STORAGE_KEY);
}
