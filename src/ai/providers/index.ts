import type { AIProvider, AIProviderId, KeyedAIProvider } from "../types";
import { geminiProvider } from "./gemini";
import { openaiProvider } from "./openai";
import { openrouterProvider } from "./openrouter";
import { chromeProvider } from "./chromePrompt";

export const KEYED_PROVIDERS: KeyedAIProvider[] = [geminiProvider, openaiProvider, openrouterProvider];

export const ALL_PROVIDERS: AIProvider[] = [...KEYED_PROVIDERS, chromeProvider];

export function getProvider(id: AIProviderId): AIProvider {
  return ALL_PROVIDERS.find((p) => p.id === id) ?? geminiProvider;
}

/** Origins needed for keyed provider APIs (used for optional host permission requests). */
export function providerOrigins(): string[] {
  return KEYED_PROVIDERS.map((p) => p.origin).filter((o): o is string => Boolean(o));
}
