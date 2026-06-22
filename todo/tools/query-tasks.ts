import { defineTool } from 'moumantai'
import { asc, desc, isNull, isNotNull, and, eq, gte, lte } from 'drizzle-orm'
import { tasks } from '../schema.js'

const VALID_FILTERS = ['today', 'upcoming', 'inbox', 'completed', 'all'] as const

export default defineTool({
  name: 'query_tasks',
  description:
    'List tasks. filter: today | upcoming | inbox | completed | all (default all). limit: default 20.',
  parameters: {
    filter: { type: 'string', description: "One of 'today','upcoming','inbox','completed','all'" },
    limit: { type: 'number', description: 'Max results (default 20)' },
  },
  execute: async ({ params, db }) => {
    const filter = ((params.filter as string | undefined) ?? 'all') as typeof VALID_FILTERS[number]
    if (!VALID_FILTERS.includes(filter)) {
      return { result: null, error: `filter must be one of ${VALID_FILTERS.join(', ')}` }
    }
    const limit = (params.limit as number | undefined) ?? 20
    const today = new Date().toISOString().slice(0, 10)

    let q = db.select().from(tasks).$dynamic()
    switch (filter) {
      case 'today':
        q = q.where(and(isNull(tasks.completed_at), eq(tasks.due_date, today)))
             .orderBy(desc(tasks.priority))
        break
      case 'upcoming': {
        const end = new Date()
        end.setUTCDate(end.getUTCDate() + 6)
        const endIso = end.toISOString().slice(0, 10)
        q = q.where(and(
              isNull(tasks.completed_at),
              gte(tasks.due_date, today),
              lte(tasks.due_date, endIso),
            ))
             .orderBy(asc(tasks.due_date))
        break
      }
      case 'inbox':
        q = q.where(and(isNull(tasks.completed_at), isNull(tasks.due_date)))
             .orderBy(desc(tasks.priority), desc(tasks.createdAt))
        break
      case 'completed':
        q = q.where(isNotNull(tasks.completed_at)).orderBy(desc(tasks.completed_at))
        break
      case 'all':
        q = q.orderBy(desc(tasks.createdAt))
        break
    }
    const rows = q.limit(limit).all()
    return {
      result: {
        tasks: rows.map(r => ({
          id: r.id,
          title: r.title,
          priority: r.priority,
          due_date: r.due_date,
          completed_at: r.completed_at,
        })),
      },
    }
  },
})
