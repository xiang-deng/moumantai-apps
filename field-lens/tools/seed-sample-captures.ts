import { z } from 'zod'
import { count } from 'drizzle-orm'
import { defineTool } from '@moumantai/app'
import { captures, decision_rules } from '../schema.ts'

export default defineTool({
  name: 'seed_sample_captures',
  description:
    'Seed 3 crisp office-demo captures (Greek Yogurt vs Granola Bar with 92 Fit Score + portion scaling, Blue Bottle Coffee with 78 Fit Score, and Pinned Parking P3 · Row B) plus 2 starter decision rules when empty.',
  invocation: { model: true, ui: 'direct' },
  input: z.object({
    force: z
      .boolean()
      .optional()
      .describe('Insert sample captures even if captures already exist (default false)'),
  }),
  execute: async (ctx, args) => {
    const existingCaptures = ctx.db.select({ total: count() }).from(captures).get()?.total ?? 0
    const existingRules = ctx.db.select({ total: count() }).from(decision_rules).get()?.total ?? 0

    let capturesInserted = 0
    let rulesInserted = 0

    if (existingCaptures === 0 || args.force === true) {
      const now = Date.now()
      const threeHoursAgo = new Date(now - 3 * 60 * 60 * 1000).toISOString()
      const oneHourAgo = new Date(now - 60 * 60 * 1000).toISOString()
      const twoMinsAgo = new Date(now - 2 * 60 * 1000).toISOString()

      ctx.db
        .insert(captures)
        .values([
          {
            mode: 'remember',
            title: 'Parking P3 · Row B',
            verdict: 'Near north elevator',
            details: 'Garage level P3, Row B beside pillar B14 next to the north lobby elevator.',
            extracted_json: JSON.stringify({
              level: 'P3',
              row: 'B',
              pillar: 'B14',
              elevator: 'North',
            }),
            target_app: 'none',
            action_label: null,
            routed: 0,
            routed_at: null,
            pinned: 1,
            tags: 'parking,garage,car',
            captured_at: threeHoursAgo,
            score: null,
            grade: null,
            pros_json: null,
            cons_json: null,
            alternative: null,
            confidence: 'high',
            portion_multiplier: 1,
            base_calories: null,
            base_protein_g: null,
            barcode: null,
            image_url: null,
          },
          {
            mode: 'scan',
            title: 'Blue Bottle Coffee',
            verdict: '$6.50 · Oat Iced Latte',
            details: 'Blue Bottle Coffee (Market St): Oat Iced Latte $6.50 incl. tax.',
            extracted_json: JSON.stringify({
              merchant: 'Blue Bottle Coffee',
              amount: 6.5,
              category: 'food',
              item: 'Oat Iced Latte',
            }),
            target_app: 'spend-tracker',
            action_label: 'Log $6.50',
            routed: 0,
            routed_at: null,
            pinned: 0,
            tags: 'receipt,coffee,budget',
            captured_at: oneHourAgo,
            score: 78,
            grade: 'B',
            pros_json: JSON.stringify(['Under $18 dining cap']),
            cons_json: JSON.stringify(['3rd coffee this week']),
            alternative: 'Office cold brew',
            confidence: 'high',
            portion_multiplier: 1,
            base_calories: null,
            base_protein_g: null,
            barcode: null,
            image_url: null,
          },
          {
            mode: 'compare',
            title: 'Greek Yogurt vs Granola Bar',
            verdict: '140 kcal · 15g P · Skip bar',
            details:
              'Plain 2% Greek Yogurt (140 kcal, 15g P, 6g sugar) beats Chocolate Granola Bar (230 kcal, 7g P, 18g added sugar).',
            extracted_json: JSON.stringify({
              winner: 'Greek Yogurt',
              calories: 140,
              protein_g: 15,
              sugar_g: 6,
              meal_type: 'snack',
              portion_multiplier: 1,
            }),
            target_app: 'diet-tracker',
            action_label: 'Log 140 kcal',
            routed: 0,
            routed_at: null,
            pinned: 0,
            tags: 'snack,yogurt,protein',
            captured_at: twoMinsAgo,
            score: 92,
            grade: 'A',
            pros_json: JSON.stringify(['High protein, fits goal']),
            cons_json: JSON.stringify(['Skip granola bar (18g sugar)']),
            alternative: 'Plain 2% Greek Yogurt',
            confidence: 'high',
            portion_multiplier: 1,
            base_calories: 140,
            base_protein_g: 15,
            barcode: null,
            image_url: null,
          },
        ])
        .run()
      capturesInserted = 3
    }

    if (existingRules === 0) {
      ctx.db
        .insert(decision_rules)
        .values([
          {
            category: 'diet',
            label: 'High protein snack',
            rule_text:
              'Prefer snacks with at least 12g protein and under 200 kcal; flag added sugar above 10g.',
            active: 1,
          },
          {
            category: 'budget',
            label: 'Lunch under $18',
            rule_text:
              'Keep everyday coffee and lunch receipts under $18 and route food receipts to spend-tracker.',
            active: 1,
          },
        ])
        .run()
      rulesInserted = 2
    }

    return {
      result: {
        success: true,
        captures_inserted: capturesInserted,
        rules_inserted: rulesInserted,
        skipped: capturesInserted === 0 && rulesInserted === 0,
      },
    }
  },
})
