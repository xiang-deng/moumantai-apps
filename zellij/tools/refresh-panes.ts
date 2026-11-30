/**
 * `refresh_panes` — manual trigger for an immediate poll.
 *
 * Shares its body with the cron-driven `refresh_panes` task (same upserts,
 * same prune-debounce, same cadence math). The LLM calls this when the user
 * says "refresh" or when the dashboard data looks stale.
 */

import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { runRefreshPanes } from '../refresh-tasks/refresh-panes.ts'
import { zellijBinary } from '../lib/refresh-ctx.ts'

export default defineTool({
  name: 'refresh_panes',
  description:
    'Manually re-poll zellij now (list-sessions + list-panes + dump-screen) ' +
    'and upsert cache_panes. Cheap (~50ms for a typical session); safe to call ' +
    'when the user asks for fresh data.',
  input: z.object({}),
  execute: async (ctx) => {
    try {
      const result = await runRefreshPanes({
        db: ctx.db,
        // v1's `config` is v2's `settings`.
        config: { zellij_binary: zellijBinary(ctx.settings) },
      })
      return {
        result: {
          ok: true,
          total_panes: result.totalPanes,
          sessions: result.sessions,
          zellij_missing: result.zellijMissing,
          next_run: result.nextRun,
        },
      }
    } catch (err) {
      return { result: null, error: err instanceof Error ? err.message : String(err) }
    }
  },
})
