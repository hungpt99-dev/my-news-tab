# My News Tab — Privacy Policy

_Last updated: January 1, 2027_

My News Tab is a Chrome extension that replaces your new tab page with a personal
dashboard and news reader. This policy explains what data the Extension handles and
where it goes. **We do not have user accounts, we do not show ads, we do not use
analytics, and we do not operate a backend server.** This fork is based on TailorTab
by atinm12; see [`NOTICE`](NOTICE).

## What stays on your device

The following is stored in your browser and never leaves your device except as
described below:

- **Your widgets, profiles, and settings** (which widgets you've added, the active
  profile, font size, time format/zone, chosen background).
- **Reader data** — read articles, saved articles, topic feeds, summaries, filters,
  and cached widget payloads in `localStorage`.
- **Your OpenAI API key** — stored in `chrome.storage.local` under
  `mynews.openaiApiKey`. Only the Extension's background service worker reads it to
  call OpenAI. It is never logged, shown back to the page, exported with your data,
  or written to caches.
- **Optional third-party API keys** you add in Settings for gated data sources —
  stored locally in `localStorage`. Their values are attached only to the specific
  direct request that references them and are never sent to OpenAI or included in
  exports. The prompt-parsing request may include only the key names you chose.
- **A short-lived prompt parse cache** in `chrome.storage.session` for up to one hour
  so repeated prompts do not need to be paid for twice. It contains model output,
  not your API key, and is cleared when the key is saved or deleted.

The previous anonymous device identifier used for server rate limiting is no longer
generated and is removed from local storage on startup.

## Data sent to OpenAI

There is **no backend server**. When you use AI features, the Extension's background
service worker sends requests **directly to OpenAI** (`https://api.openai.com`) using
your own API key:

1. **Prompt parsing** — your prompt text and the names (not values) of any saved
   third-party API keys are sent to OpenAI to turn your request into widget settings.
2. **Widget shaping** — for widgets that pull from a public API, a small sample of
   the API response is sent to OpenAI so it can choose how to format the data. The
   underlying data request is made directly from your browser.
3. **Article summaries** — the article title, URL, RSS description, and, when the
   article's host is already permitted, plain text extracted from the article page
   are sent to OpenAI. Fetched pages are treated as untrusted data and stripped to
   plain text; their HTML is never rendered or executed.

OpenAI processes these requests under its API terms and privacy policy. By default,
OpenAI API inputs are not used to train its models. You pay OpenAI directly for your
usage and should set a spending limit on your API key. Please avoid typing personal
or sensitive information into the prompt bar.

## Direct requests to data providers

To display widgets, the Extension requests data **directly from your browser or
service worker**, so each provider receives your IP address and the relevant query.
This includes the built-in sources — Google News (news), VnExpress, Tuổi Trẻ, Dân Trí,
Thanh Niên, VietnamNet, Tiền Phong, Yahoo Finance (stocks), ESPN (sports), Open-Meteo
and Open-Meteo geocoding (weather), ZenQuotes (daily quote) — and any public API or
RSS feed you configure. Article page text for summaries is fetched only when the
article origin is already permitted. Each provider has its own privacy practices,
which we do not control.

## What we do NOT collect

- No names, emails, or account credentials for this Extension (there are no accounts).
- No browsing history, no tracking across sites, no advertising identifiers.
- No analytics SDKs.
- No server-side prompt logs, rate-limit counters, or device identifiers.

## Data retention & deletion

- **On-device data:** Settings → Data → Reset to defaults clears local reader data,
  third-party API keys, and the saved OpenAI key. Removing the Extension also deletes
  its `localStorage`, `chrome.storage.local`, and `chrome.storage.session` data.
- **OpenAI data:** requests are processed under OpenAI's policies. The Extension does
  not keep copies of model responses beyond the local reader summary/mapping caches
  and the 1-hour session parse cache described above.

## Children

The Extension is not directed to children under 13 and does not knowingly collect
data from them.

## Changes

We may update this policy; material changes will be reflected by the "Last updated"
date above.

## Contact

Questions: open an issue at https://github.com/hungpt99-dev/my-news-tab/issues.
