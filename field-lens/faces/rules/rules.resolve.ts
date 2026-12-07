import { asc } from 'drizzle-orm'
import type { FaceResolve, ToolParameter } from '@moumantai/app'
import { decision_rules } from '../../schema.ts'
import { CATEGORY_META, normalizeCategory } from '../../context.ts'

export type RulesParams = {
  category?: string
}

export const rulesParams: Record<string, ToolParameter> = {
  category: {
    type: 'string',
    description:
      "Filter decision rules by category: 'all' (default), 'diet', 'budget', 'shopping', or 'general'.",
  },
}

export const rulesViewToolDescription =
  'Open the Field Lens Decision Rules face to view or filter personal criteria (diet, budget, shopping, general) that guide capture verdicts. Pass `{}` to show all categories.'

type CategoryFilter = 'all' | 'diet' | 'budget' | 'shopping' | 'general'

function normalizeCategoryFilter(value: unknown): CategoryFilter {
  if (
    value === 'diet' ||
    value === 'budget' ||
    value === 'shopping' ||
    value === 'general'
  ) {
    return value
  }
  return 'all'
}

export const resolve: FaceResolve = ({ db, params }) => {
  const view = params as RulesParams
  const categoryFilter = normalizeCategoryFilter(view.category)

  const allRows = db
    .select()
    .from(decision_rules)
    .orderBy(asc(decision_rules.createdAt), asc(decision_rules.id))
    .all()

  const activeCount = allRows.filter((r) => r.active === 1).length
  const filtered =
    categoryFilter === 'all'
      ? allRows
      : allRows.filter((r) => r.category === categoryFilter)

  const mapped = filtered.map((r) => {
    const cat = normalizeCategory(r.category)
    const active = r.active === 1
    return {
      id: r.id,
      category: cat,
      category_label: CATEGORY_META[cat].label,
      category_icon: CATEGORY_META[cat].icon,
      label: r.label,
      rule_text: r.rule_text,
      active,
      toggle_label: active ? 'On' : 'Off',
      status_label: active ? `${CATEGORY_META[cat].label} · Active` : `${CATEGORY_META[cat].label} · Paused`,
    }
  })

  const headline =
    allRows.length === 0
      ? 'No decision rules yet'
      : `${activeCount} of ${allRows.length} active`

  return {
    summary: {
      total_count: allRows.length,
      filtered_count: filtered.length,
      active_count: activeCount,
      headline,
      filter_all_selected: categoryFilter === 'all',
      filter_diet_selected: categoryFilter === 'diet',
      filter_budget_selected: categoryFilter === 'budget',
      filter_shopping_selected: categoryFilter === 'shopping',
      filter_general_selected: categoryFilter === 'general',
    },
    compact_rules: mapped.slice(0, 3),
    rules: mapped,
    is_empty: mapped.length === 0,
  }
}
