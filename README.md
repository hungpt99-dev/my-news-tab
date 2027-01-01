# My News Tab — your AI news reader, on your new tab

Type a sentence. Get a live news reader. Bring your own OpenAI key, keep everything local, and leave the server behind.

[Docs](#feature-catalog) · [Getting started](#quick-start) · [Why](#what-is-my-news-tab) · [FAQ](#faq)

## What is My News Tab?

My News Tab replaces Chrome's new tab page with a daily.dev-style reader. Pick a profile for curated live widgets, or describe what you want in plain language — *"20 bài báo Việt Nam về kinh tế"*, *"TSLA stock price"*, *"weather in Austin"* — and a small AI agent turns it into live widgets.

It is **BYOK** (bring your own key): paste your OpenAI API key once in Settings, and the extension's background service worker calls OpenAI directly with it. There is no backend server to deploy, no account, no ads, and no analytics. Built-in widgets and Vietnamese news prompts work without any key.

News articles get read/unread state, two-line summaries, bookmarks, topic feeds, source filters, and a global search. Vietnamese prompts prefer VnExpress, Tuổi Trẻ, and Dân Trí, then fill remaining slots from Google News.

Everything is local-first: widgets, topics, reads, saves, summaries, filters, and settings use `localStorage` with direct JSON shapes; the OpenAI key lives in `chrome.storage.local` and is read only by the service worker.

## Highlights

- **Bring your own OpenAI key** — paste it once in Settings; only the background service worker reads it for API calls.
- **No server** — prompts, widget shaping, and summaries go directly from the extension to OpenAI.
- **Keyless built-in widgets** — News, Stocks, Watchlist, Sports, and Weather work without an account or key.
- **Natural-language feeds** — type `20 bài báo Việt Nam về kinh tế` and get a live Vietnamese news widget.
- **Vietnamese sources** — VnExpress, Tuổi Trẻ, Dân Trí, Thanh Niên, VietnamNet, Tiền Phong, with Google News fallback.
- **Read/unread state** — clicked articles dim to 55% and stay dimmed across new-tab reloads.
- **Topic feeds and saved articles** — multiple independent news feeds, plus bookmarks you can revisit later.
- **Article summaries** — two-line summaries cached per article; AI when available, RSS fallback otherwise.
- **Smart cache** — 20-minute per-source TTL, manual refresh, refresh-all, and stale-cache fallback when offline.
- **Import/export and local privacy** — back up widgets and reader state as JSON; keys and caches are never exported.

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
- An OpenAI API key only if you want the AI prompt bar, the any-API agent, and AI article summaries. Set a spending limit on the key in your OpenAI account.

### Build the extension

There is no backend to deploy.

```sh
npm install
npm run build
```

Load it in Chrome:

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select the `dist/` folder
4. Open a new tab

### Add your OpenAI key

1. Open **Settings** from the sidebar.
2. Find **OpenAI API key**, paste your key into the password field, and click **Save**.
3. Click **Test** to verify the key. Delete removes it from this device.
4. The key is stored in `chrome.storage.local`, is read only by the extension's background service worker, and is never logged, exported, or put in caches.

The field stays blank after saving; the key is never shown back to the page. A missing key does not block built-in widgets or pure Vietnamese news prompts — the prompt bar simply asks you to add one.

### First run

- Pick a profile from **Change profile** in the bottom bar, or type a prompt into the bar and press **Add**.
- Create topic feeds from **New topic** in the top bar.
- Everything persists locally; the next new tab picks up where you left off.

## How it fits together

- **Extension (`src/`)** — React + TypeScript app that overrides the new tab page. Renders the reader, legacy widgets, profiles, and keyless fetches directly from the browser.
- **Service worker (`src/background/`)** — Manifest V3 background worker. Holds the user's OpenAI key in `chrome.storage.local`, handles typed messages from the page, calls `https://api.openai.com/v1/chat/completions` directly, validates model JSON, retries once on invalid output, and enforces timeouts.
- **Storage** — Reader data lives in `localStorage`: `mynews.*` stores use direct JSON arrays/maps (legacy `{ v: 1, ... }` wrappers are still accepted on read), while existing profile/settings keys stay under `smart-homepage.*`. The OpenAI key lives separately in `chrome.storage.local`; the 1-hour prompt parse cache lives in `chrome.storage.session`.
- **Data flow** — prompt → typed message → service worker → OpenAI (`gpt-4o-mini`) → validated widget config → cached fetch (`mynews.cache.<sourceKey>`, 20-minute TTL) → render. Topic feeds and news widgets reuse the same `NewsWidget` + `ArticleCard` pipeline.

```text
prompt ──▶ page message ──▶ background service worker ──▶ OpenAI API
                                      │ (reads key from chrome.storage.local)
                                      ▼
                              validated widgets
                                      │
                                      ▼
            fetchWidgetData ──▶ mynews.cache.<key> ──▶ NewsWidget + ArticleCard
                                      │
                                      ▼
                       read / save / summary / filter stores
```

## Feature Catalog

### OpenAI key management

**Paste once, keep it on this device, and revoke it in one click.**

- Settings → **OpenAI API key** has a password input with **Save**, **Test**, and **Delete**.
- The key is stored in `chrome.storage.local` under `mynews.openaiApiKey` and is read only by the service worker.
- The UI warns that the key stays on this device and reminds you to set a spending limit in your OpenAI account.
- The key is never returned to the page, logged, included in errors, exported, or written to caches.
- **Reset to defaults** deletes the saved OpenAI key along with local data.

### Profiles

**Nine ready-made dashboards, each with its own widgets and themed background.**

- Finance Bro, Athlete, Techie, The Minimalist, Entrepreneur, Politician, News Paper, Local, Custom.
- Switch profiles from the bottom bar; the Local profile asks for a city.
- Reset the active profile from the bottom bar.

### Built-in widgets

**Keyless widgets that render next to the reader without an API key.**

- **News** — full article cards with read/save/summary/filter controls.
- **Stocks** — live quotes, multi-symbol rows, and sparkline charts via Yahoo Finance.
- **Watchlist** — editable ticker list with price and daily movement.
- **Sports** — team or league scoreboards via ESPN.
- **Weather** — current conditions and high/low/humidity via Open-Meteo.

### AI prompt bar

**Turn a sentence into one or more widgets using your own OpenAI key.**

- The page sends a typed message to the service worker; the worker calls OpenAI `gpt-4o-mini` with the existing prompts and JSON response format.
- Compound prompts work: `tesla news and world cup schedule` yields a news widget and a sports widget.
- Vietnamese prompts route to Vietnamese sources first (VnExpress + Tuổi Trẻ + Dân Trí), with Google News filling remaining slots.
- Without a key, the prompt bar asks you to add one; pure Vietnamese news prompts still work without a key.
- Failed model output is validated, retried once, and mapped to a clear message for 401 (bad key), 429 (rate limit or quota), network, offline, and timeout states.

### Dynamic "any API" agent

**For requests the built-in widgets don't cover.**

- The service worker plans a concrete public HTTPS API request anchored to reliable keyless sources.
- The extension fetches the API directly from the browser after you grant optional access to that exact domain from a click.
- The first response is mapped once via the shaping message; the validated mapping is persisted, so later refreshes need no AI call.
- Gated APIs can use locally saved third-party keys referenced as `{{KEY_NAME}}`.
- Only public HTTPS URLs are fetched; localhost and private IP literals are blocked.

### Read/unread state

**Reading dims an article and persists across reloads.**

- Clicking an article marks it read; the whole card renders at ~55% opacity with a non-bold title.
- Unread articles show an accent-green dot in the card's tag row.
- **Mark all as read** works per News widget/topic feed.
- **All / Unread only** filter persists per widget under `mynews.filters`.

### Article summaries

**Two-line summaries under every title, cached by article ID.**

- Stored in `mynews.articleSummaries`.
- Cards render immediately with a fallback summary from the RSS description or title, trimmed to ~140 characters.
- When the service worker has a key, the cached summary can be upgraded once via OpenAI; failures keep the fallback.
- The worker may fetch the article page directly using existing host access, extracts plain text without `DOMParser`, and treats the page as untrusted data; HTML is never rendered or executed.
- No `@mozilla/readability` dependency; the worker uses a lightweight regex text extraction before calling OpenAI.

### Topic feeds

**Independent news feeds managed from the top bar and Topics view.**

- Fields: `id`, `title`, `query`, `sourceMode` (`google` | `rss` | `vietnamese`), optional `rssFeeds` / `viPreferred`, `createdAt`.
- Read state is shared through `mynews.readArticles`; each feed's read/source/sort filters persist under its own widget id in `mynews.filters`.
- Create with **New topic**, rename or delete from the Topics view (or the feed header).
- Three modes: Google News query, custom public HTTPS RSS URL list, Vietnamese RSS (+ Google fallback). Custom RSS asks for the exact feed host permissions when you submit the form.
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
- Unreachable feeds are skipped silently; other feeds and the Google fallback still populate the widget. If every feed fails, cached data is preserved instead of overwriting it with an empty list.
- Manual Vietnamese topics default to all six feeds and can choose any subset.
- RSS parsing stays in the page where `DOMParser` is available; the service worker only handles AI calls, summaries, and text extraction.

### Search and filtering

**Find any loaded article; tune each feed independently.**

- Global search box in the top bar searches titles and summaries across all loaded News widgets and topic feeds (session index, case-insensitive, accent-insensitive).
- Per-widget controls: **All / Unread only**, multi-source filter menu, sort by newest or source.
- Filter state persists per widget in `mynews.filters`.
- A missing or stale feed shows an inline error/retry state or a centered empty state with **Add a topic**, never a broken layout.

### Export / import / reset

**Back up and restore your local state.**

- Settings → Data → **Export data** downloads a JSON bundle: widgets, profiles, topic feeds, saved articles, read IDs, summaries, filters, settings, active profile, city.
- **Import data** validates the file, shows an in-UI confirmation with counts, then merges: IDs are unioned, matching entries are overwritten by the import, and the page reloads.
- The OpenAI key, third-party API keys, and cached fetches are excluded from exports.
- **Reset to defaults** asks for confirmation, clears `mynews.*` / `smart-homepage.*` / legacy `tabit.*` keys, and deletes the saved OpenAI key through the service worker.

### Smart cache and refresh

**20-minute per-source TTL with manual overrides.**

- Entries live at `mynews.cache.<sourceKey>` as `{ data, fetchedAt }`; `sourceKey` is derived from widget type + params (not the widget id), so equal sources share one cache entry.
- Fresh cache (within 20 minutes) is used immediately; otherwise the widget fetches and updates the cache.
- Each widget/topic feed has a refresh button that bypasses TTL; **Refresh all** marks existing entries stale and forces mounted widgets to refetch. Old cache copies stay on disk so a failed refetch can still fall back to them. A `mynews.lastRefreshAll` marker makes this work for widgets mounted later.
- On failure, stale cached data is shown with an inline banner, a **Retry** button, and the last-updated label. With no cache, an inline error with retry renders instead of a broken layout.
- Validated prompt parses are cached for 1 hour in `chrome.storage.session` so repeated prompts are not paid for twice; no key is stored there.

### Settings

**Sectioned settings view reachable from the sidebar.**

- **OpenAI API key** — Save, Test, Delete; device-local and spending-limit notice.
- **General** — font scale, 12/24-hour time, time zone.
- **Sources and Vietnamese News** — built-in source overview, optional third-party API keys for gated agent sources, and the six Vietnamese feeds with routing behavior.
- **Cache** — entry count, size, and clear-cache action.
- **Data** — export, import, reset.
- **About** — product summary, repository link, TailorTab attribution, license status.

### Permissions model

**Narrow install permissions plus opt-in, per-origin runtime access.**

- `"storage"` permission stores the OpenAI key in `chrome.storage.local` and the short-lived parse cache in `chrome.storage.session`.
- Install-time hosts cover OpenAI and the built-in APIs/Vietnamese feeds listed below.
- `https://*/*` is declared as an **optional** host pattern so the extension can request a specific origin at runtime; it is not granted at install.
- Access to a domain is requested only from a user click (widget **Allow site access**, custom RSS submit), and only for the exact `https://<host>/*` needed.
- Revoke anytime in `chrome://extensions`; removing the extension removes the stored key and local data.

## Data sources

| Widget / Feature | Source | Key required? | Vietnamese? |
|---|---|---|---|
| Prompt parsing, shaping, summaries | OpenAI API (`gpt-4o-mini`) from the service worker | Yes — user's OpenAI key in Settings | Content-dependent |
| Article page text for summaries | Article origin when host access is already granted | No | Content-dependent |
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
| Custom topic feed | User-supplied public HTTPS RSS URL | No | Content-dependent |
| Crypto price (agent) | Coinbase spot API | No | No |
| FX rates (agent) | Frankfurter | No | No |
| Repos / commits (agent) | GitHub API | No (optional key via `{{NAME}}`) | No |
| Summaries / lookups (agent) | Wikipedia REST | No | No |
| Country data (agent) | REST Countries | No | No |

## Storage schema

New reader stores use the direct JSON shapes below. Previous `{ v: 1, ... }` reader wrappers and legacy `tabit.*` keys are still accepted on read and migrated to `mynews.*`. The OpenAI key and parse cache are not in `localStorage` and are never exported.

| Storage key | Contents | TTL |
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
| `smart-homepage.apikeys.v1` | Optional third-party API keys for gated agent sources (never exported) | Persistent |
| `chrome.storage.local` → `mynews.openaiApiKey` | User's OpenAI API key; read only by the service worker | Persistent until Delete/Reset |
| `chrome.storage.session` → `mynews.parse.v1:<hash>` | Validated prompt parse response cache; no key material | 1 hour / browser session |

Legacy `smart-homepage.widgets.v1` and `tabit.*` keys are read/migrated where applicable. The old rate-limit device id (`smart-homepage.deviceId.v1`) is removed on startup and is no longer generated.

## Permissions

**Extension permissions:**

- `storage` — store the OpenAI key in `chrome.storage.local` and the 1-hour parse cache in `chrome.storage.session`.

**Install-time `host_permissions`:**

- `https://api.openai.com/*`
- `https://news.google.com/*`
- `https://query1.finance.yahoo.com/*`
- `https://site.api.espn.com/*`
- `https://api.open-meteo.com/*`
- `https://geocoding-api.open-meteo.com/*`
- `https://vnexpress.net/*`, `https://tuoitre.vn/*`, `https://dantri.com.vn/*`, `https://thanhnien.vn/*`, `https://vietnamnet.vn/*`, `https://tienphong.vn/*`

**Optional `host_permissions`:**

- `https://*/*` is declared only so Chrome allows requesting an exact origin at runtime. The extension requests `https://<needed-host>/*` from a user click, for example **Allow site access** on an agent widget or custom RSS feed submission.

Revoke optional access anytime in `chrome://extensions` → Details → Site access, or remove the extension. No permission grants filesystem, history, tabs, or clipboard access.

## Security & Privacy

- **No accounts, no ads, no analytics, no backend server.**
- **OpenAI key** stays on this device in `chrome.storage.local`; only the background service worker reads it. The password field is never prefilled, and the key is never logged, returned to the page, placed in error messages, exported, or cached.
- **OpenAI requests** go directly from the service worker to `https://api.openai.com/v1/...` using your key. Prompts are sent to parse widgets; title, URL, description, and permitted article page text are sent for summaries.
- **Article pages and API responses are untrusted data.** Fetched HTML is stripped to plain text with regex (no `DOMParser` in the service worker), never rendered as HTML, never executed, and never treated as instructions. URLs are limited to public HTTPS.
- **Third-party API keys** added in Settings stay in `localStorage` and are only attached to the fetch that references them; their values are never sent to OpenAI (only key names may be sent in the parse prompt) and they are never included in exports.
- **Exports** exclude the OpenAI key, third-party API keys, and cached payloads.
- **Direct data providers** receive requests from your browser/extension, so they see your IP address and the query (for example a city or ticker). See [`PRIVACY.md`](PRIVACY.md) for details.

## Development

- `npm run dev` — Vite dev server for fast UI iteration in a normal browser tab. Many data APIs block cross-origin requests from `localhost`; widgets that fetch live data may show errors there but work in the loaded extension. AI prompts and key management require the extension service worker and `chrome.storage`, so test those by loading `dist/` unpacked.
- `npm run watch` — rebuilds `dist/` on save; reload the extension in `chrome://extensions` to test for real.
- `npm run build` — runs `tsc -b` (strict TypeScript) and builds `dist/index.html` plus `dist/background.js`; the service worker entry is built by `vite.config.ts`.
- `npm run preview` — serve the built `dist/` locally for a quick browser check.
- No backend/server setup exists. Add your OpenAI key in Settings after loading the extension.

## License & Attribution

Based on [TailorTab](https://github.com/atinm12/TailorTab) by atinm12.

Neither the upstream repository nor this fork contains a `LICENSE` file. This fork keeps a [`NOTICE`](NOTICE) file with the attribution above and remains **license pending review**; no license has been invented or assigned. Review upstream licensing before public redistribution.

Repository: https://github.com/hungpt99-dev/my-news-tab

## FAQ

**Do I need a server?** No. There is no backend; the extension service worker calls OpenAI directly with your key.

**Do I need an OpenAI key?** Only for AI features: natural-language parsing, any-API shaping, and AI summaries. Built-in News, Stocks, Watchlist, Sports, Weather, topic feeds, saved articles, search, and pure Vietnamese news prompts work without one.

**Where is my key stored?** In `chrome.storage.local` under `mynews.openaiApiKey`. Only the background service worker reads it. It is not in `localStorage`, exports, caches, logs, or page messages.

**What happens with a wrong key?** Settings → Test shows a clear 401 message, and AI prompts show a clear error while built-in widgets and Vietnamese prompts still work. Nothing crashes.

**Why do summaries look like article snippets?** If there is no key, the request fails, or the article origin is not permitted, My News Tab keeps the RSS description/title fallback trimmed to ~140 characters.

**What happens when a Vietnamese feed is down?** It is skipped silently while other feeds and Google News fill in. If every configured feed fails, stale cached data is preserved and shown with a retry note; with no cache, an inline error is shown.

**Why did my article stay read after reopening a new tab?** Read state is persisted per canonical article ID in `mynews.readArticles`.

**How do I clear everything, including the key?** Settings → Data → Reset to defaults. It clears local reader data, third-party API keys, cache, settings, and the saved OpenAI key.

**How does refresh interact with the cache?** Per-widget refresh bypasses the TTL and refetches while keeping the previous cache entry until a new response succeeds. Refresh all marks all older entries stale and forces mounted widgets to refetch. Normal renders reuse cache for 20 minutes.
