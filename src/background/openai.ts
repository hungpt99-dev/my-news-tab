import type { AiError, AiErrorCode } from "../ai/protocol";
import { MODEL } from "../ai/prompts";

export const OPENAI_BASE_URL = "https://api.openai.com/v1";
export const OPENAI_MODELS_URL = `${OPENAI_BASE_URL}/models`;
export const OPENAI_CHAT_URL = `${OPENAI_BASE_URL}/chat/completions`;

const CHAT_TIMEOUT_MS = 25000;

export class AiFailure extends Error {
  readonly code: AiErrorCode;

  constructor(error: AiError) {
    super(error.message);
    this.name = "AiFailure";
    this.code = error.code;
  }

  toError(): AiError {
    return { code: this.code, message: this.message };
  }
}

export function fail(code: AiErrorCode, message: string): never {
  throw new AiFailure({ code, message });
}

function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function statusFailure(status: number): AiFailure {
  if (status === 401) {
    return new AiFailure({
      code: "INVALID_KEY",
      message: "OpenAI rejected the API key (401). Check the key in Settings.",
    });
  }
  if (status === 403) {
    return new AiFailure({
      code: "INVALID_KEY",
      message: "OpenAI refused this key or request (403). Check the key and account permissions.",
    });
  }
  if (status === 429) {
    return new AiFailure({
      code: "RATE_LIMIT",
      message: "OpenAI rate limit or insufficient quota (429). Check your plan or billing and try again later.",
    });
  }
  if (status >= 500) {
    return new AiFailure({
      code: "UNKNOWN",
      message: `OpenAI is temporarily unavailable (${status}). Try again in a moment.`,
    });
  }
  return new AiFailure({
    code: "UNKNOWN",
    message: `OpenAI rejected the request (${status}).`,
  });
}

export function toAiError(err: unknown): AiError {
  if (err instanceof AiFailure) return err.toError();
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { code: "OFFLINE", message: "You appear to be offline. Check your connection and try again." };
  }
  return { code: "UNKNOWN", message: "The OpenAI request failed. Try again." };
}

export async function timedFetch(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  if (isOffline()) {
    fail("OFFLINE", "You appear to be offline. Check your connection and try again.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) {
      fail("TIMEOUT", "The OpenAI request timed out. Try again.");
    }
    if (isOffline()) {
      fail("OFFLINE", "You appear to be offline. Check your connection and try again.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/** Validate the key without spending tokens on a chat completion. */
export async function testOpenAiKey(apiKey: string): Promise<void> {
  const timeoutMs = 15000;
  let res: Response;
  try {
    res = await timedFetch(
      OPENAI_MODELS_URL,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
        },
      },
      timeoutMs,
    );
  } catch (err) {
    if (err instanceof AiFailure) throw err;
    if (isOffline()) {
      fail("OFFLINE", "You appear to be offline. Check your connection and try again.");
    }
    fail("NETWORK", "Could not reach OpenAI. Check your network connection and try again.");
  }
  if (!res.ok) throw statusFailure(res.status);
  // Drain the body without exposing or logging it.
  try {
    await res.json();
  } catch {
    fail("INVALID_RESPONSE", "OpenAI returned an invalid response while testing the key. Try again.");
  }
}

function completionContent(raw: unknown): string | null {
  if (!raw || typeof raw !== "object" || !("choices" in raw)) return null;
  const choices = raw.choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const first = choices[0];
  if (!first || typeof first !== "object" || !("message" in first)) return null;
  const message = first.message;
  if (!message || typeof message !== "object" || !("content" in message)) return null;
  return typeof message.content === "string" ? message.content : null;
}

/**
 * Calls OpenAI Chat Completions with the existing model/settings and validates
 * the model JSON. Invalid output is retried once; auth/rate-limit errors are
 * never retried and never include the key or raw request data in messages.
 */
export async function callOpenAiJson<T>(
  apiKey: string,
  system: string,
  user: string,
  validate: (content: string) => T | null,
  timeoutMs = CHAT_TIMEOUT_MS,
): Promise<T> {
  for (let attempt = 0; attempt < 2; attempt++) {
    let res: Response;
    try {
      res = await timedFetch(
        OPENAI_CHAT_URL,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: MODEL,
            temperature: 0,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
          }),
        },
        timeoutMs,
      );
    } catch (err) {
      if (err instanceof AiFailure) throw err;
      if (isOffline()) {
        fail("OFFLINE", "You appear to be offline. Check your connection and try again.");
      }
      fail("NETWORK", "Could not reach OpenAI. Check your network connection and try again.");
    }

    if (!res.ok) throw statusFailure(res.status);

    let raw: unknown = null;
    try {
      raw = await res.json();
    } catch {
      raw = null;
    }
    const content = completionContent(raw);
    if (typeof content === "string") {
      const parsed = validate(content);
      if (parsed !== null) return parsed;
    }
  }
  fail("INVALID_RESPONSE", "OpenAI returned an invalid response. Try again.");
}
