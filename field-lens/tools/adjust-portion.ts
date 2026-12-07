import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures } from '../schema.ts'
import { PORTION_MULTIPLIERS, type PortionMultiplier } from '../context.ts'
import { computeScaledNutrition, formatPortionLabel } from '../lib/format.ts'

function resolveNextMultiplier(current: number, requested: number | undefined): PortionMultiplier {
  if (requested === 0.5 || requested === 1 || requested === 1.5) return requested
  const idx = PORTION_MULTIPLIERS.indexOf(current as PortionMultiplier)
  return PORTION_MULTIPLIERS[(idx + 1) % PORTION_MULTIPLIERS.length] ?? 1
}

function updateVerdictMacros(
  verdict: string,
  scaledCalories: number | null,
  scaledProteinG: number | null,
  multiplier: PortionMultiplier,
): string {
  let next = verdict
  if (scaledCalories !== null) {
    next = next.replace(/\b\d+\s*kcal\b/i, `${scaledCalories} kcal`)
  }
  if (scaledProteinG !== null) {
    next = next.replace(/\b\d+\s*g\s*P\b/i, `${scaledProteinG}g P`)
  }
  // Remove any stale portion tag before optionally re-appending
  next = next.replace(/\s*\((?:½|0\.5|1\.5)×\)\s*$/u, '').trim()
  if (multiplier !== 1) {
    next = `${next} (${formatPortionLabel(multiplier)})`
  }
  return next
}

export default defineTool({
  name: 'adjust_portion',
  description:
    'Cal AI-style portion quick-adjust: set portion_multiplier (0.5, 1, or 1.5; omit to cycle) on a food capture and immediately recalculate calories, protein, verdict line, and "Log XXX kcal" CTA.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    id: z.string().trim().min(1).describe('Capture id to adjust portion for'),
    multiplier: z
      .number()
      .optional()
      .describe('Portion multiplier: 0.5, 1, or 1.5. Omit to cycle 0.5 -> 1 -> 1.5 -> 0.5.'),
  }),
  execute: async (ctx, args) => {
    const existing = ctx.db.select().from(captures).where(eq(captures.id, args.id)).get()
    if (!existing) {
      return { result: null, error: `Capture "${args.id}" not found` }
    }

    if (
      args.multiplier !== undefined &&
      args.multiplier !== 0.5 &&
      args.multiplier !== 1 &&
      args.multiplier !== 1.5
    ) {
      return {
        result: null,
        error: 'multiplier must be one of 0.5, 1, or 1.5',
      }
    }

    const nextMult = resolveNextMultiplier(existing.portion_multiplier, args.multiplier)
    const { calories, proteinG } = computeScaledNutrition(
      existing.base_calories,
      existing.base_protein_g,
      nextMult,
    )

    const nextActionLabel =
      calories !== null ? `Log ${calories} kcal` : existing.action_label
    const nextVerdict = updateVerdictMacros(existing.verdict, calories, proteinG, nextMult)

    let nextExtracted = existing.extracted_json
    if (existing.extracted_json) {
      try {
        const parsed: unknown = JSON.parse(existing.extracted_json)
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          const obj = { ...(parsed as Record<string, unknown>) }
          obj['portion_multiplier'] = nextMult
          if (calories !== null) obj['calories'] = calories
          if (proteinG !== null) obj['protein_g'] = proteinG
          nextExtracted = JSON.stringify(obj)
        }
      } catch {
        // Keep existing extracted_json untouched if non-JSON
      }
    }

    let nextPros = existing.pros_json
    if (existing.pros_json) {
      try {
        const parsedPros: unknown = JSON.parse(existing.pros_json)
        if (Array.isArray(parsedPros)) {
          const updated = parsedPros.map((item) => {
            if (typeof item !== 'string') return item
            let s = item
            if (calories !== null) {
              s = s.replace(/\b\d+\s*kcal\b/i, `${calories} kcal`)
            }
            if (proteinG !== null) {
              s = s.replace(/\+?\b\d+\s*g\s*protein\b/i, (m) =>
                m.startsWith('+') ? `+${proteinG}g protein` : `${proteinG}g protein`,
              )
            }
            return s
          })
          nextPros = JSON.stringify(updated)
        }
      } catch {
        // Keep existing pros_json untouched if non-JSON
      }
    }

    ctx.db
      .update(captures)
      .set({
        portion_multiplier: nextMult,
        action_label: nextActionLabel,
        verdict: nextVerdict,
        pros_json: nextPros,
        extracted_json: nextExtracted,
      })
      .where(eq(captures.id, args.id))
      .run()

    return {
      result: {
        success: true,
        id: existing.id,
        portion_multiplier: nextMult,
        portion_label: formatPortionLabel(nextMult),
        calories,
        protein_g: proteinG,
        action_label: nextActionLabel,
        verdict: nextVerdict,
      },
    }
  },
})
