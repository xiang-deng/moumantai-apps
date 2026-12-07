import { z } from 'zod'
import { desc, eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { catalyst_alerts, macro_snapshots, watchlist_items } from '../schema.ts'
import {
  computeAllocationBreakdown,
  computePortfolioMetrics,
  computeRangePercent,
  formatExtendedHours,
  formatPrice,
  formatRelativeVolume,
  formatSignedPct,
  formatSignedUsd,
  formatUsd,
  parseCatalystBullets,
  sortWatchlistByMove,
} from '../lib/format.ts'

export default defineTool({
  name: 'list_watchlist',
  description:
    'Return the full watchlist with live prices, sparklines, 52W ranges, relative volume, extended hours, theses, catalyst bullets, calculated portfolio valuation & allocation, macro context (SPY/QQQ/F&G), and open (or recent) catalyst alerts.',
  input: z.object({
    include_acknowledged_alerts: z
      .boolean()
      .optional()
      .describe('If true, include recently acknowledged alerts in addition to open alerts (default false)'),
  }),
  invocation: { model: true, ui: 'forbidden' },
  execute: async (ctx, args) => {
    const rawItems = ctx.db.select().from(watchlist_items).all()
    const items = sortWatchlistByMove(rawItems)
    const metrics = computePortfolioMetrics(items)
    const allocation = computeAllocationBreakdown(items)
    const macro = ctx.db.select().from(macro_snapshots).all()

    const alerts = args.include_acknowledged_alerts
      ? ctx.db
          .select()
          .from(catalyst_alerts)
          .orderBy(desc(catalyst_alerts.triggered_at))
          .limit(20)
          .all()
      : ctx.db
          .select()
          .from(catalyst_alerts)
          .where(eq(catalyst_alerts.acknowledged, 0))
          .orderBy(desc(catalyst_alerts.triggered_at))
          .all()

    const openAlertsCount = alerts.filter((a) => a.acknowledged === 0).length

    const enrichedItems = items.map((item) => {
      const positionValue =
        item.shares > 0 && item.price != null ? item.shares * item.price : null
      const unrealizedPnl =
        positionValue != null && item.avg_cost > 0
          ? positionValue - item.shares * item.avg_cost
          : null
      const dayPnl =
        item.shares > 0 && item.price != null && item.prev_close != null
          ? item.shares * (item.price - item.prev_close)
          : null

      return {
        symbol: item.symbol,
        name: item.name,
        asset_type: item.asset_type,
        price: item.price,
        price_display: formatPrice(item.price),
        prev_close: item.prev_close,
        change_pct: item.change_pct,
        change_pct_display: formatSignedPct(item.change_pct),
        market_state: item.market_state,
        sparkline: item.sparkline,
        day_low: item.day_low,
        day_high: item.day_high,
        week52_low: item.week52_low,
        week52_high: item.week52_high,
        week52_pct: computeRangePercent(item.price, item.week52_low, item.week52_high),
        relative_volume: formatRelativeVolume(item.volume, item.avg_volume) || null,
        extended_hours: formatExtendedHours(item.ext_label, item.ext_price, item.ext_change_pct) || null,
        next_earnings_date: item.next_earnings_date,
        shares: item.shares,
        avg_cost: item.avg_cost,
        position_value: positionValue,
        unrealized_pnl: unrealizedPnl,
        day_pnl: dayPnl,
        thesis: item.thesis,
        thesis_status: item.thesis_status,
        alert_threshold_pct: item.alert_threshold_pct,
        catalyst_summary: item.catalyst_summary,
        catalyst_bullets: parseCatalystBullets(item.catalyst_bullets_json),
        quote_updated_at: item.quote_updated_at,
      }
    })

    return {
      result: {
        portfolio: {
          has_holdings: metrics.has_holdings,
          holdings_count: metrics.holdings_count,
          total_value: metrics.total_value,
          total_value_display: formatUsd(metrics.total_value),
          total_cost: metrics.total_cost,
          total_pnl: metrics.total_pnl,
          total_pnl_display: formatSignedUsd(metrics.total_pnl),
          total_pnl_pct: metrics.total_pnl_pct,
          day_pnl: metrics.day_pnl,
          day_pnl_display: formatSignedUsd(metrics.day_pnl),
          day_pnl_pct: metrics.day_pnl_pct,
          top_mover: metrics.top_mover
            ? {
                symbol: metrics.top_mover.symbol,
                change_pct: metrics.top_mover.change_pct,
              }
            : null,
        },
        allocation: {
          stocks_pct: allocation.stocks_pct,
          crypto_pct: allocation.crypto_pct,
          top_holding_label: allocation.top_holding_label,
        },
        macro: macro.map((m) => ({
          key: m.key,
          label: m.label,
          value_text: m.value_text,
          change_pct: m.change_pct,
          direction: m.direction,
        })),
        items: enrichedItems,
        open_alerts_count: openAlertsCount,
        alerts,
      },
    }
  },
})
