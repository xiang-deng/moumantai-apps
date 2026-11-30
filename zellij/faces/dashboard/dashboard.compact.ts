/**
 * Dashboard face — compact (watch / IoT panel / narrow web).
 *
 * Scrollable list of every pane, sorted Failed → Active → Quiet → Done.
 * Each row is a tappable mini-card (status dot + command + state + tail
 * line). A flat list (rather than a single hero) keeps every pane visible
 * on a glance device — the dev wants to actually SEE what's running, not
 * just "all quiet."
 *
 * No CANVAS body — the list needs to scroll. 2 top-level body children
 * (list + empty_msg) is well within the compact-discipline ceiling.
 */

import { defineFace } from '@moumantai/app'
import { scaffold, column } from '@moumantai/app/ui'
import { resolve } from './dashboard.resolve.ts'
import { dashboardCompactList } from './dashboard.parts.ts'

export default defineFace({
  id: 'dashboard',
  label: 'Zellij',
  position: 0,
  kind: 'compact',
  viewToolDescription:
    'Show the Zellij dashboard — all active panes sorted by status (Failed first, then Active, Quiet, Done).',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['compact_pane_list', 'compact_empty_msg'], {
      spacing: 6,
      padding: 8,
    }),
    ...dashboardCompactList(),
  ],
})
