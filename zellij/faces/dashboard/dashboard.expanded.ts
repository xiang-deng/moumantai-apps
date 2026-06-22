/**
 * Dashboard face — expanded (phone / tablet / web).
 *
 * TopBar + four sectioned lists of pane cards (Failed / Active / Quiet /
 * Done). Empty sections collapse via `visible: pathRef('/sections/<key>/has')`,
 * same trick scoreboard uses.
 */

import { defineFace } from 'moumantai'
import { scaffold, topBar, column } from 'moumantai/ui'
import { resolve } from './dashboard.resolve.js'
import { dashboardBody } from './dashboard.parts.js'

const BODY_CHILDREN = [
  'failed_section',
  'active_section',
  'quiet_section',
  'done_section',
  'empty_msg',
]

export default defineFace({
  id: 'dashboard',
  label: 'Zellij',
  position: 0,
  kind: 'expanded',
  viewToolDescription:
    'Show the Zellij dashboard — all active panes grouped by status (Failed / Active / Quiet / Done).',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Zellij'),
    column('content', BODY_CHILDREN, { spacing: 16, padding: 16 }),
    ...dashboardBody(),
  ],
})
