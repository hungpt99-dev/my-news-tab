import type { Language } from "../i18n";

export type KeyedProviderId = "gemini" | "openai" | "openrouter";
export type AIProviderId = KeyedProviderId | "chrome";

export type AIErrorCode =
  | "invalid_key"
  | "missing_key"
  | "rate_limit"
  | "quota"
  | "timeout"
  | "offline"
  | "permission"
  | "unavailable"
  | "invalid_response"
  | "unknown";

export class AIError extends Error {
  readonly code: AIErrorCode;
  constructor(code: AIErrorCode, message?: string) {
    super(message ?? code);
    this.name = "AIError";
    this.code = code;
  }
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface CompleteOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Ask the model for JSON output where the provider supports it. */
  json?: boolean;
  /** UI language, used by the on-device Chrome adapter to pick expected languages. */
  language?: Language;
}

export interface ProviderConfig {
  apiKey?: string;
  model?: string;
}

export interface AIProvider {
  readonly id: AIProviderId;
  readonly label: string;
  readonly defaultModel: string;
  readonly requiresKey: boolean;
  /** Origin pattern requested via optional host permissions (keyed providers only). */
  readonly origin?: string;
  /** Console URL where a user creates a key. */
  readonly keyUrl?: string;
  readonly docsUrl?: string;
  /** True when this provider can run for the given device/language. */
  isAvailable?(language?: Language): Promise<boolean>;
  complete(
    messages: ChatMessage[],
    opts: CompleteOptions,
    config: ProviderConfig,
  ): Promise<string>;
  /** Cheap round-trip used by the "Test key" button. Throws AIError on failure. */
  testKey(config: ProviderConfig, signal?: AbortSignal, language?: Language): Promise<void>;
}

export interface KeyedAIProvider extends AIProvider {
  readonly id: KeyedProviderId;
}

export const DEFAULT_TIMEOUT_MS = 30_000;
