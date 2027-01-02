import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { I18nContext, createTranslator } from "../i18n";
import { installFetchMock, rssXml, textResponse } from "../test/helpers";
import { Onboarding, type OnboardingChoice } from "./Onboarding";

function renderOnboarding(onComplete: (choice: OnboardingChoice) => void, language: "en" | "vi" = "en") {
  return render(
    <I18nContext.Provider value={{ language, region: "US", t: createTranslator(language) }}>
      <Onboarding initialLanguage={language} initialRegion={language === "vi" ? "VN" : "US"} onComplete={onComplete} />
    </I18nContext.Provider>,
  );
}

function installPreviewFetch() {
  return installFetchMock((url) => {
    if (url.startsWith("https://news.google.com/rss")) {
      return textResponse(
        rssXml([
          { title: "Preview headline - Source", link: "https://example.com/p", source: "Source", pubDate: "Wed, 03 Jan 2027 08:00:00 GMT" },
        ]),
      );
    }
    return textResponse(rssXml([]));
  });
}

describe("Onboarding", () => {
  it("previews real headlines for the selected region without any key", async () => {
    installPreviewFetch();
    const onComplete = vi.fn();
    renderOnboarding(onComplete);
    await waitFor(() => expect(screen.getByText("Preview headline")).toBeTruthy());
  });

  it("completes with selected language, region and topics", async () => {
    installPreviewFetch();
    const onComplete = vi.fn();
    renderOnboarding(onComplete);
    fireEvent.click(screen.getByRole("button", { name: "Start reading" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith({
      language: "en",
      region: "US",
      topics: [
        { title: "World", query: "world news", topicId: "world" },
        { title: "Technology", query: "technology", topicId: "technology" },
      ],
    }));
  });

  it("derives topic titles and queries in the chosen language", async () => {
    installPreviewFetch();
    const onComplete = vi.fn();
    renderOnboarding(onComplete);
    fireEvent.change(screen.getByLabelText("Language"), { target: { value: "vi" } });
    expect(screen.getByText("Thế giới")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Start reading" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith({
      language: "vi",
      region: "US",
      topics: [
        { title: "Thế giới", query: "tin thế giới", topicId: "world" },
        { title: "Công nghệ", query: "công nghệ", topicId: "technology" },
      ],
    }));
  });

  it("requires at least one topic", () => {
    installPreviewFetch();
    const onComplete = vi.fn();
    renderOnboarding(onComplete);
    fireEvent.click(screen.getByLabelText("World"));
    fireEvent.click(screen.getByLabelText("Technology"));
    fireEvent.click(screen.getByRole("button", { name: "Start reading" }));
    expect(screen.getByRole("alert").textContent).toBe("Choose at least one topic.");
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("supports a custom topic", async () => {
    installPreviewFetch();
    const onComplete = vi.fn();
    renderOnboarding(onComplete);
    fireEvent.click(screen.getByLabelText("World"));
    fireEvent.click(screen.getByLabelText("Technology"));
    const input = screen.getByLabelText("Add another topic…");
    fireEvent.change(input, { target: { value: "Bitcoin" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    fireEvent.click(screen.getByRole("button", { name: "Start reading" }));
    await waitFor(() => expect(onComplete).toHaveBeenCalledWith({
      language: "en",
      region: "US",
      topics: [{ title: "Bitcoin", query: "Bitcoin" }],
    }));
  });
});
