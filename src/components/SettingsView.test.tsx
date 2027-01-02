import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIContext } from "../ai/AIContext";
import { DEFAULT_AI_SETTINGS, loadAISettings, type AISettings } from "../ai/settings";
import { I18nContext, createTranslator } from "../i18n";
import { defaultPrefs } from "../storage/prefsStorage";
import { installChromeStorageMock, installFetchMock, jsonResponse } from "../test/helpers";
import { SettingsView } from "./SettingsView";

let current: AISettings = DEFAULT_AI_SETTINGS;

function Wrapper() {
  return (
    <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>
      <AIContext.Provider value={{ settings: current, ready: false, setSettings: (next) => (current = next) }}>
        <SettingsView prefs={{ ...defaultPrefs(), onboarded: true, language: "en", region: "US" }} onUpdatePrefs={() => undefined} />
      </AIContext.Provider>
    </I18nContext.Provider>
  );
}

beforeEach(() => {
  current = DEFAULT_AI_SETTINGS;
});

describe("SettingsView news languages", () => {
  it("shows editable news language checkboxes capped at 3", () => {
    const update = vi.fn();
    render(
      <I18nContext.Provider value={{ language: "en", region: "VN", t: createTranslator("en") }}>
        <AIContext.Provider value={{ settings: DEFAULT_AI_SETTINGS, ready: false, setSettings: () => undefined }}>
          <SettingsView
            prefs={{ ...defaultPrefs(), onboarded: true, language: "en", region: "VN", newsLanguages: ["en", "vi"] }}
            onUpdatePrefs={update}
          />
        </AIContext.Provider>
      </I18nContext.Provider>,
    );
    expect(screen.getByRole("group", { name: "News languages" })).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Deutsch" }));
    expect(update).toHaveBeenCalledWith({ newsLanguages: ["en", "vi", "de"] });
  });

  it("disables additional languages once 3 are selected", () => {
    render(
      <I18nContext.Provider value={{ language: "en", region: "VN", t: createTranslator("en") }}>
        <AIContext.Provider value={{ settings: DEFAULT_AI_SETTINGS, ready: false, setSettings: () => undefined }}>
          <SettingsView
            prefs={{ ...defaultPrefs(), onboarded: true, language: "en", region: "VN", newsLanguages: ["en", "vi", "es"] }}
            onUpdatePrefs={() => undefined}
          />
        </AIContext.Provider>
      </I18nContext.Provider>,
    );
    expect((screen.getByRole("checkbox", { name: "Deutsch" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("checkbox", { name: "Français" }) as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByRole("checkbox", { name: "English" }) as HTMLInputElement).disabled).toBe(false);
  });
});

describe("SettingsView AI provider", () => {
  it("shows provider, model, masked key, Test key and step-by-step help", () => {
    render(<Wrapper />);
    expect(screen.getByLabelText("Provider")).toBeTruthy();
    expect(screen.getByLabelText("Model").getAttribute("placeholder")).toBe("Default: gemini-helium");
    expect(screen.getByLabelText("API key").getAttribute("type")).toBe("password");
    expect(screen.getByRole("button", { name: "Test key" })).toBeTruthy();
    expect(screen.getByText(/Open Google AI Studio and sign in/)).toBeTruthy();
    // Chrome built-in AI is not offered when LanguageModel is unavailable
    const options = [...(screen.getByLabelText("Provider") as HTMLSelectElement).options].map((o) => o.value);
    expect(options).toEqual(["gemini", "openai", "openrouter"]);
  });

  it("saves the key to chrome.storage.local and verifies it with Test key", async () => {
    const store = installChromeStorageMock();
    render(<Wrapper />);
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "AIza-typed-key" } });

    installFetchMock(() => jsonResponse({ candidates: [{ content: { parts: [{ text: "ok" }] } }] }));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store["ai.keys.v1"]).toEqual({ gemini: "AIza-typed-key" }));
    await waitFor(() => expect(screen.getByText("AI settings saved.")).toBeTruthy());

    const loaded = await loadAISettings();
    expect(loaded.hasKey).toEqual({ gemini: true });
    expect(JSON.stringify(loaded)).not.toContain("AIza-typed-key");
    expect(window.localStorage.getItem("ai.keys.v1")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Test key" }));
    await waitFor(() => expect(screen.getByText("Connection works — the key and model responded.")).toBeTruthy());
  });

  it("shows a clear message when the key is rejected by Test key", async () => {
    installChromeStorageMock();
    render(<Wrapper />);
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "bad-key" } });
    installFetchMock(() => jsonResponse({ error: { code: 400, message: "API key not valid" } }, 400));
    fireEvent.click(screen.getByRole("button", { name: "Test key" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("The API key was rejected"));
  });

  it("allows switching provider and customizing the model", async () => {
    const store = installChromeStorageMock();
    render(<Wrapper />);
    fireEvent.change(screen.getByLabelText("Provider"), { target: { value: "openrouter" } });
    expect(screen.getByLabelText("Model").getAttribute("placeholder")).toBe("Default: google/gemini-helium");
    expect(screen.getByText(/Open OpenRouter and sign in/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Model"), { target: { value: "openai/gpt-6-luna" } });
    const calls = installFetchMock(() => jsonResponse({ choices: [{ message: { content: "ok" } }] }));
    fireEvent.change(screen.getByLabelText("API key"), { target: { value: "or-key" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(store["ai.keys.v1"]).toEqual({ openrouter: "or-key" }));
    await waitFor(() => expect(store["ai.settings.v1"]).toMatchObject({
      provider: "openrouter",
      models: { openrouter: "openai/gpt-6-luna" },
    }));
    fireEvent.click(screen.getByRole("button", { name: "Test key" }));
    await waitFor(() => expect(calls.length).toBeGreaterThan(0));
    expect(JSON.parse(String(calls[0].init?.body)).model).toBe("openai/gpt-6-luna");
    vi.unstubAllGlobals();
  });
});
