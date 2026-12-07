# Market Pulse — Design

## Current implementation status (v0.5)

- **Data & capabilities**: `capabilities: ["http"]` — live quotes, 1D/5D sparkline points, Day & 52W ranges, extended-hours quotes, and relative volume from Yahoo Finance v8 public endpoints, plus Alternative.me Fear & Greed and inline `SPY` / `QQQ` macro strip.
- **Tools & UI**: Native modal forms (`ui: 'direct'`) on `add_ticker` and `update_thesis`; Apple Stocks-inspired `pulse` watchlist (`All` / `Stocks` / `Crypto`) ↔ `ticker` detail view (centered price hero, Day/52W bars, thesis & catalyst alerts) ↔ `alerts` management.

## 1. Product brief

Live AI market, portfolio, and catalyst radar for stocks, ETFs, and crypto (`NVDA`, `AAPL`, `SPY`, `BTC-USD`, `ETH-USD`, etc.) powered by zero-API-key Yahoo Finance public endpoints, paired with personal investment theses and custom `%` move alerts designed for Rokid Glasses, Wear OS, and Phone/Web.

User stories:

- **US-1**: As an investor, I can maintain a watchlist of stocks, ETFs, and crypto with optional position size (`shares`, `avg_cost`), personal written thesis, and custom move alert threshold (`alert_threshold_pct`).
- **US-2**: As a Rokid Glasses / Wear OS user, I can glance at my portfolio day P&L or top mover, see an active 1-line catalyst alert with `[Ack]` / `[Refresh]` actions, and scan up to 4 crisp ticker cards (`NVDA $142.30 +3.8% · Thesis: Intact`).
- **US-3**: As an investor, I can receive automatic catalyst alerts when any watched symbol moves by `>= alert_threshold_pct`, enriched with a best-effort top news headline and concise `<= 80` char HUD catalyst summary.
- **US-4**: As a user demoing on a fresh install, I can load a realistic starter watchlist (`NVDA`, `AAPL`, `MSFT`, `BTC-USD`) in one tap and immediately fetch live quotes (or clean offline fallback quotes).
- **US-5**: As an investor chatting with Moumantai, I can ask why a ticker moved, have the AI summarize breaking news into a `<= 80` char HUD catalyst and reassess my written thesis (`intact` / `watch` / `broken`), and review or acknowledge alerts.

Non-goals: brokerage trade execution, intraday candlestick charts, paid API keys, options chains, tax-lot accounting.

## 2. Data model

Timestamps are stored as ISO-8601 UTC strings (`quote_updated_at`, `triggered_at`, `created_at`, `updated_at`); relative ages (`3m ago`) are formatted in resolvers at read time so no timezone bucketing drift occurs.

### `watchlist_items`

User-owned watchlist holdings with cached latest quote columns (refreshed by `refresh_quotes` task and tools).

| Column                                     | Type                            | Notes                                                                    | Justified by |
| ------------------------------------------ | ------------------------------- | ------------------------------------------------------------------------ | ------------ |
| `id`                                       | uuid PK                         | `...id()`                                                                | —            |
| `symbol`                                   | text notnull unique             | Uppercase ticker (`NVDA`, `BTC-USD`)                                     | US-1, US-2   |
| `name`                                     | text notnull                    | Display name (`NVIDIA Corp`)                                             | US-1, US-2   |
| `asset_type`                               | text notnull default `'stock'`  | `'stock' \| 'etf' \| 'crypto'`                                           | US-1         |
| `shares`                                   | real notnull default `0`        | Optional holding quantity for P&L                                        | US-1, US-2   |
| `avg_cost`                                 | real notnull default `0`        | Average cost basis per unit                                              | US-1         |
| `thesis`                                   | text notnull default `''`       | Personal written investment thesis                                       | US-1, US-5   |
| `thesis_status`                            | text notnull default `'intact'` | `'intact' \| 'watch' \| 'broken'`                                        | US-2, US-5   |
| `alert_threshold_pct`                      | real notnull default `3.0`      | Trigger alert when `\|change_pct\| >= threshold`                         | US-1, US-3   |
| `price`                                    | real nullable                   | Latest market price                                                      | US-2, US-3   |
| `prev_close`                               | real nullable                   | Prior trading close                                                      | US-2, US-3   |
| `change_pct`                               | real nullable                   | `((price - prev_close) / prev_close) * 100`                              | US-2, US-3   |
| `market_state`                             | text nullable                   | `'REGULAR' \| 'PRE' \| 'POST' \| 'CLOSED'` etc.                          | US-2, US-3   |
| `catalyst_summary`                         | text nullable                   | Concise `<= 80` char HUD catalyst line                                   | US-2, US-5   |
| `quote_updated_at`                         | text nullable                   | ISO-8601 UTC timestamp of last quote                                     | US-2, US-3   |
| `sparkline`                                | text nullable                   | 7–10 char Unicode intraday sparkline (`▁▂▃▄▅▆▇█`)                        | US-2         |
| `day_low`, `day_high`                      | real nullable                   | Regular-session low and high for Day Range bar                           | US-2         |
| `week52_low`, `week52_high`                | real nullable                   | 52-week low and high for 52W Range bar                                   | US-2         |
| `volume`, `avg_volume`                     | real nullable                   | Session & 3M avg volume for relative volume display                      | US-2         |
| `ext_price`, `ext_change_pct`, `ext_label` | real/text nullable              | Extended-hours quote + `'PM'` / `'AH'` label                             | US-2, US-3   |
| `catalyst_bullets_json`                    | text nullable                   | JSON string array (up to 3 catalyst bullets)                             | US-3, US-5   |
| `next_earnings_date`                       | text nullable                   | ISO `'YYYY-MM-DD'` upcoming earnings date                                | US-2, US-5   |
| `created_at`, `updated_at`                 | text notnull                    | `...timestamps()`                                                        | —            |

### `catalyst_alerts`

Move-triggered catalyst alerts with headline, thesis impact, and acknowledgment state.

| Column                     | Type                           | Notes                              | Justified by |
| -------------------------- | ------------------------------ | ---------------------------------- | ------------ |
| `id`                       | uuid PK                        | `...id()`                          | —            |
| `symbol`                   | text notnull                   | Uppercase ticker symbol            | US-3         |
| `change_pct`               | real notnull                   | Triggering `%` move                | US-3         |
| `price`                    | real notnull                   | Price at trigger time              | US-3         |
| `headline`                 | text notnull                   | Top Yahoo headline or move summary | US-3, US-5   |
| `thesis_impact`            | text notnull default `'watch'` | `'intact' \| 'watch' \| 'broken'`  | US-3, US-5   |
| `acknowledged`             | integer notnull default `0`    | `0` = open, `1` = acknowledged     | US-2, US-3   |
| `triggered_at`             | text notnull                   | ISO-8601 UTC timestamp             | US-3         |
| `created_at`, `updated_at` | text notnull                   | `...timestamps()`                  | —            |

Indexes: `catalyst_alerts_symbol_triggered_idx(symbol, triggered_at)`, `catalyst_alerts_acked_idx(acknowledged)`.

### `macro_snapshots`

Cached market-benchmark strip (`SPY`, `QQQ`, and Crypto Fear & Greed `FNG`).

| Column                     | Type                          | Notes                            | Justified by |
| -------------------------- | ----------------------------- | -------------------------------- | ------------ |
| `id`                       | uuid PK                       | `...id()`                        | —            |
| `key`                      | text notnull unique           | `'SPY' \| 'QQQ' \| 'FNG'`        | US-2         |
| `label`                    | text notnull                  | Display label (`SPY`, `F&G`)     | US-2         |
| `value_text`               | text notnull                  | Compact KPI readout              | US-2         |
| `change_pct`               | real nullable                 | Signed `%` or F&G score `0..100` | US-2         |
| `direction`                | text notnull default `'flat'` | `'up' \| 'down' \| 'flat'`       | US-2         |
| `created_at`, `updated_at` | text notnull                  | `...timestamps()`                | —            |

## 3. Tool inventory

### `add_ticker`

- Purpose: Add or update a ticker on the watchlist and immediately fetch a live quote (sparkline, Day/52W ranges, volume, extended hours) when `http` is granted.
- Invocation: `{ model: true, ui: 'direct' }` (renders native `+ Ticker` modal on Phone/Web).
- Input (zod): `symbol: string`, `name?: string`, `asset_type?: 'stock' | 'etf' | 'crypto'`, `shares?: number`, `avg_cost?: number`, `thesis?: string`, `thesis_status?: 'intact' | 'watch' | 'broken'`, `alert_threshold_pct?: number`, `catalyst_summary?: string`, `catalyst_bullets?: string[]`, `next_earnings_date?: 'YYYY-MM-DD'`
- Success: `return { result: { action: 'added' | 'updated', item, quote_fetched: boolean } }`
- Failure: `return { result: null, error: '...' }`
- Story: US-1

### `remove_ticker`

- Purpose: Remove a ticker from the watchlist by symbol.
- Invocation: `{ model: true, ui: 'direct' }`
- Input (zod): `symbol: string`
- Success: `return { result: { removed: true, symbol } }`
- Failure: `return { result: null, error: 'Ticker ... not found in watchlist.' }`
- Story: US-1

### `update_thesis`

- Purpose: Update personal thesis, thesis status, concise `<= 80` char HUD catalyst summary, up to 3 catalyst bullets, next earnings date, threshold, or holding cost basis for a ticker.
- Invocation: `{ model: true, ui: 'direct' }` (renders native thesis-edit modal on Phone/Web).
- Input (zod): `symbol: string`, `thesis?: string`, `thesis_status?: 'intact' | 'watch' | 'broken'`, `catalyst_summary?: string`, `catalyst_bullets?: string[]`, `next_earnings_date?: 'YYYY-MM-DD'`, `alert_threshold_pct?: number`, `shares?: number`, `avg_cost?: number`
- Success: `return { result: { updated: true, item } }`
- Failure: `return { result: null, error: 'Ticker ... not found in watchlist.' }`
- Story: US-1, US-5

### `list_watchlist`

- Purpose: Return full watchlist items, computed portfolio valuation & day/total P&L, and active (or recent) catalyst alerts for agent queries.
- Invocation: `{ model: true, ui: 'forbidden' }`
- Input (zod): `include_acknowledged_alerts?: boolean`
- Success: `return { result: { portfolio, items, open_alerts_count, alerts } }`
- Story: US-1, US-5

### `refresh_quotes`

- Purpose: Manually refresh live quotes (all watched symbols or a single symbol) from Yahoo Finance and evaluate catalyst alerts.
- Invocation: `{ model: true, ui: 'direct' }`
- Input (zod): `symbol?: string`
- Success: `return { result: { refreshed, failed, alerts_triggered, next_run, per_symbol } }`
- Failure: `return { result: null, error: 'http capability not granted...' }`
- Story: US-2, US-3

### `ack_alert`

- Purpose: Acknowledge a single catalyst alert by id.
- Invocation: `{ model: true, ui: 'direct' }`
- Input (zod): `id: string`
- Success: `return { result: { acknowledged: true, id, symbol } }`
- Failure: `return { result: null, error: 'Alert ... not found.' }`
- Story: US-2, US-3

### `ack_all_alerts`

- Purpose: Acknowledge all currently open catalyst alerts.
- Invocation: `{ model: true, ui: 'direct' }`
- Input (zod): `{}`
- Success: `return { result: { acknowledged_count } }`
- Story: US-2, US-3

### `seed_starter_watchlist`

- Purpose: Populate a demo-ready starter watchlist (`NVDA`, `AAPL`, `MSFT`, `BTC-USD`) with realistic theses and trigger an immediate live quote fetch (falling back cleanly to seed prices if offline).
- Invocation: `{ model: true, ui: 'direct' }`
- Input (zod): `{}`
- Success: `return { result: { seeded_symbols, live_refreshed, failed } }`
- Story: US-4

## 4. Face inventory

### `pulse` (`Markets`, position: 0, params: `{ asset_filter? }`) — default landing face

Purpose: Live Watchlist & Catalyst HUD — macro context (`SPY` · `QQQ` · `F&G`), portfolio P&L / top mover, open catalyst alert banner, asset filter (`All` / `Stocks` / `Crypto`), Apple Stocks-style sparklined watchlist rows (`trailing_content` price + `%`), and portfolio allocation bars.

Variants:

- `faces/pulse/pulse.compact.ts` — Watch & Rokid Glasses HUD: KPI line + compact macro badge, active alert card (when open), `[Ack]` / `[Sync]` action chip `Row`, up to 4 ticker rows (`symbol · price · arrow%` + sparkline/52W supporting) tapping into `view_ticker`, or `[Starter Pack]` empty state.
- `faces/pulse/pulse.expanded.ts` — Phone & Web: TopBar `"Markets"`, centered `[ + Ticker ]` (native modal) & `[ Sync ]` action row + relative timestamp, centered hero portfolio card (`Total`, day/total P&L, `SPY · QQQ · F&G` macro line), calm catalyst alert banner, left-aligned `Watchlist` + `[All] [Stocks] [Crypto]` filter chips + sparklined rows tapping into `view_ticker`, left-aligned `Allocation` progress bars, `[Starter Pack]` empty state.

### `ticker` (`Ticker`, position: 1, params: `{ symbol? }`)

Purpose: Single-ticker intelligence cockpit showing centered price hero + sparkline + extended hours, Day & 52-Week Range `ProgressBar`s, relative volume, earnings countdown, position P&L, written investment thesis + catalyst bullets, and symbol-specific alerts. Defaults to the biggest mover when `symbol` is omitted.

Variants:

- `faces/ticker/ticker.compact.ts` — Compact KPI (symbol + price & arrow `%`), position P&L line, Day/52W summary & catalyst card, `[Sync]` / `[Markets]` chip row.
- `faces/ticker/ticker.expanded.ts` — TopBar `"Ticker"`, `[ ‹ Markets ]` / `[ Sync ]` navigation row, centered price hero card (with sparkline & extended hours), Day & 52W Range progress bars, Position P&L card, Thesis & catalyst bullets card, symbol alerts list, centered `[ Edit Thesis ]` (native modal) & `[ Remove ]` actions.

### `alerts` (`Alerts`, position: 2)

Purpose: Chronological catalyst & move alert feed with one-tap acknowledgment.

Variants:

- `faces/alerts/alerts.compact.ts` — Open alert count header, `[Ack All]` + `[Sync]` chip row, up to 3 alert rows tapping into `view_ticker`.
- `faces/alerts/alerts.expanded.ts` — TopBar `"Alerts"`, summary + `[Ack All]` / `[Sync]` row, full alert feed cards with per-item `[Ack]` and `[Inspect]` actions.

## 5. Size-class plan

- **Compact (Wear OS `<= 240dp` & Rokid Glasses `DeviceClass.GLASS`)**: No `TopBar`, `spacing: 8`, `<= 6` top-level body children, max 4 watchlist items / 3 alerts, short monochrome-friendly text, no `Image`/`TextField`/`Modal`/`Slider`/`Select`, and 1–2 quick-action assist chips in a `Row` (renders as inline ActionStrip on Rokid Glasses).
- **Expanded (`> 240dp` — Phone, Tablet, Web, 320dp HMI)**: `TopBar` per face, `spacing: 16`, `padding: 16`, centered hero cards + left-aligned list sections, Day/52W `ProgressBar`s, native modals on `+ Ticker` and `Edit Thesis`.

## 6. Test plan

App-owned Vitest suite (`apps/market-pulse/tests/market-pulse.test.ts`):

- **Yahoo source parsing**: asserts `parseYahooChartResponse` extracts `regularMarketPrice`, prefers `previousClose` over multi-day `chartPreviousClose`, falls back to penultimate indicator close and then `chartPreviousClose`, computes `change_pct`, infers `stock`/`etf`/`crypto`, and returns `null` safely on malformed/error payloads; asserts `parseYahooSearchHeadline` extracts top title and handles empty/error payloads.
- **Alert threshold & 4-hour dedup**: asserts `runRefreshQuotes` inserts a `catalyst_alerts` row and updates `catalyst_summary` (`<= 80` chars) when `|change_pct| >= alert_threshold_pct`, skips duplicate alerts within 4 hours, fires again after 4 hours, preserves cached quotes when HTTP fails, and computes adaptive cadence (`60s` when market active or open alerts exist, `300s` otherwise).
- **Tools**: asserts `add_ticker` inserts/updates with live quote fetch, `remove_ticker` deletes + returns error on missing symbol, `update_thesis` updates thesis/status/catalyst + returns error on missing symbol, `list_watchlist` computes accurate portfolio value/day P&L/total P&L, `refresh_quotes` guards missing `ctx.http`, `ack_alert` + `ack_all_alerts` acknowledge open alerts + handle missing id, `seed_starter_watchlist` seeds 4 tickers with fallback when offline and live refresh when online.
- **Resolvers & face validation**: asserts all 3 synchronous resolvers return the exact declared contract shapes for both empty and populated DBs; asserts all 6 face variants pass `enforceFaceValidation` with zero errors and zero compact-discipline warnings.

Host-side gates:

- `mise exec -- npx moumantai app migrate-gen apps/market-pulse` generates committed `drizzle/` SQL and `_journal.json`.
- `mise exec -- npx tsc -p apps/tsconfig.json --noEmit` passes with zero errors in `apps/market-pulse/`.
