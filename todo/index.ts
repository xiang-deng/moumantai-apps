/**
 * Todo plugin app — tasks across Today, Upcoming and Inbox.
 *
 * Each face is registered twice, once per size class: a v2 artifact is one
 * bundle, so a size variant is a second `faces` entry with the same `id` and
 * a `kind`, not a sibling file the host discovers on disk.
 */
import { defineApp } from '@moumantai/app'
import * as schema from './schema.ts'

import addTask from './tools/add-task.ts'
import completeTask from './tools/complete-task.ts'
import uncompleteTask from './tools/uncomplete-task.ts'
import deleteTask from './tools/delete-task.ts'
import rescheduleTask from './tools/reschedule-task.ts'
import queryTasks from './tools/query-tasks.ts'

import todayCompact from './faces/today/today.compact.ts'
import todayExpanded from './faces/today/today.expanded.ts'
import upcomingCompact from './faces/upcoming/upcoming.compact.ts'
import upcomingExpanded from './faces/upcoming/upcoming.expanded.ts'
import inboxCompact from './faces/inbox/inbox.compact.ts'
import inboxExpanded from './faces/inbox/inbox.expanded.ts'

export default defineApp({
  schema,
  tools: [addTask, completeTask, uncompleteTask, deleteTask, rescheduleTask, queryTasks],
  faces: [
    todayCompact, todayExpanded,
    upcomingCompact, upcomingExpanded,
    inboxCompact, inboxExpanded,
  ],
  skill:
    'You manage a todo list. Users can add tasks (with optional priority and due date), ' +
    'complete or uncomplete them, reschedule, delete, and query by filter ' +
    "(today | upcoming | inbox | completed | all). When the user doesn't specify a date, " +
    'omit due_date to park the task in the Inbox. Resolve relative dates like "tomorrow" ' +
    'into ISO YYYY-MM-DD before calling add_task.',
})
