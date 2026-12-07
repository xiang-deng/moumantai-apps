/**
 * Market Pulse plugin app — Live AI Market, Portfolio & Catalyst Radar.
 *
 * Three faces (pulse, ticker, alerts), each registered in both compact
 * (Rokid Glasses / Wear OS) and expanded (Phone / Web) variants.
 * Backed by zero-API-key Yahoo Finance public endpoints via the `http`
 * capability and an adaptive background `refresh_quotes` task.
 */

import { defineApp } from '@moumantai/app'
import * as schema from './schema.ts'

import refreshQuotesTask from './refresh-tasks/refresh-quotes.ts'

import addTicker from './tools/add-ticker.ts'
import removeTicker from './tools/remove-ticker.ts'
import updateThesis from './tools/update-thesis.ts'
import listWatchlist from './tools/list-watchlist.ts'
import refreshQuotesTool from './tools/refresh-quotes.ts'
import ackAlert from './tools/ack-alert.ts'
import ackAllAlerts from './tools/ack-all-alerts.ts'
import seedStarterWatchlist from './tools/seed-starter-watchlist.ts'

import pulseCompact from './faces/pulse/pulse.compact.ts'
import pulseExpanded from './faces/pulse/pulse.expanded.ts'
import tickerCompact from './faces/ticker/ticker.compact.ts'
import tickerExpanded from './faces/ticker/ticker.expanded.ts'
import alertsCompact from './faces/alerts/alerts.compact.ts'
import alertsExpanded from './faces/alerts/alerts.expanded.ts'

export default defineApp({
  schema,
  upstream: { maxRequestsPerMinute: 60 },
  refreshTasks: [refreshQuotesTask],
  tools: [
    addTicker,
    removeTicker,
    updateThesis,
    listWatchlist,
    refreshQuotesTool,
    ackAlert,
    ackAllAlerts,
    seedStarterWatchlist,
  ],
  faces: [
    pulseCompact,
    pulseExpanded,
    tickerCompact,
    tickerExpanded,
    alertsCompact,
    alertsExpanded,
  ],
  skill:
    'You manage Market Pulse, the user\'s live stock, ETF, and crypto watchlist, macro benchmark radar (SPY/QQQ/Crypto F&G), portfolio P&L & allocation tracker, personal investment thesis notebook, and catalyst alert radar. ' +
    'Always call `list_watchlist` first when the user asks about their holdings, P&L, allocation, macro context, or open alerts. ' +
    'When explaining why a ticker moved or summarizing breaking market news, distill the key driver into a crisp <=80-character 1-line HUD catalyst (optimized for Rokid Glasses) plus up to 3 concise `catalyst_bullets` and save them via `update_thesis`, explicitly comparing the catalyst against the user\'s written `thesis` and updating `thesis_status` (`intact`, `watch`, or `broken`) when warranted. ' +
    'Use `view_ticker` with `{ symbol }` to open a specific ticker cockpit, `view_pulse` (optionally with `asset_filter`: \'all\' | \'stocks\' | \'crypto\') for the main watchlist HUD, and `view_alerts` for the catalyst feed. ' +
    'Cross-app composition: whenever a ticker\'s `thesis_status` transitions to `watch` or `broken` (or a major catalyst alert requires follow-up research), proactively offer to create a task in the `todo` app (e.g. "Review NVDA thesis"). ' +
    'When the user discusses monthly savings capacity, cash deployment, or portfolio allocation vs. spending, cross-reference `spend-tracker` alongside `list_watchlist` so investment decisions reflect actual spending.',
})
