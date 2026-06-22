import type { AppDefinition } from 'moumantai'
import { manifest } from './manifest.js'
import * as schema from './schema.js'
import { resolve } from 'path'
import { fileURLToPath } from 'url'

import addTask from './tools/add-task.js'
import completeTask from './tools/complete-task.js'
import uncompleteTask from './tools/uncomplete-task.js'
import deleteTask from './tools/delete-task.js'
import rescheduleTask from './tools/reschedule-task.js'
import queryTasks from './tools/query-tasks.js'

// Register ONLY the default (compact) face from each face subdir.
// The .expanded.ts siblings are auto-loaded by the framework's supplemental scan.
import todayFace from './faces/today/today.compact.js'
import upcomingFace from './faces/upcoming/upcoming.compact.js'
import inboxFace from './faces/inbox/inbox.compact.js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export function createTodoDef(): AppDefinition {
  return {
    manifest,
    schema,
    migrationsFolder: resolve(__dirname, 'drizzle'),
    tools: [addTask, completeTask, uncompleteTask, deleteTask, rescheduleTask, queryTasks],
    faces: [todayFace, upcomingFace, inboxFace],
    skill:
      'You manage a todo list. Users can add tasks (with optional priority and due date), ' +
      'complete or uncomplete them, reschedule, delete, and query by filter ' +
      "(today | upcoming | inbox | completed | all). When the user doesn't specify a date, " +
      'omit due_date to park the task in the Inbox. Resolve relative dates like "tomorrow" ' +
      'into ISO YYYY-MM-DD before calling add_task.',
  }
}
