/**
 * `pulse` face — compact variant (Watch 480×480 round & Rokid Glasses 320×426dp, v0.5).
 *
 * Centered glanceable layout (5 body children <= 6, zero compact warnings):
 *   1. Centered 2-line KPI: `Day ▼ -$3,147` / `$43.1k · -6.8% · SPY ▼1.5%`
 *   2. Centered calm 2-line alert card (`5 Alerts · NVDA ▼7.8%` / `<= 42` chars)
 *   3. Centered 2 icon-free chips: `[ Ack ]` `[ Sync ]`
 *   4. Up to 3 clean ticker rows (`BTC  $44.1k  ▼16.5%` / `█████ · 52W 1%`)
 *   5. Empty state with `[ Starter Pack ]`
 */

import { defineFace } from '@moumantai/app'
import {
  BodyKind,
  card,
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
import {
  pulseParams,
  pulseViewToolDescription,
  resolve,
} from './pulse.resolve.ts'

export default defineFace({
  id: 'pulse',
  label: 'Markets',
  position: 0,
  kind: 'compact',
  params: pulseParams,
  viewToolDescription: pulseViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', body_kind: BodyKind.LIST }),
    column(
      'content',
      ['hud_kpi_wrap', 'alert_card', 'actions_row', 'compact_watchlist', 'empty_msg'],
      { spacing: 8, horizontal_alignment: 'center' },
    ),

    // 1. Centered 2-line top KPI + macro badge
    column('hud_kpi_wrap', ['hud_kpi_val', 'hud_kpi_sub'], {
      spacing: 2,
      horizontal_alignment: 'center',
      visible: pathRef('/has_any_items'),
    }),
    text('hud_kpi_val', pathRef('/portfolio/compact_value'), {
      typography: 'titleMedium',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('hud_kpi_sub', pathRef('/portfolio/compact_label'), {
      typography: 'labelSmall',
      text_align: 'center',
    }),

    // 2. Centered calm 2-line alert card
    card('alert_card', ['alert_inner'], {
      tone: 'default',
      emphasis: 'standard',
      visible: pathRef('/alert/has'),
      action: invokeTool('view_ticker', { symbol: pathRef('/alert/top_symbol') }),
    }),
    column('alert_inner', ['alert_badge', 'alert_line'], {
      spacing: 2,
      horizontal_alignment: 'center',
    }),
    text('alert_badge', pathRef('/alert/compact_header'), {
      typography: 'labelSmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('alert_line', pathRef('/alert/top_compact'), {
      typography: 'bodySmall',
      text_align: 'center',
    }),

    // 3. Dead-center 2 icon-free action chips for circular Watch & Rokid Glasses HUD
    row('actions_row', ['ack_chip', 'refresh_chip'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
      visible: pathRef('/has_any_items'),
    }),
    chip('ack_chip', 'Ack', {
      tone: 'accent',
      visible: pathRef('/alert/has'),
      action: invokeTool('ack_alert', { id: pathRef('/alert/top_id') }),
    }),
    chip('refresh_chip', 'Sync', {
      tone: 'default',
      action: invokeTool('refresh_quotes'),
    }),

    // 4. Up to 3 clean ticker rows
    list('compact_watchlist', '/compact_items', 'ticker_row', {
      visible: pathRef('/has_any_items'),
    }),
    listItem('ticker_row', pathRef('$.compact_headline'), {
      supporting: pathRef('$.compact_supporting'),
      action: invokeTool('view_ticker', { symbol: pathRef('$.symbol') }),
    }),

    // 5. Empty state with 1-tap Starter Pack
    ...emptyState('empty_msg', 'No tickers watched yet.', {
      visible: pathRef('/is_empty'),
      action: {
        label: 'Starter Pack',
        action: invokeTool('seed_starter_watchlist'),
      },
    }),
  ],
})
