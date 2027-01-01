import {
  AI_MESSAGE,
  type AiRequest,
  type AiResult,
} from "../ai/protocol";
import {
  SHAPE_SYSTEM_PROMPT,
  SUMMARY_SYSTEM_PROMPT,
  parseSystemPrompt,
} from "../ai/prompts";
import { extractReadableText, fallbackSummaryText } from "../ai/safety";
import {
  validateParseResponse,
  validateShapeResponse,
  validateSummaryResponse,
} from "../ai/validation";
import { fetchArticleText } from "./article";
import { deleteApiKey, getApiKey, hasApiKey, saveApiKey } from "./keyStore";
import { callOpenAiJson, fail, testOpenAiKey, toAiError } from "./openai";
import { clearParseCache, getCachedParse, setCachedParse } from "./parseCache";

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
        await clearParseCache();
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
        await clearParseCache();
        return ok({ hasKey: false });

      case AI_MESSAGE.PARSE: {
        const prompt = typeof message.prompt === "string" ? message.prompt.trim() : "";
        if (!prompt) fail("UNKNOWN", "Missing prompt.");
        const keyNames = Array.isArray(message.keyNames)
          ? message.keyNames.filter((name): name is string => typeof name === "string")
          : [];
        const apiKey = await getApiKey();
        if (!apiKey) fail("NO_KEY", "Add your OpenAI API key in Settings to use the prompt bar.");

        const cached = await getCachedParse(prompt, keyNames);
        if (cached) {
          const cachedWidgets = validateParseResponse(cached);
          if (cachedWidgets) return ok({ widgets: cachedWidgets });
        }

        const names = [...keyNames].sort();
        const widgets = await callOpenAiJson(
          apiKey,
          parseSystemPrompt(names),
          prompt,
          validateParseResponse,
          25000,
        );
        await setCachedParse(prompt, keyNames, JSON.stringify({ widgets }));
        return ok({ widgets });
      }

      case AI_MESSAGE.SHAPE: {
        const prompt = typeof message.prompt === "string" ? message.prompt : "";
        const sample = typeof message.sample === "string" ? message.sample : "";
        if (!sample) fail("UNKNOWN", "Missing API response sample.");
        const trimmed = sample.length > 4000 ? sample.slice(0, 4000) + "…(truncated)" : sample;
        const apiKey = await getApiKey();
        if (!apiKey) fail("NO_KEY", "Add your OpenAI API key in Settings to use any-API widgets.");

        const mapping = await callOpenAiJson(
          apiKey,
          SHAPE_SYSTEM_PROMPT,
          `Request: ${prompt}\n\nJSON sample:\n${trimmed}`,
          validateShapeResponse,
          25000,
        );
        return ok({ mapping });
      }

      case AI_MESSAGE.SUMMARIZE: {
        const title = typeof message.title === "string" ? message.title.trim() : "";
        if (!title) fail("UNKNOWN", "Missing article title.");
        const rawDescription = typeof message.description === "string" ? message.description : "";
        const description = extractReadableText(rawDescription).slice(0, 1500);
        const fallback = fallbackSummaryText(title, description);
        const url = typeof message.url === "string" ? message.url : undefined;

        const apiKey = await getApiKey();
        const pageText = apiKey ? await fetchArticleText(url) : "";
        const source = [description, pageText].filter(Boolean).join("\n").slice(0, 4000);
        if (!source) return ok({ summary: fallback, usedFallback: true });
        if (!apiKey) fail("NO_KEY", "Add your OpenAI API key in Settings to summarize articles.");

        const summary = await callOpenAiJson(
          apiKey,
          SUMMARY_SYSTEM_PROMPT,
          `Title: ${title}\n\nContent:\n${source}`,
          validateSummaryResponse,
          30000,
        );
        return ok({ summary: summary.slice(0, 320), usedFallback: false });
      }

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
