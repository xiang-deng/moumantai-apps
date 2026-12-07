import { defineFace } from '@moumantai/app'
import {
  scaffold,
  topBar,
  column,
  row,
  text,
  chip,
  button,
  list,
  listItem,
  emptyState,
  pathRef,
  invokeTool,
} from '@moumantai/app/ui'
import { resolve, vaultParams, vaultViewToolDescription } from './vault.resolve.ts'

/**
 * Expanded Visual Memory Vault — Scannable List View (Phone & Web PWA).
 *
 * Centered 2-row filter rail, left-aligned count subtitle, and crisp `listItem`
 * rows showing trailing Fit Score (`92 · A`) or pin (`★`). Tapping any capture
 * navigates directly into full Lens Detail (`view_lens({ capture_id })`).
 */
export default defineFace({
  id: 'vault',
  label: 'Vault',
  position: 1,
  kind: 'expanded',
  params: vaultParams,
  viewToolDescription: vaultViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Vault'),
    column(
      'content',
      ['filter_group', 'query_row', 'vault_headline', 'vault_list', 'vault_empty'],
      { spacing: 14, padding: { top: 16, horizontal: 16, bottom: 80 } },
    ),

    // Centered 2-row filter rail (fits 390px phone cleanly, never stretches on PWA)
    column('filter_group', ['filter_row_1', 'filter_row_2'], {
      spacing: 8,
      horizontal_alignment: 'center',
    }),
    row('filter_row_1', ['filter_all', 'filter_compare', 'filter_scan'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    row('filter_row_2', ['filter_remember', 'filter_pinned'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    chip('filter_all', 'All', {
      selected: pathRef('/summary/filter_all_selected'),
      action: invokeTool('view_vault', { mode_filter: 'all' }),
    }),
    chip('filter_compare', 'Compare', {
      selected: pathRef('/summary/filter_compare_selected'),
      action: invokeTool('view_vault', { mode_filter: 'compare' }),
    }),
    chip('filter_scan', 'Scan', {
      selected: pathRef('/summary/filter_scan_selected'),
      action: invokeTool('view_vault', { mode_filter: 'scan' }),
    }),
    chip('filter_remember', 'Memory', {
      selected: pathRef('/summary/filter_remember_selected'),
      action: invokeTool('view_vault', { mode_filter: 'remember' }),
    }),
    chip('filter_pinned', 'Pinned', {
      icon: 'star',
      selected: pathRef('/summary/filter_pinned_selected'),
      action: invokeTool('view_vault', { mode_filter: 'pinned' }),
    }),

    // Active search query banner
    row('query_row', ['query_label', 'clear_query_btn'], {
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
      spacing: 8,
      visible: pathRef('/summary/has_query'),
    }),
    text('query_label', pathRef('/summary/query_label'), {
      typography: 'labelMedium',
      weight: 1,
    }),
    button('clear_query_btn', 'Clear', {
      emphasis: 'quiet',
      action: invokeTool('view_vault', {}),
    }),

    // Left-aligned count subtitle cleanly aligned with listItem rows
    text('vault_headline', pathRef('/summary/headline'), {
      typography: 'labelLarge',
      text_align: 'start',
    }),

    // Crisp scannable List View tapping directly into Lens Detail
    list('vault_list', '/captures', 'vault_row'),
    listItem('vault_row', pathRef('$.title'), {
      supporting: pathRef('$.list_supporting'),
      leading_icon: pathRef('$.mode_icon'),
      trailing_content: 'vault_trailing',
      action: invokeTool('view_lens', { capture_id: pathRef('$.id') }),
    }),
    text('vault_trailing', pathRef('$.trailing_badge'), { typography: 'labelMedium' }),

    ...emptyState('vault_empty', 'No saved captures yet.', {
      visible: pathRef('/is_empty'),
      action: {
        label: 'Load Demo',
        action: invokeTool('seed_sample_captures'),
      },
    }),
  ],
})
