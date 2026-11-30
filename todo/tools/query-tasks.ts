import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { asc, desc, isNull, isNotNull, and, eq, gte, lte } from 'drizzle-orm'
import { tasks } from '../schema.ts'

export default defineTool({
  name: 'query_tasks',
  description:
    'List tasks. filter: today | upcoming | inbox | completed | all (default all). limit: default 20.',
  input: z.object({
    filter: z.enum(['today', 'upcoming', 'inbox', 'completed', 'all']).optional()
      .describe("One of 'today','upcoming','inbox','completed','all' (default all)"),
    limit: z.number().int().positive().optional().describe('Max results (default 20)'),
  }),
  execute: async (ctx, args) => {
    const filter = args.filter ?? 'all'
    const limit = args.limit ?? 20
    const today = new Date().toISOString().slice(0, 10)

    let q = ctx.db.select().from(tasks).$dynamic()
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
