/**
 * Validated extraction of assistant text from raw provider JSON payloads.
 * Provider responses are untrusted shape: narrow with `in` / `typeof` before reading.
 */

export function extractChatCompletionText(data: unknown): string {
  if (!data || typeof data !== "object" || !("choices" in data)) return "";
  const choices = data.choices;
  if (!Array.isArray(choices) || choices.length === 0) return "";
  const first: unknown = choices[0];
  if (!first || typeof first !== "object" || !("message" in first)) return "";
  const message = first.message;
  if (!message || typeof message !== "object" || !("content" in message)) return "";
  return typeof message.content === "string" ? message.content : "";
}

export interface GeminiExtract {
  text: string;
  blockReason?: string;
}

export function extractGeminiText(data: unknown): GeminiExtract {
  let text = "";
  if (data && typeof data === "object" && "candidates" in data && Array.isArray(data.candidates)) {
    const first: unknown = data.candidates[0];
    if (first && typeof first === "object" && "content" in first) {
      const content = first.content;
      if (content && typeof content === "object" && "parts" in content && Array.isArray(content.parts)) {
        const pieces: string[] = [];
        for (const part of content.parts) {
          if (part && typeof part === "object" && "text" in part && typeof part.text === "string") {
            pieces.push(part.text);
          }
        }
        text = pieces.join("");
      }
    }
  }
  let blockReason: string | undefined;
  if (data && typeof data === "object" && "promptFeedback" in data) {
    const feedback = data.promptFeedback;
    if (feedback && typeof feedback === "object" && "blockReason" in feedback && typeof feedback.blockReason === "string") {
      blockReason = feedback.blockReason;
    }
  }
  return { text, blockReason };
}
