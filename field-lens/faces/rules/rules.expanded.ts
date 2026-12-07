import { defineFace } from '@moumantai/app'
import {
  scaffold,
  topBar,
  column,
  row,
  card,
  text,
  chip,
  button,
  switchToggle,
  list,
  emptyState,
  pathRef,
  invokeTool,
} from '@moumantai/app/ui'
import { resolve, rulesParams, rulesViewToolDescription } from './rules.resolve.ts'

/**
 * Expanded Personal Decision Rules (Phone & Web PWA).
 *
 * Standalone "+ Add Rule" chip wrapped in a Row so it never stretches on desktop PWA,
 * 2-row category filter bar, and stable creation-order rule cards.
 */
export default defineFace({
  id: 'rules',
  label: 'Rules',
  position: 2,
  kind: 'expanded',
  params: rulesParams,
  viewToolDescription: rulesViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Rules'),
    column(
      'content',
      ['add_rule_row', 'category_group', 'rules_headline', 'rules_list', 'rules_empty'],
      { spacing: 14, padding: { top: 16, horizontal: 16, bottom: 80 } },
    ),

    // Centered "+ Add Rule" chip row (never stretches on wide PWA screens)
    row('add_rule_row', ['add_rule_chip'], { spacing: 8, horizontal_arrangement: 'center' }),
    chip('add_rule_chip', 'Add Rule', {
      icon: 'add',
      tone: 'accent',
      action: invokeTool('add_rule'),
    }),

    // Centered 2-row category filter bar (fits comfortably at 390px)
    column('category_group', ['category_row_1', 'category_row_2'], {
      spacing: 8,
      horizontal_alignment: 'center',
    }),
    row('category_row_1', ['cat_all', 'cat_diet', 'cat_budget'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    row('category_row_2', ['cat_shopping', 'cat_general'], {
      spacing: 8,
      horizontal_arrangement: 'center',
    }),
    chip('cat_all', 'All', {
      selected: pathRef('/summary/filter_all_selected'),
      action: invokeTool('view_rules', { category: 'all' }),
    }),
    chip('cat_diet', 'Diet', {
      selected: pathRef('/summary/filter_diet_selected'),
      action: invokeTool('view_rules', { category: 'diet' }),
    }),
    chip('cat_budget', 'Budget', {
      selected: pathRef('/summary/filter_budget_selected'),
      action: invokeTool('view_rules', { category: 'budget' }),
    }),
    chip('cat_shopping', 'Shop', {
      selected: pathRef('/summary/filter_shopping_selected'),
      action: invokeTool('view_rules', { category: 'shopping' }),
    }),
    chip('cat_general', 'General', {
      selected: pathRef('/summary/filter_general_selected'),
      action: invokeTool('view_rules', { category: 'general' }),
    }),

    text('rules_headline', pathRef('/summary/headline'), {
      typography: 'labelLarge',
      text_align: 'start',
    }),

    list('rules_list', '/rules', 'rule_card'),
    card('rule_card', ['rule_col'], { emphasis: 'standard' }),
    column('rule_col', ['rule_header', 'rule_body', 'rule_actions'], { spacing: 6 }),
    row('rule_header', ['rule_title_col', 'rule_switch'], {
      horizontal_arrangement: 'spaceBetween',
      vertical_alignment: 'center',
      spacing: 8,
    }),
    column('rule_title_col', ['rule_label', 'rule_status'], { spacing: 2, weight: 1 }),
    text('rule_label', pathRef('$.label'), { typography: 'titleMedium' }),
    text('rule_status', pathRef('$.status_label'), { typography: 'labelSmall' }),
    switchToggle('rule_switch', pathRef('$.active'), {
      action: invokeTool('toggle_rule', { id: pathRef('$.id') }),
    }),
    text('rule_body', pathRef('$.rule_text'), { typography: 'bodyMedium' }),
    row('rule_actions', ['rule_delete_btn'], { horizontal_arrangement: 'end' }),
    button('rule_delete_btn', 'Delete', {
      icon: 'delete',
      emphasis: 'quiet',
      tone: 'error',
      action: invokeTool('delete_rule', { id: pathRef('$.id') }),
    }),

    ...emptyState(
      'rules_empty',
      'Add personal rules (e.g. "High protein snack", "Lunch under $18") to personalize every capture.',
      {
        visible: pathRef('/is_empty'),
        action: {
          label: 'Load Starter Rules',
          action: invokeTool('seed_sample_captures'),
        },
      },
    ),
  ],
})
