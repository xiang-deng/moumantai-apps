import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { followed_teams, cache_teams } from '../schema.ts'

export default defineTool({
  name: 'list_followed_teams',
  description: 'List all teams the user is currently following, with their league + record.',
  input: z.object({}),
  execute: async (ctx) => {
    const rows = ctx.db
      .select({
        id: cache_teams.id,
        name: cache_teams.name,
        league: cache_teams.league,
        abbreviation: cache_teams.abbreviation,
        record: cache_teams.record,
        followed_at: followed_teams.followed_at,
      })
      .from(followed_teams)
      .innerJoin(cache_teams, eq(followed_teams.team_id, cache_teams.id))
      .all()
    return { result: { teams: rows } }
  },
})
