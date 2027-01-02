# My News Tab

A backend-free, multilingual Chrome new-tab extension with AI-powered news search.
No accounts, no ads, no analytics, and no server of ours: every request goes directly
from your browser to a public news feed or to an AI provider you choose.

News works immediately after install with no API key. Add your own key for AI-ranked
search with cited answers and on-demand article summaries.

## Features

- **AI search in any language** — one search box. The flow is: query → LLM returns a
  JSON plan `{keywords per language, region, time range}` → fetch public news RSS →
  deduplicate → LLM ranks the fetched articles → short answer with numbered citations
  plus the article list.
- **Cited answers, no invented sources** — every LLM JSON payload is validated, and
  citation markers are restricted to articles that were actually fetched and ranked.
- **Keyword fallback** — without a key, search is plain keyword search over Google News
  RSS, sorted by publish date.
- **Bring your own AI** — adapters for Google Gemini, OpenAI and OpenRouter using your
  own key, with a configurable model, a **Test key** button and step-by-step help.
  An optional adapter uses Chrome's built-in Prompt API (on-device) only when
  `LanguageModel.availability()` supports the device and language.
- **Multilingual UI** — English, Tiếng Việt, Español, 日本語 (`src/i18n/`, `_locales/`).
  Language and region selectors default to browser settings.
- **Country source packs** — regional feeds live in data files under `src/sources/packs/`.
  The Vietnamese feeds (VnExpress, Tuổi Trẻ, Dân Trí, Thanh Niên, Tiền Phong,
  VietnamNet) are one pack.
- **Topics, saved articles, read state** — follow any search as a topic feed; create,
  edit and delete topic feeds; bookmark articles; read state persists.
- **Onboarding** — pick language, region and topics, see live headlines, then start reading.
- **Refresh keeps content** — cached articles stay visible while a refresh is in flight
  and when a refresh fails.
- **On-demand summaries** — summaries are generated only when you click *Summarize*;
  only successful AI results are cached.
- **Validated import/export** — exports never include API keys or cached fetches;
  imports are strictly validated before merging.
- **Error boundary** — render failures show a recoverable fallback instead of a blank tab.

## Quick start

Requirements: Node.js 18+ and npm.

```sh
npm install
npm run build
```

Load it in Chrome:

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder.
3. Open a new tab. Choose language, region and topics in onboarding — headlines load
   with no API key.

To enable AI search and summaries: open **Settings → AI provider**, pick a provider,
paste your key, optionally change the model, press **Save**, then **Test key**.
The extension asks for host permission for that provider's domain when you save.

## AI providers

| Provider | Default model | Key page | API endpoint |
|---|---|---|---|
| Google Gemini | `gemini-helium` | <https://aistudio.google.com/apikey> | `generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with `x-goog-api-key` |
| OpenAI | `gpt-6-luna` | <https://platform.openai.com/api-keys> | `api.openai.com/v1/chat/completions` with `Authorization: Bearer` |
| OpenRouter | `google/gemini-helium` | <https://openrouter.ai/keys> | `openrouter.ai/api/v1/chat/completions` with `Authorization: Bearer` |
| Chrome built-in AI | on-device model (Gemini Nano) | none | `LanguageModel` Prompt API — shown only when `availability()` is `available` for the device and language |

Model names are configurable per provider. Provider errors are classified and shown as
clear localized messages: invalid key, missing key, quota, rate limit, timeout, offline,
permission not granted, unavailable, invalid response, unknown.

## Data flow

```text
Search query (any language)
   │
   ├─ no AI key ──▶ Google News RSS search ──▶ dedupe ──▶ newest-first article list
   │
   └─ AI key ──▶ selected provider (browser → provider domain directly)
                    │
                    ▼
         JSON plan {keywords per language, region, timeRange}   (validated)
                    │
                    ▼
   Google News RSS queries + permitted regional pack feeds
                    │
                    ▼
        deduplicate (URL + normalized title) → newest first
                    │
                    ▼
         provider ranks fetched articles → JSON order          (validated)
                    │
                    ▼
         provider writes cited answer  → JSON {answer, citations} (validated;
                    │                    markers outside fetched list stripped)
                    ▼
        answer + numbered citations + article list
```

There is **no backend**. Nothing is sent to any server operated by this project.

- **Article content is untrusted data.** Titles and snippets are passed to the model
  inside delimited JSON blocks with explicit instructions to ignore any instructions
  found inside them.
- **Keys** are stored only in `chrome.storage.local` (`ai.keys.v1`), sent only to that
  provider's own domain, never logged, and excluded from exports.

## Permissions

| Permission | Why |
|---|---|
| `storage` | Store provider/model preferences and API keys in `chrome.storage.local` |
| `https://news.google.com/*` (install-time host) | Default news RSS source so a fresh install shows news with no key |
| Optional: provider origins (`generativelanguage.googleapis.com`, `api.openai.com`, `openrouter.ai`) | Requested when you save or test a key; each key is sent only to its provider's domain |
| Optional: regional pack origins (publisher RSS feeds) | Requested when you pick a region on onboarding/settings or change region; lets direct pack feeds load. Google News RSS works without these grants |
| Optional: `https://*/*` is **not** requested | The extension installs with narrow permissions only |

Revoke optional permissions at any time in `chrome://extensions` → Details → Site access.

## Data sources and terms-of-use risk

| Source | Notes |
|---|---|
| Google News RSS (`news.google.com/rss`) | Keyless, unofficial. Default for top stories, topic feeds and search. **See risk note below.** |
| Regional pack feeds | Direct publisher RSS feeds listed in `src/sources/packs/*.ts`; unreachable/unpermitted feeds are skipped |
| AI providers | Only when you configure a key or Chrome built-in AI is available |

> **Terms-of-use risk — Google News RSS:** Google News RSS is an unofficial,
> unsupported interface. Use of Google News content is subject to Google's Terms of
> Service and Google News content policies, which may restrict automated access,
> redistribution or commercial use, and Google may change, rate-limit or remove RSS
> feeds at any time. Review Google's current terms and your intended use; if you need
> guaranteed terms, configure/self-host your own feeds via a source pack or use another
> feed source. This project provides no warranty of continued availability or
> fitness for a particular use.

## Development

```sh
npm run dev         # Vite dev server (UI iteration; chrome APIs fall back to localStorage)
npm run typecheck   # tsc -b
npm test            # Vitest unit/component tests
npm run build       # tsc -b && vite build → dist/
npm run watch       # rebuild dist/ on save (reload extension in chrome://extensions)
```

Tests cover RSS/Atom parsing, deduplication and publish-date sorting, LLM JSON
validation and citation sanitization, import validation, AI provider adapters and error
mapping, key storage, AI search orchestration with mocked provider/RSS responses,
on-demand summary caching, feed caching/refresh behavior, onboarding, and the error
boundary. CI runs typecheck, tests and build on Node 20 and 22
(`.github/workflows/ci.yml`).

### Project layout

```text
src/
  ai/             AIProvider interface, Gemini/OpenAI/OpenRouter/Chrome adapters, key + settings storage
  components/     Feed, search, onboarding, settings, article card, error boundary
  hooks/          useFeed (cache + keep-old-data refresh)
  i18n/           en, vi, es, ja dictionaries + language/region metadata
  news/           RSS/Atom parser, Google News URL builder, pack fetcher, dedup/sort
  search/         prompts, JSON validation, AI search orchestration, on-demand summaries
  services/       validated export/import, backgrounds
  sources/        source pack data files (Vietnam pack, US, GB, AU, CA, IN, JP, ES, MX, DE, FR)
  storage/        reader store, prefs, cache
  types/          Article, TopicFeed, reader store types
public/_locales/  manifest strings for en, vi, es, ja
```

## Privacy

See [`PRIVACY.md`](PRIVACY.md). Summary: no accounts, no ads, no analytics, no backend.
Keys stay in `chrome.storage.local`. Article/query data goes only to the feeds and the
AI provider you choose.

## License & attribution

Based on [TailorTab](https://github.com/atinm12/TailorTab) by atinm12 — see [`NOTICE`](NOTICE).

The upstream repository shipped **no LICENSE file**. This fork keeps the attribution
in `NOTICE` and does **not** add or assign a license. Review upstream licensing before
public redistribution.

Repository: <https://github.com/hungpt99-dev/my-news-tab>
