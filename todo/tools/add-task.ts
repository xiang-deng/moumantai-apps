import { defineTool } from 'moumantai'
import { tasks } from '../schema.js'

const VALID_PRIORITIES = ['low', 'medium', 'high'] as const
const VALID_DATE = /^\d{4}-\d{2}-\d{2}$/

export default defineTool({
  name: 'add_task',
  description: 'Add a new task. Omit due_date to place it in the Inbox (unscheduled).',
  parameters: {
    title: { type: 'string', required: true, description: 'Short task description' },
    priority: { type: 'string', description: "One of 'low' | 'medium' | 'high' (default 'medium')" },
    due_date: { type: 'string', description: "ISO date 'YYYY-MM-DD'; omit for Inbox" },
    notes: { type: 'string', description: 'Optional longer detail' },
  },
  execute: async ({ params, db }) => {
    const title = (params.title as string | undefined)?.trim()
    if (!title) {
      return { result: null, error: 'title is required' }
    }
    const priority = (params.priority as string | undefined) ?? 'medium'
    if (!VALID_PRIORITIES.includes(priority as typeof VALID_PRIORITIES[number])) {
      return { result: null, error: `priority must be one of ${VALID_PRIORITIES.join(', ')}` }
    }
    const dueDate = params.due_date as string | undefined
    if (dueDate && !VALID_DATE.test(dueDate)) {
      return { result: null, error: "due_date must be ISO 'YYYY-MM-DD'" }
    }
    const notes = params.notes as string | undefined

    const rows = db.insert(tasks).values({
      title,
      priority,
      due_date: dueDate ?? null,
      notes: notes ?? null,
    }).returning().all()
    return { result: { success: true, id: rows[0]!.id } }
  },
})
