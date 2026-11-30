import { defineFace } from '@moumantai/app'
import { scaffold, column, progressRing, hero, list, listItem, emptyState, pathRef } from '@moumantai/app/ui'
import { resolve } from './today.resolve.ts'

/**
 * Compact (watch): ring hero + today's meal list + empty state.
 */
export default defineFace({
  id: 'today',
  label: 'Today',
  position: 0,
  kind: 'compact',
  viewToolDescription: 'Show today\'s calories ring and the list of meals logged today.',
  resolve,
  components: [
    scaffold('root', { body: 'content' }),
    column('content', ['ring_hero', 'meals_list', 'empty_msg'], { spacing: 8 }),
    ...hero('ring_hero', progressRing('goal_ring', pathRef('/day/percent_of_goal'), 100, {
      label: pathRef('/day/total_display'),
      sublabel: pathRef('/day/goal_subtitle'),
      size: 100,
    })),
    list('meals_list', '/meals', 'meal_row'),
    listItem('meal_row', pathRef('$.name'), {
      supporting: pathRef('$.calories_display'),
    }),
    ...emptyState('empty_msg', 'No meals yet', {
      visible: pathRef('/day/is_empty'),
    }),
  ],
})
