import type { AiMapping, RawWidgetIntent } from "./protocol";
import { isSafeHttpsUrl } from "./safety";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isStringRecord(value: unknown): value is Record<string, string> {
  if (!isRecord(value)) return false;
  return Object.values(value).every((entry) => typeof entry === "string");
}

function validateGenericParams(params: Record<string, unknown>): boolean {
  const request = params.request;
  if (!isRecord(request)) return false;
  if (!isNonEmptyString(request.url)) return false;
  // Keys may appear as {{NAME}} placeholders; validate the URL shape with a
  // benign placeholder substitution. The final substituted URL is validated
  // again immediately before fetching.
  const expanded = request.url.replace(/\{\{\w+\}\}/g, "placeholder");
  if (!isSafeHttpsUrl(expanded)) return false;
  if (request.method !== undefined && request.method !== "GET") return false;
  if (request.headers !== undefined && !isStringRecord(request.headers)) return false;
  if (request.needsKey !== undefined && typeof request.needsKey !== "string") return false;
  if (params.sourceName !== undefined && typeof params.sourceName !== "string") return false;
  return true;
}

function isRawWidget(value: unknown): value is RawWidgetIntent {
  if (!isRecord(value)) return false;
  if (typeof value.type !== "string") return false;
  if (!isNonEmptyString(value.title)) return false;
  if (!isRecord(value.params)) return false;
  const params = value.params;

  switch (value.type) {
    case "news":
      return isNonEmptyString(params.query);
    case "stocks": {
      if (Array.isArray(params.symbols)) {
        if (params.symbols.length === 0 || !params.symbols.every(isNonEmptyString)) return false;
      } else if (!isNonEmptyString(params.symbol)) {
        return false;
      }
      return params.range === undefined || params.range === "1D" || params.range === "1W" || params.range === "1M";
    }
    case "weather":
      return isNonEmptyString(params.location);
    case "sports": {
      if (!isNonEmptyString(params.sport) || !isNonEmptyString(params.league)) return false;
      if (params.mode !== undefined && params.mode !== "team" && params.mode !== "scoreboard") return false;
      return params.team === undefined || params.team === null || typeof params.team === "string";
    }
    case "generic":
      return validateGenericParams(params);
    case "unsupported":
      return true;
    default:
      return false;
  }
}

export function validateParseResponse(content: string): RawWidgetIntent[] | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.widgets)) return null;
  if (parsed.widgets.length === 0 || parsed.widgets.length > 8) return null;
  const widgets: RawWidgetIntent[] = [];
  for (const raw of parsed.widgets) {
    if (!isRawWidget(raw)) return null;
    widgets.push(raw);
  }
  return widgets;
}

export function validateShapeResponse(content: string): AiMapping | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(parsed)) return null;

  const mapping: AiMapping = {};
  let hasFields = false;

  if (parsed.rows !== undefined) {
    if (!Array.isArray(parsed.rows)) return null;
    const rows: { label: string; path: string }[] = [];
    for (const row of parsed.rows) {
      if (!isRecord(row) || !isNonEmptyString(row.label) || !isNonEmptyString(row.path)) return null;
      rows.push({ label: row.label, path: row.path });
    }
    if (rows.length > 0) {
      mapping.rows = rows;
      hasFields = true;
    }
  }

  if (parsed.list !== undefined && parsed.list !== null) {
    const list = parsed.list;
    if (!isRecord(list) || !isNonEmptyString(list.path) || !isNonEmptyString(list.titlePath)) {
      return null;
    }
    const mappedList: NonNullable<AiMapping["list"]> = {
      path: list.path,
      titlePath: list.titlePath,
    };
    if (list.subtitlePath !== undefined) {
      if (typeof list.subtitlePath !== "string") return null;
      mappedList.subtitlePath = list.subtitlePath;
    }
    if (list.urlPath !== undefined) {
      if (typeof list.urlPath !== "string") return null;
      mappedList.urlPath = list.urlPath;
    }
    mapping.list = mappedList;
    hasFields = true;
  }

  return hasFields ? mapping : null;
}

export function validateSummaryResponse(content: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || !isNonEmptyString(parsed.summary)) return null;
  return parsed.summary.trim();
}
