import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { cache_games } from '../schema.ts'
import { runRefreshGameDetail } from '../lib/refresh-game-detail.ts'
import type { League } from '../sources/espn.ts'

/** Manual trigger — shares body with the game face's face-bound refresh. */
export default defineTool({
  name: 'refresh_game_detail',
  description: 'Manually refresh the detail data (boxscore, last play, status) for a single game.',
  input: z.object({
    game_id: z.string().describe('ESPN game id.'),
  }),
  execute: async (ctx, args) => {
    if (!ctx.http || !ctx.cacheAsset) {
      return { result: null, error: 'http/assets capability not granted for this app.' }
    }
    const existing = ctx.db.select().from(cache_games).where(eq(cache_games.id, args.game_id)).get()
    // League is required to construct the ESPN URL; not known until the game
    // is in cache (open scoreboard for that league first).
    if (!existing) {
      return {
        result: null,
        error: `Game "${args.game_id}" not found in cache_games. Open the scoreboard for this league first, or call refresh_scoreboard.`,
      }
    }
    try {
      await runRefreshGameDetail({
        db: ctx.db,
        http: ctx.http,
        cacheAsset: ctx.cacheAsset,
        league: existing.league as League,
        gameId: args.game_id,
      })
      return { result: { ok: true, game_id: args.game_id } }
    } catch (err) {
      return { result: null, error: err instanceof Error ? err.message : String(err) }
    }
  },
})
