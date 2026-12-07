import { z } from 'zod'
import { and, desc, eq, type SQL } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures } from '../schema.ts'
import { CAPTURE_MODES } from '../context.ts'
import { computeScaledNutrition, parseBulletList } from '../lib/format.ts'

export default defineTool({
  name: 'list_captures',
  description:
    'Search and filter saved Field Lens visual memories by mode, text/tag query, pinned status, or unrouted status. Call this first when answering recall questions like "where did I park?" or "what snack did I pick?".',
  invocation: { model: true, ui: 'forbidden' },
  input: z.object({
    mode: z
      .enum(CAPTURE_MODES)
      .optional()
      .describe("Optional mode filter: 'compare', 'scan', or 'remember'"),
    query: z
      .string()
      .trim()
      .optional()
      .describe('Optional case-insensitive search term matched against title, verdict, details, and tags'),
    pinned_only: z
      .boolean()
      .optional()
      .describe('If true, return only pinned captures (default false)'),
    unrouted_only: z
      .boolean()
      .optional()
      .describe('If true, return only captures not yet confirmed/routed (default false)'),
    limit: z
      .number()
      .int()
      .positive()
      .optional()
      .describe('Maximum number of captures to return (default 20, max 50)'),
  }),
  execute: async (ctx, args) => {
    const filters: SQL[] = []
    if (args.mode) filters.push(eq(captures.mode, args.mode))
    if (args.pinned_only) filters.push(eq(captures.pinned, 1))
    if (args.unrouted_only) filters.push(eq(captures.routed, 0))

    const baseQuery = ctx.db
      .select()
      .from(captures)
      .orderBy(desc(captures.pinned), desc(captures.captured_at), desc(captures.createdAt))
      .$dynamic()

    const rows = (filters.length > 0 ? baseQuery.where(and(...filters)) : baseQuery).all()

    const needle = args.query?.toLowerCase() ?? ''
    const filtered = needle
      ? rows.filter((r) => {
          const haystack = `${r.title} ${r.verdict} ${r.details} ${r.tags} ${r.barcode ?? ''}`.toLowerCase()
          return haystack.includes(needle)
        })
      : rows

    const limit = Math.min(args.limit ?? 20, 50)
    const slice = filtered.slice(0, limit).map((r) => {
      const scaled = computeScaledNutrition(r.base_calories, r.base_protein_g, r.portion_multiplier)
      return {
        id: r.id,
        mode: r.mode,
        title: r.title,
        verdict: r.verdict,
        details: r.details,
        score: r.score,
        grade: r.grade,
        pros: parseBulletList(r.pros_json),
        cons: parseBulletList(r.cons_json),
        alternative: r.alternative,
        confidence: r.confidence,
        portion_multiplier: r.portion_multiplier,
        base_calories: r.base_calories,
        base_protein_g: r.base_protein_g,
        scaled_calories: scaled.calories,
        scaled_protein_g: scaled.proteinG,
        barcode: r.barcode,
        image_url: r.image_url,
        extracted_json: r.extracted_json,
        target_app: r.target_app,
        action_label: r.action_label,
        routed: r.routed === 1,
        routed_at: r.routed_at,
        pinned: r.pinned === 1,
        tags: r.tags,
        captured_at: r.captured_at,
      }
    })

    return {
      result: {
        count: slice.length,
        total_matching: filtered.length,
        captures: slice,
      },
    }
  },
})
