import { defineFace } from '@moumantai/app'
import { scaffold, column, kpi, chip, invokeTool, pathRef } from '@moumantai/app/ui'
import { resolve } from './goals.resolve.ts'

/**
 * Compact (watch): current goal as a KPI tile + one chip to edit via chat.
 * The chip fires set_daily_goal with no args; the framework escalates to
 * chat for the required `calories_per_day` value.
 */
export default defineFace({
  id: 'goals',
  label: 'Goals',
  position: 2,
  kind: 'compact',
  viewToolDescription: 'Show the daily calorie goal; tap edit to change it.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['goal_kpi', 'edit_chip'], { spacing: 12 }),
    ...kpi('goal_kpi', pathRef('/goal/display'), 'daily kcal target'),
    chip('edit_chip', 'Edit goal', {
      action: invokeTool('set_daily_goal', undefined, {
        askAgent: "What's your daily calorie goal in kcal?",
      }),
    }),
  ],
})
