import type { Article, TimeRange } from "../types/news";

/**
 * Token-based keyword matching for source-pack filtering.
 * - folds Vietnamese/Latin diacritics after dropping stop words in their original form
 * - segments Japanese/CJK runs (which have no spaces) into character bigrams
 * - ranks articles by the number of matched query tokens
 */

const RAW_STOP_WORDS: string[] = [
  // English
  "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "is", "are", "was", "were",
  "be", "by", "at", "as", "from", "that", "this", "it", "its", "about", "after", "before", "into", "over",
  "under", "more", "most", "than", "then",
  // Vietnamese (accented forms compared before folding)
  "và", "của", "là", "các", "những", "cho", "với", "trong", "trên", "dưới", "được", "có", "một", "này",
  "đó", "kia", "ấy", "ở", "tại", "về", "theo", "từ", "đến", "khi", "nếu", "thì", "mà", "nhưng", "hoặc",
  "hay", "để", "đã", "đang", "sẽ", "vừa", "rằng", "bởi", "như", "cũng", "vẫn", "lại", "nhiều", "rất",
  // Spanish
  "el", "la", "los", "las", "un", "una", "unos", "unas", "de", "del", "al", "y", "e", "o", "u", "en",
  "por", "para", "con", "sin", "que", "se", "su", "sus", "es", "son", "fue", "ser", "está", "están",
  "están", "como", "más", "pero", "si", "no", "lo", "le", "les", "este", "esta", "estos", "estas",
  "ese", "esa", "entre", "desde", "hasta", "sobre",
  // German
  "der", "die", "das", "den", "dem", "des", "ein", "eine", "einen", "einem", "einer", "eines", "und",
  "oder", "von", "zu", "im", "am", "an", "auf", "aus", "bei", "mit", "nach", "für", "über", "unter", "vor",
  "ist", "sind", "war", "waren", "wird", "werden", "nicht", "als", "auch", "sich",
  // French
  "le", "les", "une", "des", "du", "au", "aux", "et", "ou", "dans", "pour", "par", "sur", "avec", "sans",
  "qui", "quoi", "est", "sont", "été", "être", "ce", "cette", "ces", "son", "sa", "ses", "leur", "leurs",
  "plus", "mais", "comme", "jusqu",
];

const STOP_WORDS: Set<string> = new Set(RAW_STOP_WORDS);
const JAPANESE_PARTICLES: Set<string> = new Set([
  "の", "は", "が", "を", "に", "で", "と", "や", "へ", "も", "て", "た", "だ", "を", "ん",
]);
const JAPANESE_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff]/;
const TOKEN_SPLIT_RE = /[^\p{L}\p{N}]+/u;

function foldToken(token: string): string {
  return token
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .replace(/đ/g, "d")
    .toLowerCase();
}

/** Tokenize a query/article string into normalized matching units (no stop words). */
export function tokenizeQuery(text: string): string[] {
  if (!text) return [];
  const raw = text.normalize("NFKC").toLowerCase().split(TOKEN_SPLIT_RE).filter(Boolean);
  const tokens: string[] = [];
  for (const token of raw) {
    if (STOP_WORDS.has(token)) continue;
    if (JAPANESE_RE.test(token)) {
      const chars = [...token];
      if (chars.length === 1) {
        if (!JAPANESE_PARTICLES.has(chars[0])) tokens.push(chars[0]);
        continue;
      }
      for (let i = 0; i < chars.length - 1; i++) {
        const bigram = chars[i] + chars[i + 1];
        if (chars[i] === chars[i + 1] && JAPANESE_PARTICLES.has(chars[i])) continue;
        if (JAPANESE_PARTICLES.has(chars[i]) && JAPANESE_PARTICLES.has(chars[i + 1])) continue;
        tokens.push(bigram);
      }
      continue;
    }
    const folded = foldToken(token);
    if (folded.length >= 2) tokens.push(folded);
  }
  return [...new Set(tokens)];
}

/** Filter articles matching at least one keyword token and rank them by match count. */
export function matchArticlesByKeywords(articles: Article[], keywords: string[]): Article[] {
  const queryTokens = [...new Set(keywords.flatMap((keyword) => tokenizeQuery(keyword)))];
  if (queryTokens.length === 0) return [];
  const scored = articles
    .map((article, index) => {
      const haystack = new Set(tokenizeQuery(`${article.title} ${article.description ?? ""}`));
      let score = 0;
      for (const token of queryTokens) {
        if (haystack.has(token)) score++;
      }
      return { article, index, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.map((entry) => entry.article);
}

const RANGE_MS: Record<Exclude<TimeRange, "any">, number> = {
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
};

/** Apply timeRange to articles that carry a parseable date; undated articles are kept. */
export function filterByTimeRange(articles: Article[], timeRange: TimeRange | undefined, now = Date.now()): Article[] {
  if (!timeRange || timeRange === "any") return articles;
  const cutoff = now - RANGE_MS[timeRange];
  return articles.filter((article) => {
    if (!article.publishedAt) return true;
    const published = Date.parse(article.publishedAt);
    if (Number.isNaN(published)) return true;
    return published >= cutoff;
  });
}
