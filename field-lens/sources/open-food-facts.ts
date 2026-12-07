/**
 * Open Food Facts API v2 vertical data source (free, zero API key).
 *
 * Endpoint: https://world.openfoodfacts.net/api/v2/product/{barcode}.json
 * Contains pure parser (`parseOpenFoodFactsProduct`), pure personalized
 * rule scorer (`scoreProductAgainstRules`), and HTTP fetcher (`fetchOpenFoodFactsProduct`).
 */
import type { HttpClient } from '@moumantai/app'
import {
  gradeFromScore,
  normalizeGrade,
  type CaptureGrade,
  type ConfidenceLevel,
} from '../context.ts'

export const OPEN_FOOD_FACTS_BASE = 'https://world.openfoodfacts.net/api/v2/product'
export const OPEN_FOOD_FACTS_USER_AGENT = 'MoumantaiFieldLens/0.3 (+https://moumantai.app)'

export interface OpenFoodFactsProduct {
  barcode: string
  name: string
  brand: string
  nutriScoreGrade: CaptureGrade | null
  novaGroup: number | null
  kcalPer100g: number | null
  proteinPer100g: number | null
  sugarsPer100g: number | null
  fatPer100g: number | null
  servingKcal: number | null
  servingProteinG: number | null
  servingSize: string | null
  ingredientsText: string | null
  allergensTags: string[]
  imageUrl: string | null
}

export interface ActiveRuleLike {
  category: string
  label: string
  rule_text: string
}

export interface ProductRuleVerdict {
  score: number
  grade: CaptureGrade
  pros: string[]
  cons: string[]
  alternative: string | null
  confidence: ConfidenceLevel
}

function finiteNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim().length > 0) {
    const n = Number(value)
    if (Number.isFinite(n)) return n
  }
  return null
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function parseAllergenTags(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((v): v is string => typeof v === 'string')
    .map((v) => v.replace(/^[a-z]{2}:/i, '').trim().toLowerCase())
    .filter(Boolean)
}

/**
 * Pure parser for an Open Food Facts v2 `/api/v2/product/{barcode}.json` response.
 * Returns `null` when product is not found (`status === 0` or missing `product`).
 */
export function parseOpenFoodFactsProduct(
  payload: unknown,
  fallbackBarcode = '',
): OpenFoodFactsProduct | null {
  if (!payload || typeof payload !== 'object') return null
  const root = payload as Record<string, unknown>
  if (root['status'] === 0) return null

  const product = root['product']
  if (!product || typeof product !== 'object') return null
  const p = product as Record<string, unknown>

  const barcode = nonEmptyString(root['code']) ?? nonEmptyString(p['code']) ?? fallbackBarcode
  const name =
    nonEmptyString(p['product_name']) ??
    nonEmptyString(p['product_name_en']) ??
    nonEmptyString(p['generic_name']) ??
    (barcode ? `Product ${barcode}` : 'Unknown Product')

  const brand = nonEmptyString(p['brands']) ?? ''
  const nutriScoreGrade = normalizeGrade(p['nutriscore_grade'] ?? p['nutrition_grades'])

  const rawNova = finiteNumber(p['nova_group'])
  const novaGroup =
    rawNova !== null && rawNova >= 1 && rawNova <= 4 ? Math.round(rawNova) : null

  const nutriments =
    p['nutriments'] && typeof p['nutriments'] === 'object'
      ? (p['nutriments'] as Record<string, unknown>)
      : {}

  const kcalPer100g =
    finiteNumber(nutriments['energy-kcal_100g']) ??
    finiteNumber(nutriments['energy-kcal']) ??
    null
  const proteinPer100g = finiteNumber(nutriments['proteins_100g'])
  const sugarsPer100g = finiteNumber(nutriments['sugars_100g'])
  const fatPer100g = finiteNumber(nutriments['fat_100g'])
  const servingKcal = finiteNumber(nutriments['energy-kcal_serving'])
  const servingProteinG = finiteNumber(nutriments['proteins_serving'])

  const servingSize = nonEmptyString(p['serving_size'])
  const ingredientsText =
    nonEmptyString(p['ingredients_text_en']) ?? nonEmptyString(p['ingredients_text'])
  const allergensTags = parseAllergenTags(p['allergens_tags'])
  const imageUrl =
    nonEmptyString(p['image_front_small_url']) ??
    nonEmptyString(p['image_front_url']) ??
    nonEmptyString(p['image_url'])

  return {
    barcode,
    name,
    brand,
    nutriScoreGrade,
    novaGroup,
    kcalPer100g,
    proteinPer100g,
    sugarsPer100g,
    fatPer100g,
    servingKcal,
    servingProteinG,
    servingSize,
    ingredientsText,
    allergensTags,
    imageUrl,
  }
}

const NUTRISCORE_BASE: Record<CaptureGrade, number> = {
  A: 88,
  B: 75,
  C: 58,
  D: 40,
  E: 24,
}

const AVOIDANCE_PATTERNS: ReadonlyArray<{
  ruleRegex: RegExp
  allergenTokens: readonly string[]
  ingredientRegex: RegExp
  label: string
}> = [
  {
    ruleRegex: /\b(no|avoid|allerg\w*)\s+peanuts?\b|\bpeanut[- ]free\b/i,
    allergenTokens: ['peanuts', 'peanut'],
    ingredientRegex: /\bpeanuts?\b/i,
    label: 'Contains peanuts',
  },
  {
    ruleRegex: /\b(no|avoid|allerg\w*)\s+(tree\s+)?nuts?\b|\bnut[- ]free\b/i,
    allergenTokens: ['nuts', 'tree-nuts', 'almonds', 'walnuts', 'cashews', 'hazelnuts', 'peanuts'],
    ingredientRegex: /\b(almonds?|walnuts?|cashews?|hazelnuts?|pecans?|pistachios?|peanuts?)\b/i,
    label: 'Contains nuts',
  },
  {
    ruleRegex: /\b(no|avoid|free)\s+gluten\b|\bgluten[- ]free\b/i,
    allergenTokens: ['gluten', 'wheat'],
    ingredientRegex: /\b(wheat|gluten|barley|rye)\b/i,
    label: 'Contains gluten',
  },
  {
    ruleRegex: /\b(no|avoid)\s+dairy\b|\bdairy[- ]free\b|\blactose[- ]free\b/i,
    allergenTokens: ['milk', 'dairy'],
    ingredientRegex: /\b(milk|whey|casein|lactose|cream|butter|cheese)\b/i,
    label: 'Contains dairy',
  },
  {
    ruleRegex: /\b(no|avoid)\s+soy\b|\bsoy[- ]free\b/i,
    allergenTokens: ['soybeans', 'soy'],
    ingredientRegex: /\b(soy|soya|soybean)\b/i,
    label: 'Contains soy',
  },
]

/**
 * Pure personalized scorer turning Open Food Facts nutrition + user's active
 * `decision_rules` into a transparent Yuka-style 0-100 Fit Score + pros/cons.
 */
export function scoreProductAgainstRules(
  product: OpenFoodFactsProduct,
  activeRules: readonly ActiveRuleLike[],
): ProductRuleVerdict {
  let score = product.nutriScoreGrade ? NUTRISCORE_BASE[product.nutriScoreGrade] : 64
  const pros: string[] = []
  const cons: string[] = []

  const effectiveKcal = product.servingKcal ?? product.kcalPer100g
  const effectiveProtein = product.servingProteinG ?? product.proteinPer100g

  if (product.nutriScoreGrade === 'A' || product.nutriScoreGrade === 'B') {
    pros.push(`Nutri-Score ${product.nutriScoreGrade}`)
  } else if (product.nutriScoreGrade === 'D' || product.nutriScoreGrade === 'E') {
    cons.push(`Nutri-Score ${product.nutriScoreGrade}`)
  }

  if (product.proteinPer100g !== null) {
    if (product.proteinPer100g >= 15) {
      score += 10
      pros.push(`+${Math.round(effectiveProtein ?? product.proteinPer100g)}g protein`)
    } else if (product.proteinPer100g >= 10) {
      score += 6
      pros.push(`${Math.round(effectiveProtein ?? product.proteinPer100g)}g protein`)
    }
  }

  if (product.sugarsPer100g !== null) {
    if (product.sugarsPer100g >= 18) {
      score -= 14
      cons.push(`High sugar (${Math.round(product.sugarsPer100g)}g/100g)`)
    } else if (product.sugarsPer100g >= 12) {
      score -= 7
      cons.push(`Moderate sugar (${Math.round(product.sugarsPer100g)}g/100g)`)
    } else if (product.sugarsPer100g <= 5) {
      score += 5
      pros.push(`Low sugar (${Math.round(product.sugarsPer100g)}g/100g)`)
    }
  }

  if (product.novaGroup === 4) {
    score -= 10
    cons.push('Ultra-processed (NOVA 4)')
  } else if (product.novaGroup === 1 || product.novaGroup === 2) {
    score += 5
    pros.push('Minimally processed')
  }

  // Evaluate personal decision rules
  const combinedText = `${product.name} ${product.ingredientsText ?? ''}`
  for (const rule of activeRules) {
    const ruleBody = `${rule.label} ${rule.rule_text}`

    // Protein preference check
    if (/\bprotein\b/i.test(ruleBody) && effectiveProtein !== null) {
      const targetMatch = /(\d+)\s*g\b/i.exec(ruleBody)
      const targetG = targetMatch ? Number(targetMatch[1]) : 12
      if (effectiveProtein >= targetG) {
        score += 6
        if (!pros.some((p) => p.includes('protein'))) {
          pros.push(`+${Math.round(effectiveProtein)}g protein fits "${rule.label}"`)
        }
      } else if (effectiveProtein < Math.max(6, targetG * 0.5)) {
        score -= 8
        cons.push(`Only ${Math.round(effectiveProtein)}g protein (rule: ${rule.label})`)
      }
    }

    // Calorie cap check
    if (/\b(kcal|calor\w*)\b/i.test(ruleBody) && effectiveKcal !== null) {
      const calMatch = /(?:under|below|<|<=|max)\s*(\d{2,4})\s*(?:k?cal)?/i.exec(ruleBody)
      if (calMatch) {
        const maxKcal = Number(calMatch[1])
        if (effectiveKcal <= maxKcal) {
          score += 5
          pros.push(`${Math.round(effectiveKcal)} kcal fits goal`)
        } else {
          score -= 10
          cons.push(`${Math.round(effectiveKcal)} kcal exceeds ${maxKcal} kcal rule`)
        }
      }
    }

    // Sugar cap check
    if (/\bsugar\b/i.test(ruleBody) && product.sugarsPer100g !== null) {
      const sugarMatch = /(?:under|below|above|over|<|>)\s*(\d{1,2})\s*g/i.exec(ruleBody)
      const limitG = sugarMatch ? Number(sugarMatch[1]) : 10
      if (product.sugarsPer100g > limitG) {
        score -= 8
        if (!cons.some((c) => c.toLowerCase().includes('sugar'))) {
          cons.push(`${Math.round(product.sugarsPer100g)}g sugar breaks "${rule.label}"`)
        }
      }
    }

    // Allergen / ingredient avoidance checks
    for (const pattern of AVOIDANCE_PATTERNS) {
      if (!pattern.ruleRegex.test(ruleBody)) continue
      const hitAllergen = product.allergensTags.some((tag) =>
        pattern.allergenTokens.some((tok) => tag.includes(tok)),
      )
      const hitIngredient = pattern.ingredientRegex.test(combinedText)
      if (hitAllergen || hitIngredient) {
        score -= 35
        cons.unshift(`${pattern.label} (breaks "${rule.label}")`)
      }
    }
  }

  const clamped = Math.max(0, Math.min(100, Math.round(score)))
  const grade = gradeFromScore(clamped)

  const dataSignals = [
    product.nutriScoreGrade !== null,
    product.kcalPer100g !== null,
    product.proteinPer100g !== null,
    product.sugarsPer100g !== null,
  ].filter(Boolean).length

  const confidence: ConfidenceLevel =
    dataSignals >= 3 ? 'high' : dataSignals >= 1 ? 'medium' : 'low'

  let alternative: string | null = null
  if (clamped < 75) {
    if (product.sugarsPer100g !== null && product.sugarsPer100g >= 12) {
      alternative = 'Try a plain unsweetened or <5g sugar alternative'
    } else if (product.novaGroup === 4) {
      alternative = 'Swap for a whole-food or NOVA 1–2 option'
    } else {
      alternative = 'Compare with a higher-protein, lower-calorie option'
    }
  }

  return {
    score: clamped,
    grade,
    pros: [...new Set(pros)].slice(0, 3),
    cons: [...new Set(cons)].slice(0, 3),
    alternative,
    confidence,
  }
}

/**
 * Fetch a product by EAN/UPC barcode from Open Food Facts API v2.
 */
export async function fetchOpenFoodFactsProduct(
  http: HttpClient,
  barcode: string,
  signal?: AbortSignal,
): Promise<{ product: OpenFoodFactsProduct | null; error?: string }> {
  const cleanBarcode = barcode.replace(/[^0-9A-Za-z]/g, '').trim()
  if (!cleanBarcode) {
    return { product: null, error: 'Barcode must contain digits' }
  }

  const url = `${OPEN_FOOD_FACTS_BASE}/${encodeURIComponent(cleanBarcode)}.json`
  const response = await http.fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': OPEN_FOOD_FACTS_USER_AGENT,
      Accept: 'application/json',
    },
    timeoutMs: 10_000,
    signal,
  })

  if (response.status === 404) {
    return { product: null, error: `Barcode "${cleanBarcode}" not found on Open Food Facts` }
  }
  if (!response.ok) {
    return {
      product: null,
      error: `Open Food Facts lookup failed with HTTP ${response.status}`,
    }
  }

  const payload: unknown = await response.json()
  const parsed = parseOpenFoodFactsProduct(payload, cleanBarcode)
  if (!parsed) {
    return { product: null, error: `Barcode "${cleanBarcode}" not found on Open Food Facts` }
  }
  return { product: parsed }
}
