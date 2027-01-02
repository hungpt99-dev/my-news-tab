import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AIContext } from "../ai/AIContext";
import { DEFAULT_AI_SETTINGS } from "../ai/settings";
import { I18nContext, createTranslator } from "../i18n";
import { runSearch, type SearchOutcome } from "../search/aiSearch";
import { getReaderSnapshot, replaceReaderStores, setFilter } from "../storage/readerStore";
import type { Article } from "../types/news";
import { SearchPanel } from "./SearchPanel";

vi.mock("../search/aiSearch", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../search/aiSearch")>();
  return { ...actual, runSearch: vi.fn() };
});

const mockRunSearch = vi.mocked(runSearch);

const ARTICLES: Article[] = [
  { title: "Alpha story", url: "https://example.com/1", source: "Alpha", publishedAt: "2027-01-03T00:00:00.000Z" },
  { title: "Beta story", url: "https://example.com/2", source: "Beta", publishedAt: "2027-01-01T00:00:00.000Z" },
  { title: "Gamma story", url: "https://example.com/3", source: "Gamma", publishedAt: "2027-01-02T00:00:00.000Z" },
];

const aiOutcome = (over: Partial<SearchOutcome> = {}): SearchOutcome => ({
  mode: "ai",
  articles: ARTICLES,
  answer: "Fact [1] and [3].",
  citations: [1, 3],
  plan: { keywords: { vi: ["giá vàng"], en: ["gold price"] }, region: "VN", timeRange: "day" },
  ...over,
});

function renderPanel(extra: { onOpenSettings?: () => void; onViewFeed?: () => void } = {}) {
  return render(
    <I18nContext.Provider
      value={{ language: "vi", region: "VN", newsLanguages: ["vi", "en"], t: createTranslator("vi") }}
    >
      <AIContext.Provider value={{ settings: DEFAULT_AI_SETTINGS, ready: true, setSettings: () => undefined }}>
        <SearchPanel {...extra} />
      </AIContext.Provider>
    </I18nContext.Provider>,
  );
}

function submit(query: string) {
  const input = screen.getByRole("searchbox");
  fireEvent.change(input, { target: { value: query } });
  fireEvent.click(screen.getByRole("button", { name: "Tìm kiếm" }));
}

beforeEach(() => {
  replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
  mockRunSearch.mockReset();
});

describe("SearchPanel filters and citations", () => {
  it("starts every new search with unfiltered results", async () => {
    setFilter("search", { readFilter: "unread", sourceFilter: ["Beta"], sortBy: "source" });
    mockRunSearch.mockResolvedValue(aiOutcome());
    renderPanel();
    submit("giá vàng");
    await waitFor(() => expect(mockRunSearch).toHaveBeenCalled());
    await waitFor(() => {
      const filter = getReaderSnapshot().filters.search;
      expect(filter.readFilter).toBe("all");
      expect(filter.sourceFilter).toEqual([]);
      expect(filter.sortBy).toBe("relevance");
    });
  });

  it("reveals and highlights the cited article after clearing filters that hide it", async () => {
    setFilter("search", { sourceFilter: ["Beta"] });
    mockRunSearch.mockResolvedValue(aiOutcome());
    renderPanel();
    submit("giá vàng");
    await waitFor(() => expect(screen.queryByText("Alpha story")).toBeNull());
    fireEvent.click(containerMarker("[1]"));
    await waitFor(() => expect(screen.getByText("Alpha story")).toBeTruthy());
    expect(getReaderSnapshot().filters.search.sourceFilter).toEqual([]);
    const card = document.getElementById("cite-1")!;
    expect(card.className).toContain("is-highlighted");
  });

  it("renders grouped citations such as [1, 3] as clickable markers", async () => {
    mockRunSearch.mockResolvedValue(aiOutcome({ answer: "Fact [1, 3].", citations: [1, 3] }));
    renderPanel();
    submit("giá vàng");
    await waitFor(() => expect(document.querySelector(".search-answer-text")?.textContent).toContain("Fact"));
    const markers = [...document.querySelectorAll(".cite-marker")];
    expect(markers.map((m) => m.textContent)).toEqual(["1", "3"]);
    fireEvent.click(containerMarker("[3]"));
    await waitFor(() => expect(document.getElementById("cite-3")?.className).toContain("is-highlighted"));
  });

  function containerMarker(text: string): Element {
    const marker = [...document.querySelectorAll(".cite-marker")].find(
      (el) => el.textContent === text || `[${el.textContent}]` === text,
    );
    if (!marker) throw new Error(`No citation marker ${text}`);
    return marker;
  }
});

describe("SearchPanel follow topic", () => {
  it("saves a short title plus planned keywords, region and time range", async () => {
    const longQuery = "giá vàng hôm nay và triển vọng thị trường quốc tế trong tuần này và tuần sau";
    mockRunSearch.mockResolvedValue(aiOutcome());
    renderPanel();
    submit(longQuery);
    await waitFor(() => expect(screen.getByRole("button", { name: /Theo dõi chủ đề/ })).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: /Theo dõi chủ đề/ }));
    const feed = getReaderSnapshot().topicFeeds[0];
    expect(feed.title).toBe(longQuery.slice(0, 60));
    expect(feed.title.length).toBeLessThanOrEqual(60);
    expect(feed.query).toBe("giá vàng");
    expect(feed.language).toBe("vi");
    expect(feed.region).toBe("VN");
    expect(feed.keywords).toEqual({ vi: ["giá vàng"], en: ["gold price"] });
    expect(feed.timeRange).toBe("day");
  });
});

describe("SearchPanel AI failure", () => {
  it("shows Retry and Open Settings when the AI answer is invalid", async () => {
    mockRunSearch.mockResolvedValue({
      mode: "ai",
      articles: ARTICLES,
      citations: [],
      answerFailed: true,
      plan: { keywords: { vi: ["giá vàng"] }, region: "VN", timeRange: "day" },
    });
    renderPanel();
    submit("giá vàng");
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("không thể tạo"));
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mở Cài đặt" })).toBeTruthy();
  });

  it("shows one clear message with Retry and Open Settings", async () => {
    const onOpenSettings = vi.fn();
    mockRunSearch.mockResolvedValue({
      mode: "keyword",
      articles: ARTICLES,
      citations: [],
      aiErrorCode: "rate_limit",
      planFallback: true,
    });
    renderPanel({ onOpenSettings });
    submit("giá vàng");
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent).toContain("giới hạn tốc độ");
    expect(screen.getAllByRole("button", { name: "Thử lại" })).toHaveLength(1);
    const settingsButton = screen.getByRole("button", { name: "Mở Cài đặt" });
    fireEvent.click(settingsButton);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    await waitFor(() => expect(mockRunSearch).toHaveBeenCalledTimes(2));
  });
});
