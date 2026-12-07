import { defineFace } from '@moumantai/app'
import {
  scaffold,
  topBar,
  column,
  row,
  card,
  text,
  image,
  chip,
  button,
  list,
  listItem,
  progressRing,
  emptyState,
  pathRef,
  invokeTool,
} from '@moumantai/app/ui'
import { resolve, lensParams, lensViewToolDescription } from './lens.resolve.ts'

/**
 * Expanded Field Lens Detail View (Phone & Web PWA).
 *
 * Centered Yuka-style Fit Score hero (matching diet-tracker's centered ring discipline):
 *   - Centered mode bar ([Auto] [Compare] [Scan] [Save]) + centered utility bar
 *     ([‹ Vault] when viewing a capture_id OR [Vault (N) ›] + [Barcode])
 *   - Centered Fit Score Card: 96dp ProgressRing, centered Title + Metric line,
 *     2 centered takeaway lines (✓ / ⚠), centered [½×][1×][1.5×] portion row,
 *     and centered [Log][Save] actions
 *   - Left-aligned "Pinned" heading cleanly aligned above left-aligned listItem rows
 */
export default defineFace({
  id: 'lens',
  label: 'Lens',
  position: 0,
  kind: 'expanded',
  params: lensParams,
  viewToolDescription: lensViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Lens'),
    column(
      'content',
      [
        'mode_row',
        'tools_row',
        'verdict_card',
        'empty_lens',
        'pinned_header',
        'pinned_list',
        'rules_row',
      ],
      { spacing: 14, padding: { top: 16, horizontal: 16, bottom: 80 } },
    ),

    // Centered mode bar
    row('mode_row', ['mode_auto', 'mode_compare', 'mode_scan', 'mode_remember'], {
      spacing: 6,
      horizontal_arrangement: 'center',
    }),
    chip('mode_auto', 'Auto', {
      selected: pathRef('/mode/is_auto'),
      tone: 'accent',
      action: invokeTool('set_mode', { mode: 'auto' }),
    }),
    chip('mode_compare', 'Compare', {
      selected: pathRef('/mode/is_compare'),
      tone: 'accent',
      action: invokeTool('set_mode', { mode: 'compare' }),
    }),
    chip('mode_scan', 'Scan', {
      selected: pathRef('/mode/is_scan'),
      tone: 'accent',
      action: invokeTool('set_mode', { mode: 'scan' }),
    }),
    chip('mode_remember', 'Save', {
      selected: pathRef('/mode/is_remember'),
      tone: 'accent',
      action: invokeTool('set_mode', { mode: 'remember' }),
    }),

    // Centered utility row: [ ‹ Vault ] OR [ Vault (N) › ] + [ Barcode ]
    row('tools_row', ['back_vault_chip', 'open_vault_chip', 'barcode_chip'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    chip('back_vault_chip', '‹ Vault', {
      icon: 'list',
      visible: pathRef('/nav/show_back_to_vault'),
      action: invokeTool('view_vault', {}),
    }),
    chip('open_vault_chip', pathRef('/nav/vault_chip_label'), {
      icon: 'list',
      visible: pathRef('/nav/show_open_vault'),
      action: invokeTool('view_vault', {}),
    }),
    chip('barcode_chip', 'Barcode', {
      icon: 'search',
      tone: 'accent',
      action: invokeTool('lookup_barcode'),
    }),

    // Centered Yuka / Cal AI Fit Score Card (neutral surface keeps ProgressRing high-contrast)
    card('verdict_card', ['verdict_col'], {
      emphasis: 'elevated',
      tone: 'default',
      visible: pathRef('/has_capture'),
    }),
    column(
      'verdict_col',
      [
        'verdict_image',
        'fit_score_ring',
        'verdict_title',
        'verdict_metric_line',
        'verdict_unscored_title',
        'verdict_unscored_sub',
        'verdict_pros',
        'verdict_cons',
        'portion_row',
        'verdict_actions',
      ],
      { spacing: 10, horizontal_alignment: 'center' },
    ),

    // 1. Optional photo thumbnail
    image('verdict_image', pathRef('/latest/image_url'), {
      alt: 'Captured product',
      fit: 'crop',
      width: 'fill',
      height: 140,
      visible: pathRef('/latest/has_image'),
    }),

    // 2. Centered Yuka Fit Score Ring + Title + 1 concise metric line
    progressRing('fit_score_ring', pathRef('/latest/score_value'), 100, {
      label: pathRef('/latest/score_display'),
      sublabel: pathRef('/latest/grade_label'),
      size: 96,
      visible: pathRef('/latest/has_score'),
    }),
    text('verdict_title', pathRef('/latest/title'), {
      typography: 'titleLarge',
      text_align: 'center',
      visible: pathRef('/latest/has_score'),
    }),
    text('verdict_metric_line', pathRef('/latest/metric_line'), {
      typography: 'bodyMedium',
      text_align: 'center',
      visible: pathRef('/latest/has_score'),
    }),

    // Unscored fallback (e.g. parking memory)
    text('verdict_unscored_title', pathRef('/latest/full_title'), {
      typography: 'titleLarge',
      text_align: 'center',
      visible: pathRef('/latest/show_unscored_title'),
    }),
    text('verdict_unscored_sub', pathRef('/latest/verdict'), {
      typography: 'bodyMedium',
      text_align: 'center',
      visible: pathRef('/latest/show_unscored_title'),
    }),

    // 3. Max 2 crisp centered takeaway lines
    text('verdict_pros', pathRef('/latest/pros_line'), {
      typography: 'bodyMedium',
      text_align: 'center',
      visible: pathRef('/latest/has_pros'),
    }),
    text('verdict_cons', pathRef('/latest/cons_line'), {
      typography: 'bodyMedium',
      text_align: 'center',
      visible: pathRef('/latest/has_cons'),
    }),

    // 4. Centered Cal AI Quick Portion Strip
    row('portion_row', ['portion_half', 'portion_one', 'portion_one_half'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      visible: pathRef('/latest/show_portion_strip'),
    }),
    chip('portion_half', '½×', {
      selected: pathRef('/latest/portion_half_selected'),
      tone: 'accent',
      action: invokeTool('adjust_portion', { id: pathRef('/latest/id'), multiplier: 0.5 }),
    }),
    chip('portion_one', '1×', {
      selected: pathRef('/latest/portion_one_selected'),
      tone: 'accent',
      action: invokeTool('adjust_portion', { id: pathRef('/latest/id'), multiplier: 1 }),
    }),
    chip('portion_one_half', '1.5×', {
      selected: pathRef('/latest/portion_one_half_selected'),
      tone: 'accent',
      action: invokeTool('adjust_portion', { id: pathRef('/latest/id'), multiplier: 1.5 }),
    }),

    // 5. Centered Primary Action Row
    row('verdict_actions', ['route_btn', 'routed_chip', 'pin_btn'], {
      spacing: 8,
      horizontal_arrangement: 'center',
      vertical_alignment: 'center',
    }),
    button('route_btn', pathRef('/latest/route_button_label'), {
      icon: 'check_circle',
      emphasis: 'primary',
      tone: 'accent',
      visible: pathRef('/latest/show_route_action'),
      action: invokeTool('mark_routed', { id: pathRef('/latest/id') }),
    }),
    chip('routed_chip', 'Logged', {
      icon: 'check_circle',
      selected: true,
      tone: 'accent',
      visible: pathRef('/latest/routed'),
    }),
    button('pin_btn', pathRef('/latest/pin_button_label'), {
      icon: pathRef('/latest/pin_button_icon'),
      emphasis: 'standard',
      action: invokeTool('toggle_pin', { id: pathRef('/latest/id') }),
    }),

    // Empty state
    ...emptyState('empty_lens', pathRef('/mode/hint'), {
      visible: pathRef('/is_empty'),
      action: {
        label: 'Load Demo',
        action: invokeTool('seed_sample_captures'),
      },
    }),

    // Left-aligned "Pinned" heading cleanly aligned with left-aligned listItem rows
    text('pinned_header', 'Pinned', {
      typography: 'labelLarge',
      text_align: 'start',
      visible: pathRef('/has_pinned'),
    }),
    list('pinned_list', '/pinned_items', 'pinned_item'),
    listItem('pinned_item', pathRef('$.title'), {
      supporting: pathRef('$.verdict'),
      leading_icon: 'star',
      action: invokeTool('view_lens', { capture_id: pathRef('$.id') }),
    }),

    // Subtle rules footer row
    row('rules_row', ['rules_text', 'view_rules_btn'], {
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
      spacing: 8,
    }),
    text('rules_text', pathRef('/rules_summary/label'), {
      typography: 'labelMedium',
      weight: 1,
    }),
    button('view_rules_btn', 'Rules', {
      icon: 'list',
      emphasis: 'quiet',
      action: invokeTool('view_rules', {}),
    }),
  ],
})
