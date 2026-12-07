/**
 * `alerts` face — compact variant (Watch 480×480 round & Rokid Glasses 320×426dp, v0.5).
 *
 * Centered glanceable alert feed (4 body children <= 6, zero compact warnings):
 *   1. Centered open alerts summary line
 *   2. Dead-center 2 icon-free chips: `[ Clear ]` `[ Sync ]`
 *   3. Up to 3 recent alerts tapping into `view_ticker`
 *   4. Empty state
 */

import { defineFace } from '@moumantai/app'
import {
  BodyKind,
  chip,
  column,
  emptyState,
  invokeTool,
  list,
  listItem,
  pathRef,
  row,
  scaffold,
  text,
} from '@moumantai/app/ui'
import { alertsViewToolDescription, resolve } from './alerts.resolve.ts'

export default defineFace({
  id: 'alerts',
  label: 'Alerts',
  position: 2,
  kind: 'compact',
  viewToolDescription: alertsViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', body_kind: BodyKind.LIST }),
    column(
      'content',
      ['alerts_summary', 'alerts_actions', 'alerts_list', 'empty_msg'],
      { spacing: 8, horizontal_alignment: 'center' },
    ),

    text('alerts_summary', pathRef('/summary_label'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'center',
    }),

    row('alerts_actions', ['ack_all_chip', 'refresh_chip'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
    }),
    chip('ack_all_chip', 'Clear', {
      tone: 'accent',
      visible: pathRef('/has_open'),
      action: invokeTool('ack_all_alerts'),
    }),
    chip('refresh_chip', 'Sync', {
      tone: 'default',
      action: invokeTool('refresh_quotes'),
    }),

    list('alerts_list', '/compact_items', 'alert_item', {
      visible: pathRef('/has_items'),
    }),
    listItem('alert_item', pathRef('$.compact_headline'), {
      supporting: pathRef('$.compact_supporting'),
      action: invokeTool('view_ticker', { symbol: pathRef('$.symbol') }),
    }),

    ...emptyState('empty_msg', 'No catalyst alerts triggered yet.', {
      visible: pathRef('/is_empty'),
    }),
  ],
})
