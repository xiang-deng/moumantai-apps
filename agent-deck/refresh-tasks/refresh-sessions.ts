/**
 * `refresh_sessions` — background refresh task for Agent Deck (v0.6).
 *
 * Adaptive cadence: `2s` while any pending question/approval or active session
 * exists, `15s` when idle. `mountedOnly: false` and `warmup: true` so incoming
 * DSH questions/approvals and Claude Code hooks appear immediately on Glasses,
 * Watch, and Phone.
 */

import { defineRefreshTask } from '@moumantai/app'

import { resolveAgentDeckPaths } from '../config.ts'
import { appRefreshContext } from '../lib/refresh-ctx.ts'
import { syncAgentDeck } from '../lib/sync-sessions.ts'

export default defineRefreshTask({
  id: 'refresh_sessions',
  every: '5s',
  mountedOnly: false,
  warmup: true,
  run: async (raw) => {
    const ctx = appRefreshContext(raw)
    const paths = resolveAgentDeckPaths(ctx.settings)
    const result = await syncAgentDeck({ db: ctx.db, paths })
    return result.fingerprint
      ? { nextRun: result.next_run, fingerprint: result.fingerprint }
      : { nextRun: result.next_run }
  },
})
