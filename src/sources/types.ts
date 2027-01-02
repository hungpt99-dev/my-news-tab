import type { ContentLanguage, Language } from "../i18n";

export interface NewsSource {
  id: string;
  name: string;
  url: string;
}

export interface SourcePack {
  /** Region code matching REGIONS in i18n, e.g. "VN". */
  region: string;
  language: ContentLanguage;
  /** Direct RSS feeds for this region and language. */
  sources: NewsSource[];
}

export interface TopicDefinition {
  /** Translation key suffix: `topic.<id>`. */
  id: string;
  /** Search query per language. Falls back to `en`. */
  queries: Partial<Record<Language, string>> & { en: string };
}

export const TOPICS: TopicDefinition[] = [
  { id: "world", queries: { en: "world news", vi: "tin thế giới", es: "noticias del mundo", ja: "世界のニュース" } },
  { id: "technology", queries: { en: "technology", vi: "công nghệ", es: "tecnología", ja: "テクノロジー" } },
  { id: "business", queries: { en: "business", vi: "kinh doanh", es: "negocios", ja: "ビジネス" } },
  { id: "science", queries: { en: "science", vi: "khoa học", es: "ciencia", ja: "科学" } },
  { id: "health", queries: { en: "health", vi: "sức khỏe", es: "salud", ja: "健康" } },
  { id: "sports", queries: { en: "sports", vi: "thể thao", es: "deportes", ja: "スポーツ" } },
  { id: "entertainment", queries: { en: "entertainment", vi: "giải trí", es: "entretenimiento", ja: "エンタメ" } },
  { id: "politics", queries: { en: "politics", vi: "chính trị", es: "política", ja: "政治" } },
  { id: "climate", queries: { en: "climate", vi: "khí hậu", es: "cambio climático", ja: "気候変動" } },
  { id: "culture", queries: { en: "culture", vi: "văn hóa", es: "cultura", ja: "文化" } },
];

export function topicQuery(topic: TopicDefinition, language: Language): string {
  return topic.queries[language] ?? topic.queries.en;
}

export function findTopic(id: string): TopicDefinition | undefined {
  return TOPICS.find((t) => t.id === id);
}
