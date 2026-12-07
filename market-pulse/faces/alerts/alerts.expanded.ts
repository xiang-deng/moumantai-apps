/**
 * `alerts` face — expanded variant (Phone & Web PWA, v0.5).
 *
 * Clean Alerts List View:
 *   - TopBar `"Alerts"`
 *   - Top Row: `[ ‹ Markets ]` (`arrow_back` -> `view_pulse`) + `[ Ack All ]` (`check`) + `[ Sync ]` (`refresh`)
 *   - Left-aligned summary line + Apple Stocks-style alert `listItem`s tapping into `view_ticker`
 */

import { defineFace } from '@moumantai/app'
import {
  BodyKind,
  box,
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
  topBar,
} from '@moumantai/app/ui'
import { alertsViewToolDescription, resolve } from './alerts.resolve.ts'

export default defineFace({
  id: 'alerts',
  label: 'Alerts',
  position: 2,
  kind: 'expanded',
  viewToolDescription: alertsViewToolDescription,
  resolve,
  components: [
    scaffold('root', {
      top_bar: 'top',
      body: 'content',
      body_kind: BodyKind.LIST,
    }),
    topBar('top', 'Alerts'),
    column(
      'content',
      ['actions_row', 'summary_text', 'alerts_list', 'empty_msg', 'fab_spacer'],
      { spacing: 14, padding: 16, horizontal_alignment: 'topStart' },
    ),

    row('actions_row', ['back_markets_chip', 'ack_all_chip', 'refresh_chip'], {
      spacing: 8,
      horizontal_arrangement: 'start',
      vertical_alignment: 'center',
    }),
    chip('back_markets_chip', 'Markets', {
      icon: 'arrow_back',
      action: invokeTool('view_pulse'),
    }),
    chip('ack_all_chip', 'Ack All', {
      icon: 'check',
      tone: 'accent',
      visible: pathRef('/has_open'),
      action: invokeTool('ack_all_alerts'),
    }),
    chip('refresh_chip', 'Sync', {
      icon: 'refresh',
      tone: 'default',
      action: invokeTool('refresh_quotes'),
    }),

    text('summary_text', pathRef('/summary_label'), {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
      width: 'fill',
    }),

    list('alerts_list', '/items', 'alert_item', {
      visible: pathRef('/has_items'),
    }),
    listItem('alert_item', pathRef('$.expanded_headline'), {
      supporting: pathRef('$.expanded_meta'),
      leading_icon: pathRef('$.leading_icon'),
      trailing_content: 'alert_pct_text',
      action: invokeTool('view_ticker', { symbol: pathRef('$.symbol') }),
    }),
    text('alert_pct_text', pathRef('$.trailing_pct'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'end',
    }),

    ...emptyState(
      'empty_msg',
      'No catalyst alerts yet. Alerts fire automatically when any watched ticker moves past its % threshold.',
      {
        visible: pathRef('/is_empty'),
      },
    ),

    box('fab_spacer', [], { height: 56 }),
  ],
})
