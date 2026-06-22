import { defineFace } from 'moumantai'
import { scaffold, topBar, column, chip, invokeTool } from 'moumantai/ui'
import { resolve } from './today.resolve.js'
import { todayBody } from './today.parts.js'

/** Expanded variant: phone. TopBar "Today"; hero ring (180dp) wrapped in a
 * Box that overlays a status pill (pill_live "OVER GOAL" or card_pill
 * "ON TRACK") at topEnd; meal count + meal list below. */
export default defineFace({
  id: 'today',
  label: 'Today',
  position: 0,
  kind: 'expanded',
  viewToolDescription: 'Show today\'s calories vs goal, recent meal list, and a quick "Log meal" entry point.',
  resolve,
  components: [
    scaffold('root', { body: 'content', top_bar: 'top' }),
    topBar('top', 'Today'),
    column(
      'content',
      ['log_meal_chip', 'goal_box', 'meal_count_line', 'meal_count_label', 'meal_list'],
      { spacing: 16, padding: 16 },
    ),
    chip('log_meal_chip', 'Log meal', {
      action: invokeTool('add_meal', undefined, {
        escalationPrompt: 'What did you eat? Include calories and meal type (breakfast / lunch / dinner / snack).',
      }),
    }),
    ...todayBody(180, true),
  ],
})
