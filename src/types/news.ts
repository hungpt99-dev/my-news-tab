import type { ContentLanguage } from "../i18n";

export interface Article {
  title: string;
  url: string;
  source: string;
  /** ISO-8601 publish timestamp, or "" when the feed omits/invalidates it. */
  publishedAt: string;
  /** Plain-text RSS description/snippet, if any. */
  description?: string;
  /** HTTPS lead image discovered from the feed or an article page. */
  imageUrl?: string;
}

export interface NewsData {
  kind: "news";
  articles: Article[];
}

export type TimeRange = "day" | "week" | "month" | "any";

export interface TopicFeed {
  id: string;
  title: string;
  /** Preset topic id when created from onboarding (uses publisher category feeds). */
  topicId?: string;
  /** Empty string = top stories for the region. */
  query: string;
  language: ContentLanguage;
  region: string;
  createdAt: number;
  /** Planned keyword phrases per content language (followed AI searches). */
  keywords?: Partial<Record<ContentLanguage, string[]>>;
  timeRange?: TimeRange;
  /** Per-topic grid view; omitted = global setting. */
  view?: "grid" | "magazine" | "compact";
  /** Per-topic column count; omitted = global setting. */
  columns?: "auto" | 2 | 3 | 4;
  /** Stories shown before "Show more" (default 7). */
  storyCount?: number;
  /** Optional per-topic accent color (#rrggbb). */
  accentColor?: string;
  /** Per-topic image toggle; false hides card media. */
  showImages?: boolean;
}
