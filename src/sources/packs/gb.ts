import type { SourcePack } from "../types";

export const gbPack: SourcePack = {
  region: "GB",
  language: "en",
  sources: [
    { id: "bbc", name: "BBC News", url: "https://feeds.bbci.co.uk/news/rss.xml" },
  ],
};
