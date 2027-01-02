import { AIError, DEFAULT_TIMEOUT_MS, type KeyedAIProvider, type ChatMessage, type CompleteOptions, type ProviderConfig } from "../types";
import { assertOnline, hasOriginPermission, mapHttpError, readJsonBody, withTimeout } from "../http";
import { extractGeminiText } from "../extract";

const ORIGIN = "https://generativelanguage.googleapis.com/*";
const MODEL_RE = /^[A-Za-z0-9._-]+$/;

function modelFor(config: ProviderConfig): string {
  const model = (config.model ?? "").trim() || "gemini-helium";
  if (!MODEL_RE.test(model)) throw new AIError("invalid_response", "Invalid Gemini model name");
  return model;
}

function toGeminiBody(messages: ChatMessage[], opts: CompleteOptions) {
  const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
  const body: Record<string, unknown> = { contents };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  const generationConfig: Record<string, unknown> = { temperature: 0.2 };
  if (opts.json) generationConfig.responseMimeType = "application/json";
  body.generationConfig = generationConfig;
  return body;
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
  const url = `${ORIGIN.slice(0, -2)}/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  return withTimeout(async (signal) => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(toGeminiBody(messages, opts)),
      signal,
    });
    const data = await readJsonBody(res);
    if (!res.ok) throw mapHttpError(res.status, data, "Gemini");
    const { text, blockReason } = extractGeminiText(data);
    if (!text.trim()) {
      throw new AIError("invalid_response", blockReason ? `Gemini blocked: ${blockReason}` : undefined);
    }
    return text;
  }, opts.timeoutMs ?? DEFAULT_TIMEOUT_MS, opts.signal);
}

export const geminiProvider: KeyedAIProvider = {
  id: "gemini",
  label: "Google Gemini",
  defaultModel: "gemini-helium",
  requiresKey: true,
  origin: ORIGIN,
  keyUrl: "https://aistudio.google.com/apikey",
  docsUrl: "https://ai.google.dev/gemini-api/docs",
  complete: call,
  async testKey(config, signal, _language) {
    await call(
      [{ role: "user", content: "Reply with the single word: ok" }],
      { signal, timeoutMs: 15_000 },
      config,
    );
  },
};
