import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AIContext } from "../ai/AIContext";
import { DEFAULT_AI_SETTINGS } from "../ai/settings";
import { I18nContext, createTranslator } from "../i18n";
import { replaceReaderStores } from "../storage/readerStore";
import type { Article } from "../types/news";
import { ArticleCard } from "./ArticleCard";
import { NewsWidget } from "./NewsWidget";

const wrap = (ui: React.ReactNode) => (
  <I18nContext.Provider value={{ language: "en", region: "US", t: createTranslator("en") }}>
    <AIContext.Provider value={{ settings: DEFAULT_AI_SETTINGS, ready: false, setSettings: () => undefined }}>
      {ui}
    </AIContext.Provider>
  </I18nContext.Provider>
);

const makeArticles = (count: number): Article[] =>
  Array.from({ length: count }, (_, i) => ({
    title: `Story ${i + 1}`,
    url: `https://example.com/${i + 1}`,
    source: "Example",
    publishedAt: new Date(Date.UTC(2027, 0, 2, 12 - i)).toISOString(),
  }));

describe("topic grid", () => {
  it("shows seven stories with a lead card, then reveals the rest with Show more", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const { container } = render(wrap(<NewsWidget articles={makeArticles(9)} widgetId="grid-limit" lead storyLimit={7} />));
    expect(container.querySelectorAll(".article-card")).toHaveLength(7);
    expect(container.querySelector(".news-grid > li")?.className).toContain("is-lead");
    expect(container.querySelectorAll(".news-grid > li.is-lead")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Show more" }));
    expect(container.querySelectorAll(".article-card")).toHaveLength(9);
    expect(screen.queryByRole("button", { name: "Show more" })).toBeNull();
  });

  it("renders a source-initial placeholder when an article has no image", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const article = makeArticles(1)[0];
    const { container } = render(
      wrap(
        <ArticleCard
          article={article}
          read={false}
          saved={false}
          onRead={() => undefined}
          onSave={() => undefined}
          onUnsave={() => undefined}
        />,
      ),
    );
    expect(container.querySelector(".article-image-placeholder")?.textContent).toBe("E");
    expect(container.querySelector(".article-media")?.getAttribute("href")).toBe(article.url);
  });

  it("honors loadImages=false and falls back when an image fails", () => {
    replaceReaderStores({ readIds: [], savedItems: [], summaries: {}, topicFeeds: [], filters: {} });
    const article = { ...makeArticles(1)[0], imageUrl: "https://cdn.example.com/photo.jpg" };
    const props = {
      article,
      read: false,
      saved: false,
      onRead: () => undefined,
      onSave: () => undefined,
      onUnsave: () => undefined,
    };
    const { container, rerender } = render(wrap(<ArticleCard {...props} loadImages={false} />));
    expect(container.querySelector(".article-image img")).toBeNull();
    expect(container.querySelector(".article-image-placeholder")?.textContent).toBe("E");

    rerender(wrap(<ArticleCard {...props} />));
    const img = container.querySelector(".article-image img") as HTMLImageElement;
    expect(img.getAttribute("loading")).toBe("lazy");
    expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
    fireEvent.error(img);
    expect(container.querySelector(".article-image img")).toBeNull();
    expect(container.querySelector(".article-image-placeholder")?.textContent).toBe("E");
  });
});
