import { AIError, type AIProvider, type AIProviderId, type KeyedProviderId } from "./types";
import type { Language } from "../i18n";
import { KEYED_PROVIDERS, getProvider } from "./providers";

const KEYS_STORE = "ai.keys.v1";
const SETTINGS_STORE = "ai.settings.v1";

export interface AISettings {
  provider: AIProviderId;
  /** Per-provider model override; empty means use the provider default. */
  models: Partial<Record<AIProviderId, string>>;
  /** Which keyed providers have a stored key. Key material never lives in this object. */
  hasKey: Partial<Record<KeyedProviderId, boolean>>;
}

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: "gemini",
  models: {},
  hasKey: {},
};

function storage(): chrome.storage.StorageArea | null {
  return typeof chrome !== "undefined" && chrome.storage?.local ? chrome.storage.local : null;
}

async function readStore<T>(key: string): Promise<T | null> {
  const area = storage();
  if (area) {
    try {
      const result = await area.get(key);
      return (result[key] as T) ?? null;
    } catch {
      return null;
    }
  }
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

async function writeStore(key: string, value: unknown): Promise<void> {
  const area = storage();
  if (area) {
    await area.set({ [key]: value });
    return;
  }
  localStorage.setItem(key, JSON.stringify(value));
}

async function removeStore(key: string): Promise<void> {
  const area = storage();
  if (area) {
    await area.remove(key);
    return;
  }
  localStorage.removeItem(key);
}

function isKeyed(id: string): id is KeyedProviderId {
  return KEYED_PROVIDERS.some((p) => p.id === id);
}

/** Load provider/model/hasKey flags. Never returns key material. */
export async function loadAISettings(): Promise<AISettings> {
  const raw = await readStore<Record<string, unknown>>(SETTINGS_STORE);
  const providerRaw = raw && typeof raw.provider === "string" ? raw.provider : "gemini";
  const provider: AIProviderId =
    providerRaw === "chrome" || isKeyed(providerRaw) ? providerRaw : "gemini";
  const models: Partial<Record<AIProviderId, string>> = {};
  if (raw && raw.models && typeof raw.models === "object") {
    for (const [id, model] of Object.entries(raw.models as Record<string, unknown>)) {
      if (typeof model === "string" && model.trim()) models[id as AIProviderId] = model.trim();
    }
  }
  const keys = await readStore<Record<string, unknown>>(KEYS_STORE);
  const hasKey: Partial<Record<KeyedProviderId, boolean>> = {};
  if (keys && typeof keys === "object") {
    for (const p of KEYED_PROVIDERS) {
      const v = keys[p.id];
      if (typeof v === "string" && v.length > 0) hasKey[p.id] = true;
    }
  }
  return { provider, models, hasKey };
}

export async function saveAISettings(next: Pick<AISettings, "provider" | "models">): Promise<void> {
  await writeStore(SETTINGS_STORE, { provider: next.provider, models: next.models });
}

export async function getApiKey(provider: KeyedProviderId): Promise<string> {
  const keys = await readStore<Record<string, unknown>>(KEYS_STORE);
  const value = keys && typeof keys === "object" ? keys[provider] : undefined;
  return typeof value === "string" ? value : "";
}

export async function saveApiKey(provider: KeyedProviderId, key: string): Promise<void> {
  const trimmed = key.trim();
  if (!trimmed) {
    await clearApiKey(provider);
    return;
  }
  const keys = (await readStore<Record<string, unknown>>(KEYS_STORE)) ?? {};
  const next = { ...(keys && typeof keys === "object" ? keys : {}), [provider]: trimmed };
  await writeStore(KEYS_STORE, next);
}

export async function clearApiKey(provider: KeyedProviderId): Promise<void> {
  const keys = await readStore<Record<string, unknown>>(KEYS_STORE);
  if (!keys || typeof keys !== "object") return;
  const next: Record<string, unknown> = { ...keys };
  delete next[provider];
  if (Object.keys(next).length === 0) await removeStore(KEYS_STORE);
  else await writeStore(KEYS_STORE, next);
}

/** Remove every stored API key (used by reset). */
export async function clearAllApiKeys(): Promise<void> {
  try {
    await removeStore(KEYS_STORE);
  } catch {
    /* best effort */
  }
}

/** Model used for a provider, falling back to the provider's default. */
export function modelForProvider(settings: AISettings, provider: AIProviderId): string {
  return settings.models[provider]?.trim() || getProvider(provider).defaultModel;
}

/**
 * Resolve the active provider + key + model. Throws AIError("missing_key")
 * when a keyed provider has no stored key.
 */
export async function resolveActiveProvider(
  settings: AISettings,
): Promise<{ provider: AIProvider; config: { apiKey?: string; model: string } }> {
  const provider = getProvider(settings.provider);
  const model = modelForProvider(settings, provider.id);
  if (!provider.requiresKey) return { provider, config: { model } };
  const apiKey = await getApiKey(provider.id as KeyedProviderId);
  if (!apiKey) throw new AIError("missing_key");
  return { provider, config: { apiKey, model } };
}

/** True when a callable AI provider is configured (Chrome built-in AI or a stored key). */
export async function isAIReady(settings: AISettings, language?: Language): Promise<boolean> {
  const provider = getProvider(settings.provider);
  if (!provider.requiresKey) {
    return provider.isAvailable ? provider.isAvailable(language) : false;
  }
  return Boolean(settings.hasKey[provider.id as KeyedProviderId]);
}
