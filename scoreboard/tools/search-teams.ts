import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { and, eq, like, or } from 'drizzle-orm'
import { cache_teams } from '../schema.ts'
import { LEAGUES, type LeagueKey } from '../context.ts'
import { LEAGUE_KEYS_PROMPT } from '../leagues.ts'

export default defineTool({
  name: 'search_teams',
  description: 'Search teams by name or abbreviation across leagues. Returns up to 10 matches. Use this to resolve a user-spoken team name to a team_id before calling follow_team or unfollow_team.',
  // The league registry IS the enum: an unknown league is now refused by the
  // schema (and shown to the model as a closed set) instead of by a hand-rolled
  // `includes` check inside `execute`.
  input: z.object({
    query: z.string().trim().min(1).describe('Team name or abbreviation, case-insensitive.'),
    league: z.enum(LEAGUES as [LeagueKey, ...LeagueKey[]]).optional()
      .describe(`Optional league filter: ${LEAGUE_KEYS_PROMPT}.`),
  }),
  execute: async (ctx, args) => {
    const query = args.query.toLowerCase()
    const wildcardQuery = `%${query}%`
    const baseFilter = or(
      like(cache_teams.name, wildcardQuery),
      like(cache_teams.short_name, wildcardQuery),
      like(cache_teams.abbreviation, wildcardQuery),
    )!
    const filter = args.league ? and(baseFilter, eq(cache_teams.league, args.league)) : baseFilter
    const rows = ctx.db.select().from(cache_teams).where(filter).limit(10).all()

    return {
      result: {
        teams: rows.map((t) => ({
          id: t.id,
          name: t.name,
          short_name: t.short_name,
          abbreviation: t.abbreviation,
          league: t.league,
          record: t.record,
        })),
      },
    }
  },
})
