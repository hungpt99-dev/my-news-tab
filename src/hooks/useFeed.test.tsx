import { act, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFeed, type FeedParams } from "./useFeed";
import { installFetchMock, rssXml, textResponse } from "../test/helpers";
import type { Article } from "../types/news";

const CACHE_KEY = "mynews.cache.feed:en:US:";

const cachedArticles: Article[] = [
  { title: "Cached story", url: "https://example.com/old", source: "Old", publishedAt: "2027-01-01T00:00:00.000Z" },
];

function writeCache(fetchedAt: number) {
  window.localStorage.setItem(
    CACHE_KEY,
    JSON.stringify({ v: 1, data: cachedArticles, fetchedAt }),
  );
}

function Probe({ params }: { params: FeedParams }) {
  const state = useFeed(params);
  return (
    <div>
      <output data-testid="status">{state.status}</output>
      {state.status === "success" && (
        <>
          <span data-testid="stale">{String(state.stale)}</span>
          <span data-testid="refreshing">{String(state.refreshing)}</span>
          {state.error && <span data-testid="error">{state.error}</span>}
          <ul>
            {state.articles.map((a) => (
              <li key={a.url}>{a.title}</li>
            ))}
          </ul>
          <button onClick={state.refresh}>refresh</button>
        </>
      )}
    </div>
  );
}

const params: FeedParams = { query: "", language: "en", region: "US" };

describe("useFeed", () => {
  it("uses fresh cache without fetching", async () => {
    writeCache(Date.now());
    const calls = installFetchMock(() => textResponse(rssXml([])));
    render(<Probe params={params} />);
    expect(screen.getByText("Cached story")).toBeTruthy();
    expect(screen.getByTestId("stale").textContent).toBe("false");
    await act(async () => {
      await Promise.resolve();
    });
    expect(calls).toHaveLength(0);
  });

  it("keeps stale cached articles visible while a refresh is in flight, then swaps in new data", async () => {
    writeCache(Date.now() - 3 * 60 * 60 * 1000);
    const deferred = Promise.withResolvers<Response>();
    const calls = installFetchMock((url) => {
      if (url.startsWith("https://news.google.com/rss")) return deferred.promise;
      return textResponse(rssXml([]));
    });
    render(<Probe params={params} />);

    // Cached data visible immediately while the refresh is pending.
    expect(screen.getByText("Cached story")).toBeTruthy();
    expect(screen.getByTestId("stale").textContent).toBe("true");
    expect(screen.getByTestId("refreshing").textContent).toBe("true");
    expect(calls.some((c) => c.url.startsWith("https://news.google.com/rss"))).toBe(true);

    deferred.resolve(
      textResponse(
        rssXml([
          {
            title: "Fresh story",
            link: "https://example.com/new",
            source: "New",
            pubDate: "Wed, 03 Jan 2027 08:00:00 GMT",
          },
        ]),
      ),
    );
    await waitFor(() => expect(screen.getByText("Fresh story")).toBeTruthy());
    expect(screen.queryByText("Cached story")).toBeNull();
    expect(screen.getByTestId("stale").textContent).toBe("false");
    expect(screen.getByTestId("refreshing").textContent).toBe("false");
  });

  it("keeps cached data and surfaces an error when a refresh fails", async () => {
    writeCache(Date.now() - 3 * 60 * 60 * 1000);
    installFetchMock((url) => {
      if (url.startsWith("https://news.google.com/rss")) return Promise.reject(new Error("network down"));
      return textResponse(rssXml([]));
    });
    render(<Probe params={params} />);
    await waitFor(() => expect(screen.getByTestId("error").textContent).toBe("network down"));
    expect(screen.getByText("Cached story")).toBeTruthy();
    expect(screen.getByTestId("stale").textContent).toBe("true");
    expect(screen.getByTestId("refreshing").textContent).toBe("false");
  });

  it("shows an error state only when no cache exists", async () => {
    installFetchMock(() => Promise.reject(new Error("boom")));
    render(<Probe params={params} />);
    await waitFor(() => expect(screen.getByTestId("status").textContent).toBe("error"));
  });

  it("manual refresh keeps old articles until new ones arrive", async () => {
    writeCache(Date.now());
    const deferred = Promise.withResolvers<Response>();
    const calls = installFetchMock((url) => {
      if (url.startsWith("https://news.google.com/rss")) return deferred.promise;
      return textResponse(rssXml([]));
    });
    render(<Probe params={params} />);
    expect(calls).toHaveLength(0);
    act(() => {
      screen.getByText("refresh").click();
    });
    expect(screen.getByText("Cached story")).toBeTruthy();
    expect(screen.getByTestId("refreshing").textContent).toBe("true");
    deferred.resolve(
      textResponse(rssXml([{ title: "After manual refresh", link: "https://example.com/m", pubDate: "Wed, 03 Jan 2027 08:00:00 GMT" }])),
    );
    await waitFor(() => expect(screen.getByText("After manual refresh")).toBeTruthy());
    expect(screen.queryByText("Cached story")).toBeNull();
  });
});
