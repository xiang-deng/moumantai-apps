import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { watchlist_items } from '../schema.ts'
import { normalizeSymbol } from '../lib/format.ts'

export default defineTool({
  name: 'remove_ticker',
  description: 'Remove a ticker symbol from the watchlist.',
  input: z.object({
    symbol: z.string().trim().min(1).describe('Ticker symbol to remove (e.g. NVDA, BTC-USD)'),
  }),
  invocation: { model: true, ui: 'direct' },
  execute: async (ctx, args) => {
    const symbol = normalizeSymbol(args.symbol)
    const row = ctx.db
      .select()
      .from(watchlist_items)
      .where(eq(watchlist_items.symbol, symbol))
      .get()

    if (!row) {
      return { result: null, error: `Ticker "${symbol}" not found in watchlist.` }
    }

    ctx.db.delete(watchlist_items).where(eq(watchlist_items.id, row.id)).run()
    return {
      result: {
        removed: true,
        symbol,
        name: row.name,
      },
    }
  },
})
