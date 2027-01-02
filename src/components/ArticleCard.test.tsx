import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIContext } from "../ai/AIContext";
import { saveApiKey, type AISettings } from "../ai/settings";
import { I18nContext, createTranslator } from "../i18n";
import { getReaderSnapshot, getSummary, replaceReaderStores, useSummaries } from "../storage/readerStore";
import { installFetchMock, jsonResponse } from "../test/helpers";
import type { Article } from "../types/news";
import { ArticleCard } from "./ArticleCard";

const article: Article = {
  title: "Test story",
  url: "https://example.com/story",
  source: "Example",
  publishedAt: "2027-01-02T08:00:00.000Z",
  description: "Some snippet",
};

const settings: AISettings = { provider: "gemini", models: {}, hasKey: { gemini: true } };

function Harness() {
  const summaries = useSummaries();
  return (
    <ArticleCard
      article={article}
      summary={summaries[article.url]}
      read={false}
      saved={false}
      onRead={() => undefined}
      onSave={() => undefined}
      onUnsave={() => undefined}
    />
  );
}

function renderCard() {
  return render(
    <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>
      <AIContext.Provider value={{ settings, ready: true, setSettings: () => undefined }}>
        <Harness />
      </AIContext.Provider>
    </I18nContext.Provider>,
  );
}

beforeEach(async () => {
  replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
  await saveApiKey("gemini", "test-key");
});

describe("ArticleCard summaries", () => {
  it("does not summarize on render; only on demand", async () => {
    const calls = installFetchMock(() => jsonResponse({ candidates: [{ content: { parts: [{ text: "AI summary text." }] } }] }));
    renderCard();
    expect(screen.getByText("Test story")).toBeTruthy();
    expect(screen.queryByText("AI summary text.")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("caches a successful AI summary", async () => {
    installFetchMock(() => jsonResponse({ candidates: [{ content: { parts: [{ text: "AI summary text." }] } }] }));
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Summarize" }));
    await waitFor(() => expect(screen.getByText("AI summary text.")).toBeTruthy());
    expect(getSummary(article.url)).toBe("AI summary text.");
    // Summarize button disappears once cached
    expect(screen.queryByRole("button", { name: "Summarize" })).toBeNull();
  });

  it("does not cache failed AI summaries and shows an error", async () => {
    installFetchMock(() => jsonResponse({ error: { code: 400, message: "API key not valid" } }, 400));
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: "Summarize" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("The API key was rejected. Check it in Settings."));
    expect(getSummary(article.url)).toBeUndefined();
    expect(getReaderSnapshot().summaries).toEqual({});
    // Button is available again to retry
    expect(screen.getByRole("button", { name: "Summarize" })).toBeTruthy();
    vi.unstubAllGlobals();
  });
});
