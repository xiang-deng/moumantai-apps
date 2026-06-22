import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { followed_teams, cache_teams } from '../schema.js'

export default defineTool({
  name: 'follow_team',
  description: 'Mark a team as followed. The team_id must come from search_teams or an existing scoreboard row.',
  parameters: {
    team_id: { type: 'string', required: true, description: 'ESPN team id (e.g., "21" for Maple Leafs).' },
  },
  execute: async ({ params, db }) => {
    const team_id = String(params.team_id)
    const team = db.select().from(cache_teams).where(eq(cache_teams.id, team_id)).get()
    if (!team) {
      return {
        result: null,
        error: `team_id "${team_id}" not found in cache_teams. Use search_teams first.`,
      }
    }
    db.insert(followed_teams)
      .values({ team_id, followed_at: Math.floor(Date.now() / 1000) })
      .onConflictDoNothing()
      .run()
    return { result: { ok: true, team: { id: team.id, name: team.name, league: team.league } } }
  },
})
