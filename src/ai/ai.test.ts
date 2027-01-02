import { afterEach, describe, expect, it, vi } from "vitest";
import { installChromeStorageMock, installFetchMock, jsonResponse } from "../test/helpers";
import { completeWithSettings, testProviderConnection } from "./complete";
import { getProvider } from "./providers";
import {
  clearApiKey,
  getApiKey,
  loadAISettings,
  saveAISettings,
  saveApiKey,
  type AISettings,
} from "./settings";
import { AIError } from "./types";

const geminiOk = () => jsonResponse({ candidates: [{ content: { parts: [{ text: "hello" }] } }] });
const openAiOk = () => jsonResponse({ choices: [{ message: { content: "hi there" } }] });

async function withKey(provider: "gemini" | "openai" | "openrouter", key = "secret-key-123"): Promise<AISettings> {
  await saveApiKey(provider, key);
  return { provider, models: {}, hasKey: { [provider]: true } };
}

afterEach(() => {
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});

describe("key storage", () => {
  it("stores keys in chrome.storage.local (not localStorage), never in settings, and clears them", async () => {
    const store = installChromeStorageMock();
    await saveApiKey("gemini", "  AIza-secret  ");
    expect(store["ai.keys.v1"]).toEqual({ gemini: "AIza-secret" });
    expect(window.localStorage.getItem("ai.keys.v1")).toBeNull();
    expect(await getApiKey("gemini")).toBe("AIza-secret");
    const loaded = await loadAISettings();
    expect(loaded.hasKey).toEqual({ gemini: true });
    expect(JSON.stringify(loaded)).not.toContain("AIza-secret");
    await clearApiKey("gemini");
    expect(store["ai.keys.v1"]).toBeUndefined();
    expect((await loadAISettings()).hasKey).toEqual({});
  });

  it("falls back to localStorage outside an extension context", async () => {
    await saveApiKey("openai", "sk-test");
    expect(await getApiKey("openai")).toBe("sk-test");
    await clearApiKey("openai");
    expect(await getApiKey("openai")).toBe("");
  });

  it("persists provider and model overrides", async () => {
    installChromeStorageMock();
    await saveAISettings({ provider: "openrouter", models: { openrouter: "google/gemini-helium", gemini: " " } });
    const loaded = await loadAISettings();
    expect(loaded.provider).toBe("openrouter");
    expect(loaded.models).toEqual({ openrouter: "google/gemini-helium" });
  });
});

describe("provider adapters", () => {
  it("calls Gemini's generateContent endpoint with x-goog-api-key and the configured model", async () => {
    const calls = installFetchMock(() => geminiOk());
    const settings = await withKey("gemini");
    settings.models.gemini = "gemini-helium";
    const text = await completeWithSettings(settings, [{ role: "user", content: "ping" }], { json: true });
    expect(text).toBe("hello");
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers["x-goog-api-key"]).toBe("secret-key-123");
    const body = JSON.parse(String(calls[0].init?.body));
    expect(body.contents[0].parts[0].text).toBe("ping");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("calls OpenAI chat completions with Bearer auth and default model gpt-6-luna", async () => {
    const calls = installFetchMock(() => openAiOk());
    const settings = await withKey("openai");
    expect(await completeWithSettings(settings, [{ role: "user", content: "hi" }])).toBe("hi there");
    expect(calls[0].url).toBe("https://api.openai.com/v1/chat/completions");
    const headers = calls[0].init?.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer secret-key-123");
    expect(JSON.parse(String(calls[0].init?.body)).model).toBe("gpt-6-luna");
  });

  it("calls OpenRouter chat completions with Bearer auth and default google/gemini-helium model", async () => {
    const calls = installFetchMock(() => openAiOk());
    const settings = await withKey("openrouter");
    expect(await completeWithSettings(settings, [{ role: "user", content: "hi" }])).toBe("hi there");
    expect(calls[0].url).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(JSON.parse(String(calls[0].init?.body)).model).toBe("google/gemini-helium");
  });

  it("sends each key only to its own provider domain and never logs it", async () => {
    const spy = vi.spyOn(console, "log");
    const errSpy = vi.spyOn(console, "error");
    const warnSpy = vi.spyOn(console, "warn");
    for (const [provider, key] of [
      ["gemini", "gem-key"],
      ["openai", "oa-key"],
      ["openrouter", "or-key"],
    ] as const) {
      const calls = installFetchMock(() => (provider === "gemini" ? geminiOk() : openAiOk()));
      await saveApiKey(provider, key);
      await completeWithSettings({ provider, models: {}, hasKey: { [provider]: true } }, [{ role: "user", content: "x" }]);
      expect(calls[0].url).toMatch(new RegExp(`^https://${provider === "gemini" ? "generativelanguage.googleapis.com" : provider === "openai" ? "api.openai.com" : "openrouter.ai"}/`));
    }
    for (const spyFn of [spy, errSpy, warnSpy]) {
      for (const call of spyFn.mock.calls) {
        expect(call.join(" ")).not.toMatch(/gem-key|oa-key|or-key/);
      }
    }
    spy.mockRestore();
    errSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it("maps HTTP failures to clear error codes", async () => {
    const settings = await withKey("openai");
    const cases: [number, unknown, string][] = [
      [401, { error: { message: "Incorrect API key" } }, "invalid_key"],
      [403, { error: { message: "forbidden" } }, "invalid_key"],
      [429, { error: { message: "Rate limit reached" } }, "rate_limit"],
      [429, { error: { message: "You exceeded your current quota" } }, "quota"],
      [402, { error: { message: "Insufficient credits" } }, "quota"],
      [500, { error: { message: "oops" } }, "unknown"],
      [503, { error: { message: "overloaded" } }, "unavailable"],
    ];
    for (const [status, body, expected] of cases) {
      installFetchMock(() => jsonResponse(body, status));
      await expect(completeWithSettings(settings, [{ role: "user", content: "x" }])).rejects.toMatchObject({
        name: "AIError",
        code: expected,
      });
    }
  });

  it("maps Gemini API_KEY_INVALID 400 responses to invalid_key", async () => {
    installFetchMock(() =>
      jsonResponse({ error: { code: 400, message: "API key not valid. Please pass a valid API key." } }, 400),
    );
    const settings = await withKey("gemini");
    await expect(completeWithSettings(settings, [{ role: "user", content: "x" }])).rejects.toMatchObject({
      code: "invalid_key",
    });
  });

  it("times out slow providers and reports offline before fetching", async () => {
    installFetchMock((_url, init) => {
      const { promise, reject } = Promise.withResolvers<Response>();
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      return promise;
    });
    const settings = await withKey("openai");
    await expect(
      completeWithSettings(settings, [{ role: "user", content: "x" }], { timeoutMs: 20 }),
    ).rejects.toMatchObject({ code: "timeout" });

    let fetchCalled = false;
    installFetchMock(() => {
      fetchCalled = true;
      return openAiOk();
    });
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    await expect(completeWithSettings(settings, [{ role: "user", content: "x" }])).rejects.toMatchObject({
      code: "offline",
    });
    expect(fetchCalled).toBe(false);
  });

  it("reports missing_key without calling fetch", async () => {
    const calls = installFetchMock(() => openAiOk());
    const settings: AISettings = { provider: "openai", models: {}, hasKey: {} };
    await expect(completeWithSettings(settings, [{ role: "user", content: "x" }])).rejects.toMatchObject({
      code: "missing_key",
    });
    expect(calls).toHaveLength(0);
  });

  it("rejects invalid model names instead of building arbitrary URLs", async () => {
    installFetchMock(() => geminiOk());
    const settings = await withKey("gemini");
    settings.models.gemini = "../../evil?x=1";
    await expect(completeWithSettings(settings, [{ role: "user", content: "x" }])).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("supports the Test key action with a typed key or stored key", async () => {
    installChromeStorageMock();
    const calls = installFetchMock(() => openAiOk());
    await testProviderConnection({ providerId: "openai", apiKey: "typed-key", model: "gpt-6-luna" });
    expect((calls[0].init?.headers as Record<string, string>).Authorization).toBe("Bearer typed-key");

    await saveApiKey("openai", "stored-key");
    await testProviderConnection({ providerId: "openai" });
    expect((calls[1].init?.headers as Record<string, string>).Authorization).toBe("Bearer stored-key");

    installFetchMock(() => jsonResponse({ error: { message: "bad key" } }, 401));
    await expect(testProviderConnection({ providerId: "openai" })).rejects.toBeInstanceOf(AIError);
    await expect(testProviderConnection({ providerId: "gemini" })).rejects.toMatchObject({ code: "missing_key" });
  });
});

describe("Chrome built-in Prompt API adapter", () => {
  it("is available only when LanguageModel.availability() says available for the language", async () => {
    const availability = vi.fn(async () => "downloadable");
    const create = vi.fn();
    Object.assign(globalThis, { LanguageModel: { availability, create } });
    const provider = getProvider("chrome");
    expect(await provider.isAvailable?.("en")).toBe(false);
    expect(availability).toHaveBeenCalledWith({
      expectedInputs: [{ type: "text", languages: ["en"] }],
      expectedOutputs: [{ type: "text", languages: ["en"] }],
    });
    await expect(
      completeWithSettings({ provider: "chrome", models: {}, hasKey: {} }, [{ role: "user", content: "x" }], {
        language: "en",
      }),
    ).rejects.toMatchObject({ code: "unavailable" });
    expect(create).not.toHaveBeenCalled();
  });

  it("rejects languages the Prompt API does not support (e.g. Vietnamese)", async () => {
    const availability = vi.fn(async () => "available");
    Object.assign(globalThis, { LanguageModel: { availability, create: vi.fn() } });
    const provider = getProvider("chrome");
    expect(await provider.isAvailable?.("vi")).toBe(false);
    await expect(
      completeWithSettings({ provider: "chrome", models: {}, hasKey: {} }, [{ role: "user", content: "x" }], {
        language: "vi",
      }),
    ).rejects.toMatchObject({ code: "unavailable" });
  });

  it("prompts the on-device model when available and passes the system prompt", async () => {
    const session = { prompt: vi.fn(async () => '{"ok":true}'), destroy: vi.fn() };
    const create = vi.fn(async () => session);
    Object.assign(globalThis, { LanguageModel: { availability: vi.fn(async () => "available"), create } });
    const result = await completeWithSettings(
      { provider: "chrome", models: {}, hasKey: {} },
      [
        { role: "system", content: "be brief" },
        { role: "user", content: "say ok" },
      ],
      { language: "ja" },
    );
    expect(result).toBe('{"ok":true}');
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedInputs: [{ type: "text", languages: ["ja"] }],
        initialPrompts: [{ role: "system", content: "be brief" }],
      }),
    );
    expect(session.destroy).toHaveBeenCalled();
  });

  it("reports unavailable when LanguageModel is not present", async () => {
    const provider = getProvider("chrome");
    expect(await provider.isAvailable?.("en")).toBe(false);
  });
});
