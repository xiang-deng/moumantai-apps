import { defineTool } from 'moumantai'
import { and, eq, like, or } from 'drizzle-orm'
import { cache_teams } from '../schema.js'
import { LEAGUES } from '../context.js'
import { LEAGUE_KEYS_PROMPT } from '../leagues.js'

export default defineTool({
  name: 'search_teams',
  description: 'Search teams by name or abbreviation across leagues. Returns up to 10 matches. Use this to resolve a user-spoken team name to a team_id before calling follow_team or unfollow_team.',
  parameters: {
    query: { type: 'string', required: true, description: 'Team name or abbreviation, case-insensitive.' },
    league: { type: 'string', description: `Optional league filter: ${LEAGUE_KEYS_PROMPT}.` },
  },
  execute: async ({ params, db }) => {
    const query = String(params.query).trim().toLowerCase()
    if (query.length === 0) return { result: { teams: [] } }
    const league = typeof params.league === 'string' ? params.league.toLowerCase() : null
    if (league && !(LEAGUES as readonly string[]).includes(league)) {
      return { result: null, error: `Unknown league "${league}". Use one of: ${LEAGUES.join(', ')}.` }
    }

    const wildcardQuery = `%${query}%`
    const baseFilter = or(
      like(cache_teams.name, wildcardQuery),
      like(cache_teams.short_name, wildcardQuery),
      like(cache_teams.abbreviation, wildcardQuery),
    )!
    const filter = league ? and(baseFilter, eq(cache_teams.league, league)) : baseFilter
    const rows = db.select().from(cache_teams).where(filter).limit(10).all()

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
