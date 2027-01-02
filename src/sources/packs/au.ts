import type { SourcePack } from "../types";

export const auPack: SourcePack = {
  region: "AU",
  language: "en",
  sources: [
    { id: "abc-au", name: "ABC News Australia", url: "https://www.abc.net.au/news/feed/51120/rss.xml" },
    { id: "smh", name: "The Sydney Morning Herald", url: "https://www.smh.com.au/rss/feed.xml" },
  ],
};
