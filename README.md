# My News Tab — your AI news reader, on your new tab

Type a sentence. Get a live news reader. Local-first, keyless by default, and built for Vietnamese sources.

[Docs](#feature-catalog) · [Getting started](#quick-start) · [Why](#what-is-my-news-tab) · [FAQ](#faq)

## What is My News Tab?

My News Tab replaces Chrome's new tab page with a daily.dev-style reader. Pick a profile for curated live widgets, or describe what you want in plain language — *"20 bài báo Việt Nam về kinh tế"*, *"TSLA stock price"*, *"weather in Austin"* — and a small AI agent turns it into live widgets.

News articles get read/unread state, two-line summaries, bookmarks, topic feeds, source filters, and a global search. Vietnamese prompts prefer VnExpress, Tuổi Trẻ, and Dân Trí, then fill remaining slots from Google News.

Everything is local-first: widgets, topics, reads, saves, summaries, filters, and settings live in `localStorage`. No account, no ads, no analytics.

## Highlights

- **Natural-language feeds** — type `20 bài báo Việt Nam về kinh tế` and get a live Vietnamese news widget.
- **Read/unread state** — clicked articles dim to 55% and stay dimmed across new-tab reloads.
- **Topic feeds** — multiple independent news feeds with rename/delete and three source modes.
- **Saved articles** — bookmark any article and reopen it from the Saved view.
- **Vietnamese sources** — VnExpress, Tuổi Trẻ, Dân Trí, Thanh Niên, VietnamNet, Tiền Phong, with Google News fallback.
- **Article summaries** — two-line summaries cached per article; backend AI when available, RSS fallback otherwise.
- **Search and filters** — search loaded titles and summaries; filter per widget by read state, source, and sort order.
- **Smart cache** — 20-minute per-source TTL, manual refresh, refresh-all, and stale-cache fallback when offline.
- **Import/export** — back up and merge profiles, widgets, topics, saves, reads, summaries, filters, and settings as JSON.
- **Local-first** — no accounts, no ads, no analytics.

## Table of Contents

- [What is My News Tab?](#what-is-my-news-tab)
- [Highlights](#highlights)
- [Quick Start](#quick-start)
- [How it fits together](#how-it-fits-together)
- [Feature Catalog](#feature-catalog)
- [Data sources](#data-sources)
- [Storage schema](#storage-schema)
- [Permissions](#permissions)
- [Security & Privacy](#security--privacy)
- [Development](#development)
- [License & Attribution](#license--attribution)
- [FAQ](#faq)

## Quick Start

### Requirements

- Node.js 18+ and npm.
- Chrome (Manifest V3, Chrome 120+).
- A Cloudflare account plus an OpenAI API key only if you want the AI prompt bar and AI summaries.

### 1. Backend (for the AI prompt bar and summaries)

Curated widgets and profiles work without a backend. To enable the prompt bar, the any-API agent, and AI summaries, deploy the Worker in [`server/`](server/):

```sh
cd server
npm install
npx wrangler login
npx wrangler kv namespace create KV            # paste id into wrangler.toml
npx wrangler kv namespace create KV --preview  # paste preview_id into wrangler.toml
npx wrangler secret put OPENAI_API_KEY         # held server-side only
npm run deploy                                 # prints your Worker URL
```

See [`server/README.md`](server/README.md) for details. Then set `BACKEND_URL` in [`src/backend.ts`](src/backend.ts) and replace the placeholder Worker domain in [`public/manifest.json`](public/manifest.json) with your real one.

Extension-facing routes: `POST /parse` (prompt → widget configs), `POST /shape` (sample → extraction mapping), and `POST /summarize` (article summary with text fallback). The Worker also exposes `POST /fetch` as an SSRF-guarded proxy; current agent widgets fetch directly from the browser after the user grants optional host access.

### 2. Extension

```sh
npm install
npm run build
```

Load it in Chrome:

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select the `dist/` folder
4. Open a new tab

### 3. First run

- Pick a profile from **Change profile** in the bottom bar, or type a prompt into the bar and press **Add**.
- Create topic feeds from **New topic** in the top bar.
- Everything persists in `localStorage`; the next new tab picks up where you left off.

## How it fits together

- **Extension (repo root)** — React + TypeScript static app that overrides the new tab page. Renders the reader, legacy widgets, profiles, and keyless fetches directly from the browser.
- **Backend (`server/`)** — Cloudflare Worker that holds the OpenAI key and runs prompt parsing, response mapping, and optional article summaries. The extension ships with no secrets.
- **Storage** — `localStorage`. New reader state is namespaced `mynews.*` (`mynews.readArticles` is an ID array, `mynews.topicFeeds` is a feed array, and so on); existing profile/settings keys stay under `smart-homepage.*`. Legacy `{ v: 1, ... }` reader wrappers are still accepted on read.
- **Data flow** — prompt → `POST /parse` → widget config → cached fetch (`mynews.cache.<sourceKey>`, 20-minute TTL) → render. Topic feeds and news widgets reuse the same `NewsWidget` + `ArticleCard` pipeline.

```text
prompt ──▶ backend /parse ──▶ WidgetConfig ──▶ fetchWidgetData ──▶ mynews.cache.<key>
                                                        │
                                                        ▼
                                         NewsWidget + ArticleCard
                                      read/save/summary/filter stores
```

## Feature Catalog

### Profiles

**Nine ready-made dashboards, each with its own widgets and themed background.**

- Finance Bro, Athlete, Techie, The Minimalist, Entrepreneur, Politician, News Paper, Local, Custom.
- Switch profiles from the bottom bar; the Local profile asks for a city.
- Reset the active profile from the bottom bar.

### Built-in widgets

**Keyless widgets that render next to the reader.**

- **News** — full article cards with read/save/summary/filter controls.
- **Stocks** — live quotes, multi-symbol rows, and sparkline charts via Yahoo Finance.
- **Watchlist** — editable ticker list with price and daily movement.
- **Sports** — team or league scoreboards via ESPN.
- **Weather** — current conditions and high/low/humidity via Open-Meteo.

### AI prompt bar

**Turn a sentence into one or more widgets.**

- Powered by `POST /parse` on the backend (gpt-4o-mini).
- Compound prompts work: `tesla news and the world cup schedule` yields two widgets.
- Vietnamese prompts route to Vietnamese sources first (VnExpress + Tuổi Trẻ + Dân Trí), with Google News filling remaining slots.
- If the backend is unavailable, English prompts show a retry-able placeholder; Vietnamese news prompts still fall back to a Vietnamese news widget.

### Dynamic "any API" agent

**For requests the built-in widgets don't cover.**

- Backend plans a concrete public API request anchored to reliable keyless sources.
- The extension fetches it directly from the browser.
- The first response is mapped once via `POST /shape`; the mapping is persisted, so later refreshes need no AI call.
- Gated APIs can use locally saved keys referenced as `{{KEY_NAME}}`.

### Read/unread state

**Reading dims an article and persists across reloads.**

- Clicking an article marks it read; the whole card renders at ~55% opacity with a non-bold title.
- Unread articles show an accent-green dot.
- **Mark all as read** works per News widget/topic feed.
- **All / Unread only** filter persists per widget under `mynews.filters`.

### Article summaries

**Two-line summaries under every title, cached by article ID.**

- Stored in `mynews.articleSummaries`.
- Cards render immediately with a fallback summary from the RSS description (or title), trimmed to ~140 characters.
- On first load, if the backend `/summarize` route answers, the cache entry is upgraded once; failures keep the fallback and never block the card.
- No `@mozilla/readability` dependency; the Worker does a lightweight readable-text extraction before calling OpenAI.

### Topic feeds

**Independent news feeds managed from the top bar and Topics view.**

- Fields: `id`, `title`, `query`, `sourceMode` (`google` | `rss` | `vietnamese`), optional `rssFeeds` / `viPreferred`, `createdAt`.
- Read state is shared through `mynews.readArticles`; each feed's read/source/sort filters persist under its own widget id in `mynews.filters`.
- Create with **New topic**, rename or delete from the Topics view (or the feed header).
- Three modes: Google News query, custom RSS URL list, Vietnamese RSS (+ Google fallback).
- Persisted in `mynews.topicFeeds`; rendered with the same article card component as profile News widgets.

### Saved / read later

**Bookmark anything and find it in the Saved view.**

- Bookmark icon on every article card toggles saved state.
- Stored in `mynews.savedArticles` with `id`, `title`, `url`, `source`, `summary`, `savedAt`.
- Saved view supports click-through and remove; state stays in sync across all widgets.

### Vietnamese news sources

**Built-in public RSS feeds parsed client-side with DOMParser.**

- VnExpress, Tuổi Trẻ, Dân Trí, Thanh Niên, VietnamNet, Tiền Phong.
- Vietnamese prompts prefer VnExpress, Tuổi Trẻ, and Dân Trí, then fill remaining slots from Google News (`hl=vi`, `gl=VN`).
- Unreachable feeds are skipped silently; other feeds and the Google fallback still populate the widget.
- Custom topic feeds can pick any subset of Vietnamese sources.

### Search and filtering

**Find any loaded article; tune each feed independently.**

- Global search box in the top bar searches titles and summaries across all loaded News widgets and topic feeds (session index, case-insensitive, accent-insensitive).
- Per-widget controls: **All / Unread only**, multi-select source filter, sort by newest or source.
- Filter state persists per widget in `mynews.filters`.

### Export / import / reset

**Back up and restore your local state.**

- Settings → Data → **Export data** downloads a JSON bundle: widgets, profiles, topic feeds, saved articles, read IDs, summaries, filters, settings, active profile, city.
- **Import data** validates the file, shows an in-UI confirmation with counts, then merges: IDs are unioned, matching entries are overwritten by the import, and the page reloads.
- API keys and cached fetches are intentionally excluded from exports.
- **Reset to defaults** asks for confirmation, then clears all `mynews.*`, `smart-homepage.*`, and legacy `tabit.*` keys.

### Smart cache and refresh

**20-minute per-source TTL with manual overrides.**

- Entries live at `mynews.cache.<sourceKey>` as `{ data, fetchedAt }`; `sourceKey` is derived from widget type + params (not the widget id), so equal sources share one cache entry.
- Fresh cache (within 20 minutes) is used immediately; otherwise the widget fetches and updates the cache.
- Each widget/topic feed has a refresh button that bypasses TTL; **Refresh all** marks existing entries stale and forces mounted widgets to refetch. Old cache copies stay on disk so a failed refetch can still fall back to them.
- On failure, stale cached data is shown with an inline banner, a **Retry** button, and the last-updated label. With no cache, an inline error with retry renders instead of a broken layout; an empty feed shows a centered empty state with **Add a topic**.

### Settings

**Sectioned settings view reachable from the sidebar.**

- **General** — font scale, 12/24-hour time, time zone.
- **Sources and Vietnamese News** — built-in source overview, locally saved API keys for gated agent sources, and the six Vietnamese feeds with routing behavior.
- **Cache** — entry count, size, and clear-cache action.
- **Data** — export, import, reset.
- **About** — product summary, repository link, TailorTab attribution, license status.

### Permissions model

**Narrow install permissions plus opt-in broad access.**

- Install-time hosts cover only the APIs the built-in widgets and Vietnamese feeds call directly.
- `https://*/*` is an **optional** permission requested at runtime the first time an any-source agent widget needs it.
- Revoke anytime from `chrome://extensions`.

## Data sources

| Widget / Feature | Source | Key required? | Vietnamese? |
|---|---|---|---|
| News (default) | Google News RSS | No | No |
| Vietnamese news | VnExpress RSS | No | Yes |
| Vietnamese news | Tuổi Trẻ RSS | No | Yes |
| Vietnamese news | Dân Trí RSS | No | Yes |
| Vietnamese news | Thanh Niên RSS | No | Yes |
| Vietnamese news | VietnamNet RSS | No | Yes |
| Vietnamese news | Tiền Phong RSS | No | Yes |
| Vietnamese fallback | Google News RSS (`hl=vi`, `gl=VN`) | No | Yes |
| Stocks / Watchlist | Yahoo Finance (unofficial) | No | No |
| Sports | ESPN site API (unofficial) | No | No |
| Weather | Open-Meteo + Open-Meteo geocoding | No | No |
| Daily Quote (preset) | ZenQuotes API | No | No |
| Custom topic feed | User-supplied RSS URL | No | Content-dependent |
| Crypto price (agent) | Coinbase spot API | No | No |
| FX rates (agent) | Frankfurter | No | No |
| Repos / commits (agent) | GitHub API | No (optional key via `{{NAME}}`) | No |
| Summaries / lookups (agent) | Wikipedia REST | No | No |
| Country data (agent) | REST Countries | No | No |
| Prompt parsing, shaping | OpenAI `gpt-4o-mini` via backend | Backend `OPENAI_API_KEY` | No |
| Article summaries | Backend `/summarize` (OpenAI + page text) | Backend `OPENAI_API_KEY` | Content-dependent |

## Storage schema

New reader stores use the direct JSON shapes below. Previous `{ v: 1, ... }` reader wrappers and legacy `tabit.*` keys are still accepted on read and migrated to `mynews.*`.

| localStorage key | Contents | TTL |
|---|---|---|
| `mynews.readArticles` | `string[]` of canonical article IDs (URL, fallback `source:title`) | Persistent |
| `mynews.savedArticles` | `SavedArticle[]` (`id`, `title`, `url`, `source`, `summary`, `savedAt`) | Persistent |
| `mynews.articleSummaries` | `Record<articleId, string>` | Persistent |
| `mynews.topicFeeds` | `TopicFeed[]` (`id`, `title`, `query`, `sourceMode`, optional `rssFeeds` / `viPreferred`, `createdAt`) | Persistent |
| `mynews.filters` | `Record<widgetId, FilterState>` (`readFilter`, `sourceFilter`, `sortBy`) | Persistent |
| `mynews.cache.<sourceKey>` | `{ data, fetchedAt }` | 20 minutes; stale copy kept for offline fallback |
| `mynews.lastRefreshAll` | Timestamp marker used by **Refresh all** to treat older cache entries as stale | Replaced on each refresh-all |
| `smart-homepage.profileWidgets.v1` | Per-profile widget lists | Persistent |
| `smart-homepage.activeProfile.v1` | Active profile id | Persistent |
| `smart-homepage.localCity.v1` | City for the Local profile | Persistent |
| `smart-homepage.prefs.v1` | Font scale, hour12, time zone | Persistent |
| `smart-homepage.background.v1` | Selected background data | Persistent |
| `smart-homepage.apikeys.v1` | User-saved API keys for gated sources (never exported) | Persistent |
| `smart-homepage.deviceId.v1` | Anonymous device id for backend rate limiting | Persistent |

Legacy `smart-homepage.widgets.v1` and `tabit.*` keys are read/migrated where applicable.

## Permissions

**Install-time `host_permissions`:**

- `https://news.google.com/*`
- `https://query1.finance.yahoo.com/*`
- `https://site.api.espn.com/*`
- `https://api.open-meteo.com/*`
- `https://geocoding-api.open-meteo.com/*`
- `https://smart-homepage-api.tailortab.workers.dev/*` (replace with your Worker domain)
- `https://vnexpress.net/*`, `https://tuoitre.vn/*`, `https://dantri.com.vn/*`, `https://thanhnien.vn/*`, `https://vietnamnet.vn/*`, `https://tienphong.vn/*`

**Optional `host_permissions`:**

- `https://*/*` — requested at runtime for any-source agent widgets. Chrome prompts the first time you enable one.

Revoke optional access anytime in `chrome://extensions` → Details → Site access, or remove the extension. No permission grants filesystem, history, tabs, or clipboard access.

## Security & Privacy

- **No accounts, no ads, no analytics.**
- **Prompts** go to your backend Worker and then OpenAI to build widgets. **Article summaries** send the title, URL, and RSS description to the same backend, which may fetch the article page text to summarize it.
- **API keys** saved in Settings stay in `localStorage` and are only attached to the specific fetch that references them; they are never sent to OpenAI and never included in exports.
- **Anonymous device id** is generated locally and sent as `X-Device-Id` for backend rate limiting.
- **Exports** exclude API keys and cached payloads.
- **Broad network access** is opt-in and revoked from Chrome's extension page.
- See [`PRIVACY.md`](PRIVACY.md) for the original privacy notes.

## Development

- `npm run dev` — Vite dev server for fast UI iteration in a normal browser tab. Many data APIs block cross-origin requests from `localhost`; widgets that fetch live data may show errors there but work in the loaded extension.
- `npm run watch` — rebuilds `dist/` on save; reload the extension in `chrome://extensions` to test for real.
- `npm run build` — runs `tsc -b` (strict TypeScript) and builds the production extension into `dist/`.
- `npm run preview` — serve the built `dist/` locally for a quick browser check.
- Backend: `cd server && npm install && npm run dev` (Wrangler dev), then point `BACKEND_URL` at `http://localhost:8787`.

## License & Attribution

Based on [TailorTab](https://github.com/atinm12/TailorTab) by atinm12.

Neither the upstream repository nor this fork contains a `LICENSE` file. This fork keeps a [`NOTICE`](NOTICE) file with the attribution above and remains **license pending review**; no license has been invented or assigned. Review upstream licensing before public redistribution.

Repository: https://github.com/hungpt99-dev/my-news-tab

## FAQ

**Do I need the backend to use news, stocks, sports, and weather?** No. Those widgets use keyless public APIs directly. The backend is only for AI prompt parsing, response shaping, and AI summaries.

**Why do summaries look like article snippets?** If the backend is not deployed or `/summarize` fails, My News Tab caches the RSS description (or title), trimmed to ~140 characters, so cards never block or break.

**What happens when a Vietnamese feed is down?** It is skipped silently. The remaining Vietnamese feeds load, and Google News fills remaining slots when a query is available.

**Why did my article stay read after reopening a new tab?** Read state is persisted per canonical article ID in `mynews.readArticles`.

**How do I clear everything?** Settings → Data → Reset to defaults. Use Export first if you want a backup.

**How does refresh interact with the cache?** Per-widget refresh bypasses the TTL and refetches while keeping the previous cache entry until a new response succeeds. Refresh all marks all older entries stale and forces mounted widgets to refetch. Normal renders reuse cache for 20 minutes.
