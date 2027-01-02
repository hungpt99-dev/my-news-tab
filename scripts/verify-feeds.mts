import { writeFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { dedupeArticles, sortNewestFirst } from "../src/news/dedup";

// The feed parser and scripts use the browser DOMParser API.
const dom = new JSDOM("");
(globalThis as unknown as { DOMParser: typeof DOMParser }).DOMParser = dom.window.DOMParser as typeof DOMParser;

const { parseFeedXml } = await import("../src/news/rss");
const { TOPIC_FEEDS } = await import("../src/sources/topicFeeds");
const { PACKS } = await import("../src/sources/packs");
const { TOPICS } = await import("../src/sources/types");

interface Entry {
  key: string;
  topic: string;
  id: string;
  name: string;
  url: string;
}

const entries: Entry[] = [];
for (const [key, map] of Object.entries(TOPIC_FEEDS)) {
  for (const [topic, list] of Object.entries(map)) {
    for (const item of list ?? []) entries.push({ key, topic, ...item });
  }
}
for (const pack of PACKS) {
  for (const item of pack.sources) entries.push({ key: `${pack.region}:${pack.language}`, topic: "pack", ...item });
}
const unique = new Map<string, Entry>();
for (const entry of entries) if (!unique.has(entry.url)) unique.set(entry.url, entry);

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchUrl(url: string): Promise<{ status: number; text: string }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(20000),
        redirect: "follow",
        headers: {
          "user-agent":
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
          accept: "application/rss+xml, application/xml, text/xml, */*",
        },
      });
      const text = await res.text();
      if (res.status === 403 || res.status === 429 || res.status === 302 || res.status === 503) {
        await sleep(2500 * (attempt + 1));
        continue;
      }
      return { status: res.status, text };
    } catch {
      await sleep(1500 * (attempt + 1));
    }
  }
  return { status: 0, text: "" };
}

async function mapPool<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      out[index] = await run(items[index]);
    }
  });
  await Promise.all(workers);
  return out;
}

const urlChecks = await mapPool([...unique.values()], 4, async (entry) => {
  const { status, text } = await fetchUrl(entry.url);
  const blocks = [...text.matchAll(/<item\b[\s\S]*?<\/item>/g)].map((m) => m[0]);
  if (blocks.length === 0) blocks.push(...[...text.matchAll(/<entry\b[\s\S]*?<\/entry>/g)].map((m) => m[0]));
  const images = blocks.filter((block) => /media:content|media:thumbnail|enclosure|<img\s|&lt;img\s/i.test(block)).length;
  return { ...entry, status, items: blocks.length, images, text };
});

const textByUrl = new Map(urlChecks.map((row) => [row.url, row.text]));

let failures = 0;
for (const row of urlChecks) {
  const bad = row.status !== 200 || row.items === 0 || (row.topic !== "pack" && row.images === 0);
  if (bad) failures++;
  console.log(
    `${bad ? "FAIL" : "OK  "} ${row.status || "ERR"} items=${String(row.items).padStart(3)} img=${String(row.images).padStart(3)} ${row.key} ${row.topic}/${row.id}`,
  );
}
console.log(`\nChecked ${urlChecks.length} unique URLs, ${failures} failed.`);

// For every region/language and preset topic: parse first 20 stories via the app parser and count real imageUrl values.
const topicImageStats: Record<string, Record<string, { first20: number; withImage: number }>> = {};
for (const [key, map] of Object.entries(TOPIC_FEEDS)) {
  const [region, language] = key.split(":") as [string, "en" | "vi" | "es" | "ja" | "de" | "fr"];
  topicImageStats[key] = {};
  for (const topic of TOPICS) {
    const feeds = map[topic.id] ?? [];
    const articles = [];
    for (const feed of feeds) {
      const text = textByUrl.get(feed.url) || (await fetchUrl(feed.url)).text;
      if (text) articles.push(...parseFeedXml(text, feed.name));
    }
    const ordered = sortNewestFirst(dedupeArticles(articles)).slice(0, 20);
    const withImage = ordered.filter((article) => Boolean(article.imageUrl)).length;
    topicImageStats[key][topic.id] = { first20: ordered.length, withImage };
    console.log(
      `TOPIC ${key} ${topic.id}: ${withImage}/${ordered.length} of first 20 have an image URL (region ${region}, lang ${language})`,
    );
  }
}

const origins = [...new Set([...urlChecks].map((row) => new URL(row.url).origin))].sort();
console.log("\nORIGINS:\n" + origins.map((origin) => `  ${origin}/*`).join("\n"));

if (process.argv.includes("--json")) {
  writeFileSync(
    "scripts/feed-verification.json",
    JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        urlChecks: urlChecks.map(({ key, topic, id, url, status, items, images }) => ({
          key,
          topic,
          id,
          url,
          status,
          items,
          images,
        })),
        topicImageStats,
      },
      null,
      2,
    ),
  );
}
