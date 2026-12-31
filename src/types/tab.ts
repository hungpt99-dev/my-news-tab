export interface SavedArticle {
  id: string;
  title: string;
  url: string;
  source: string;
  summary?: string;
  savedAt: number;
}

export interface TopicFeed {
  id: string;
  title: string;
  query: string;
  sourceMode: "google" | "rss" | "vietnamese";
  rssFeeds?: string[];
  viPreferred?: string[];
  createdAt: number;
}

export interface FilterState {
  readFilter: "all" | "unread";
  sourceFilter: string[];
  sortBy: "newest" | "source";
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