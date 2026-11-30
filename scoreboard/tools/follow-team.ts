import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { followed_teams, cache_teams } from '../schema.ts'

export default defineTool({
  name: 'follow_team',
  description: 'Mark a team as followed. The team_id must come from search_teams or an existing scoreboard row.',
  input: z.object({
    team_id: z.string().describe('ESPN team id (e.g., "21" for Maple Leafs).'),
  }),
  execute: async (ctx, args) => {
    const team = ctx.db.select().from(cache_teams).where(eq(cache_teams.id, args.team_id)).get()
    if (!team) {
      return {
        result: null,
        error: `team_id "${args.team_id}" not found in cache_teams. Use search_teams first.`,
      }
    }
    ctx.db.insert(followed_teams)
      .values({ team_id: args.team_id, followed_at: Math.floor(Date.now() / 1000) })
      .onConflictDoNothing()
      .run()
    return { result: { ok: true, team: { id: team.id, name: team.name, league: team.league } } }
  },
})
