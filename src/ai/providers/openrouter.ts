import { AIError, DEFAULT_TIMEOUT_MS, type KeyedAIProvider, type ChatMessage, type CompleteOptions, type ProviderConfig } from "../types";
import { assertOnline, hasOriginPermission, mapHttpError, readJsonBody, withTimeout } from "../http";
import { extractChatCompletionText } from "../extract";

const ORIGIN = "https://openrouter.ai/*";
const MODEL_RE = /^[A-Za-z0-9._:/~-]+$/;

function modelFor(config: ProviderConfig): string {
  const model = (config.model ?? "").trim() || "google/gemini-helium";
  if (!MODEL_RE.test(model)) throw new AIError("invalid_response", "Invalid OpenRouter model name");
  return model;
}

async function call(
  messages: ChatMessage[],
  opts: CompleteOptions,
  config: ProviderConfig,
): Promise<string> {
  const key = (config.apiKey ?? "").trim();
  if (!key) throw new AIError("missing_key");
  await assertOnline();
  if (!(await hasOriginPermission(ORIGIN))) throw new AIError("permission");
  const model = modelFor(config);
  const url = `${ORIGIN.slice(0, -2)}/api/v1/chat/completions`;

  return withTimeout(async (signal) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        messages: messages.map((m) => ({
          role: m.role === "system" ? "system" : m.role,
          content: m.content,
        })),
      }),
      signal,
    });
    const data = await readJsonBody(res);
    if (!res.ok) throw mapHttpError(res.status, data, "OpenRouter");
    const text = extractChatCompletionText(data);
    if (!text.trim()) throw new AIError("invalid_response");
    return text;
  }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, opts.signal);
}

export const openrouterProvider: KeyedAIProvider = {
  id: "openrouter",
  label: "OpenRouter",
  defaultModel: "google/gemini-helium",
  requiresKey: true,
  origin: ORIGIN,
  keyUrl: "https://openrouter.ai/keys",
  docsUrl: "https://openrouter.ai/docs",
  complete: call,
  async testKey(config, signal, _language) {
    await call(
      [{ role: "user", content: "Reply with the single word: ok" }],
      { signal, timeoutMs: 15_000 },
      config,
    );
  },
};
