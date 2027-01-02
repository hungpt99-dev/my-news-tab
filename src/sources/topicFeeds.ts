import type { ContentLanguage } from "../i18n";
import type { NewsSource } from "./types";

export type TopicId =
  | "world"
  | "technology"
  | "business"
  | "science"
  | "health"
  | "sports"
  | "entertainment"
  | "politics"
  | "climate"
  | "culture";

const NPR = (id: string) => `https://feeds.npr.org/${id}/rss.xml`;
const BBC = (path: string) => `https://feeds.bbci.co.uk/${path}/rss.xml`;
const CBC = (name: string) => `https://www.cbc.ca/webfeed/rss/rss-${name}`;
const GLOBAL = (section: string) => `https://globalnews.ca/${section}/feed/`;
const ABC = (id: string) => `https://www.abc.net.au/news/feed/${id}/rss.xml`;
const SMH = (section: string) => `https://www.smh.com.au/rss/${section}.xml`;
const IE = (section: string) => `https://indianexpress.com/section/${section}/feed/`;
const RC = (id: string) => `https://ici.radio-canada.ca/rss/${id}`;
const LE_MONDE = (section: string) => `https://www.lemonde.fr/${section}/rss_full.xml`;
const EL_PAIS = (section: string) =>
  `https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/${section}/portada`;
const VNEXPRESS = (slug: string) => `https://vnexpress.net/rss/${slug}.rss`;
const EXCELSIOR = (section: string) => `https://www.excelsior.com.mx/rss/${section}`;
const EL_FINANCIERO = (category?: string) =>
  category
    ? `https://www.elfinanciero.com.mx/arc/outboundfeeds/rss/category/${category}/?outputType=xml`
    : "https://www.elfinanciero.com.mx/arc/outboundfeeds/rss/?outputType=xml";
const TAGESSCHAU = (slug: string) => `https://www.tagesschau.de/${slug}/index~rss2.xml`;
const SPIEGEL = (section: string) => `https://www.spiegel.de/${section}/index.rss`;
const TOYO = "https://toyokeizai.net/list/feed/rss";
const FNN = "https://www.fnn.jp/list/feed/rss";

function source(id: string, name: string, url: string): NewsSource {
  return { id, name, url };
}

/**
 * Publisher feeds per preset topic, region and content language. Every URL
 * was requested live and returns items with images (see scripts/verify-feeds).
 * Preset topics use these directly instead of keyword-filtering a top-news pack.
 */
export const TOPIC_FEEDS: Record<string, Partial<Record<TopicId, NewsSource[]>>> = {
  "US:en": {
    world: [source("npr-world", "NPR World", NPR("1004"))],
    technology: [source("npr-tech", "NPR Technology", NPR("1019"))],
    business: [source("npr-business", "NPR Business", NPR("1006"))],
    science: [source("npr-science", "NPR Science", NPR("1007"))],
    health: [source("npr-health", "NPR Health", NPR("1128"))],
    sports: [source("cbs-sports", "CBS Sports", "https://www.cbssports.com/rss/headlines/")],
    entertainment: [source("variety", "Variety", "https://variety.com/feed/")],
    politics: [source("npr-politics", "NPR Politics", NPR("1014"))],
    climate: [source("npr-climate", "NPR Climate", NPR("1167"))],
    culture: [source("npr-culture", "NPR Culture", NPR("1008"))],
  },
  "GB:en": {
    world: [source("bbc-world", "BBC World", BBC("news/world"))],
    technology: [source("bbc-tech", "BBC Technology", BBC("news/technology"))],
    business: [source("bbc-business", "BBC Business", BBC("news/business"))],
    science: [source("bbc-science", "BBC Science", BBC("news/science_and_environment"))],
    health: [source("bbc-health", "BBC Health", BBC("news/health"))],
    sports: [source("bbc-sport", "BBC Sport", BBC("sport"))],
    entertainment: [source("bbc-ent", "BBC Entertainment", BBC("news/entertainment_and_arts"))],
    politics: [source("bbc-politics", "BBC Politics", BBC("news/politics"))],
    climate: [source("carbonbrief", "Carbon Brief", "https://www.carbonbrief.org/feed/")],
    culture: [
      source("bbc-arts", "BBC Arts", BBC("arts")),
      source("bbc-culture", "BBC Entertainment & Arts", BBC("news/entertainment_and_arts")),
    ],
  },
  "AU:en": {
    world: [
      source("abc-world", "ABC News World", ABC("104217382")),
      source("smh-world", "Sydney Morning Herald World", SMH("world")),
    ],
    technology: [
      source("abc-tech", "ABC News Technology", ABC("105150694")),
      source("smh-tech", "Sydney Morning Herald Technology", SMH("technology")),
    ],
    business: [
      source("abc-business", "ABC News Business", ABC("104217374")),
      source("smh-business", "Sydney Morning Herald Business", SMH("business")),
    ],
    science: [source("abc-science", "ABC News Science", ABC("105147188"))],
    health: [
      source("abc-health", "ABC News Health", ABC("11042408")),
      source("smh-lifestyle", "Sydney Morning Herald Lifestyle", SMH("lifestyle")),
    ],
    sports: [
      source("abc-sport", "ABC News Sport", ABC("103728570")),
      source("smh-sport", "Sydney Morning Herald Sport", SMH("sport")),
    ],
    entertainment: [
      source("abc-ent", "ABC News Entertainment", ABC("103728568")),
      source("smh-culture", "Sydney Morning Herald Culture", SMH("culture")),
    ],
    politics: [
      source("abc-politics", "ABC News Politics", ABC("104217372")),
      source("smh-national", "Sydney Morning Herald National", SMH("national")),
    ],
    climate: [
      source("abc-climate", "ABC News Climate", ABC("1450")),
      source("smh-environment", "Sydney Morning Herald Environment", SMH("environment")),
    ],
    culture: [
      source("abc-culture", "ABC News Culture", ABC("103728568")),
      source("smh-culture", "Sydney Morning Herald Culture", SMH("culture")),
    ],
  },
  "CA:en": {
    world: [source("cbc-world", "CBC World", CBC("world")), source("global-world", "Global News World", GLOBAL("world"))],
    technology: [
      source("cbc-tech", "CBC Technology", CBC("technology")),
      source("global-tech", "Global News Tech", GLOBAL("tech")),
    ],
    business: [
      source("cbc-business", "CBC Business", CBC("business")),
      source("global-money", "Global News Money", GLOBAL("money")),
    ],
    science: [source("global-science", "Global News Science", GLOBAL("science"))],
    health: [
      source("cbc-health", "CBC Health", CBC("health")),
      source("global-health", "Global News Health", GLOBAL("health")),
    ],
    sports: [
      source("cbc-sports", "CBC Sports", CBC("sports")),
      source("global-sports", "Global News Sports", GLOBAL("sports")),
    ],
    entertainment: [source("global-ent", "Global News Entertainment", GLOBAL("entertainment"))],
    politics: [
      source("cbc-politics", "CBC Politics", CBC("politics")),
      source("global-politics", "Global News Politics", GLOBAL("politics")),
    ],
    climate: [source("global-environment", "Global News Environment", GLOBAL("environment"))],
    culture: [source("cbc-arts", "CBC Arts", CBC("arts"))],
  },
  "CA:fr": {
    world: [source("rc-world", "Radio-Canada International", RC("96"))],
    technology: [source("rc-tech", "Radio-Canada Techno", RC("4169"))],
    business: [source("rc-business", "Radio-Canada Économie", RC("5717"))],
    science: [source("rc-science", "Radio-Canada Science", RC("4165"))],
    health: [source("rc-health", "Radio-Canada Santé", RC("4171"))],
    sports: [source("rc-sports", "Radio-Canada Sports", RC("1000055"))],
    entertainment: [source("rc-ent", "Radio-Canada Culture", RC("4167"))],
    politics: [source("rc-politics", "Radio-Canada Politique", RC("4175"))],
    climate: [source("rc-climate", "Radio-Canada Environnement", RC("92408"))],
    culture: [source("rc-culture", "Radio-Canada Art de vivre", RC("4163"))],
  },
  "IN:en": {
    world: [source("ie-world", "The Indian Express World", IE("world"))],
    technology: [source("ie-tech", "The Indian Express Technology", IE("technology"))],
    business: [source("ie-business", "The Indian Express Business", IE("business"))],
    science: [source("ie-science", "The Indian Express Science", IE("science"))],
    health: [source("ie-health", "The Indian Express Health", IE("health"))],
    sports: [source("ie-sports", "The Indian Express Sports", IE("sports"))],
    entertainment: [source("ie-ent", "The Indian Express Entertainment", IE("entertainment"))],
    politics: [source("ie-politics", "The Indian Express Politics", IE("politics"))],
    climate: [source("mongabay-india", "Mongabay India", "https://india.mongabay.com/feed/")],
    culture: [source("ie-culture", "The Indian Express Art & Culture", IE("art-and-culture"))],
  },
  "VN:vi": {
    world: [source("vnexpress-world", "VnExpress Thế giới", VNEXPRESS("the-gioi"))],
    technology: [source("vnexpress-tech", "VnExpress Số hóa", VNEXPRESS("so-hoa"))],
    business: [source("vnexpress-business", "VnExpress Kinh doanh", VNEXPRESS("kinh-doanh"))],
    science: [source("vnexpress-science", "VnExpress Khoa học", VNEXPRESS("khoa-hoc"))],
    health: [source("vnexpress-health", "VnExpress Sức khỏe", VNEXPRESS("suc-khoe"))],
    sports: [source("vnexpress-sports", "VnExpress Thể thao", VNEXPRESS("the-thao"))],
    entertainment: [source("vnexpress-ent", "VnExpress Giải trí", VNEXPRESS("giai-tri"))],
    politics: [source("vnexpress-politics", "VnExpress Thời sự", VNEXPRESS("thoi-su"))],
    climate: [source("vnexpress-climate", "VnExpress Môi trường", VNEXPRESS("moi-truong"))],
    culture: [source("vnexpress-culture", "VnExpress Văn hóa", VNEXPRESS("van-hoa"))],
  },
  "ES:es": {
    world: [source("elpais-world", "El País Internacional", EL_PAIS("internacional"))],
    technology: [source("elpais-tech", "El País Tecnología", EL_PAIS("tecnologia"))],
    business: [source("elpais-business", "El País Economía", EL_PAIS("economia"))],
    science: [source("elpais-science", "El País Ciencia", EL_PAIS("ciencia"))],
    health: [source("20minutos-health", "20minutos Salud", "https://www.20minutos.es/rss/salud/")],
    sports: [source("elpais-sports", "El País Deportes", EL_PAIS("deportes"))],
    entertainment: [
      source("elpais-ent", "El País Televisión", EL_PAIS("television")),
      source("20minutos-ent", "20minutos Televisión", "https://www.20minutos.es/rss/television/"),
    ],
    politics: [source("elpais-politics", "El País España", EL_PAIS("espana"))],
    climate: [source("elpais-climate", "El País Clima", EL_PAIS("clima-y-medio-ambiente"))],
    culture: [source("elpais-culture", "El País Cultura", EL_PAIS("cultura"))],
  },
  "MX:es": {
    world: [
      source("excelsior-world", "Excélsior Internacional", EXCELSIOR("internacional")),
      source("elfinanciero-world", "El Financiero Mundo", EL_FINANCIERO("mundo")),
    ],
    technology: [source("excelsior-tech", "Excélsior Tecnología", EXCELSIOR("tecnologia"))],
    business: [
      source("excelsior-business", "Excélsior Finanzas", EXCELSIOR("finanzas")),
      source("expansion-business", "Expansión", "https://expansion.mx/rss"),
    ],
    // El Financiero's full feed carries science/tech coverage; Excélsior has no science feed.
    science: [source("elfinanciero-science", "El Financiero", EL_FINANCIERO())],
    health: [source("excelsior-health", "Excélsior Salud", EXCELSIOR("salud"))],
    sports: [
      source("excelsior-sports", "Excélsior Deportes", EXCELSIOR("deportes")),
      source("elfinanciero-sports", "El Financiero Deportes", EL_FINANCIERO("deportes")),
    ],
    entertainment: [source("excelsior-ent", "Excélsior Espectáculos", EXCELSIOR("espectaculos"))],
    politics: [source("excelsior-politics", "Excélsior Política", EXCELSIOR("politica"))],
    climate: [source("greenpeace-mx", "Greenpeace México", "https://www.greenpeace.org/mexico/feed/")],
    culture: [
      source("excelsior-culture", "Excélsior Cultura", EXCELSIOR("cultura")),
      source("chilango", "Chilango", "https://www.chilango.com/feed/"),
    ],
  },
  "JP:ja": {
    world: [source("fnn-world", "FNNプライムオンライン", FNN)],
    technology: [source("ascii-tech", "ASCII.jp", "https://ascii.jp/rss.xml")],
    business: [source("toyo-business", "東洋経済オンライン", TOYO)],
    science: [source("gizmodo-science", "ギズモード・ジャパン", "https://www.gizmodo.jp/feed/index.xml")],
    health: [source("huffpost-health", "ハフポスト日本版", "https://www.huffingtonpost.jp/feeds/index.xml")],
    sports: [
      source("the-answer-sports", "THE ANSWER", "https://the-ans.jp/feed/"),
      source("footballchannel-sports", "フットボールチャンネル", "https://www.footballchannel.jp/feed/"),
    ],
    entertainment: [source("dailyshincho-ent", "デイリー新潮", "https://www.dailyshincho.jp/rss/")],
    politics: [
      source("bi-politics", "Business Insider Japan", "https://www.businessinsider.jp/feed/index.xml"),
    ],
    climate: [source("fnn-climate", "FNNプライムオンライン", `${FNN}?station=FujiTV`)],
    culture: [source("huffpost-culture", "ハフポスト日本版", "https://www.huffingtonpost.jp/feeds/index.xml")],
  },
  "DE:de": {
    world: [source("tagesschau-world", "Tagesschau Ausland", TAGESSCHAU("ausland"))],
    technology: [source("spiegel-tech", "DER SPIEGEL Netzwelt", SPIEGEL("netzwelt"))],
    business: [source("tagesschau-business", "Tagesschau Wirtschaft", TAGESSCHAU("wirtschaft"))],
    science: [source("tagesschau-science", "Tagesschau Wissen", TAGESSCHAU("wissen"))],
    health: [source("spiegel-health", "DER SPIEGEL Gesundheit", SPIEGEL("gesundheit"))],
    sports: [source("tagesschau-sports", "Tagesschau Sport", TAGESSCHAU("sport"))],
    entertainment: [source("spiegel-ent", "DER SPIEGEL Kultur", SPIEGEL("kultur"))],
    politics: [source("tagesschau-politics", "Tagesschau Inland", TAGESSCHAU("inland"))],
    climate: [source("spiegel-climate", "DER SPIEGEL Wissenschaft/Natur", SPIEGEL("wissenschaft/natur"))],
    culture: [source("tagesschau-culture", "Tagesschau Kultur", TAGESSCHAU("kultur"))],
  },
  "FR:fr": {
    world: [source("lemonde-world", "Le Monde International", LE_MONDE("international"))],
    technology: [source("lemonde-tech", "Le Monde Technologies", LE_MONDE("technologies"))],
    business: [source("lemonde-business", "Le Monde Économie", LE_MONDE("economie"))],
    science: [source("lemonde-science", "Le Monde Sciences", LE_MONDE("sciences"))],
    health: [source("lemonde-health", "Le Monde Santé", LE_MONDE("sante"))],
    sports: [source("lemonde-sports", "Le Monde Sport", LE_MONDE("sport"))],
    entertainment: [source("lemonde-ent", "Le Monde Culture", LE_MONDE("culture"))],
    politics: [source("lemonde-politics", "Le Monde Politique", LE_MONDE("politique"))],
    climate: [source("lemonde-climate", "Le Monde Planète", LE_MONDE("planete"))],
    culture: [source("lemonde-culture", "Le Monde Culture", LE_MONDE("culture"))],
  },
};

export function combineRegionLanguage(region: string, language: ContentLanguage): string {
  return `${region}:${language}`;
}

/** Publisher feeds for one preset topic in a region/language. */
export function topicFeedsFor(
  region: string,
  language: ContentLanguage,
  topicId: string | undefined,
): NewsSource[] {
  if (!topicId) return [];
  const key = combineRegionLanguage(region, language);
  return TOPIC_FEEDS[key]?.[topicId as TopicId] ?? [];
}

/** Every publisher feed for a region/language (used for custom topic matching). */
export function topicPublisherSourcesFor(region: string, language: ContentLanguage): NewsSource[] {
  const map = TOPIC_FEEDS[combineRegionLanguage(region, language)];
  if (!map) return [];
  const seen = new Set<string>();
  const out: NewsSource[] = [];
  for (const list of Object.values(map)) {
    for (const item of list ?? []) {
      if (seen.has(item.url)) continue;
      seen.add(item.url);
      out.push(item);
    }
  }
  return out;
}

/** All topic feed hosts, for optional host permissions. */
export function allTopicFeedOrigins(): string[] {
  const origins = new Set<string>();
  for (const map of Object.values(TOPIC_FEEDS)) {
    for (const list of Object.values(map)) {
      for (const item of list ?? []) {
        try {
          origins.add(`${new URL(item.url).origin}/*`);
        } catch {
          /* skip malformed */
        }
      }
    }
  }
  return [...origins];
}

/** Topic feed origins for every language of one region. */
export function topicFeedOriginsForRegion(region: string): string[] {
  const origins = new Set<string>();
  for (const [key, map] of Object.entries(TOPIC_FEEDS)) {
    if (!key.startsWith(`${region}:`)) continue;
    for (const list of Object.values(map)) {
      for (const item of list ?? []) {
        try {
          origins.add(`${new URL(item.url).origin}/*`);
        } catch {
          /* skip malformed */
        }
      }
    }
  }
  return [...origins];
}
