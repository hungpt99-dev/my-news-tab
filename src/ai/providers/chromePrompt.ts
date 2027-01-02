import type { Language } from "../../i18n";
import { AIError, DEFAULT_TIMEOUT_MS, type AIProvider, type ChatMessage, type CompleteOptions, type ProviderConfig } from "../types";
import { withTimeout } from "../http";

/** Languages accepted by Chrome's Prompt API `languages` option (docs, Oct 2026). */
const PROMPT_API_LANGUAGES: Record<string, string> = {
  en: "en",
  ja: "ja",
  es: "es",
  de: "de",
  fr: "fr",
};

function promptLanguage(language: Language | undefined): string | null {
  return language ? (PROMPT_API_LANGUAGES[language] ?? null) : "en";
}

function lm(): typeof LanguageModel | null {
  return typeof LanguageModel !== "undefined" ? LanguageModel : null;
}

async function availabilityFor(language: Language | undefined) {
  const api = lm();
  if (!api) return "unavailable";
  const lang = promptLanguage(language);
  if (!lang) return "unavailable";
  try {
    return await api.availability({
      expectedInputs: [{ type: "text", languages: [lang] }],
      expectedOutputs: [{ type: "text", languages: [lang] }],
    });
  } catch {
    return "unavailable";
  }
}

/**
 * Chrome's on-device Prompt API. Only used when `LanguageModel.availability()`
 * reports the device and requested language are ready (`available`).
 */
export const chromeProvider: AIProvider = {
  id: "chrome",
  label: "Chrome built-in AI",
  defaultModel: "gemini-nano",
  requiresKey: false,
  docsUrl: "https://developer.chrome.com/docs/ai/prompt-api",
  async isAvailable(language) {
    return (await availabilityFor(language)) === "available";
  },
  async complete(messages: ChatMessage[], opts: CompleteOptions, _config: ProviderConfig) {
    const language = opts.language ?? "en";
    const status = await availabilityFor(language);
    if (status !== "available") throw new AIError("unavailable");
    const api = lm()!;
    const lang = promptLanguage(language)!;
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const conversation = messages.filter((m) => m.role !== "system");

    return withTimeout(async () => {
      let session: LanguageModelSession | undefined;
      try {
        session = await api.create({
          expectedInputs: [{ type: "text", languages: [lang] }],
          expectedOutputs: [{ type: "text", languages: [lang] }],
          initialPrompts: system ? [{ role: "system", content: system }] : undefined,
        });
        const prompt =
          conversation.length === 1
            ? conversation[0].content
            : conversation.map((m) => `${m.role.toUpperCase()}:\n${m.content}`).join("\n\n");
        const text = await session.prompt(prompt);
        if (typeof text !== "string" || !text.trim()) throw new AIError("invalid_response");
        return text;
      } catch (err) {
        if (err instanceof AIError) throw err;
        if (err instanceof DOMException) {
          if (err.name === "NotAllowedError") throw new AIError("unavailable", err.message);
          if (err.name === "NotSupportedError") throw new AIError("unavailable", err.message);
          if (err.name === "AbortError") throw new AIError("timeout");
        }
        throw new AIError("unknown", err instanceof Error ? err.message : String(err));
      } finally {
        session?.destroy?.();
      }
    }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, opts.signal);
  },
  async testKey(_config, signal, language) {
    await chromeProvider.complete!(
      [{ role: "user", content: "Reply with the single word: ok" }],
      { signal, timeoutMs: 20_000, language: language ?? "en" },
      {},
    );
  },
};
