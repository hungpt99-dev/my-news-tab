import { aiClient } from "./aiClient";
import type { GenericMapping } from "../types/widget";

/** Truncate a JSON sample so we don't blow the token budget on large responses. */
function sampleOf(raw: unknown, maxChars = 4000): string {
  let text: string;
  try {
    text = JSON.stringify(raw);
  } catch {
    text = String(raw);
  }
  return text.length > maxChars ? text.slice(0, maxChars) + "…(truncated)" : text;
}

/**
 * Ask the extension service worker how to extract widget data from an arbitrary
 * API response. Throws on failure so the caller can surface an error (a mapping
 * is required before a generic widget can render).
 */
export async function deriveMapping(prompt: string, rawResponse: unknown): Promise<GenericMapping> {
  const result = await aiClient.shape(prompt, sampleOf(rawResponse));
  if (!result.ok) throw new Error(result.error.message);

  const mapping: GenericMapping = result.data.mapping;
  if (!mapping.rows?.length && !mapping.list) {
    throw new Error("No displayable fields found in this response");
  }
  return mapping;
}
