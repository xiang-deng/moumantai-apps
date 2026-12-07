/**
 * Field Lens LLM-visible context & domain enums.
 *
 * Persists `active_mode` ('auto' | 'compare' | 'scan' | 'remember', default 'auto')
 * so Apple Visual Intelligence-style auto-detection works out of the box while
 * 1-tap mode override remains instant on Rokid Glasses, Wear OS, and Phone.
 *
 * All icons strictly use verified cross-device MaterialIcons.kt names.
 */
import { z } from 'zod'

export const LENS_MODES = ['auto', 'compare', 'scan', 'remember'] as const
export type LensMode = (typeof LENS_MODES)[number]

export const CAPTURE_MODES = ['compare', 'scan', 'remember'] as const
export type CaptureMode = (typeof CAPTURE_MODES)[number]

export const TARGET_APPS = ['diet-tracker', 'spend-tracker', 'todo', 'none'] as const
export type TargetApp = (typeof TARGET_APPS)[number]

export const RULE_CATEGORIES = ['diet', 'budget', 'shopping', 'general'] as const
export type RuleCategory = (typeof RULE_CATEGORIES)[number]

export const CAPTURE_GRADES = ['A', 'B', 'C', 'D', 'E'] as const
export type CaptureGrade = (typeof CAPTURE_GRADES)[number]

export const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number]

export const PORTION_MULTIPLIERS = [0.5, 1, 1.5] as const
export type PortionMultiplier = (typeof PORTION_MULTIPLIERS)[number]

export const MODE_META: Record<
  LensMode,
  { label: string; shortLabel: string; icon: string; hint: string }
> = {
  auto: {
    label: 'Auto',
    shortLabel: 'Auto',
    icon: 'photo_camera',
    hint: 'Snap a meal, barcode, receipt, or spot',
  },
  compare: {
    label: 'Compare',
    shortLabel: 'Compare',
    icon: 'list',
    hint: 'Compare snacks, menus, or products',
  },
  scan: {
    label: 'Scan',
    shortLabel: 'Scan',
    icon: 'search',
    hint: 'Scan barcodes, receipts, or notes',
  },
  remember: {
    label: 'Remember',
    shortLabel: 'Save',
    icon: 'bookmark',
    hint: 'Save parking spots, codes, or wines',
  },
}

export const TARGET_APP_LABEL: Record<TargetApp, string> = {
  'diet-tracker': 'Diet Tracker',
  'spend-tracker': 'Spend Tracker',
  todo: 'Todo',
  none: 'Vault',
}

export const CATEGORY_META: Record<RuleCategory, { label: string; icon: string }> = {
  diet: { label: 'Diet', icon: 'restaurant' },
  budget: { label: 'Budget', icon: 'attach_money' },
  shopping: { label: 'Shopping', icon: 'list' },
  general: { label: 'General', icon: 'info' },
}

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence',
}

export const context = z.object({
  active_mode: z
    .enum(LENS_MODES)
    .default('auto')
    .describe(
      "Active Field Lens mode ('auto' | 'compare' | 'scan' | 'remember'). Defaults to 'auto' so the agent auto-detects meal/receipt/whiteboard/product/memory intent.",
    ),
})

export type FieldLensContext = z.infer<typeof context>

export function normalizeMode(value: unknown): LensMode {
  if (value === 'auto' || value === 'compare' || value === 'scan' || value === 'remember') {
    return value
  }
  return 'auto'
}

export function normalizeCaptureMode(value: unknown): CaptureMode {
  if (value === 'compare' || value === 'scan' || value === 'remember') return value
  return 'scan'
}

export function normalizeTargetApp(value: unknown): TargetApp {
  if (
    value === 'diet-tracker' ||
    value === 'spend-tracker' ||
    value === 'todo' ||
    value === 'none'
  ) {
    return value
  }
  return 'none'
}

export function normalizeCategory(value: unknown): RuleCategory {
  if (value === 'diet' || value === 'budget' || value === 'shopping' || value === 'general') {
    return value
  }
  return 'general'
}

export function normalizeConfidence(value: unknown): ConfidenceLevel {
  if (value === 'high' || value === 'medium' || value === 'low') return value
  return 'high'
}

export function normalizeGrade(value: unknown): CaptureGrade | null {
  if (typeof value !== 'string') return null
  const upper = value.trim().toUpperCase()
  if (upper === 'A' || upper === 'B' || upper === 'C' || upper === 'D' || upper === 'E') {
    return upper
  }
  return null
}

export function gradeFromScore(score: number): CaptureGrade {
  if (score >= 80) return 'A'
  if (score >= 65) return 'B'
  if (score >= 50) return 'C'
  if (score >= 35) return 'D'
  return 'E'
}

export function normalizePortionMultiplier(value: unknown): PortionMultiplier {
  if (value === 0.5 || value === 1 || value === 1.5) return value
  return 1
}
