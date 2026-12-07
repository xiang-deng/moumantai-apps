import { z } from 'zod'
import { defineTool } from '@moumantai/app'
import { captures } from '../schema.ts'
import {
  CAPTURE_GRADES,
  CAPTURE_MODES,
  CONFIDENCE_LEVELS,
  TARGET_APPS,
  gradeFromScore,
} from '../context.ts'
import { normalizeTags, serializeBulletList } from '../lib/format.ts'

export default defineTool({
  name: 'save_capture',
  description:
    'Save a structured Field Lens analysis of a real-world POV capture with Yuka-style Fit Score (0-100 + A-E grade + pros/cons + better alternative), Cal AI base calories/protein for quick portion adjustment, crisp HUD verdict, and cross-app routing target.',
  invocation: { model: true, ui: 'forbidden' },
  input: z.object({
    mode: z
      .enum(CAPTURE_MODES)
      .describe("Resolved capture mode: 'compare', 'scan', or 'remember'"),
    title: z
      .string()
      .trim()
      .min(1)
      .describe('Short 2-5 word title (e.g. "Greek Yogurt vs Granola Bar", "Parking P3 · Row B")'),
    verdict: z
      .string()
      .trim()
      .min(1)
      .describe('Crisp <=80-char 1-2 line HUD verdict for Rokid Glasses & Watch'),
    details: z
      .string()
      .trim()
      .optional()
      .describe('Richer multi-line breakdown for Phone/Web expanded view; defaults to verdict if omitted'),
    extracted_json: z
      .string()
      .trim()
      .optional()
      .describe('Optional JSON string of structured facts (e.g. {"calories":140,"protein_g":15})'),
    target_app: z
      .enum(TARGET_APPS)
      .optional()
      .describe("Target Moumantai app: 'diet-tracker', 'spend-tracker', 'todo', or 'none' (default 'none')"),
    action_label: z
      .string()
      .trim()
      .optional()
      .describe('Short CTA label for HUD button (e.g. "Log 140 kcal", "Log $6.50", "Add 3 Todos")'),
    tags: z
      .string()
      .optional()
      .describe('Comma-separated lowercase search tags (e.g. "snack,protein,yogurt")'),
    pinned: z
      .boolean()
      .optional()
      .describe('Pin capture to top of HUD and Vault for instant recall (default false)'),
    captured_at: z
      .string()
      .trim()
      .optional()
      .describe('Optional ISO-8601 capture timestamp; defaults to now'),
    score: z
      .number()
      .int()
      .min(0)
      .max(100)
      .optional()
      .describe('Optional Yuka-style personal Fit Score from 0 to 100'),
    grade: z
      .enum(CAPTURE_GRADES)
      .optional()
      .describe("Optional letter grade ('A'|'B'|'C'|'D'|'E'); auto-derived from score if omitted"),
    pros: z
      .array(z.string().trim().min(1))
      .optional()
      .describe('Up to 3 crisp positive bullets (e.g. ["+15g protein", "140 kcal fits goal"])'),
    cons: z
      .array(z.string().trim().min(1))
      .optional()
      .describe('Up to 3 crisp caution bullets (e.g. ["Bar has 18g added sugar"])'),
    alternative: z
      .string()
      .trim()
      .optional()
      .describe('Concise better swap suggestion (e.g. "Plain 2% Greek Yogurt")'),
    confidence: z
      .enum(CONFIDENCE_LEVELS)
      .optional()
      .describe("Extraction confidence: 'high' (default), 'medium', or 'low'"),
    base_calories: z
      .number()
      .nonnegative()
      .optional()
      .describe('Base calories at 1.0x portion to enable quick [½×][1×][1.5×] scaling'),
    base_protein_g: z
      .number()
      .nonnegative()
      .optional()
      .describe('Base protein grams at 1.0x portion'),
    barcode: z
      .string()
      .trim()
      .optional()
      .describe('Optional EAN/UPC barcode when captured from a product package'),
    image_url: z
      .string()
      .trim()
      .optional()
      .describe('Optional image/photo URL rendered on Phone expanded view'),
  }),
  execute: async (ctx, args) => {
    const nowIso = new Date().toISOString()
    let normalizedJson: string | null = null
    if (args.extracted_json && args.extracted_json.length > 0) {
      try {
        normalizedJson = JSON.stringify(JSON.parse(args.extracted_json))
      } catch {
        return {
          result: null,
          error: 'extracted_json must be valid JSON string',
        }
      }
    }

    const derivedGrade =
      args.grade ?? (args.score !== undefined ? gradeFromScore(args.score) : null)

    const rows = ctx.db
      .insert(captures)
      .values({
        mode: args.mode,
        title: args.title,
        verdict: args.verdict,
        details: args.details && args.details.length > 0 ? args.details : args.verdict,
        extracted_json: normalizedJson,
        target_app: args.target_app ?? 'none',
        action_label: args.action_label && args.action_label.length > 0 ? args.action_label : null,
        routed: 0,
        routed_at: null,
        pinned: args.pinned ? 1 : 0,
        tags: normalizeTags(args.tags),
        captured_at: args.captured_at && args.captured_at.length > 0 ? args.captured_at : nowIso,
        score: args.score ?? null,
        grade: derivedGrade,
        pros_json: serializeBulletList(args.pros),
        cons_json: serializeBulletList(args.cons),
        alternative: args.alternative && args.alternative.length > 0 ? args.alternative : null,
        confidence: args.confidence ?? 'high',
        portion_multiplier: 1,
        base_calories: args.base_calories ?? null,
        base_protein_g: args.base_protein_g ?? null,
        barcode: args.barcode && args.barcode.length > 0 ? args.barcode : null,
        image_url: args.image_url && args.image_url.length > 0 ? args.image_url : null,
      })
      .returning()
      .all()

    const saved = rows[0]
    if (!saved) {
      return { result: null, error: 'Failed to save capture' }
    }

    return {
      result: {
        success: true,
        id: saved.id,
        capture: {
          ...saved,
          routed: saved.routed === 1,
          pinned: saved.pinned === 1,
        },
      },
    }
  },
})
