import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core'
import { id, timestamps } from '@moumantai/app'

/**
 * Structured visual memory captures produced from POV snaps/photos or Open Food Facts lookups.
 * Carries Yuka-style Fit Score (0-100 + A-E grade + pros/cons + swap alternative),
 * Cal AI quick portion multiplier (0.5x / 1x / 1.5x) over base calories & protein,
 * crisp HUD verdict for Rokid Glasses / Watch, rich phone details, and cross-app routing state.
 */
export const captures = sqliteTable('captures', {
  ...id(),
  mode: text('mode').notNull(), // 'compare' | 'scan' | 'remember'
  title: text('title').notNull(),
  verdict: text('verdict').notNull(),
  details: text('details').notNull(),
  extracted_json: text('extracted_json'),
  target_app: text('target_app').notNull().default('none'), // 'diet-tracker' | 'spend-tracker' | 'todo' | 'none'
  action_label: text('action_label'),
  routed: integer('routed').notNull().default(0), // 0 | 1
  routed_at: text('routed_at'),
  pinned: integer('pinned').notNull().default(0), // 0 | 1
  tags: text('tags').notNull().default(''),
  captured_at: text('captured_at').notNull(),
  // v0.3 Yuka + Cal AI + Open Food Facts columns
  score: integer('score'), // 0..100 personal Fit Score (nullable)
  grade: text('grade'), // 'A' | 'B' | 'C' | 'D' | 'E' (nullable)
  pros_json: text('pros_json'), // JSON string array of up to 3 crisp '+' bullets
  cons_json: text('cons_json'), // JSON string array of up to 3 crisp '⚠' bullets
  alternative: text('alternative'), // concise better swap suggestion
  confidence: text('confidence').notNull().default('high'), // 'high' | 'medium' | 'low'
  portion_multiplier: real('portion_multiplier').notNull().default(1), // 0.5 | 1 | 1.5
  base_calories: real('base_calories'), // nullable kcal at 1.0x
  base_protein_g: real('base_protein_g'), // nullable protein grams at 1.0x
  barcode: text('barcode'), // EAN/UPC when looked up via Open Food Facts
  image_url: text('image_url'), // optional photo/product thumbnail URL for expanded phone view
  ...timestamps(),
})

/**
 * Personal decision criteria consulted by the agent and barcode scorer before judging captures.
 */
export const decision_rules = sqliteTable('decision_rules', {
  ...id(),
  category: text('category').notNull(), // 'diet' | 'budget' | 'shopping' | 'general'
  label: text('label').notNull(),
  rule_text: text('rule_text').notNull(),
  active: integer('active').notNull().default(1), // 0 | 1
  ...timestamps(),
})

export type CaptureRecord = typeof captures.$inferSelect
export type DecisionRuleRecord = typeof decision_rules.$inferSelect
