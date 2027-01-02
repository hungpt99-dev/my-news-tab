import type { Article } from "../types/news";

const TRACKING_PARAMS: Record<string, true> = {
  utm_source: true,
  utm_medium: true,
  utm_campaign: true,
  utm_term: true,
  utm_content: true,
  utm_id: true,
  fbclid: true,
  gclid: true,
  dclid: true,
  msclkid: true,
  mc_cid: true,
  mc_eid: true,
  igshid: true,
  ref: true,
  ref_src: true,
  ref_url: true,
  cmpid: true,
  ocid: true,
  output: true,
  guccounter: true,
  at_medium: true,
  at_campaign: true,
};


/** Canonicalize an article URL: strip tracking params, fragments, trailing slash, default ports. */
export function canonicalUrl(raw: string): string {
  if (!raw || raw === "#") return "";
  try {
    const url = new URL(raw);
    url.hash = "";
    const kept = [...url.searchParams.entries()].filter(([key]) => !TRACKING_PARAMS[key.toLowerCase()]);
    url.search = "";
    for (const [key, value] of kept) url.searchParams.append(key, value);
    if ((url.protocol === "https:" && url.port === "443") || (url.protocol === "http:" && url.port === "80")) {
      url.port = "";
    }
    let path = url.pathname.replace(/\/+$/, "");
    if (!path) path = "/";
    url.pathname = path;
    url.hostname = url.hostname.toLowerCase();
    return url.toString();
  } catch {
    return raw.trim();
  }
}

/** Normalize a headline for duplicate detection across sources. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'")
    .replace(/[\u201c\u201d\u201e]/g, '"')
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function newestFirst(a: Article, b: Article): number {
  const ta = a.publishedAt ? Date.parse(a.publishedAt) : NaN;
  const tb = b.publishedAt ? Date.parse(b.publishedAt) : NaN;
  if (Number.isNaN(ta) && Number.isNaN(tb)) return 0;
  if (Number.isNaN(ta)) return 1;
  if (Number.isNaN(tb)) return -1;
  return tb - ta;
}

/**
 * Deduplicate articles by canonical URL and normalized title. Duplicates merge:
 * the newest publish date wins and the longest description is kept.
 */
export function dedupeArticles(articles: Article[]): Article[] {
  const byUrl = new Map<string, Article>();
  const byTitle = new Map<string, Article>();
  const merged: Article[] = [];

  for (const article of articles) {
    const title = article.title.trim();
    if (!title) continue;
    const urlKey = canonicalUrl(article.url);
    const titleKey = normalizeTitle(title);
    const existing = (urlKey ? byUrl.get(urlKey) : undefined) ?? (titleKey ? byTitle.get(titleKey) : undefined);

    if (existing) {
      const latest = newestFirst(article, existing) < 0 ? article : existing;
      const description =
        (existing.description?.length ?? 0) >= (article.description?.length ?? 0)
          ? existing.description
          : article.description;
      existing.title = existing.title.length >= article.title.length ? existing.title : article.title;
      existing.url = existing.url !== "#" ? existing.url : article.url;
      existing.source = existing.source || article.source;
      existing.publishedAt = latest.publishedAt || existing.publishedAt || article.publishedAt;
      if (description) existing.description = description;
      else delete existing.description;
      // Keep the duplicate that carries a real image.
      if (!existing.imageUrl && article.imageUrl) existing.imageUrl = article.imageUrl;
      continue;
    }

    const copy: Article = { ...article, title };
    merged.push(copy);
    if (urlKey) byUrl.set(urlKey, copy);
    if (titleKey) byTitle.set(titleKey, copy);
  }
  return merged;
}

/** Sort newest first by publish date; articles without a valid date go last, input order kept. */
export function sortNewestFirst(articles: Article[]): Article[] {
  return articles
    .map((article, index) => ({ article, index }))
    .sort((a, b) => {
      const ta = a.article.publishedAt ? Date.parse(a.article.publishedAt) : NaN;
      const tb = b.article.publishedAt ? Date.parse(b.article.publishedAt) : NaN;
      const va = Number.isNaN(ta) ? -Infinity : ta;
      const vb = Number.isNaN(tb) ? -Infinity : tb;
      if (va === vb) return a.index - b.index;
      return vb > va ? 1 : -1;
    })
    .map((x) => x.article);
}
