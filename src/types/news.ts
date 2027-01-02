import type { Language } from "../i18n";

export interface Article {
  title: string;
  url: string;
  source: string;
  /** ISO-8601 publish timestamp, or "" when the feed omits/invalidates it. */
  publishedAt: string;
  /** Plain-text RSS description/snippet, if any. */
  description?: string;
}

export interface NewsData {
  kind: "news";
  articles: Article[];
}

export type TimeRange = "day" | "week" | "month" | "any";

export interface TopicFeed {
  id: string;
  title: string;
  /** Empty string = top stories for the region. */
  query: string;
  language: Language;
  region: string;
  createdAt: number;
}
