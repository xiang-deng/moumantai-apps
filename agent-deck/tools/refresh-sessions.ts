import { z } from 'zod'
import { defineTool } from '@moumantai/app'

import { resolveAgentDeckPaths } from '../config.ts'
import { syncAgentDeck } from '../lib/sync-sessions.ts'

export default defineTool({
  name: 'refresh_sessions',
  description:
    'Sync live DSH coding sessions and local Claude Code transcripts/hooks right now.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({}),
  execute: async (ctx) => {
    const paths = resolveAgentDeckPaths(ctx.settings)
    const result = await syncAgentDeck({ db: ctx.db, paths })
    return {
      result: {
        synced: true,
        dsh_connected: result.dsh_connected,
        sessions_synced: result.sessions_synced,
        interactions_discovered: result.interactions_discovered,
        pending_total: result.pending_total,
        active_sessions: result.active_sessions,
      },
    }
  },
})
