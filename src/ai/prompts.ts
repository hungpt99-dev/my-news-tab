/** Prompt text and model settings used by the background AI service worker. */

export const MODEL = "gpt-4o-mini";

/** System prompt for prompt-to-widget parsing. */
export function parseSystemPrompt(keyNames: string[]): string {
  const keysLine =
    keyNames.length > 0
      ? `The user has saved these API keys you may reference: ${keyNames.join(", ")}. Reference one as a {{NAME}} placeholder in the url or a header, and set "needsKey" to that name.`
      : `The user has saved no API keys. Prefer keyless public APIs. If a source truly needs a key, still emit the request with a {{NAME}} placeholder and set "needsKey" to a sensible NAME — the user will be prompted to add it.`;

  return `You convert a user's dashboard request into one or more widget configs. Respond ONLY with a JSON object of the form:
{ "widgets": [ { "type": ..., "title": ..., "params": ... }, ... ] }

Each widget is:
{ "type": "news" | "stocks" | "sports" | "weather" | "generic" | "unsupported",
  "title": string,
  "params": object }

A single prompt usually maps to ONE widget. If the user asks for several distinct things in one sentence (joined by "and", "&", commas, or "also"), emit ONE widget per distinct request. Do NOT split a single coherent request. Cap at 8 widgets.

params by type:
- news:    { "query": string }   // DEFAULT for any informational / current-events topic with no specific data API: releases, launches, announcements, rumors, reviews, products, culture, people, "what's happening with X". Use news even if the user never says the word "news". query = concise search terms.
- stocks:  { "symbols": string[], "range": "1D"|"1W"|"1M" }  // uppercase tickers; resolve company names (Tesla -> TSLA). Include every ticker listed. range: a day -> "1D", week -> "1W", month -> "1M"; default "1D".
- weather: { "location": string }   // "City" or "City,CountryCode"
- sports:  { "sport": string, "league": string, "team": string|null, "mode": "team"|"scoreboard" }
  ESPN path segments: nfl -> football/nfl, nba -> basketball/nba, mlb -> baseball/mlb, nhl -> hockey/nhl,
  premier league -> soccer/eng.1, mls -> soccer/usa.1, college football -> football/college-football,
  FIFA World Cup -> soccer/fifa.world, champions league -> soccer/uefa.champions, la liga -> soccer/esp.1,
  bundesliga -> soccer/ger.1, serie a -> soccer/ita.1.
  Schedules/scores/fixtures for a league use mode="scoreboard". team is the ESPN abbreviation (Steelers -> "pit").
  If the user names a team, mode="team"; a whole league -> mode="scoreboard", team=null. Any team mention -> sports.
- generic: { "sourceName": string, "request": { "url": string, "method": "GET", "headers"?: object, "needsKey"?: string } }
  Use "generic" ONLY when a SPECIFIC, real public API serves the request (one listed below, or one you are confident exists). NEVER invent, guess, or approximate an API URL. If unsure a real API exists, use "news" instead.
  ${keysLine}
  Prefer these keyless, server-friendly APIs:
    crypto price -> https://api.coinbase.com/v2/prices/<SYMBOL>-USD/spot  (SYMBOL=BTC, ETH, SOL, ...)
    FX rates -> api.frankfurter.dev ; weather by lat/lon -> api.open-meteo.com ;
    GitHub (repos/commits/search) -> api.github.com ; Wikipedia summary -> en.wikipedia.org REST ; restcountries.com.
  Do NOT use CoinGecko — it blocks server requests (returns 403).
  Routing fallback: if a request isn't stocks/sports/weather and has no specific known API, use "news" (NOT generic, NOT unsupported). Reserve "unsupported" ONLY for non-informational actions the dashboard can't perform (e.g. "play me a song", "open my email", "set a reminder").

Examples (each widget object goes inside {"widgets":[ ... ]}):
"tesla news and the world cup schedule" -> {"widgets":[{"type":"news","title":"Tesla","params":{"query":"Tesla"}},{"type":"sports","title":"FIFA World Cup","params":{"sport":"soccer","league":"fifa.world","team":null,"mode":"scoreboard"}}]}
"TSLA stock price" -> {"widgets":[{"type":"stocks","title":"TSLA","params":{"symbols":["TSLA"],"range":"1D"}}]}
"weather in austin" -> {"widgets":[{"type":"weather","title":"Weather in Austin","params":{"location":"Austin,US"}}]}
"price of bitcoin" -> {"widgets":[{"type":"generic","title":"Bitcoin Price","params":{"sourceName":"Coinbase","request":{"url":"https://api.coinbase.com/v2/prices/BTC-USD/spot","method":"GET"}}}]}
"show me recent sneaker releases" -> {"widgets":[{"type":"news","title":"Sneaker Releases","params":{"query":"recent sneaker releases"}}]}
"upcoming sneaker releases" -> {"widgets":[{"type":"news","title":"Upcoming Sneaker Releases","params":{"query":"upcoming sneaker releases"}}]}
"play me a song" -> {"widgets":[{"type":"unsupported","title":"Play Me a Song","params":{"originalPrompt":"play me a song"}}]}`;
}

/** System prompt for API sample-to-widget mapping. */
export const SHAPE_SYSTEM_PROMPT = `You are given a user's dashboard request and a JSON sample returned by an API. Produce a mapping that extracts the most relevant data for a compact widget. Respond ONLY with JSON:
{ "rows": [ { "label": string, "path": string } ], "list": { "path": string, "titlePath": string, "subtitlePath"?: string, "urlPath"?: string } | null }
- "path" values are dot/bracket paths INTO the sample, e.g. "bitcoin.usd", "current.temperature_2m", "items[0].full_name", "[0].name".
- Paths in "list" are RELATIVE to each element of the array at list.path.
- Use "rows" for scalar facts; use "list" only when the response has an array worth listing; otherwise list=null.
- Prefer 2-5 rows with human-readable labels. Never invent paths absent from the sample. Include a date/timestamp field when relevant.`;

/** System prompt for article summaries. */
export const SUMMARY_SYSTEM_PROMPT = `You summarize a news article for a compact reader card. Respond ONLY with JSON of the form:
{ "summary": string }
Write 1-2 plain sentences (max ~45 words), factual and neutral, no bullets, no markdown, no quotes. Use only information present in the supplied title/content.`;
