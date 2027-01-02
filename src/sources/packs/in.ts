import type { SourcePack } from "../types";

export const inPack: SourcePack = {
  region: "IN",
  language: "en",
  sources: [
    { id: "indianexpress", name: "The Indian Express", url: "https://indianexpress.com/section/india/feed/" },
    { id: "ndtv", name: "NDTV", url: "https://feeds.feedburner.com/ndtvnews-top-stories" },
    { id: "toi", name: "The Times of India", url: "https://timesofindia.indiatimes.com/rssfeedstopstories.cms" },
  ],
};
