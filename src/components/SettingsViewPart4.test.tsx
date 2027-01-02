import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AIContext } from "../ai/AIContext";
import { DEFAULT_AI_SETTINGS } from "../ai/settings";
import { I18nContext, createTranslator } from "../i18n";
import { defaultPrefs, type Prefs } from "../settings/schema";
import { SettingsView } from "./SettingsView";

function makePrefs(patch: Partial<Prefs> = {}): Prefs {
  return { ...defaultPrefs(), onboarded: true, language: "en", region: "US", ...patch };
}

function renderSettings(prefs: Prefs, onUpdatePrefs = vi.fn()) {
  render(
    <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>
      <AIContext.Provider value={{ settings: DEFAULT_AI_SETTINGS, ready: false, setSettings: () => undefined }}>
        <SettingsView prefs={prefs} onUpdatePrefs={onUpdatePrefs} />
      </AIContext.Provider>
    </I18nContext.Provider>,
  );
  return onUpdatePrefs;
}

describe("Settings page customization", () => {
  it("shows a Modified marker and per-item reset for changed settings", () => {
    const update = renderSettings(makePrefs({ theme: "light" }));
    const select = screen.getByLabelText("Theme");
    const row = select.closest(".settings-row") as HTMLElement;
    expect(within(row).getByText("Modified")).toBeTruthy();
    fireEvent.click(within(row).getByRole("button", { name: "Reset" }));
    expect(update).toHaveBeenCalledWith({ theme: "dark" });
  });

  it("filters sections by search and category sidebar", () => {
    renderSettings(makePrefs());
    const search = screen.getByLabelText("Search settings");
    fireEvent.change(search, { target: { value: "Provider" } });
    expect(screen.getByLabelText("Provider")).toBeTruthy();
    expect(screen.queryByLabelText("Theme")).toBeNull();

    fireEvent.change(search, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Shortcuts" }));
    expect(screen.getByText("Keyboard shortcuts")).toBeTruthy();
    expect(screen.queryByLabelText("Provider")).toBeNull();
  });

  it("resets settings with undo", () => {
    const prefs = makePrefs({ theme: "light" });
    const update = renderSettings(prefs);
    fireEvent.click(screen.getByRole("button", { name: "Reset settings" }));
    expect(update).toHaveBeenCalledTimes(1);
    expect(update.mock.calls[0][0]).toMatchObject({ theme: "dark", onboarded: true });
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(update).toHaveBeenLastCalledWith(expect.objectContaining({ theme: "light" }));
  });

  it("edits settings as JSON with validation errors, CSS confirmation and no API keys", async () => {
    const update = renderSettings(makePrefs());
    fireEvent.click(screen.getByRole("button", { name: "Edit as JSON" }));
    const editor = screen.getByRole("textbox", { name: "Settings JSON" }) as HTMLTextAreaElement;
    expect(editor.value).not.toContain("apiKey");
    const parsed = JSON.parse(editor.value) as Record<string, unknown>;
    expect(parsed.theme).toBe("dark");
    expect(parsed).not.toHaveProperty("apiKeys");

    fireEvent.change(editor, { target: { value: "{" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByRole("alert").textContent).toContain("Fix these errors");

    parsed.theme = "ocean";
    fireEvent.change(editor, { target: { value: JSON.stringify(parsed) } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    await waitFor(() => expect(update).toHaveBeenCalledWith(expect.objectContaining({ theme: "ocean" })));
    expect(screen.queryByRole("textbox", { name: "Settings JSON" })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Edit as JSON" }));
    const editor2 = screen.getByRole("textbox", { name: "Settings JSON" }) as HTMLTextAreaElement;
    const parsed2 = JSON.parse(editor2.value) as Record<string, unknown>;
    parsed2.customCss = ".article-title { letter-spacing: 0; }";
    fireEvent.change(editor2, { target: { value: JSON.stringify(parsed2) } });
    fireEvent.click(screen.getByRole("button", { name: "Apply" }));
    expect(screen.getByText("The JSON changes custom CSS. Apply it too?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Import and apply CSS" }));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(expect.objectContaining({ customCss: ".article-title { letter-spacing: 0; }" })),
    );
  });
});
