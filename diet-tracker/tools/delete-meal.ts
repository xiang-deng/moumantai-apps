import { defineTool } from 'moumantai'
import { eq } from 'drizzle-orm'
import { meals } from '../schema.js'

export default defineTool({
  name: 'delete_meal',
  description: 'Remove a meal by its id.',
  parameters: {
    id: { type: 'string', required: true, description: 'The meal row id (UUID)' },
  },
  execute: async ({ params, db }) => {
    const id = params.id as string
    const existing = db.select().from(meals).where(eq(meals.id, id)).get()
    if (!existing) {
      return { result: null, error: `Meal "${id}" not found` }
    }
    db.delete(meals).where(eq(meals.id, id)).run()
    return { result: { success: true, deleted: id } }
  },
})
