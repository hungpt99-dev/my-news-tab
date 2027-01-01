/** Typed messages exchanged between the React page and the MV3 service worker. */

export const AI_MESSAGE = {
  PARSE: "mynews.ai.parse",
  SHAPE: "mynews.ai.shape",
  SUMMARIZE: "mynews.ai.summarize",
  KEY_STATUS: "mynews.ai.keyStatus",
  KEY_SAVE: "mynews.ai.keySave",
  KEY_TEST: "mynews.ai.keyTest",
  KEY_DELETE: "mynews.ai.keyDelete",
} as const;

export type AiErrorCode =
  | "NO_KEY"
  | "INVALID_KEY"
  | "RATE_LIMIT"
  | "OFFLINE"
  | "NETWORK"
  | "TIMEOUT"
  | "INVALID_RESPONSE"
  | "INVALID_URL"
  | "PERMISSION_DENIED"
  | "UNSUPPORTED_CONTEXT"
  | "STORAGE"
  | "UNKNOWN";

export interface AiError {
  code: AiErrorCode;
  message: string;
}

export type AiResult<T> = { ok: true; data: T } | { ok: false; error: AiError };

/** Raw intent object as returned by the parse model; still validated by the page. */
export interface RawWidgetIntent {
  type?: unknown;
  title?: unknown;
  params?: Record<string, unknown>;
}

export interface AiParseData {
  widgets: RawWidgetIntent[];
}

export interface AiMappingList {
  path: string;
  titlePath: string;
  subtitlePath?: string;
  urlPath?: string;
}

export interface AiMapping {
  rows?: { label: string; path: string }[];
  list?: AiMappingList;
}

export interface AiShapeData {
  mapping: AiMapping;
}

export interface AiSummarizeData {
  summary: string;
  usedFallback: boolean;
}

export interface AiKeyStatusData {
  hasKey: boolean;
}

export interface AiKeyTestData {
  valid: boolean;
}

export type AiRequest =
  | { type: typeof AI_MESSAGE.PARSE; prompt: string; keyNames: string[] }
  | { type: typeof AI_MESSAGE.SHAPE; prompt: string; sample: string }
  | {
      type: typeof AI_MESSAGE.SUMMARIZE;
      title: string;
      url?: string;
      description?: string;
    }
  | { type: typeof AI_MESSAGE.KEY_STATUS }
  | { type: typeof AI_MESSAGE.KEY_SAVE; key: string }
  | { type: typeof AI_MESSAGE.KEY_TEST; key?: string }
  | { type: typeof AI_MESSAGE.KEY_DELETE };
