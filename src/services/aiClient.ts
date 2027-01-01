import {
  AI_MESSAGE,
  type AiError,
  type AiErrorCode,
  type AiKeyStatusData,
  type AiKeyTestData,
  type AiParseData,
  type AiRequest,
  type AiResult,
  type AiShapeData,
  type AiSummarizeData,
} from "../ai/protocol";

function failure(code: AiErrorCode, message: string): { ok: false; error: AiError } {
  return { ok: false, error: { code, message } };
}

function extensionAvailable(): boolean {
  return (
    typeof chrome !== "undefined" &&
    !!chrome.runtime &&
    typeof chrome.runtime.id === "string" &&
    typeof chrome.runtime.sendMessage === "function"
  );
}

function isAiResult(value: unknown): value is AiResult<unknown> {
  if (!value || typeof value !== "object" || !("ok" in value)) return false;
  if (value.ok === true) return true;
  if (value.ok !== false || !("error" in value) || !value.error) return false;
  if (typeof value.error !== "object") return false;
  if (!("code" in value.error) || !("message" in value.error)) return false;
  return typeof value.error.code === "string" && typeof value.error.message === "string";
}

async function send<T>(message: AiRequest): Promise<AiResult<T>> {
  if (!extensionAvailable()) {
    return failure(
      "UNSUPPORTED_CONTEXT",
      "OpenAI features are available after loading the extension in Chrome.",
    );
  }

  try {
    const response = await chrome.runtime.sendMessage(message);
    if (!isAiResult(response)) {
      return failure(
        "UNKNOWN",
        "The extension background worker returned an unexpected response. Reload the extension and try again.",
      );
    }
    return response as AiResult<T>;
  } catch {
    return failure(
      "NETWORK",
      "Could not reach the extension background worker. Reload the extension and try again.",
    );
  }
}

export const aiClient = {
  parse(prompt: string, keyNames: string[]): Promise<AiResult<AiParseData>> {
    return send<AiParseData>({
      type: AI_MESSAGE.PARSE,
      prompt,
      keyNames,
    });
  },

  shape(prompt: string, sample: string): Promise<AiResult<AiShapeData>> {
    return send<AiShapeData>({ type: AI_MESSAGE.SHAPE, prompt, sample });
  },

  summarize(input: {
    title: string;
    url?: string;
    description?: string;
  }): Promise<AiResult<AiSummarizeData>> {
    return send<AiSummarizeData>({ type: AI_MESSAGE.SUMMARIZE, ...input });
  },

  keyStatus(): Promise<AiResult<AiKeyStatusData>> {
    return send<AiKeyStatusData>({ type: AI_MESSAGE.KEY_STATUS });
  },

  saveKey(key: string): Promise<AiResult<AiKeyStatusData>> {
    return send<AiKeyStatusData>({ type: AI_MESSAGE.KEY_SAVE, key });
  },

  testKey(key?: string): Promise<AiResult<AiKeyTestData>> {
    const message: AiRequest =
      key === undefined
        ? { type: AI_MESSAGE.KEY_TEST }
        : { type: AI_MESSAGE.KEY_TEST, key };
    return send<AiKeyTestData>(message);
  },

  deleteKey(): Promise<AiResult<AiKeyStatusData>> {
    return send<AiKeyStatusData>({ type: AI_MESSAGE.KEY_DELETE });
  },
};
