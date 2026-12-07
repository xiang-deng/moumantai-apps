import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { watchlist_items } from '../schema.ts'
import { normalizeSymbol, truncateCatalyst } from '../lib/format.ts'

export default defineTool({
  name: 'update_thesis',
  description:
    'Update the investment thesis, thesis status (intact/watch/broken), concise <=80 char HUD catalyst summary, up to 3 catalyst bullets, next earnings date, alert threshold %, or holding position for a watched ticker.',
  input: z.object({
    symbol: z.string().trim().min(1).describe('Ticker symbol to update (e.g. NVDA, BTC-USD)'),
    thesis: z
      .string()
      .trim()
      .optional()
      .describe('Updated personal investment thesis text'),
    thesis_status: z
      .enum(['intact', 'watch', 'broken'])
      .optional()
      .describe("Thesis health status: 'intact', 'watch', or 'broken'"),
    catalyst_summary: z
      .string()
      .trim()
      .optional()
      .describe('Concise <=80 char 1-line catalyst summary displayed on Glasses & Watch HUD'),
    catalyst_bullets: z
      .array(z.string().trim().min(1))
      .max(3)
      .optional()
      .describe('Up to 3 concise catalyst bullet points shown on the Ticker detail cockpit'),
    next_earnings_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional()
      .describe("Upcoming earnings date in ISO 'YYYY-MM-DD' format"),
    alert_threshold_pct: z
      .number()
      .positive()
      .optional()
      .describe('Custom % move alert threshold (e.g. 3.0 for ±3%)'),
    shares: z
      .number()
      .min(0)
      .optional()
      .describe('Updated holding quantity'),
    avg_cost: z
      .number()
      .min(0)
      .optional()
      .describe('Updated average cost basis per unit'),
  }),
  invocation: { model: true, ui: 'direct' },
  execute: async (ctx, args) => {
    const symbol = normalizeSymbol(args.symbol)
    const existing = ctx.db
      .select()
      .from(watchlist_items)
      .where(eq(watchlist_items.symbol, symbol))
      .get()

    if (!existing) {
      return { result: null, error: `Ticker "${symbol}" not found in watchlist.` }
    }

    const hasAnyUpdate =
      args.thesis !== undefined ||
      args.thesis_status !== undefined ||
      args.catalyst_summary !== undefined ||
      args.catalyst_bullets !== undefined ||
      args.next_earnings_date !== undefined ||
      args.alert_threshold_pct !== undefined ||
      args.shares !== undefined ||
      args.avg_cost !== undefined

    if (!hasAnyUpdate) {
      return {
        result: null,
        missing: {
          fields: ['thesis', 'thesis_status'],
          provided: { symbol },
        },
      }
    }

    const nextCatalyst =
      args.catalyst_summary !== undefined
        ? args.catalyst_summary.length > 0
          ? truncateCatalyst(args.catalyst_summary)
          : null
        : existing.catalyst_summary

    const nextBulletsJson =
      args.catalyst_bullets !== undefined
        ? args.catalyst_bullets.length > 0
          ? JSON.stringify(args.catalyst_bullets.slice(0, 3).map((b) => truncateCatalyst(b, 110)))
          : null
        : existing.catalyst_bullets_json

    const updated = ctx.db
      .update(watchlist_items)
      .set({
        thesis: args.thesis ?? existing.thesis,
        thesis_status: args.thesis_status ?? existing.thesis_status,
        catalyst_summary: nextCatalyst,
        catalyst_bullets_json: nextBulletsJson,
        next_earnings_date: args.next_earnings_date ?? existing.next_earnings_date,
        alert_threshold_pct: args.alert_threshold_pct ?? existing.alert_threshold_pct,
        shares: args.shares ?? existing.shares,
        avg_cost: args.avg_cost ?? existing.avg_cost,
      })
      .where(eq(watchlist_items.id, existing.id))
      .returning()
      .get()

    return {
      result: {
        updated: true,
        item: updated,
      },
    }
  },
})
