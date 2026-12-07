/**
 * Market Pulse Drizzle schema (v0.3).
 *
 * - `watchlist_items`: user-owned tracked tickers with position basis,
 *   written investment thesis, alert threshold, and rich cached quote fields
 *   (sparklines, day & 52W ranges, relative volume, extended hours, catalyst
 *   bullets, and optional earnings date).
 * - `catalyst_alerts`: move-triggered catalyst alerts with headline,
 *   thesis impact, and acknowledgment state.
 * - `macro_snapshots`: cached benchmark context (`SPY`, `QQQ`, Crypto `FNG`).
 *
 * Generate migrations: `mise exec -- npx moumantai app migrate-gen apps/market-pulse`
 */

import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core'
import { id, timestamps } from '@moumantai/app'

export type AssetType = 'stock' | 'etf' | 'crypto'
export type ThesisStatus = 'intact' | 'watch' | 'broken'
export type MacroDirection = 'up' | 'down' | 'flat'

export const watchlist_items = sqliteTable('watchlist_items', {
  ...id(),
  symbol: text('symbol').notNull().unique(),
  name: text('name').notNull(),
  asset_type: text('asset_type').notNull().default('stock'), // 'stock' | 'etf' | 'crypto'
  shares: real('shares').notNull().default(0),
  avg_cost: real('avg_cost').notNull().default(0),
  thesis: text('thesis').notNull().default(''),
  thesis_status: text('thesis_status').notNull().default('intact'), // 'intact' | 'watch' | 'broken'
  alert_threshold_pct: real('alert_threshold_pct').notNull().default(3.0),
  price: real('price'),
  prev_close: real('prev_close'),
  change_pct: real('change_pct'),
  market_state: text('market_state'), // 'REGULAR' | 'PRE' | 'POST' | 'CLOSED' etc.
  catalyst_summary: text('catalyst_summary'), // concise <=80 char HUD catalyst
  quote_updated_at: text('quote_updated_at'), // ISO-8601 UTC
  // v0.3 rich market intelligence columns
  sparkline: text('sparkline'), // 7-10 char Unicode sparkline ▁▂▃▄▅▆▇█
  day_low: real('day_low'),
  day_high: real('day_high'),
  week52_low: real('week52_low'),
  week52_high: real('week52_high'),
  volume: real('volume'),
  avg_volume: real('avg_volume'),
  ext_price: real('ext_price'),
  ext_change_pct: real('ext_change_pct'),
  ext_label: text('ext_label'), // 'PM' | 'AH'
  catalyst_bullets_json: text('catalyst_bullets_json'), // JSON string[] (up to 3 bullets)
  next_earnings_date: text('next_earnings_date'), // ISO 'YYYY-MM-DD'
  ...timestamps(),
})

export const catalyst_alerts = sqliteTable('catalyst_alerts', {
  ...id(),
  symbol: text('symbol').notNull(),
  change_pct: real('change_pct').notNull(),
  price: real('price').notNull(),
  headline: text('headline').notNull(),
  thesis_impact: text('thesis_impact').notNull().default('watch'), // 'intact' | 'watch' | 'broken'
  acknowledged: integer('acknowledged').notNull().default(0), // 0 = open, 1 = acked
  triggered_at: text('triggered_at').notNull(), // ISO-8601 UTC
  ...timestamps(),
}, (t) => [
  index('catalyst_alerts_symbol_triggered_idx').on(t.symbol, t.triggered_at),
  index('catalyst_alerts_acked_idx').on(t.acknowledged),
])

export const macro_snapshots = sqliteTable('macro_snapshots', {
  ...id(),
  key: text('key').notNull().unique(), // 'SPY' | 'QQQ' | 'FNG'
  label: text('label').notNull(),
  value_text: text('value_text').notNull(),
  change_pct: real('change_pct'),
  direction: text('direction').notNull().default('flat'), // 'up' | 'down' | 'flat'
  ...timestamps(),
})

export type WatchlistItemRow = typeof watchlist_items.$inferSelect
export type CatalystAlertRow = typeof catalyst_alerts.$inferSelect
export type MacroSnapshotRow = typeof macro_snapshots.$inferSelect
