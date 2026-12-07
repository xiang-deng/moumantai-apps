import { defineFace } from '@moumantai/app'
import {
  scaffold,
  column,
  text,
  list,
  listItem,
  chip,
  emptyState,
  pathRef,
  invokeTool,
} from '@moumantai/app/ui'
import { resolve, rulesParams, rulesViewToolDescription } from './rules.resolve.ts'

/**
 * Compact Personal Decision Rules (Wear OS round & Rokid Glasses).
 *
 * Centered header + up to 3 top rules with category + label + On/Off toggle chip.
 */
export default defineFace({
  id: 'rules',
  label: 'Rules',
  position: 2,
  kind: 'compact',
  params: rulesParams,
  viewToolDescription: rulesViewToolDescription,
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['rules_headline', 'rules_list', 'rules_empty'], {
      spacing: 8,
      horizontal_alignment: 'center',
    }),
    text('rules_headline', pathRef('/summary/headline'), {
      typography: 'labelLarge',
      text_align: 'center',
    }),
    list('rules_list', '/compact_rules', 'rule_row'),
    listItem('rule_row', pathRef('$.label'), {
      supporting: pathRef('$.category_label'),
      leading_icon: pathRef('$.category_icon'),
      trailing_content: 'rule_toggle_chip',
    }),
    chip('rule_toggle_chip', pathRef('$.toggle_label'), {
      selected: pathRef('$.active'),
      tone: 'accent',
      action: invokeTool('toggle_rule', { id: pathRef('$.id') }),
    }),
    ...emptyState('rules_empty', 'No decision rules yet', {
      visible: pathRef('/is_empty'),
      action: {
        label: 'Demo',
        action: invokeTool('seed_sample_captures'),
      },
    }),
  ],
})
