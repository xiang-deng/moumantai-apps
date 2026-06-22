import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { followed_teams } from '../schema.js'

export default defineTool({
  name: 'unfollow_team',
  description: 'Stop following a team.',
  parameters: {
    team_id: { type: 'string', required: true, description: 'ESPN team id.' },
  },
  execute: async ({ params, db }) => {
    const team_id = String(params.team_id)
    const result = db.delete(followed_teams).where(eq(followed_teams.team_id, team_id)).run()
    return { result: { ok: true, removed: result.changes > 0 } }
  },
})
