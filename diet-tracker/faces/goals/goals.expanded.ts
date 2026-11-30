import { defineFace } from '@moumantai/app'
import { scaffold, topBar, column, textField, button, invokeTool, pathRef } from '@moumantai/app/ui'
import { resolve } from './goals.resolve.ts'
import { goalsBody } from './goals.parts.ts'

/** Expanded variant: phone. TopBar "Goals", current goal + input + Save (fires set_daily_goal directly). */
export default defineFace({
  id: 'goals',
  label: 'Goals',
  position: 2,
  kind: 'expanded',
  viewToolDescription: 'Show the daily calorie goal and today\'s progress, with an editor to update the goal.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Goals'),
    column(
      'content',
      ['today_progress', 'goal_label', 'goal_value', 'new_goal_field', 'save_button'],
      { spacing: 16, padding: 16 },
    ),
    // textField without a `value` arg binds read+write to /$form/new_goal_field —
    // persists across face refreshes, cleared on navigation.
    textField('new_goal_field', undefined, 'New daily goal (kcal)', { keyboard_type: 'number' }),
    button('save_button', 'Save goal', {
      emphasis: 'primary',
      action: invokeTool(
        'set_daily_goal',
        { calories_per_day: pathRef('/$form/new_goal_field') },
        { askAgent: "What's your daily calorie goal in kcal?" },
      ),
    }),
    ...goalsBody(),
  ],
})
