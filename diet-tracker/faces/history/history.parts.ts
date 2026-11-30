import { listItem, icon, pathRef } from '@moumantai/app/ui'
import type { ComponentDef } from '@moumantai/app/ui'

/**
 * Shared list-item template for the History face. Both variants render one list
 * with this template; the variants only differ in the list id and parent column.
 */
export function historyItemTemplates(): ComponentDef[] {
  return [
    listItem('day_row', pathRef('$.date_label'), {
      supporting: pathRef('$.total_display'),
      trailing_content: 'day_row_icon',
    }),
    icon('day_row_icon', pathRef('$.status_icon'), { size: 20 }),
  ]
}
