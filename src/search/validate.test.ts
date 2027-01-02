import { describe, expect, it } from "vitest";
import {
  LLMValidationError,
  extractJsonValue,
  sanitizeAnswerText,
  validateAnswer,
  validateRanking,
  validateSearchPlan,
} from "./validate";

describe("extractJsonValue", () => {
  it("parses plain JSON, fenced JSON and JSON embedded in prose", () => {
    expect(extractJsonValue('{"a":1}')).toEqual({ a: 1 });
    expect(extractJsonValue('```json\n{"a":2}\n```')).toEqual({ a: 2 });
    expect(extractJsonValue('Here you go:\n{"a":3}\nthanks')).toEqual({ a: 3 });
    expect(extractJsonValue("Result: [1, 2, 3]")).toEqual([1, 2, 3]);
  });

  it("throws on non-JSON output and non-text", () => {
    expect(() => extractJsonValue("no json here")).toThrow(LLMValidationError);
    expect(() => extractJsonValue("<html>")).toThrow(LLMValidationError);
    expect(() => extractJsonValue(42 as unknown as string)).toThrow(LLMValidationError);
  });
});

describe("validateSearchPlan", () => {
  it("accepts a valid plan and lowercases language keys", () => {
    const plan = validateSearchPlan({
      keywords: { EN: ["ai regulation", " eu ai act ", "ai regulation"], vi: ["quy định ai"] },
      region: "de",
      timeRange: "week",
    });
    expect(plan.keywords).toEqual({ en: ["ai regulation", "eu ai act"], vi: ["quy định ai"] });
    expect(plan.region).toBe("DE");
    expect(plan.timeRange).toBe("week");
  });

  it("ignores unknown regions and defaults timeRange to any", () => {
    const plan = validateSearchPlan({ keywords: { en: ["news"] }, region: "ZZ" });
    expect(plan.region).toBe("");
    expect(plan.timeRange).toBe("any");
  });

  it("rejects wrong shapes and invalid values", () => {
    expect(() => validateSearchPlan(null)).toThrow(LLMValidationError);
    expect(() => validateSearchPlan([])).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({})).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: [] })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { en: "news" } })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { en: [42] } })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { en: [] } })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { en: ["ok"] }, timeRange: "year" })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { "not-a-lang": ["x"] } })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { en: ["ok"] }, region: 5 })).toThrow(LLMValidationError);
    expect(() => validateSearchPlan({ keywords: { en: ["x".repeat(200)] } })).toThrow(LLMValidationError);
  });

  it("caps keywords per language and drops blank entries", () => {
    const plan = validateSearchPlan({ keywords: { en: ["", "a", "b", "c", "d", "e", "f", "g", "h"] } });
    expect(plan.keywords.en).toEqual(["a", "b", "c", "d", "e", "f"]);
  });
});

describe("validateRanking", () => {
  it("converts 1-based order to 0-based, drops invalid/duplicate indices and appends the rest", () => {
    expect(validateRanking({ order: [3, 3, 99, 0, 1] }, 4)).toEqual([2, 0, 1, 3]);
    expect(validateRanking({ items: [{ index: 2 }, { index: "x" }, { index: 1 }] }, 3)).toEqual([1, 0, 2]);
    expect(validateRanking([2, 1], 3)).toEqual([1, 0, 2]);
  });

  it("falls back to identity order for invalid payloads", () => {
    expect(validateRanking(null, 3)).toEqual([0, 1, 2]);
    expect(validateRanking({ order: "nope" }, 3)).toEqual([0, 1, 2]);
    expect(validateRanking({ order: [1.5, 0, -2, 100] }, 3)).toEqual([0, 1, 2]);
    expect(validateRanking({ order: [] }, 0)).toEqual([]);
  });
});

describe("validateAnswer", () => {
  it("keeps valid citations, strips hallucinated markers and merges declared citations", () => {
    const result = validateAnswer(
      { answer: "Fact one [1]. Bogus [9]. Also [2].", citations: [2, 9, 0] },
      3,
    );
    expect(result.answer).toBe("Fact one [1]. Bogus. Also [2].");
    expect(result.citations).toEqual([1, 2]);
  });

  it("does not fail on non-numeric citations when they are strings (rejects)", () => {
    expect(() => validateAnswer({ answer: "ok [1]", citations: ["1"] }, 1)).toThrow(LLMValidationError);
  });

  it("rejects empty or malformed answers", () => {
    expect(() => validateAnswer(null, 1)).toThrow(LLMValidationError);
    expect(() => validateAnswer({ answer: "" }, 1)).toThrow(LLMValidationError);
    expect(() => validateAnswer({ answer: 42 }, 1)).toThrow(LLMValidationError);
    expect(() => validateAnswer({ answer: "[5]", citations: [] }, 2)).toThrow(LLMValidationError);
    expect(() => validateAnswer({ answer: "ok", citations: "1" }, 1)).toThrow(LLMValidationError);
    expect(() => validateAnswer({ answer: "x".repeat(5000) }, 1)).toThrow(LLMValidationError);
  });

  it("validates grouped citations like [1, 3] and strips only invalid numbers", () => {
    const grouped = validateAnswer({ answer: "Fact [1, 3]. Bad [1, 9]. Gone [7, 8].", citations: [] }, 3);
    expect(grouped.answer).toBe("Fact [1, 3]. Bad [1]. Gone.");
    expect(grouped.citations).toEqual([1, 3]);
  });

  it("never cites more articles than were fetched", () => {
    const only = validateAnswer({ answer: "Claim [1] [2] [3]", citations: [1, 2, 3] }, 1);
    expect(only.answer).toBe("Claim [1]");
    expect(only.citations).toEqual([1]);
  });
});

describe("sanitizeAnswerText", () => {
  it("removes out-of-range markers and reports valid ones in order", () => {
    expect(sanitizeAnswerText("a [2] b [0] c [2] d [7]", 2)).toEqual({ text: "a [2] b c [2] d", markers: [2] });
  });
});
