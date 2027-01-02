import { readFileSync } from "node:fs";
import { TOPIC_FEEDS, type TopicId } from "../src/sources/topicFeeds";
import { PACKS } from "../src/sources/packs";

interface Entry {
  key: string;
  topic: string;
  id: string;
  name: string;
  url: string;
}

const entries: Entry[] = [];
for (const [key, map] of Object.entries(TOPIC_FEEDS)) {
  for (const [topic, list] of Object.entries(map) as [TopicId, { id: string; name: string; url: string }[]][]) {
    for (const item of list ?? []) entries.push({ key, topic, ...item });
  }
}
for (const pack of PACKS) {
  for (const item of pack.sources) entries.push({ key: `${pack.region}:${pack.language}`, topic: "pack", ...item });
}

const unique = new Map<string, Entry>();
for (const entry of entries) if (!unique.has(entry.url)) unique.set(entry.url, entry);

async function check(entry: Entry): Promise<{ entry: Entry; status: number; items: number; images: number; error?: string }> {
  try {
    const res = await fetch(entry.url, {
      signal: AbortSignal.timeout(15000),
      headers: {
        "user-agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
      },
    });
    const text = await res.text();
    const blocks = [...text.matchAll(/<item\b[\s\S]*?<\/item>/g)].map((m) => m[0]);
    if (blocks.length === 0) blocks.push(...[...text.matchAll(/<entry\b[\s\S]*?<\/entry>/g)].map((m) => m[0]));
    const images = blocks.filter((block) =>
      /media:content|media:thumbnail|enclosure|<img\s|&lt;img\s/i.test(block),
    ).length;
    return { entry, status: res.status, items: blocks.length, images };
  } catch (err) {
    return { entry, status: 0, items: 0, images: 0, error: err instanceof Error ? err.message : String(err) };
  }
}

const results = await Promise.all([...unique.values()].map(check));
results.sort((a, b) => `${a.entry.key}:${a.entry.topic}:${a.entry.id}`.localeCompare(`${b.entry.key}:${b.entry.topic}:${b.entry.id}`));
let failures = 0;
for (const r of results) {
  const bad = r.status !== 200 || r.items === 0 || (r.entry.topic !== "pack" && r.images === 0);
  if (bad) failures++;
  console.log(
    `${bad ? "FAIL" : "OK  "} ${r.status || "ERR"} items=${String(r.items).padStart(3)} img=${String(r.images).padStart(3)} ${r.entry.key} ${r.entry.topic}/${r.entry.id} ${r.error ?? ""}`,
  );
}
console.log(`\nChecked ${results.length} unique URLs, ${failures} failed.`);

// Also list optional host origins used by code for manifest verification.
const origins = [...new Set(results.map((r) => new URL(r.entry.url).origin))].sort();
console.log("\nORIGINS:\n" + origins.map((o) => `  ${o}/*`).join("\n"));

if (process.argv.includes("--json")) {
  const output = results.map((r) => ({
    key: r.entry.key,
    topic: r.entry.topic,
    id: r.entry.id,
    url: r.entry.url,
    status: r.status,
    items: r.items,
    images: r.images,
  }));
  const { writeFileSync } = await import("node:fs");
  writeFileSync("scripts/feed-verification.json", JSON.stringify({ checkedAt: new Date().toISOString(), results: output }, null, 2));
}
void readFileSync;
