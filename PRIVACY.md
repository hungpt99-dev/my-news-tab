# My News Tab — Privacy Policy

_Last updated: January 2, 2027_

My News Tab ("the Extension") replaces Chrome's new tab page with a backend-free,
multilingual news reader and AI-assisted news search. This policy explains what data
the Extension handles and where it goes.

**There is no server operated by this project. We have no accounts, no ads, no
analytics, and we do not collect, sell or share your data.**

## What stays on your device

The following is stored only in your browser (`chrome.storage.local` for API keys and
AI preferences; `localStorage` for reader data):

- **Your topics, language/region preferences, display settings and cache** (topic feeds,
  saved and read articles, cached summaries, filters, font size, time format/zone,
  language, region).
- **API keys you enter** for an AI provider. Keys are stored in
  `chrome.storage.local` (`ai.keys.v1`). Each key is sent **only to that provider's own
  domain** when you run a search, summarize an article, or press **Test key**. Keys are
  never logged and are excluded from exports and imports.
- **Uploaded background images**, after local resizing, in IndexedDB
  (`mynews-backgrounds`). They are never uploaded anywhere.

## What leaves your browser, and to whom

The Extension has no backend. Requests go directly from your browser to third parties:

1. **News feeds** — to show news, the Extension fetches public RSS feeds directly:
   - **Google News RSS** (`news.google.com/rss`) for top stories, topics and search.
   - **Regional publisher feeds** from the selected region's source pack and the
     preset topic's publisher category feeds (e.g. VnExpress, Tuổi Trẻ, Dân Trí, Thanh
     Niên, Tiền Phong, VietnamNet for Vietnam), only when you have granted that
     optional host permission.
   Each provider receives your IP address and the request URL/query, as with any web
   request.
2. **Article images** — when **Load images** is on (the default), article card images
   are loaded directly from the publisher's image host or CDN (e.g. `lh3.googleusercontent.com`,
   `*.ismcdn.jp`, publisher CDNs). **Those image hosts can see your IP address**, user
   agent, and the referring page URL, even though the Extension sends
   `referrerpolicy="no-referrer"` where supported. Turning **Load images** off shows
   colored placeholders instead and makes no image requests. Broken or missing images
   also fall back to a local placeholder without retrying another host.
3. **Rich previews (off by default)** — if you enable **Rich previews**, the Extension
   fetches the article page itself to read its `og:image` metadata. This requires an
   optional host permission for article sites, requested only when you turn the setting
   on. The article site then receives your IP address and a request for that page.
   Google News redirect links are skipped because their redirect/consent behavior is
   not reliable; previews only read direct publisher article URLs. A local cache stores
   discovered image URLs for up to 24 hours.
4. **Your chosen AI provider** — only when you configure a key or Chrome's built-in AI
   is available:
   - **Google Gemini** (`generativelanguage.googleapis.com`)
   - **OpenAI** (`api.openai.com`)
   - **OpenRouter** (`openrouter.ai`)
   - **Chrome built-in AI** — runs on your device using Chrome's built-in model; no
     network request is made by the Extension for inference.

   When you search with AI enabled, the Extension sends your search query, planned
   keyword queries and the fetched article titles/snippets to that provider to create
   the search plan, ranking and cited answer. When you click **Summarize**, it sends
   that article's title, source, date and snippet. The provider receives your IP
   address, and processes the request under its own terms and privacy policy. Do not
   search for or summarize sensitive personal information if you do not want it sent
   to your provider.

## What we do NOT do

- No backend server, no self-hosted proxying, no request to any project-operated host.
- No accounts, names, emails or credentials.
- No browsing history, no tracking across sites, no advertising identifiers.
- No analytics SDKs or telemetry.
- No API keys in logs, exports or imports.
- Install permissions are only `storage` and `https://news.google.com/*`. AI provider
  and publisher-feed origins are optional and requested from a user click for the
  selected region. A broad `https://*/*` optional permission exists only so the
  off-by-default **Rich previews** setting can read `og:image` from arbitrary article
  sites; it is never requested unless you enable that setting, and denying it leaves
  the feature off.

## Third-party terms

- Your AI provider's terms and data-use policies apply to requests you send with your key.
- **Google News RSS** is an unofficial feed. Its use is subject to Google's Terms of
  Service and Google News content policies, which may restrict automated access or
  redistribution and may change without notice. The Extension does not warrant that
  any feed will remain available.

## Retention and deletion

- On-device data stays until you clear it in Settings (Reset to defaults), clear the
  Extension's storage, or remove the Extension.
- API keys can be removed individually in Settings → AI provider → Remove key.
- Third parties retain request logs according to their own policies; this project has no
  ability to access or delete them.

## Changes

Material changes will be reflected by the "Last updated" date above.

## Contact

Open an issue at <https://github.com/hungpt99-dev/my-news-tab>.
