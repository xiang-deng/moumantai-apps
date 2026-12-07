import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures, decision_rules } from '../schema.ts'
import {
  fetchOpenFoodFactsProduct,
  scoreProductAgainstRules,
} from '../sources/open-food-facts.ts'
import { normalizeTags, serializeBulletList, truncateHud } from '../lib/format.ts'

export default defineTool({
  name: 'lookup_barcode',
  description:
    'Look up real product nutrition from Open Food Facts API v2 by EAN/UPC barcode (free, no API key), compute a personalized 0-100 Fit Score against active decision_rules, and save directly to captures with diet-tracker routing.',
  invocation: { model: true, ui: 'direct' },
  timeoutMs: 15_000,
  input: z.object({
    barcode: z
      .string()
      .trim()
      .min(4)
      .describe('Product barcode (e.g. 3017624010701)'),
    save: z
      .boolean()
      .optional()
      .describe('Save scored product to Field Lens (default true)'),
    pinned: z
      .boolean()
      .optional()
      .describe('Pin the saved capture for HUD recall (default false)'),
  }),
  execute: async (ctx, args) => {
    if (!ctx.http) {
      return {
        result: null,
        error:
          'http capability not granted for field-lens. Approve it with: moumantai app approve field-lens',
      }
    }

    const { product, error } = await fetchOpenFoodFactsProduct(
      ctx.http,
      args.barcode,
      ctx.signal,
    )
    if (!product) {
      return { result: null, error: error ?? `Barcode "${args.barcode}" not found` }
    }

    const activeRules = ctx.db
      .select()
      .from(decision_rules)
      .where(eq(decision_rules.active, 1))
      .all()

    const scored = scoreProductAgainstRules(product, activeRules)

    const baseCalories =
      product.servingKcal !== null
        ? Math.round(product.servingKcal)
        : product.kcalPer100g !== null
          ? Math.round(product.kcalPer100g)
          : null
    const baseProteinG =
      product.servingProteinG !== null
        ? Math.round(product.servingProteinG)
        : product.proteinPer100g !== null
          ? Math.round(product.proteinPer100g)
          : null

    const title = product.brand
      ? truncateHud(`${product.name} (${product.brand.split(',')[0]?.trim() ?? ''})`, 42)
      : truncateHud(product.name, 42)

    const statBits: string[] = []
    if (baseCalories !== null) statBits.push(`${baseCalories} kcal`)
    if (baseProteinG !== null) statBits.push(`${baseProteinG}g P`)
    if (product.sugarsPer100g !== null) statBits.push(`${Math.round(product.sugarsPer100g)}g sugar`)

    const verdict = truncateHud(
      `${scored.score}/100 (${scored.grade}) · ${statBits.length > 0 ? statBits.join(' · ') : product.name}`,
      80,
    )

    const detailLines = [
      `${product.name}${product.brand ? ` by ${product.brand}` : ''} — Fit Score ${scored.score}/100 (Grade ${scored.grade}).`,
      product.servingSize ? `Serving size: ${product.servingSize}.` : 'Values shown per 100g.',
      scored.pros.length > 0 ? `Pros: ${scored.pros.join('; ')}.` : '',
      scored.cons.length > 0 ? `Watch out: ${scored.cons.join('; ')}.` : '',
      scored.alternative ? `Better swap: ${scored.alternative}.` : '',
    ].filter(Boolean)

    const actionLabel =
      baseCalories !== null ? `Log ${baseCalories} kcal` : 'Log to Diet Tracker'

    const extractedObj: Record<string, unknown> = {
      barcode: product.barcode,
      name: product.name,
      brand: product.brand || undefined,
      calories: baseCalories ?? undefined,
      protein_g: baseProteinG ?? undefined,
      sugars_per_100g: product.sugarsPer100g ?? undefined,
      nutriscore: product.nutriScoreGrade ?? undefined,
      nova_group: product.novaGroup ?? undefined,
      serving_size: product.servingSize ?? undefined,
    }

    let savedId: string | null = null
    if (args.save !== false) {
      const rows = ctx.db
        .insert(captures)
        .values({
          mode: 'scan',
          title,
          verdict,
          details: detailLines.join(' '),
          extracted_json: JSON.stringify(extractedObj),
          target_app: 'diet-tracker',
          action_label: actionLabel,
          routed: 0,
          routed_at: null,
          pinned: args.pinned ? 1 : 0,
          tags: normalizeTags(`barcode,nutrition,${product.brand.split(',')[0] ?? ''}`),
          captured_at: new Date().toISOString(),
          score: scored.score,
          grade: scored.grade,
          pros_json: serializeBulletList(scored.pros),
          cons_json: serializeBulletList(scored.cons),
          alternative: scored.alternative,
          confidence: scored.confidence,
          portion_multiplier: 1,
          base_calories: baseCalories,
          base_protein_g: baseProteinG,
          barcode: product.barcode,
          image_url: product.imageUrl,
        })
        .returning()
        .all()
      savedId = rows[0]?.id ?? null
    }

    return {
      result: {
        success: true,
        saved_capture_id: savedId,
        product,
        fit_score: scored.score,
        grade: scored.grade,
        pros: scored.pros,
        cons: scored.cons,
        alternative: scored.alternative,
        confidence: scored.confidence,
        base_calories: baseCalories,
        base_protein_g: baseProteinG,
        action_label: actionLabel,
        verdict,
      },
    }
  },
})
