/**
 * `ticker` face — expanded variant (Phone & Web PWA, v0.5).
 *
 * Focused Detail View:
 *   - TopBar `"Ticker"`
 *   - Top navigation Row: `[ ‹ Markets ]` (`arrow_back` -> `view_pulse`) + `[ Sync ]` (`refresh`)
 *   - Centered Hero Price Card (Symbol + Name, giant `$138.81`, `▼ -7.8% · ▂▃▄▅█` + extended hours)
 *   - Left-aligned section titles (`Ranges`, `Position`, `Thesis`, `Alerts`)
 *   - Centered bottom action Row (`[ Edit Thesis ]` `[ Remove ]`)
 */

import { defineFace } from '@moumantai/app'
import {
  BodyKind,
  box,
  card,
  chip,
  column,
  emptyState,
  invokeTool,
  list,
  listItem,
  pathRef,
  progressBar,
  row,
  scaffold,
  text,
  topBar,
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
  kind: 'expanded',
  params: tickerParams,
  viewToolDescription: tickerViewToolDescription,
  resolve,
  components: [
    scaffold('root', {
      top_bar: 'top',
      body: 'content',
      body_kind: BodyKind.LIST,
    }),
    topBar('top', 'Ticker'),
    column(
      'content',
      [
        'nav_row',
        'quote_card',
        'range_card',
        'position_card',
        'thesis_card',
        'alerts_section',
        'actions_row',
        'empty_msg',
        'fab_spacer',
      ],
      { spacing: 14, padding: 16 },
    ),

    // Top navigation row: [‹ Markets] + [Sync] + subtle timestamp
    row('nav_row', ['back_markets_chip', 'sync_chip', 'updated_label'], {
      spacing: 8,
      horizontal_arrangement: 'start',
      vertical_alignment: 'center',
    }),
    chip('back_markets_chip', 'Markets', {
      icon: 'arrow_back',
      action: invokeTool('view_pulse'),
    }),
    chip('sync_chip', 'Sync', {
      icon: 'refresh',
      visible: pathRef('/found'),
      action: invokeTool('refresh_quotes', { symbol: pathRef('/symbol') }),
    }),
    text('updated_label', pathRef('/updated_display'), {
      typography: 'labelSmall',
      visible: pathRef('/found'),
    }),

    // Centered Hero Price Card
    card('quote_card', ['quote_inner'], {
      emphasis: 'elevated',
      tone: 'default',
      visible: pathRef('/found'),
    }),
    column(
      'quote_inner',
      ['header_title', 'price_text', 'change_spark_text', 'ext_chip', 'threshold_text'],
      {
        spacing: 4,
        horizontal_alignment: 'center',
      },
    ),
    text('header_title', pathRef('/header_title'), {
      typography: 'titleMedium',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('price_text', pathRef('/price_display'), {
      typography: 'headlineMedium',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('change_spark_text', pathRef('/hero_change_spark'), {
      typography: 'titleSmall',
      text_align: 'center',
    }),
    chip('ext_chip', pathRef('/ext_display'), {
      tone: 'accent',
      visible: pathRef('/has_ext'),
    }),
    text('threshold_text', pathRef('/alert_threshold_display'), {
      typography: 'labelSmall',
      text_align: 'center',
    }),

    // Left-aligned Ranges Card
    card('range_card', ['range_header', 'day_range_bar', 'week52_range_bar', 'range_footer_text'], {
      emphasis: 'standard',
      tone: 'default',
      visible: pathRef('/has_ranges'),
    }),
    text('range_header', 'Ranges', {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
      width: 'fill',
    }),
    progressBar('day_range_bar', pathRef('/day_range_pct'), 100, {
      label: pathRef('/day_range_label'),
      visible: pathRef('/has_day_range'),
    }),
    progressBar('week52_range_bar', pathRef('/week52_pct'), 100, {
      label: pathRef('/week52_range_label'),
      visible: pathRef('/has_week52'),
    }),
    text('range_footer_text', pathRef('/range_footer'), {
      typography: 'labelSmall',
      text_align: 'start',
      visible: pathRef('/has_range_footer'),
    }),

    // Left-aligned Position Card (shown when shares > 0)
    card('position_card', ['position_header', 'position_main_row', 'position_sub_text'], {
      emphasis: 'standard',
      tone: 'default',
      visible: pathRef('/has_position'),
    }),
    text('position_header', 'Position', {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
      width: 'fill',
    }),
    row('position_main_row', ['position_val_text', 'position_pnl_text'], {
      spacing: 12,
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
    }),
    text('position_val_text', pathRef('/position_value_label'), {
      typography: 'titleMedium',
      font_weight: 'bold',
    }),
    text('position_pnl_text', pathRef('/position_total_line'), {
      typography: 'titleSmall',
    }),
    text('position_sub_text', pathRef('/position_sub_line'), {
      typography: 'labelSmall',
      text_align: 'start',
    }),

    // Left-aligned Thesis & Catalysts Card
    card('thesis_card', ['thesis_header_row', 'thesis_body', 'bullets_list'], {
      emphasis: 'standard',
      tone: 'default',
      visible: pathRef('/found'),
    }),
    row('thesis_header_row', ['thesis_title', 'thesis_status_chip'], {
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
    }),
    text('thesis_title', 'Thesis', {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
    }),
    chip('thesis_status_chip', pathRef('/thesis_status_label'), {
      tone: 'accent',
    }),
    text('thesis_body', pathRef('/thesis_text'), {
      typography: 'bodyMedium',
      text_align: 'start',
    }),
    list('bullets_list', '/catalyst_bullets', 'bullet_row', {
      visible: pathRef('/has_bullets'),
    }),
    text('bullet_row', pathRef('$.line'), {
      typography: 'bodySmall',
      text_align: 'start',
    }),

    // Left-aligned Alerts Section
    column('alerts_section', ['alerts_header', 'alerts_list'], {
      spacing: 8,
      horizontal_alignment: 'topStart',
      visible: pathRef('/has_alerts'),
    }),
    text('alerts_header', 'Alerts', {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
      width: 'fill',
    }),
    list('alerts_list', '/alerts', 'alert_row'),
    listItem('alert_row', pathRef('$.headline'), {
      supporting: pathRef('$.meta'),
      leading_icon: 'notifications',
      trailing_content: 'ticker_alert_pct',
      action: invokeTool('ack_alert', { id: pathRef('$.id') }),
    }),
    text('ticker_alert_pct', pathRef('$.trailing_pct'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'end',
    }),

    // Centered bottom action Row: [Edit Thesis] [Remove]
    row('actions_row', ['edit_thesis_chip', 'remove_chip'], {
      spacing: 12,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
      visible: pathRef('/found'),
    }),
    chip('edit_thesis_chip', 'Edit Thesis', {
      icon: 'edit',
      tone: 'accent',
      action: invokeTool('update_thesis', { symbol: pathRef('/symbol') }),
    }),
    chip('remove_chip', 'Remove', {
      icon: 'delete',
      tone: 'error',
      action: invokeTool('remove_ticker', { symbol: pathRef('/symbol') }),
    }),

    // Empty state
    ...emptyState(
      'empty_msg',
      'No tickers in watchlist yet. Load the Starter Pack or add a ticker.',
      {
        visible: pathRef('/is_empty'),
        action: {
          label: 'Load Starter Pack',
          action: invokeTool('seed_starter_watchlist'),
        },
      },
    ),

    // Bottom clearance for PWA chat FAB
    box('fab_spacer', [], { height: 56 }),
  ],
})
