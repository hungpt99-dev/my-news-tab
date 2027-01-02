import { AIError, DEFAULT_TIMEOUT_MS } from "./types";

/** True when the browser explicitly reports no network connection. */
export function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Wrap a promise with a timeout and optional external abort signal. */
export async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  external?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onExternalAbort, { once: true });
  }
  try {
    return await run(controller.signal);
  } catch (err) {
    if (err instanceof AIError) throw err;
    if (timedOut) throw new AIError("timeout");
    if (external?.aborted) throw new AIError("timeout");
    if (err instanceof TypeError) {
      throw new AIError(isOffline() ? "offline" : "unknown", err.message);
    }
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new AIError("timeout");
    }
    throw new AIError("unknown", err instanceof Error ? err.message : String(err));
  } finally {
    clearTimeout(timer);
    if (external) external.removeEventListener("abort", onExternalAbort);
  }
}

/** True when extension host permission for the origin is already granted. Dev context: true. */
export async function hasOriginPermission(origin: string | undefined): Promise<boolean> {
  if (!origin) return true;
  const perms =
    typeof chrome !== "undefined" && chrome.permissions ? chrome.permissions : null;
  if (!perms) return true;
  try {
    return await perms.contains({ origins: [origin] });
  } catch {
    return false;
  }
}

/** Must be invoked from a user gesture. */
export async function requestOriginPermission(origins: string[]): Promise<boolean> {
  if (origins.length === 0) return true;
  const perms =
    typeof chrome !== "undefined" && chrome.permissions ? chrome.permissions : null;
  if (!perms) return true;
  try {
    return await perms.request({ origins });
  } catch {
    return false;
  }
}

function bodyMessage(body: unknown): string {
  if (body && typeof body === "object") {
    const b = body as Record<string, unknown>;
    const err = b.error;
    if (err && typeof err === "object") {
      const m = (err as Record<string, unknown>).message;
      if (typeof m === "string") return m;
    }
    if (typeof err === "string") return err;
    if (typeof b.message === "string") return b.message;
  }
  return "";
}

/** Map a non-2xx provider response to a typed AIError. Never includes the API key. */
export function mapHttpError(status: number, body: unknown, provider: string): AIError {
  const msg = bodyMessage(body);
  const lower = msg.toLowerCase();
  if (status === 401 || status === 403) {
    // Google returns 400/403 with API_KEY_INVALID / API key not valid; OpenAI uses 401.
    if (status === 403 && (lower.includes("permission") || lower.includes("region") || lower.includes("country"))) {
      return new AIError("unknown", `${provider} refused the request: ${msg}`);
    }
    return new AIError("invalid_key", `${provider}: ${msg || "invalid key"}`);
  }
  if (status === 400 && /api.?key|credential/i.test(lower)) {
    return new AIError("invalid_key", `${provider}: ${msg}`);
  }
  if (status === 402) return new AIError("quota", `${provider}: ${msg || "insufficient credits"}`);
  if (status === 429) {
    if (/quota|billing|credit|exceeded your current/i.test(lower)) {
      return new AIError("quota", `${provider}: ${msg}`);
    }
    return new AIError("rate_limit", `${provider}: ${msg || "rate limited"}`);
  }
  if (status === 503 || status === 502 || status === 504) {
    return new AIError("unavailable", `${provider}: ${msg || `HTTP ${status}`}`);
  }
  if (status === 404) {
    return new AIError("invalid_response", `${provider}: model or endpoint not found (${msg || "404"})`);
  }
  return new AIError("unknown", `${provider}: ${msg || `HTTP ${status}`}`);
}

export async function readJsonBody(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export async function assertOnline(): Promise<void> {
  if (isOffline()) throw new AIError("offline");
}
