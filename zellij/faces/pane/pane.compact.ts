/**
 * Pane (detail) face — compact (watch).
 *
 * Thin header (status dot + command) + compact viewport (≤6 lines from
 * `viewport_lines_compact`). No TopBar (no idiomatic top bar on round watch).
 *
 * Face-bound refresh declared inline — per-mount worker, dedup'd per
 * (faceId, pane_key) across phone+watch viewing the same pane. Cadence:
 *   - exited                                → '60s'
 *   - running, changed within last 30s      → '2s'
 *   - running, quiet                        → '10s'
 */

import { defineFace } from '@moumantai/app'
import type { FaceBoundRefresh } from '@moumantai/app'
import { scaffold, column } from '@moumantai/app/ui'
import { resolve } from './pane.resolve.ts'
import { paneCompactBody } from './pane.parts.ts'
import { refreshSinglePane } from '../../lib/refresh-single-pane.ts'
import { appRefreshContext, zellijBinary } from '../../lib/refresh-ctx.ts'

const BODY_CHILDREN = [
  'header_row',
  'viewport_text_compact',
  'empty_compact',
]

const PANE_REFRESH: FaceBoundRefresh = {
  every: '2s',
  run: async (raw) => {
    const ctx = appRefreshContext(raw)
    const params = (ctx.params ?? {}) as { pane_key?: string }
    if (!params.pane_key) return {}
    const sepAt = params.pane_key.indexOf(':')
    if (sepAt <= 0) return {}
    const session = params.pane_key.slice(0, sepAt)
    const paneId = params.pane_key.slice(sepAt + 1)
    try {
      const updated = await refreshSinglePane(ctx.db, session, paneId, {
        binary: zellijBinary(ctx.settings),
      })
      if (!updated) {
        // Pane gone — slow-poll; app-level prune will clean up.
        return { nextRun: '10s' }
      }
      const nowSec = Math.floor(Date.now() / 1000)
      const nextRun = updated.exited
        ? '60s'
        : (nowSec - updated.last_changed_at <= 30 ? '2s' : '10s')
      return { nextRun, fingerprint: updated.viewport_hash }
    } catch {
      return { nextRun: '10s' }
    }
  },
}

export default defineFace({
  id: 'pane',
  label: 'Pane',
  position: 1,
  kind: 'compact',
  params: {
    pane_key: {
      type: 'string',
      description: 'Pane key returned by list_panes (form: session_name:pane_id). When omitted, the resolver shows a stale-state message.',
    },
  },
  viewToolDescription:
    'Open the detail view for a specific terminal pane. Pass the pane_key returned by list_panes.',
  resolve,
  refresh: PANE_REFRESH,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', BODY_CHILDREN, { spacing: 4, padding: 8 }),
    ...paneCompactBody(),
  ],
})

// Re-exported so the expanded variant can share the same refresh config.
export { PANE_REFRESH }
