/**
 * `pulse` face — expanded variant (Phone & Web PWA, v0.5).
 *
 * Centered Hero + Left-Aligned List architecture:
 *   - TopBar `"Markets"`
 *   - Centered top action Row (`[ + Ticker ]` `[ Sync ]` + subtle timestamp)
 *   - Centered Hero Portfolio Card (`$43,198`, `▼ -$3,072 (-6.6%) today · Total -$452`, `SPY · QQQ · F&G`)
 *   - Calm Catalyst Alert Card (`tone: 'default'`)
 *   - Consistent left-aligned `Watchlist` header -> `[All] [Stocks] [Crypto]` -> Apple Stocks rows (right `trailing_content`)
 *   - Consistent left-aligned `Allocation` header -> 2 clean `ProgressBar`s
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
  pulseParams,
  pulseViewToolDescription,
  resolve,
} from './pulse.resolve.ts'

export default defineFace({
  id: 'pulse',
  label: 'Markets',
  position: 0,
  kind: 'expanded',
  params: pulseParams,
  viewToolDescription: pulseViewToolDescription,
  resolve,
  components: [
    scaffold('root', {
      top_bar: 'top',
      body: 'content',
      body_kind: BodyKind.LIST,
    }),
    topBar('top', 'Markets'),
    column(
      'content',
      [
        'controls_row',
        'portfolio_card',
        'standalone_macro',
        'alert_banner',
        'watchlist_section',
        'allocation_card',
        'empty_msg',
        'fab_spacer',
      ],
      { spacing: 14, padding: 16 },
    ),

    // Centered top action row: [+ Ticker] + [Sync] + subtle timestamp
    row('controls_row', ['add_ticker_chip', 'refresh_chip', 'updated_text'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
    }),
    chip('add_ticker_chip', 'Ticker', {
      icon: 'add',
      tone: 'accent',
      action: invokeTool('add_ticker'),
    }),
    chip('refresh_chip', 'Sync', {
      icon: 'refresh',
      visible: pathRef('/has_any_items'),
      action: invokeTool('refresh_quotes'),
    }),
    text('updated_text', pathRef('/updated_short'), {
      typography: 'labelSmall',
      visible: pathRef('/has_any_items'),
    }),

    // Centered Hero Portfolio Card
    card('portfolio_card', ['hero_inner'], {
      emphasis: 'elevated',
      tone: 'default',
      visible: pathRef('/portfolio/has_holdings'),
    }),
    column('hero_inner', ['hero_total_val', 'hero_pnl_line', 'hero_macro_text'], {
      spacing: 4,
      horizontal_alignment: 'center',
    }),
    text('hero_total_val', pathRef('/portfolio/total_value_display'), {
      typography: 'headlineMedium',
      font_weight: 'bold',
      text_align: 'center',
    }),
    text('hero_pnl_line', pathRef('/portfolio/hero_pnl_line'), {
      typography: 'titleSmall',
      text_align: 'center',
    }),
    text('hero_macro_text', pathRef('/macro/line'), {
      typography: 'labelSmall',
      text_align: 'center',
      visible: pathRef('/macro/has'),
    }),

    // Centered macro line when watching tickers with 0 shares
    text('standalone_macro', pathRef('/macro/line'), {
      typography: 'labelSmall',
      text_align: 'center',
      visible: pathRef('/macro/show_standalone'),
    }),

    // Calm Catalyst Alert Card
    card('alert_banner', ['alert_banner_header', 'alert_banner_headline', 'alert_banner_actions'], {
      tone: 'default',
      emphasis: 'standard',
      visible: pathRef('/alert/has'),
    }),
    text('alert_banner_header', pathRef('/alert/badge'), {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
    }),
    text('alert_banner_headline', pathRef('/alert/top_headline'), {
      typography: 'bodySmall',
      text_align: 'start',
    }),
    row('alert_banner_actions', ['ack_all_chip', 'view_alerts_chip'], {
      spacing: 8,
    }),
    chip('ack_all_chip', 'Ack All', {
      icon: 'check',
      tone: 'accent',
      action: invokeTool('ack_all_alerts'),
    }),
    chip('view_alerts_chip', 'Feed', {
      icon: 'notifications',
      action: invokeTool('view_alerts'),
    }),

    // Consistent Left-Aligned Watchlist Section (heading -> filter chips -> rows)
    column(
      'watchlist_section',
      ['watchlist_header', 'filter_row', 'watchlist_list', 'filter_empty_msg'],
      {
        spacing: 8,
        horizontal_alignment: 'topStart',
        visible: pathRef('/has_any_items'),
      },
    ),
    text('watchlist_header', 'Watchlist', {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
      width: 'fill',
    }),
    row('filter_row', ['filter_all', 'filter_stocks', 'filter_crypto'], {
      spacing: 8,
      horizontal_arrangement: 'start',
    }),
    chip('filter_all', 'All', {
      selected: pathRef('/filter/all'),
      action: invokeTool('view_pulse', { asset_filter: 'all' }),
    }),
    chip('filter_stocks', 'Stocks', {
      selected: pathRef('/filter/stocks'),
      action: invokeTool('view_pulse', { asset_filter: 'stocks' }),
    }),
    chip('filter_crypto', 'Crypto', {
      selected: pathRef('/filter/crypto'),
      action: invokeTool('view_pulse', { asset_filter: 'crypto' }),
    }),
    list('watchlist_list', '/items', 'ticker_row', {
      visible: pathRef('/has_items'),
    }),
    listItem('ticker_row', pathRef('$.expanded_headline'), {
      supporting: pathRef('$.expanded_supporting'),
      leading_icon: pathRef('$.leading_icon'),
      trailing_content: 'ticker_price_col',
      action: invokeTool('view_ticker', { symbol: pathRef('$.symbol') }),
    }),
    text('ticker_price_col', pathRef('$.expanded_trailing'), {
      typography: 'titleSmall',
      font_weight: 'bold',
      text_align: 'end',
    }),
    ...emptyState('filter_empty_msg', 'No tickers match this filter.', {
      visible: pathRef('/filter_empty'),
      action: {
        label: 'Show All',
        action: invokeTool('view_pulse', { asset_filter: 'all' }),
      },
    }),

    // Left-aligned Allocation Card (2 clean bars: Stocks & Crypto)
    card('allocation_card', ['allocation_header', 'alloc_stocks_bar', 'alloc_crypto_bar'], {
      emphasis: 'standard',
      tone: 'default',
      visible: pathRef('/allocation/has_allocation'),
    }),
    text('allocation_header', 'Allocation', {
      typography: 'labelLarge',
      font_weight: 'bold',
      text_align: 'start',
      width: 'fill',
    }),
    progressBar('alloc_stocks_bar', pathRef('/allocation/stocks_pct'), 100, {
      label: pathRef('/allocation/stocks_label'),
      visible: pathRef('/allocation/has_stocks'),
    }),
    progressBar('alloc_crypto_bar', pathRef('/allocation/crypto_pct'), 100, {
      label: pathRef('/allocation/crypto_label'),
      visible: pathRef('/allocation/has_crypto'),
    }),

    // Empty watchlist state
    ...emptyState(
      'empty_msg',
      'Your watchlist is empty. Tap + Ticker or load the Starter Pack.',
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
