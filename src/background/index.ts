import {
  AI_MESSAGE,
  type AiRequest,
  type AiResult,
} from "../ai/protocol";
import { deleteApiKey, getApiKey, hasApiKey, saveApiKey } from "./keyStore";
import { fail, testOpenAiKey, toAiError } from "./openai";

function ok<T>(data: T): AiResult<T> {
  return { ok: true, data };
}

function normalizeKey(raw: unknown): string {
  if (typeof raw !== "string") fail("NO_KEY", "Paste an OpenAI API key first.");
  const key = raw.trim();
  if (!key) fail("NO_KEY", "Paste an OpenAI API key first.");
  if (/\s/.test(key)) fail("INVALID_KEY", "API keys cannot contain spaces or newlines.");
  return key;
}

export async function handleAiMessage(message: AiRequest): Promise<AiResult<unknown>> {
  try {
    switch (message.type) {
      case AI_MESSAGE.KEY_STATUS:
        return ok({ hasKey: await hasApiKey() });

      case AI_MESSAGE.KEY_SAVE: {
        const key = normalizeKey(message.key);
        try {
          await saveApiKey(key);
        } catch {
          fail("STORAGE", "Could not save the key on this device.");
        }
        return ok({ hasKey: true });
      }

      case AI_MESSAGE.KEY_TEST: {
        const provided = typeof message.key === "string" && message.key.trim().length > 0;
        const key = provided ? normalizeKey(message.key) : await getApiKey();
        if (!key) fail("NO_KEY", "Add or paste an OpenAI API key first.");
        await testOpenAiKey(key);
        return ok({ valid: true });
      }

      case AI_MESSAGE.KEY_DELETE:
        try {
          await deleteApiKey();
        } catch {
          fail("STORAGE", "Could not delete the key from this device.");
        }
        return ok({ hasKey: false });

      default:
        fail("UNKNOWN", "Unknown service-worker request.");
    }
  } catch (err) {
    return { ok: false, error: toAiError(err) };
  }
}

function isAiRequest(value: unknown): value is AiRequest {
  if (!value || typeof value !== "object" || !("type" in value)) return false;
  const type = value.type;
  return typeof type === "string" && Object.values(AI_MESSAGE).some((known) => known === type);
}

function isExtensionSender(sender: chrome.runtime.MessageSender): boolean {
  if (sender.id !== chrome.runtime.id) return false;
  return !sender.url || sender.url.startsWith("chrome-extension://");
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isExtensionSender(sender) || !isAiRequest(message)) return false;
    void handleAiMessage(message)
      .then(sendResponse)
      .catch((err: unknown) => sendResponse({ ok: false, error: toAiError(err) }));
    return true;
  });
}
