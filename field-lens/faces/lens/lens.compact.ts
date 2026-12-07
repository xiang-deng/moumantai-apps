import { defineFace } from '@moumantai/app'
import {
  scaffold,
  column,
  row,
  card,
  text,
  chip,
  button,
  pathRef,
  invokeTool,
} from '@moumantai/app/ui'
import { resolve, lensParams, lensViewToolDescription } from './lens.resolve.ts'

/**
 * Compact Field Lens HUD (Wear OS 480x480 round & Rokid Glasses 320x426dp).
 *
 * Dead-center alignment inside round Watch bezel and Rokid Glasses optical sweet spot:
 *   1. Single one-tap mode cycler chip ("Mode: Auto ↻" -> cycle_mode)
 *   2. Centered 2-line focal card ("92 · Greek Yogurt (A)" / "140 kcal · 15g P · Skip bar")
 *   3. Centered 2-button action Row ([Log 140 kcal] [Pin])
 *   4. Centered 1-line pinned memory ("★ P3 Row B · north elevator", no color emoji)
 *   5. Centered empty state with [Demo] quick-seed button
 */
export default defineFace({
  id: 'lens',
  label: 'Lens',
  position: 0,
  kind: 'compact',
  params: lensParams,
  viewToolDescription: lensViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column(
      'content',
      ['mode_chip', 'verdict_card', 'action_row', 'pinned_card', 'empty_box'],
      { spacing: 6, horizontal_alignment: 'center' },
    ),

    // 1. One-tap mode cycler (auto -> compare -> scan -> remember)
    chip('mode_chip', pathRef('/mode/compact_chip_label'), {
      selected: true,
      tone: 'accent',
      action: invokeTool('cycle_mode'),
    }),

    // 2. Centered 2-line Fit Score focal card
    card('verdict_card', ['verdict_col'], {
      emphasis: 'elevated',
      tone: 'accent',
      visible: pathRef('/has_capture'),
    }),
    column('verdict_col', ['verdict_title', 'verdict_text'], {
      spacing: 2,
      horizontal_alignment: 'center',
    }),
    text('verdict_title', pathRef('/latest/compact_headline'), {
      typography: 'titleSmall',
      text_align: 'center',
    }),
    text('verdict_text', pathRef('/latest/compact_verdict'), {
      typography: 'bodySmall',
      text_align: 'center',
    }),

    // 3. Dead-center 2-button quick action Row (round Watch & Rokid 1D ActionStrip)
    row('action_row', ['route_btn', 'pin_btn'], {
      spacing: 6,
      horizontal_arrangement: 'center',
      visible: pathRef('/has_capture'),
    }),
    button('route_btn', pathRef('/latest/route_button_label'), {
      emphasis: 'primary',
      tone: 'accent',
      visible: pathRef('/latest/show_route_action'),
      action: invokeTool('mark_routed', { id: pathRef('/latest/id') }),
    }),
    button('pin_btn', pathRef('/latest/compact_pin_label'), {
      emphasis: 'standard',
      action: invokeTool('toggle_pin', { id: pathRef('/latest/id') }),
    }),

    // 4. Centered monochrome-safe 1-line pinned memory
    card('pinned_card', ['pinned_line'], {
      visible: pathRef('/has_pinned'),
    }),
    text('pinned_line', pathRef('/top_pinned/compact_line'), {
      typography: 'labelSmall',
      text_align: 'center',
    }),

    // 5. Centered empty state + Demo quick-seed
    column('empty_box', ['empty_title', 'empty_hint', 'empty_actions'], {
      spacing: 6,
      horizontal_alignment: 'center',
      visible: pathRef('/is_empty'),
    }),
    text('empty_title', 'Lens ready', { typography: 'titleSmall', text_align: 'center' }),
    text('empty_hint', pathRef('/mode/hint'), { typography: 'bodySmall', text_align: 'center' }),
    row('empty_actions', ['demo_btn'], { spacing: 8, horizontal_arrangement: 'center' }),
    button('demo_btn', 'Demo', {
      emphasis: 'primary',
      tone: 'accent',
      action: invokeTool('seed_sample_captures'),
    }),
  ],
})
