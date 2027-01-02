import { vi } from "vitest";

export function rssXml(
  items: {
    title: string;
    link?: string;
    source?: string;
    description?: string;
    pubDate?: string;
    image?: string;
  }[],
): string {
  const rows = items
    .map(
      (it) => `<item>
  <title>${it.title}</title>
  ${it.link ? `<link>${it.link}</link>` : ""}
  ${it.source ? `<source>${it.source}</source>` : ""}
  ${it.description ? `<description>${it.description}</description>` : ""}
  ${it.pubDate ? `<pubDate>${it.pubDate}</pubDate>` : ""}
  ${it.image ? `<enclosure url="${it.image}" type="image/jpeg"/>` : ""}
</item>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Test</title>${rows}</channel></rss>`;
}

export interface FetchCall {
  url: string;
  init?: RequestInit;
}

export function installFetchMock(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      calls.push({ url, init });
      return handler(url, init);
    }),
  );
  return calls;
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function textResponse(body: string, status = 200): Response {
  return new Response(body, { status, headers: { "Content-Type": "application/xml" } });
}

/** Install an in-memory chrome.storage.local mock and return the backing object. */
export function installChromeStorageMock(): Record<string, unknown> {
  const store: Record<string, unknown> = {};
  Object.assign(globalThis, {
    chrome: {
      storage: {
        local: {
          get: async (keys: string | string[] | null) => {
            const list = keys === null ? Object.keys(store) : Array.isArray(keys) ? keys : [keys];
            const out: Record<string, unknown> = {};
            for (const k of list) if (k in store) out[k] = store[k];
            return out;
          },
          set: async (items: Record<string, unknown>) => {
            Object.assign(store, items);
          },
          remove: async (keys: string | string[]) => {
            for (const k of Array.isArray(keys) ? keys : [keys]) delete store[k];
          },
        },
      },
      permissions: {
        contains: async () => true,
        request: async () => true,
        remove: async () => true,
      },
    },
  });
  return store;
}
