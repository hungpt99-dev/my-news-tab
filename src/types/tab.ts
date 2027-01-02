import type { TopicFeed } from "./news";

export type { Article, NewsData, TimeRange, TopicFeed } from "./news";

export interface SavedArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  summary?: string;
  imageUrl?: string;
  savedAt: number;
}

export type SortBy = "relevance" | "newest" | "source";

export interface FilterState {
  readFilter: "all" | "unread";
  sourceFilter: string[];
  sortBy: SortBy;
}

export interface CacheEntry<T> {
  v: 1;
  data: T;
  fetchedAt: number;
}

export interface ReadArticlesStore {
  v: 1;
  ids: string[];
}

export interface ArticleSummariesStore {
  v: 1;
  map: Record<string, string>;
}

export interface SavedArticlesStore {
  v: 1;
  items: SavedArticle[];
}

export interface TopicFeedsStore {
  v: 1;
  feeds: TopicFeed[];
}

export interface FiltersStore {
  v: 1;
  byWidget: Record<string, FilterState>;
}
