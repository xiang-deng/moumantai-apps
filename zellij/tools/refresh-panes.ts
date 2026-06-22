/**
 * `refresh_panes` — manual trigger for an immediate poll.
 *
 * Shares its body with the cron-driven `refresh_panes` task (same upserts,
 * same prune-debounce, same cadence math). The LLM calls this when the user
 * says "refresh" or when the dashboard data looks stale.
 */

import { defineTool } from 'moumantai'
import { runRefreshPanes } from '../refresh-tasks/refresh-panes.js'

export default defineTool({
  name: 'refresh_panes',
  description:
    'Manually re-poll zellij now (list-sessions + list-panes + dump-screen) ' +
    'and upsert cache_panes. Cheap (~50ms for a typical session); safe to call ' +
    'when the user asks for fresh data.',
  parameters: {},
  execute: async ({ db, config }) => {
    const cfg = (config ?? {}) as { zellij_binary?: string }
    try {
      const result = await runRefreshPanes({
        db,
        config: { zellij_binary: cfg.zellij_binary ?? 'zellij' },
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
