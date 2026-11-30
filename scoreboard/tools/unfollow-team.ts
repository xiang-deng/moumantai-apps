import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { eq } from 'drizzle-orm'
import { followed_teams } from '../schema.ts'

export default defineTool({
  name: 'unfollow_team',
  description: 'Stop following a team.',
  input: z.object({
    team_id: z.string().describe('ESPN team id.'),
  }),
  execute: async (ctx, args) => {
    const result = ctx.db.delete(followed_teams).where(eq(followed_teams.team_id, args.team_id)).run()
    return { result: { ok: true, removed: result.changes > 0 } }
  },
})
