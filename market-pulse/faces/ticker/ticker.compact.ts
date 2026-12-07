/**
 * `ticker` face — compact variant (Watch 480×480 round & Rokid Glasses 320×426dp, v0.5).
 *
 * Centered glanceable ticker readout (6 body children <= 6, zero compact warnings):
 *   1. Centered Symbol + Price + ▲/▼ % + sparkline
 *   2. Centered Position P&L line (visible when shares > 0)
 *   3. 52-Week Range ProgressBar
 *   4. Centered Thesis status + 1-line catalyst card
 *   5. Dead-center 2 icon-free chips: `[ Sync ]` `[ Pulse ]`
 *   6. Empty state with `[ Starter Pack ]`
 */

import { defineFace } from '@moumantai/app'
import {
  BodyKind,
  card,
  chip,
  column,
  emptyState,
  invokeTool,
  pathRef,
  progressBar,
  row,
  scaffold,
  text,
} from '@moumantai/app/ui'
import {
  resolve,
  tickerParams,
  tickerViewToolDescription,
} from './ticker.resolve.ts'

export default defineFace({
  id: 'ticker',
  label: 'Ticker',
  position: 1,
  kind: 'compact',
  params: tickerParams,
  viewToolDescription: tickerViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', body_kind: BodyKind.LIST }),
    column(
      'content',
      [
        'ticker_kpi_wrap',
        'position_line',
        'week52_bar',
        'thesis_card',
        'ticker_actions',
        'empty_msg',
      ],
      { spacing: 8, horizontal_alignment: 'center' },
    ),

    // 1. Centered Price + ▲/▼ % + sparkline
    column('ticker_kpi_wrap', ['ticker_kpi_val', 'ticker_kpi_sub'], {
      spacing: 2,
      horizontal_alignment: 'center',
      visible: pathRef('/found'),
    }),
    text('ticker_kpi_val', pathRef('/compact_headline'), {
      typography: 'titleLarge',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('ticker_kpi_sub', pathRef('/compact_sublabel'), {
      typography: 'labelMedium',
      text_align: 'center',
    }),

    // 2. Centered Position P&L (if shares > 0)
    text('position_line', pathRef('/compact_position'), {
      typography: 'labelSmall',
      text_align: 'center',
      visible: pathRef('/has_position'),
    }),

    // 3. 52-Week Range ProgressBar
    progressBar('week52_bar', pathRef('/week52_pct'), 100, {
      label: pathRef('/compact_week52_label'),
      visible: pathRef('/has_week52'),
    }),

    // 4. Centered Thesis + 1-line catalyst card
    card('thesis_card', ['thesis_inner'], {
      emphasis: 'standard',
      tone: 'default',
      visible: pathRef('/found'),
    }),
    column('thesis_inner', ['thesis_status', 'thesis_summary'], {
      spacing: 2,
      horizontal_alignment: 'center',
    }),
    text('thesis_status', pathRef('/thesis_status_label'), {
      typography: 'labelSmall',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('thesis_summary', pathRef('/compact_thesis'), {
      typography: 'bodySmall',
      text_align: 'center',
    }),

    // 5. Dead-center 2 icon-free chips for circular Watch & Rokid Glasses HUD
    row('ticker_actions', ['refresh_chip', 'pulse_chip'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
      visible: pathRef('/found'),
    }),
    chip('refresh_chip', 'Sync', {
      tone: 'accent',
      action: invokeTool('refresh_quotes', { symbol: pathRef('/symbol') }),
    }),
    chip('pulse_chip', 'Pulse', {
      tone: 'default',
      action: invokeTool('view_pulse'),
    }),

    // 6. Empty state
    ...emptyState('empty_msg', 'No tickers in watchlist.', {
      visible: pathRef('/is_empty'),
      action: {
        label: 'Starter Pack',
        action: invokeTool('seed_starter_watchlist'),
      },
    }),
  ],
})
