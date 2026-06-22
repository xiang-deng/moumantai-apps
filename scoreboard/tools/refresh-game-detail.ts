import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { cache_games } from '../schema.js'
import { runRefreshGameDetail } from '../lib/refresh-game-detail.js'
import type { League } from '../sources/espn.js'

/** Manual trigger — shares body with the game face's face-bound refresh. */
export default defineTool({
  name: 'refresh_game_detail',
  description: 'Manually refresh the detail data (boxscore, last play, status) for a single game.',
  parameters: {
    game_id: { type: 'string', required: true, description: 'ESPN game id.' },
  },
  execute: async ({ params, db, http, cacheAsset }) => {
    if (!http || !cacheAsset) {
      return { result: null, error: 'http/cacheAsset not available; framework wiring incomplete.' }
    }
    const game_id = String(params.game_id)
    const existing = db.select().from(cache_games).where(eq(cache_games.id, game_id)).get()
    // League is required to construct the ESPN URL; not known until the game
    // is in cache (open scoreboard for that league first).
    if (!existing) {
      return {
        result: null,
        error: `Game "${game_id}" not found in cache_games. Open the scoreboard for this league first, or call refresh_scoreboard.`,
      }
    }
    try {
      await runRefreshGameDetail({
        db,
        http,
        cacheAsset,
        league: existing.league as League,
        gameId: game_id,
      })
      return { result: { ok: true, game_id } }
    } catch (err) {
      return { result: null, error: err instanceof Error ? err.message : String(err) }
    }
  },
})
