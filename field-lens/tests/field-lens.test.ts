import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  isObjectJsonSchema,
  zodToJsonSchema,
  type HttpClient,
  type ToolContext,
} from '@moumantai/app'
import { enforceFaceValidation, validateFaceComponents } from '@moumantai/app/face-validation'

import appSpec from '../index.ts'
import setMode from '../tools/set-mode.ts'
import cycleMode from '../tools/cycle-mode.ts'
import saveCapture from '../tools/save-capture.ts'
import listCaptures from '../tools/list-captures.ts'
import markRouted from '../tools/mark-routed.ts'
import togglePin from '../tools/toggle-pin.ts'
import deleteCapture from '../tools/delete-capture.ts'
import addRule from '../tools/add-rule.ts'
import toggleRule from '../tools/toggle-rule.ts'
import deleteRule from '../tools/delete-rule.ts'
import listRules from '../tools/list-rules.ts'
import seedSampleCaptures from '../tools/seed-sample-captures.ts'
import lookupBarcode from '../tools/lookup-barcode.ts'
import adjustPortion from '../tools/adjust-portion.ts'

import { resolve as resolveLens } from '../faces/lens/lens.resolve.ts'
import { resolve as resolveVault } from '../faces/vault/vault.resolve.ts'
import { resolve as resolveRules } from '../faces/rules/rules.resolve.ts'
import {
  computeScaledNutrition,
  formatPortionLabel,
  formatRelativeTime,
  formatTagsDisplay,
  normalizeTags,
  parseBulletList,
  summarizeExtractedJson,
  truncateHud,
} from '../lib/format.ts'
import {
  CATEGORY_META,
  MODE_META,
  gradeFromScore,
  normalizeCategory,
  normalizeMode,
  normalizeTargetApp,
} from '../context.ts'
import {
  parseOpenFoodFactsProduct,
  scoreProductAgainstRules,
} from '../sources/open-food-facts.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DRIZZLE_DIR = path.resolve(__dirname, '..', 'drizzle')

function applyMigrations(sqlite: Database.Database): void {
  const sqlFiles = fs
    .readdirSync(DRIZZLE_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
  expect(sqlFiles.length).toBeGreaterThan(0)
  for (const file of sqlFiles) {
    const content = fs.readFileSync(path.join(DRIZZLE_DIR, file), 'utf8')
    for (const stmt of content.split('--> statement-breakpoint')) {
      const trimmed = stmt.trim()
      if (trimmed) sqlite.exec(trimmed)
    }
  }
}

interface TestHarness {
  sqlite: Database.Database
  db: BetterSQLite3Database
  contextState: Record<string, unknown>
  ctx: ToolContext
}

function createHarness(http?: HttpClient): TestHarness {
  const sqlite = new Database(':memory:')
  sqlite.pragma('foreign_keys = ON')
  applyMigrations(sqlite)
  const db: BetterSQLite3Database = drizzle(sqlite)
  const contextState: Record<string, unknown> = { active_mode: 'auto' }
  const kvStore = new Map<string, unknown>()
  const controller = new AbortController()

  const ctx: ToolContext = {
    db,
    kv: {
      get: (k) => kvStore.get(k),
      put: async (k, v) => {
        kvStore.set(k, v)
      },
      update: async (k, fn) => {
        kvStore.set(k, fn(kvStore.get(k)))
      },
      delete: async (k) => {
        kvStore.delete(k)
      },
    },
    settings: {},
    context: contextState,
    setContext: async (field, value) => {
      contextState[field] = value
    },
    secrets: {
      get: (name) => {
        throw new Error(`Unexpected secret access: ${name}`)
      },
    },
    ...(http ? { http } : {}),
    signal: controller.signal,
    scope: 'app:field-lens',
  }

  return { sqlite, db, contextState, ctx }
}

/** Collect every action.tool string nested inside a face's component tree. */
function collectActionTools(components: readonly unknown[]): string[] {
  const out: string[] = []
  const seen = new Set<unknown>()
  const walk = (value: unknown): void => {
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) walk(item)
      return
    }
    const rec = value as Record<string, unknown>
    if (typeof rec['tool'] === 'string' && !('component' in rec)) {
      out.push(rec['tool'])
    }
    for (const v of Object.values(rec)) walk(v)
  }
  walk(components)
  return out
}

const VERIFIED_MATERIAL_ICONS = new Set([
  'photo_camera',
  'check_circle',
  'bookmark',
  'star',
  'star_border',
  'restaurant',
  'attach_money',
  'add',
  'delete',
  'edit',
  'search',
  'refresh',
  'warning',
  'info',
  'list',
  'directions_car',
])

const EMOJI_REGEX = /\p{Extended_Pictographic}/u

/** Collect literal icon names used in a face's component definitions. */
function collectLiteralIcons(components: readonly unknown[]): string[] {
  const out: string[] = []
  const seen = new Set<unknown>()
  const walk = (value: unknown): void => {
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
      for (const item of value) walk(item)
      return
    }
    const rec = value as Record<string, unknown>
    for (const key of ['icon', 'leadingIcon']) {
      const candidate = rec[key] as { value?: { case?: string; value?: string } } | undefined
      if (candidate?.value?.case === 'literal' && typeof candidate.value.value === 'string') {
        out.push(candidate.value.value)
      }
    }
    for (const v of Object.values(rec)) walk(v)
  }
  walk(components)
  return out
}

describe('field-lens v0.5 app spec, face validation & Open Food Facts parser', () => {
  it('registers all 14 tools (with lookup_barcode ui:direct), upstream policy, and 3 faces × (compact + expanded)', () => {
    expect(appSpec.tools).toHaveLength(14)
    expect(appSpec.faces).toHaveLength(6)
    expect(appSpec.upstream?.maxRequestsPerMinute).toBe(60)
    expect(lookupBarcode.invocation?.ui).toBe('direct')

    const byId = new Map<string, Set<string>>()
    for (const face of appSpec.faces) {
      const kinds = byId.get(face.id) ?? new Set<string>()
      kinds.add(face.kind ?? 'default')
      byId.set(face.id, kinds)
    }

    expect([...byId.keys()].sort()).toEqual(['lens', 'rules', 'vault'])
    for (const [id, kinds] of byId) {
      expect(kinds.has('compact'), `${id} missing compact`).toBe(true)
      expect(kinds.has('expanded'), `${id} missing expanded`).toBe(true)
    }

    // Both Vault variants wire rows into Lens Detail via view_lens
    for (const vaultFace of appSpec.faces.filter((f) => f.id === 'vault')) {
      expect(collectActionTools(vaultFace.components)).toContain('view_lens')
    }
  })

  it('uses only verified MaterialIcons.kt icons and never places a Chip directly inside an expanded Column', () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.resolve(__dirname, '..', 'package.json'), 'utf8'),
    ) as { version: string; moumantai: { icon: string } }
    expect(pkg.version).toBe('0.5.0')
    expect(VERIFIED_MATERIAL_ICONS.has(pkg.moumantai.icon)).toBe(true)

    for (const meta of Object.values(MODE_META)) {
      expect(VERIFIED_MATERIAL_ICONS.has(meta.icon), `MODE_META icon "${meta.icon}"`).toBe(true)
    }
    for (const meta of Object.values(CATEGORY_META)) {
      expect(VERIFIED_MATERIAL_ICONS.has(meta.icon), `CATEGORY_META icon "${meta.icon}"`).toBe(true)
    }

    for (const face of appSpec.faces) {
      for (const iconName of collectLiteralIcons(face.components)) {
        expect(
          VERIFIED_MATERIAL_ICONS.has(iconName),
          `face ${face.id}.${face.kind} uses unverified icon "${iconName}"`,
        ).toBe(true)
      }

      if (face.kind === 'expanded') {
        const byId = new Map(face.components.map((c) => [c.id, c]))
        for (const comp of face.components) {
          if (comp.component?.case !== 'column') continue
          const children = (comp.component.value as { children?: string[] }).children ?? []
          for (const childId of children) {
            const child = byId.get(childId)
            expect(
              child?.component?.case,
              `expanded ${face.id} column "${comp.id}" has direct Chip child "${childId}" (wrap in Row!)`,
            ).not.toBe('chip')
          }
        }
      }
    }
  })

  it('passes SDK face validation with 0 errors and 0 warnings and wires every face action to a ui:direct or view_ tool', () => {
    const directTools = new Set(
      appSpec.tools.filter((t) => t.invocation?.ui === 'direct').map((t) => t.name),
    )

    for (const face of appSpec.faces) {
      const issues = validateFaceComponents(face)
      expect(issues, `${face.id} (${face.kind}) validation errors/warnings`).toEqual([])

      const warnings: string[] = []
      expect(() =>
        enforceFaceValidation(face, `${face.id}.${face.kind}`, (line) => warnings.push(line)),
      ).not.toThrow()
      expect(warnings, `${face.id} (${face.kind}) unexpected warnings`).toEqual([])

      for (const toolName of collectActionTools(face.components)) {
        if (toolName.startsWith('view_')) continue
        expect(
          directTools.has(toolName),
          `face ${face.id}.${face.kind} invokes "${toolName}" which must be ui: 'direct'`,
        ).toBe(true)
      }
    }
  })

  it('projects every tool input and app context to valid JSON Schema', () => {
    for (const tool of appSpec.tools) {
      const projected = zodToJsonSchema(tool.input)
      expect(isObjectJsonSchema(projected), `${tool.name} must project to object schema`).toBe(true)
    }
    expect(appSpec.context).toBeDefined()
    const ctxSchema = zodToJsonSchema(appSpec.context!)
    expect(isObjectJsonSchema(ctxSchema)).toBe(true)
  })

  it('parses Open Food Facts v2 payloads and scores products against personal decision rules', () => {
    expect(parseOpenFoodFactsProduct({ status: 0 })).toBeNull()

    const yogurt = parseOpenFoodFactsProduct({
      status: 1,
      code: '0036632026996',
      product: {
        product_name: 'Plain 2% Greek Yogurt',
        brands: 'Fage',
        nutriscore_grade: 'a',
        nova_group: 1,
        serving_size: '170g',
        nutriments: {
          'energy-kcal_100g': 73,
          'proteins_100g': 10,
          'sugars_100g': 3,
          'fat_100g': 2,
          'energy-kcal_serving': 140,
          'proteins_serving': 17,
        },
        image_front_small_url: 'https://images.openfoodfacts.org/yogurt.jpg',
      },
    })
    expect(yogurt).not.toBeNull()
    expect(yogurt?.name).toBe('Plain 2% Greek Yogurt')
    expect(yogurt?.nutriScoreGrade).toBe('A')
    expect(yogurt?.servingKcal).toBe(140)
    expect(yogurt?.servingProteinG).toBe(17)

    const rules = [
      {
        category: 'diet',
        label: 'High protein snack',
        rule_text: 'Prefer snacks >= 12g protein and under 200 kcal; flag sugar over 10g',
      },
      {
        category: 'general',
        label: 'No peanuts',
        rule_text: 'Strict peanut allergy — avoid peanuts',
      },
    ]

    const yogurtVerdict = scoreProductAgainstRules(yogurt!, rules)
    expect(yogurtVerdict.score).toBeGreaterThanOrEqual(90)
    expect(yogurtVerdict.grade).toBe('A')
    expect(yogurtVerdict.confidence).toBe('high')
    expect(yogurtVerdict.pros.length).toBeGreaterThan(0)
    expect(yogurtVerdict.cons).toEqual([])

    const peanutBar = parseOpenFoodFactsProduct({
      status: 1,
      code: '0012345678905',
      product: {
        product_name: 'Choco Peanut Crunch Bar',
        brands: 'SweetCo',
        nutriscore_grade: 'd',
        nova_group: 4,
        ingredients_text: 'Sugar, roasted peanuts, palm oil, cocoa',
        allergens_tags: ['en:peanuts'],
        nutriments: {
          'energy-kcal_100g': 480,
          'proteins_100g': 6,
          'sugars_100g': 28,
          'fat_100g': 22,
          'energy-kcal_serving': 260,
          'proteins_serving': 4,
        },
      },
    })
    const barVerdict = scoreProductAgainstRules(peanutBar!, rules)
    expect(barVerdict.score).toBeLessThan(35)
    expect(barVerdict.grade).toBe('E')
    expect(barVerdict.cons[0]).toContain('Contains peanuts')
    expect(barVerdict.alternative).toBeTruthy()
  })

  it('normalizes tags, formats portions, summarizes extracted JSON, and formats relative times safely', () => {
    expect(normalizeTags(' Snack, PROTEIN, snack, , yogurt ')).toBe('snack,protein,yogurt')
    expect(formatTagsDisplay('snack,protein')).toBe('#snack · #protein')
    expect(parseBulletList('["+15g protein", "140 kcal"]')).toEqual(['+15g protein', '140 kcal'])
    expect(parseBulletList('broken')).toEqual([])
    expect(formatPortionLabel(0.5)).toBe('½×')
    expect(formatPortionLabel(1)).toBe('1×')
    expect(formatPortionLabel(1.5)).toBe('1.5×')
    expect(computeScaledNutrition(140, 15, 1.5)).toEqual({ calories: 210, proteinG: 23 })
    expect(summarizeExtractedJson('{"calories":140,"protein_g":15}')).toBe(
      'calories: 140 · protein g: 15',
    )
    expect(summarizeExtractedJson('not-json')).toBe('not-json')
    expect(truncateHud('A very crisp verdict', 10)).toBe('A very cr…')

    const now = Date.parse('2026-06-01T12:00:00.000Z')
    expect(formatRelativeTime('2026-06-01T11:59:30.000Z', now)).toBe('Just now')
    expect(formatRelativeTime('2026-06-01T11:45:00.000Z', now)).toBe('15m ago')
    expect(formatRelativeTime('2026-06-01T09:00:00.000Z', now)).toBe('3h ago')
    expect(formatRelativeTime('2026-05-31T12:00:00.000Z', now)).toBe('Yesterday')

    expect(normalizeMode('auto')).toBe('auto')
    expect(normalizeMode('scan')).toBe('scan')
    expect(normalizeMode('invalid')).toBe('auto')
    expect(gradeFromScore(92)).toBe('A')
    expect(gradeFromScore(78)).toBe('B')
    expect(gradeFromScore(55)).toBe('C')
    expect(gradeFromScore(40)).toBe('D')
    expect(gradeFromScore(20)).toBe('E')
    expect(normalizeTargetApp('diet-tracker')).toBe('diet-tracker')
    expect(normalizeTargetApp('unknown')).toBe('none')
    expect(normalizeCategory('budget')).toBe('budget')
    expect(normalizeCategory('unknown')).toBe('general')
  })
})

describe('field-lens tools & synchronous resolvers', () => {
  let h!: TestHarness

  beforeEach(() => {
    h = createHarness()
  })

  afterEach(() => {
    h?.sqlite.close()
  })

  it('switches active_mode via set_mode and reflects it synchronously in lens.resolve', async () => {
    const res1 = await setMode.execute(h.ctx, { mode: 'scan' })
    expect(res1.error).toBeUndefined()
    expect(h.contextState['active_mode']).toBe('scan')

    const lensData = resolveLens({ db: h.db, params: {}, context: h.contextState })
    expect(lensData).not.toBeInstanceOf(Promise)
    const mode = lensData['mode'] as Record<string, unknown>
    expect(mode['active']).toBe('scan')
    expect(mode['is_scan']).toBe(true)
    expect(mode['is_auto']).toBe(false)
    expect(lensData['is_empty']).toBe(true)

    await setMode.execute(h.ctx, { mode: 'remember' })
    expect(h.contextState['active_mode']).toBe('remember')
  })

  it('cycles active_mode auto -> compare -> scan -> remember -> auto via cycle_mode', async () => {
    expect(h.contextState['active_mode']).toBe('auto')
    const c1 = await cycleMode.execute(h.ctx, {})
    expect((c1.result as { active_mode: string }).active_mode).toBe('compare')
    expect(
      (resolveLens({ db: h.db, params: {}, context: h.contextState })['mode'] as Record<string, unknown>)['compact_chip_label'],
    ).toBe('Mode: Compare ↻')

    const c2 = await cycleMode.execute(h.ctx, {})
    expect((c2.result as { active_mode: string }).active_mode).toBe('scan')
    expect(
      (resolveLens({ db: h.db, params: {}, context: h.contextState })['mode'] as Record<string, unknown>)['compact_chip_label'],
    ).toBe('Mode: Scan ↻')

    const c3 = await cycleMode.execute(h.ctx, {})
    expect((c3.result as { active_mode: string }).active_mode).toBe('remember')
    expect(
      (resolveLens({ db: h.db, params: {}, context: h.contextState })['mode'] as Record<string, unknown>)['compact_chip_label'],
    ).toBe('Mode: Save ↻')

    const c4 = await cycleMode.execute(h.ctx, {})
    expect((c4.result as { active_mode: string }).active_mode).toBe('auto')
    expect(
      (resolveLens({ db: h.db, params: {}, context: h.contextState })['mode'] as Record<string, unknown>)['compact_chip_label'],
    ).toBe('Mode: Auto ↻')
  })

  it('looks up barcodes via Open Food Facts, scores against rules, and adjusts portions live', async () => {
    // Without http capability, returns clean error
    const noHttp = await lookupBarcode.execute(h.ctx, { barcode: '0036632026996' })
    expect(noHttp.result).toBeNull()
    expect(noHttp.error).toContain('http capability')

    // With mocked http capability
    const mockHttp: HttpClient = {
      fetch: async () =>
        new Response(
          JSON.stringify({
            status: 1,
            code: '0036632026996',
            product: {
              product_name: 'Greek Yogurt 2%',
              brands: 'Fage',
              nutriscore_grade: 'a',
              nova_group: 1,
              serving_size: '170g',
              nutriments: {
                'energy-kcal_100g': 73,
                'proteins_100g': 10,
                'sugars_100g': 3,
                'energy-kcal_serving': 140,
                'proteins_serving': 15,
              },
              image_front_small_url: 'https://images.openfoodfacts.org/yogurt.jpg',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
    }

    const h2 = createHarness(mockHttp)
    try {
      await addRule.execute(h2.ctx, {
        category: 'diet',
        label: 'High protein snack',
        rule_text: 'At least 12g protein and under 200 kcal',
      })

      const res = await lookupBarcode.execute(h2.ctx, { barcode: '0036632026996' })
      expect(res.error).toBeUndefined()
      const payload = res.result as {
        saved_capture_id: string
        fit_score: number
        grade: string
        action_label: string
      }
      expect(payload.saved_capture_id).toBeTruthy()
      expect(payload.fit_score).toBeGreaterThanOrEqual(85)
      expect(payload.grade).toBe('A')
      expect(payload.action_label).toBe('Log 140 kcal')

      // Cal AI quick portion adjust: 0.5x -> 70 kcal, 1.5x -> 210 kcal
      const half = await adjustPortion.execute(h2.ctx, {
        id: payload.saved_capture_id,
        multiplier: 0.5,
      })
      expect((half.result as { calories: number; action_label: string }).calories).toBe(70)
      expect((half.result as { action_label: string }).action_label).toBe('Log 70 kcal')

      const oneHalf = await adjustPortion.execute(h2.ctx, {
        id: payload.saved_capture_id,
        multiplier: 1.5,
      })
      expect((oneHalf.result as { calories: number; action_label: string }).calories).toBe(210)
      expect((oneHalf.result as { action_label: string }).action_label).toBe('Log 210 kcal')

      const lensView = resolveLens({ db: h2.db, params: {}, context: h2.contextState })
      const latest = lensView['latest'] as Record<string, unknown>
      expect(latest['has_score']).toBe(true)
      expect(latest['has_image']).toBe(true)
      expect(latest['show_portion_strip']).toBe(true)
      expect(latest['portion_one_half_selected']).toBe(true)
      expect(latest['route_button_label']).toBe('Log 210 kcal')
    } finally {
      h2.sqlite.close()
    }
  })

  it('saves, queries, pins, routes, and deletes captures with Fit Score fields', async () => {
    const badJson = await saveCapture.execute(h.ctx, {
      mode: 'scan',
      title: 'Bad JSON',
      verdict: 'Oops',
      extracted_json: '{not valid json',
    })
    expect(badJson.result).toBeNull()
    expect(badJson.error).toContain('valid JSON')

    const saved1 = await saveCapture.execute(h.ctx, {
      mode: 'remember',
      title: 'Parking P3 · Row B',
      verdict: 'Level P3 · Row B · near north elevator',
      tags: ' Parking, GARAGE, parking ',
      pinned: true,
      captured_at: '2026-06-01T10:00:00.000Z',
    })
    const id1 = (saved1.result as { id: string }).id
    expect(id1).toBeTruthy()

    const saved2 = await saveCapture.execute(h.ctx, {
      mode: 'compare',
      title: 'Greek Yogurt vs Granola Bar',
      verdict: '140 kcal · 15g P · Skip bar',
      details: 'Plain Greek Yogurt beats Granola Bar on protein and sugar.',
      extracted_json: JSON.stringify({ calories: 140, protein_g: 15 }),
      target_app: 'diet-tracker',
      action_label: 'Log 140 kcal',
      tags: 'snack,protein',
      score: 92,
      pros: ['High protein, fits goal'],
      cons: ['Skip granola bar (18g sugar)'],
      alternative: 'Plain 2% Greek Yogurt',
      base_calories: 140,
      base_protein_g: 15,
      captured_at: '2026-06-01T12:00:00.000Z',
    })
    const id2 = (saved2.result as { id: string }).id

    const parkSearch = await listCaptures.execute(h.ctx, { query: 'garage' })
    const parkList = (parkSearch.result as { captures: Array<{ id: string; tags: string }> }).captures
    expect(parkList).toHaveLength(1)
    expect(parkList[0]?.id).toBe(id1)
    expect(parkList[0]?.tags).toBe('parking,garage')

    const lensBefore = resolveLens({ db: h.db, params: {}, context: h.contextState })
    expect(lensBefore['has_capture']).toBe(true)
    expect(lensBefore['has_pinned']).toBe(true)
    const navDefault = lensBefore['nav'] as Record<string, unknown>
    expect(navDefault['is_detail_view']).toBe(false)
    expect(navDefault['show_open_vault']).toBe(true)
    expect(navDefault['show_back_to_vault']).toBe(false)
    expect(navDefault['vault_chip_label']).toBe('Vault (2) ›')

    // Detail lookup via view_lens({ capture_id: id1 }) opens that exact capture + [‹ Vault] chip
    const lensDetail = resolveLens({ db: h.db, params: { capture_id: id1 }, context: h.contextState })
    const detailNav = lensDetail['nav'] as Record<string, unknown>
    const detailLatest = lensDetail['latest'] as Record<string, unknown>
    expect(detailNav['is_detail_view']).toBe(true)
    expect(detailNav['show_back_to_vault']).toBe(true)
    expect(detailNav['show_open_vault']).toBe(false)
    expect(detailLatest['id']).toBe(id1)
    expect(detailLatest['full_title']).toBe('Parking P3 · Row B')

    const latestBefore = lensBefore['latest'] as Record<string, unknown>
    expect(latestBefore['id']).toBe(id2)
    expect(latestBefore['score_value']).toBe(92)
    expect(latestBefore['grade_label']).toBe('Grade A')
    expect(latestBefore['compact_headline']).toBe('92 · Greek Yogurt (A)')
    expect(latestBefore['pros_line']).toBe('✓ High protein, fits goal')
    expect(latestBefore['cons_line']).toBe('⚠ Skip granola bar (18g sugar)')
    expect(latestBefore['show_portion_strip']).toBe(true)
    const topPinned = lensBefore['top_pinned'] as Record<string, unknown>
    expect(String(topPinned['compact_line'])).toContain('★')
    expect(EMOJI_REGEX.test(String(topPinned['compact_line']))).toBe(false)
    expect(EMOJI_REGEX.test(String(latestBefore['compact_headline']))).toBe(false)
    expect(EMOJI_REGEX.test(String(latestBefore['compact_verdict']))).toBe(false)

    const routedRes = await markRouted.execute(h.ctx, { id: id2 })
    expect(routedRes.error).toBeUndefined()
    const routedPayload = routedRes.result as { routed: boolean; routed_at: string }
    expect(routedPayload.routed).toBe(true)
    expect(Date.parse(routedPayload.routed_at)).not.toBeNaN()

    const lensAfter = resolveLens({ db: h.db, params: {}, context: h.contextState })
    const latestAfter = lensAfter['latest'] as Record<string, unknown>
    expect(latestAfter['routed']).toBe(true)
    expect(latestAfter['show_route_action']).toBe(false)
    expect(latestAfter['show_portion_strip']).toBe(false)

    const pinOn = await togglePin.execute(h.ctx, { id: id2 })
    expect((pinOn.result as { pinned: boolean }).pinned).toBe(true)
    const pinOff = await togglePin.execute(h.ctx, { id: id2 })
    expect((pinOff.result as { pinned: boolean }).pinned).toBe(false)

    const delOk = await deleteCapture.execute(h.ctx, { id: id2 })
    expect((delOk.result as { success: boolean }).success).toBe(true)
    const delMissing = await deleteCapture.execute(h.ctx, { id: id2 })
    expect(delMissing.result).toBeNull()
  })

  it('manages decision rules with stable ordering on toggle and caps compact rules at 3', async () => {
    const r1 = await addRule.execute(h.ctx, {
      category: 'diet',
      label: 'High protein snack',
      rule_text: '>= 12g protein, < 200 kcal',
    })
    const r2 = await addRule.execute(h.ctx, {
      category: 'budget',
      label: 'Lunch under $18',
      rule_text: 'Flag lunches over $18',
    })
    await addRule.execute(h.ctx, {
      category: 'shopping',
      label: 'No polyester',
      rule_text: 'Prefer cotton or wool',
    })
    await addRule.execute(h.ctx, {
      category: 'general',
      label: 'No peanuts',
      rule_text: 'Strict peanut allergy',
    })

    const id1 = (r1.result as { id: string }).id
    const id2 = (r2.result as { id: string }).id

    const beforeOrder = (resolveRules({ db: h.db, params: {} })['rules'] as Array<{ id: string }>).map(
      (r) => r.id,
    )

    // Toggle rule 1 off — row order stays strictly stable
    const toggled1 = await toggleRule.execute(h.ctx, { id: id1 })
    expect((toggled1.result as { active: boolean }).active).toBe(false)
    const afterOrder = (resolveRules({ db: h.db, params: {} })['rules'] as Array<{ id: string }>).map(
      (r) => r.id,
    )
    expect(afterOrder).toEqual(beforeOrder)

    await toggleRule.execute(h.ctx, { id: id1 })
    const toggled = await toggleRule.execute(h.ctx, { id: id2 })
    expect((toggled.result as { active: boolean }).active).toBe(false)

    const activeList = await listRules.execute(h.ctx, { active_only: true })
    expect((activeList.result as { count: number; active_count: number }).count).toBe(3)

    const allResolved = resolveRules({ db: h.db, params: {} })
    expect((allResolved['compact_rules'] as unknown[]).length).toBe(3)
    expect((allResolved['rules'] as unknown[]).length).toBe(4)

    const dietResolved = resolveRules({ db: h.db, params: { category: 'diet' } })
    expect((dietResolved['rules'] as unknown[]).length).toBe(1)

    const del = await deleteRule.execute(h.ctx, { id: id1 })
    expect((del.result as { success: boolean }).success).toBe(true)
    expect((await deleteRule.execute(h.ctx, { id: id1 })).result).toBeNull()
  })

  it('seeds 3 v0.3 demo captures + 2 rules idempotently and enforces vault compact cap <= 4', async () => {
    const first = await seedSampleCaptures.execute(h.ctx, {})
    expect(first.result).toEqual({
      success: true,
      captures_inserted: 3,
      rules_inserted: 2,
      skipped: false,
    })

    const second = await seedSampleCaptures.execute(h.ctx, {})
    expect(second.result).toEqual({
      success: true,
      captures_inserted: 0,
      rules_inserted: 0,
      skipped: true,
    })

    await seedSampleCaptures.execute(h.ctx, { force: true })
    const vaultAll = resolveVault({ db: h.db, params: {} })
    expect((vaultAll['captures'] as unknown[]).length).toBe(6)
    expect((vaultAll['compact_captures'] as unknown[]).length).toBe(4)

    const vaultPinned = resolveVault({ db: h.db, params: { mode_filter: 'pinned' } })
    expect((vaultPinned['captures'] as unknown[]).length).toBe(2)

    const vaultCoffee = resolveVault({ db: h.db, params: { query: 'blue bottle' } })
    expect((vaultCoffee['captures'] as unknown[]).length).toBe(2)
    const firstCoffee = (vaultCoffee['captures'] as Array<Record<string, unknown>>)[0]
    expect(firstCoffee?.['score_badge']).toBe('78 · B')
    for (const row of vaultAll['compact_captures'] as Array<Record<string, unknown>>) {
      expect(EMOJI_REGEX.test(String(row['compact_supporting'] ?? ''))).toBe(false)
    }
  })
})
