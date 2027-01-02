import { REGIONS } from "../i18n";
import type { TimeRange } from "../types/news";

export class LLMValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LLMValidationError";
  }
}

export interface SearchPlan {
  /** Keyword lists keyed by lowercase 2-letter language code. */
  keywords: Record<string, string[]>;
  /** Validated region code from REGIONS, or "" when the model gave none/unknown. */
  region: string;
  timeRange: TimeRange;
}

export interface ValidatedAnswer {
  answer: string;
  /** 1-based article numbers cited by the answer, valid and deduplicated. */
  citations: number[];
}

const MAX_KEYWORD_LEN = 80;
const MAX_KEYWORDS_PER_LANGUAGE = 6;
const MAX_LANGUAGES = 12;
const MAX_ANSWER_LEN = 4000;
const VALID_RANGES: TimeRange[] = ["day", "week", "month", "any"];

/** Extract the first JSON value from raw model text (handles ```json fences and surrounding prose). */
export function extractJsonValue(text: string): unknown {
  if (typeof text !== "string") throw new LLMValidationError("Model output is not text");
  let source = text.trim();
  const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(source);
  if (fence) source = fence[1].trim();
  try {
    return JSON.parse(source);
  } catch {
    /* try to locate a JSON object/array inside prose */
  }
  const startObj = source.indexOf("{");
  const startArr = source.indexOf("[");
  const candidates = [startObj, startArr].filter((i) => i >= 0).sort((a, b) => a - b);
  for (const start of candidates) {
    const close = source[start] === "{" ? "}" : "]";
    const end = source.lastIndexOf(close);
    if (end <= start) continue;
    try {
      return JSON.parse(source.slice(start, end + 1));
    } catch {
      /* keep trying */
    }
  }
  throw new LLMValidationError("Model output is not valid JSON");
}

export function validateSearchPlan(raw: unknown): SearchPlan {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new LLMValidationError("Search plan must be an object");
  }
  if (!("keywords" in raw)) throw new LLMValidationError("Search plan is missing keywords");
  const rawKeywords = raw.keywords;
  if (!rawKeywords || typeof rawKeywords !== "object" || Array.isArray(rawKeywords)) {
    throw new LLMValidationError("keywords must be an object of language → string[]");
  }
  const keywords: Record<string, string[]> = {};
  const entries = Object.entries(rawKeywords as Record<string, unknown>);
  if (entries.length > MAX_LANGUAGES) throw new LLMValidationError("Too many keyword languages");
  let total = 0;
  for (const [rawLang, value] of entries) {
    const lang = rawLang.toLowerCase();
    if (!/^[a-z]{2,3}$/.test(lang)) throw new LLMValidationError(`Invalid language key: ${rawLang}`);
    if (!Array.isArray(value)) throw new LLMValidationError(`keywords.${lang} must be an array`);
    const cleaned: string[] = [];
    for (const item of value) {
      if (typeof item !== "string") throw new LLMValidationError(`keywords.${lang} items must be strings`);
      const trimmed = item.replace(/\s+/g, " ").trim();
      if (!trimmed) continue;
      if (trimmed.length > MAX_KEYWORD_LEN) throw new LLMValidationError("Keyword too long");
      if (!cleaned.includes(trimmed)) cleaned.push(trimmed);
      if (cleaned.length >= MAX_KEYWORDS_PER_LANGUAGE) break;
    }
    if (cleaned.length > 0) {
      keywords[lang] = cleaned;
      total += cleaned.length;
    }
  }
  if (total === 0) throw new LLMValidationError("Search plan has no keywords");

  let region = "";
  if ("region" in raw && raw.region !== undefined && raw.region !== null) {
    if (typeof raw.region !== "string") throw new LLMValidationError("region must be a string");
    const candidate = raw.region.trim().toUpperCase();
    if (REGIONS.some((r) => r.code === candidate)) region = candidate;
  }

  let timeRange: TimeRange = "any";
  if ("timeRange" in raw && raw.timeRange !== undefined && raw.timeRange !== null) {
    if (typeof raw.timeRange !== "string" || !VALID_RANGES.includes(raw.timeRange as TimeRange)) {
      throw new LLMValidationError("timeRange must be day, week, month, or any");
    }
    timeRange = raw.timeRange as TimeRange;
  }

  return { keywords, region, timeRange };
}

/**
 * Validate a ranking response into 0-based article indices. Accepts
 * `{"order":[1,3,2]}`, `{"items":[{"index":1}]}`, or `[1,3,2]`. Out-of-range or
 * duplicate indices are dropped; unlisted articles keep their original order.
 */
export function validateRanking(raw: unknown, count: number): number[] {
  let list: unknown[] | null = null;
  if (Array.isArray(raw)) {
    list = raw;
  } else if (raw && typeof raw === "object") {
    if ("order" in raw && Array.isArray(raw.order)) list = raw.order;
    else if ("items" in raw && Array.isArray(raw.items)) {
      list = raw.items.map((item) => {
        if (item && typeof item === "object" && "index" in item) return item.index;
        return item;
      });
    }
  }
  const seen = new Set<number>();
  const ordered: number[] = [];
  for (const value of list ?? []) {
    if (typeof value !== "number" || !Number.isInteger(value)) continue;
    const index = value - 1;
    if (index < 0 || index >= count || seen.has(index)) continue;
    seen.add(index);
    ordered.push(index);
  }
  for (let i = 0; i < count; i++) {
    if (!seen.has(i)) ordered.push(i);
  }
  return ordered;
}

/**
 * Remove citation numbers that point outside the fetched article list.
 * Handles single [1] and grouped markers like [1, 3]; invalid numbers inside a
 * group are dropped and an empty group is removed.
 */
export function sanitizeAnswerText(text: string, count: number): { text: string; markers: number[] } {
  const markers: number[] = [];
  const cleaned = text.replace(/ ?\[([ \t]*\d+(?:[ \t]*,[ \t]*\d+)*[ \t]*)\]/g, (match, inner: string) => {
    const rawNumbers = inner.split(",").map((part) => part.trim());
    const valid: string[] = [];
    for (const digits of rawNumbers) {
      const n = Number(digits);
      if (!/^\d+$/.test(digits) || !Number.isInteger(n) || n < 1 || n > count) continue;
      valid.push(String(n));
      if (!markers.includes(n)) markers.push(n);
    }
    if (valid.length === 0) return "";
    if (rawNumbers.length === 1) return match;
    const leading = match.startsWith(" ") ? " " : "";
    return `${leading}[${valid.join(", ")}]`;
  });
  return { text: cleaned.replace(/[ \t]+\n/g, "\n").replace(/ {2,}/g, " ").trim(), markers };
}

/**
 * Validate the answer payload `{answer, citations}`. Only citations that map to
 * fetched articles survive; invalid markers are stripped from the text.
 */
export function validateAnswer(raw: unknown, count: number): ValidatedAnswer {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new LLMValidationError("Answer must be an object");
  }
  if (!("answer" in raw) || typeof raw.answer !== "string") {
    throw new LLMValidationError("answer must be a string");
  }
  const trimmed = raw.answer.trim();
  if (!trimmed) throw new LLMValidationError("answer is empty");
  if (trimmed.length > MAX_ANSWER_LEN) throw new LLMValidationError("answer is too long");

  const declared: number[] = [];
  if ("citations" in raw && raw.citations !== undefined) {
    if (!Array.isArray(raw.citations)) throw new LLMValidationError("citations must be an array");
    for (const value of raw.citations) {
      if (typeof value !== "number" || !Number.isInteger(value)) {
        throw new LLMValidationError("citations must contain integers");
      }
      if (value >= 1 && value <= count && !declared.includes(value)) declared.push(value);
    }
  }

  const { text, markers } = sanitizeAnswerText(trimmed, count);
  if (!text) throw new LLMValidationError("answer has no content after citation cleanup");
  const citations = [...markers];
  for (const n of declared) if (!citations.includes(n)) citations.push(n);
  citations.sort((a, b) => a - b);
  return { answer: text, citations };
}
