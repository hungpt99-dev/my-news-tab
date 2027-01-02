import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AIContext } from "../ai/AIContext";
import { DEFAULT_AI_SETTINGS } from "../ai/settings";
import { I18nContext, createTranslator } from "../i18n";
import { replaceReaderStores, setFilter } from "../storage/readerStore";
import type { Article } from "../types/news";
import { NewsWidget } from "./NewsWidget";

const wrap = (ui: React.ReactNode) => (
  <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>
    <AIContext.Provider value={{ settings: DEFAULT_AI_SETTINGS, ready: false, setSettings: () => undefined }}>
      {ui}
    </AIContext.Provider>
  </I18nContext.Provider>
);

const articles: Article[] = [
  { title: "Older B", url: "https://example.com/1", source: "Beta", publishedAt: "2027-01-01T00:00:00.000Z" },
  { title: "Undated", url: "https://example.com/2", source: "Alpha", publishedAt: "" },
  { title: "Newest", url: "https://example.com/3", source: "Gamma", publishedAt: "2027-01-03T00:00:00.000Z" },
  { title: "Middle A", url: "https://example.com/4", source: "Alpha", publishedAt: "2027-01-02T00:00:00.000Z" },
  { title: "Older A", url: "https://example.com/5", source: "Alpha", publishedAt: "2027-01-01T00:00:00.000Z" },
];

function titles(container: HTMLElement): string[] {
  return [...container.querySelectorAll(".article-title")].map((el) => (el.textContent ?? "").trim());
}

describe("NewsWidget sorting", () => {
  it("sorts newest by publish date descending with undated last (not input order)", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const { container } = render(wrap(<NewsWidget articles={articles} widgetId="w-sort" />));
    expect(titles(container)).toEqual(["Newest", "Middle A", "Older B", "Older A", "Undated"]);
  });

  it("sorts by source when selected", async () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const { container } = render(wrap(<NewsWidget articles={articles} widgetId="w-source" />));
    const select = screen.getAllByRole("combobox")[0];
    fireEvent.change(select, { target: { value: "source" } });
    await waitFor(() =>
      expect(titles(container)).toEqual(["Undated", "Middle A", "Older A", "Older B", "Newest"]),
    );
  });

  it("preserves the provided ranking order when numbered (AI search results)", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const { container } = render(wrap(<NewsWidget articles={articles} widgetId="w-numbered" numbered />));
    expect(titles(container)).toEqual(["Older B", "Undated", "Newest", "Middle A", "Older A"]);
    expect(container.querySelectorAll(".article-cite-number")[0].textContent).toBe("[1]");
  });
});

describe("NewsWidget citation numbering and AI sorting", () => {
  it("keeps fixed citation numbers when filtering a numbered list", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    setFilter("w-fixed", { sourceFilter: ["Alpha"] });
    const { container } = render(wrap(<NewsWidget articles={articles} widgetId="w-fixed" numbered />));
    const numbers = [...container.querySelectorAll(".article-cite-number")].map((el) => el.textContent);
    expect(numbers).toEqual(["[2]", "[4]", "[5]"]);
    expect(titles(container)).toEqual(["Undated", "Middle A", "Older A"]);
  });

  it("offers Relevance, Newest and Source for AI results and sorts by date on Newest", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const { container } = render(wrap(<NewsWidget articles={articles} widgetId="w-ai" numbered />));
    const sortSelect = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    expect([...sortSelect.options].map((o) => o.value)).toEqual(["relevance", "newest", "source"]);
    expect(sortSelect.value).toBe("relevance");
    fireEvent.change(sortSelect, { target: { value: "newest" } });
    expect(titles(container)).toEqual(["Newest", "Middle A", "Older B", "Older A", "Undated"]);
    expect([...container.querySelectorAll(".article-cite-number")].map((el) => el.textContent)).toEqual([
      "[3]",
      "[4]",
      "[1]",
      "[5]",
      "[2]",
    ]);
  });
});
