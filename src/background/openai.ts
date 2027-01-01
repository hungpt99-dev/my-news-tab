import type { AiError, AiErrorCode } from "../ai/protocol";

export const OPENAI_BASE_URL = "https://api.openai.com/v1";
export const OPENAI_MODELS_URL = `${OPENAI_BASE_URL}/models`;
export const OPENAI_CHAT_URL = `${OPENAI_BASE_URL}/chat/completions`;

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
