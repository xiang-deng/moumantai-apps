/**
 * Field Lens plugin app — Active POV Vision, Yuka-style Fit Scores, Cal AI quick
 * portion adjustment, Open Food Facts barcode lookup, Visual Memory Vault, and
 * Cross-App Router for Rokid Glasses, Wear OS, Phone, and Web.
 *
 * Three faces (Lens, Vault, Rules), each registered twice (compact + expanded).
 */
import { defineApp } from '@moumantai/app'
import * as schema from './schema.ts'
import { context } from './context.ts'

import setMode from './tools/set-mode.ts'
import cycleMode from './tools/cycle-mode.ts'
import saveCapture from './tools/save-capture.ts'
import listCaptures from './tools/list-captures.ts'
import markRouted from './tools/mark-routed.ts'
import togglePin from './tools/toggle-pin.ts'
import deleteCapture from './tools/delete-capture.ts'
import addRule from './tools/add-rule.ts'
import toggleRule from './tools/toggle-rule.ts'
import deleteRule from './tools/delete-rule.ts'
import listRules from './tools/list-rules.ts'
import seedSampleCaptures from './tools/seed-sample-captures.ts'
import lookupBarcode from './tools/lookup-barcode.ts'
import adjustPortion from './tools/adjust-portion.ts'

import lensCompact from './faces/lens/lens.compact.ts'
import lensExpanded from './faces/lens/lens.expanded.ts'
import vaultCompact from './faces/vault/vault.compact.ts'
import vaultExpanded from './faces/vault/vault.expanded.ts'
import rulesCompact from './faces/rules/rules.compact.ts'
import rulesExpanded from './faces/rules/rules.expanded.ts'

export default defineApp({
  schema,
  context,
  upstream: { maxRequestsPerMinute: 60 },
  tools: [
    setMode,
    cycleMode,
    saveCapture,
    listCaptures,
    markRouted,
    togglePin,
    deleteCapture,
    addRule,
    toggleRule,
    deleteRule,
    listRules,
    seedSampleCaptures,
    lookupBarcode,
    adjustPortion,
  ],
  faces: [
    lensCompact,
    lensExpanded,
    vaultCompact,
    vaultExpanded,
    rulesCompact,
    rulesExpanded,
  ],
  skill:
    'You power Field Lens — active POV vision, Yuka-style personalized Fit Scores, Cal AI portion scaling, Open Food Facts barcode lookup, visual memory vault, and cross-app capture routing for Rokid Glasses, Wear OS, and Phone. ' +
    "Check context.active_mode ('auto' | 'compare' | 'scan' | 'remember'). When active_mode is 'auto' (default), automatically detect intent from the photo or request: multiple items/menu choices -> 'compare', barcode/receipt/nutrition label/whiteboard -> 'scan', parking spot/Wi-Fi/wine/reference -> 'remember'. Call set_mode or cycle_mode when the user asks to change mode. " +
    'When a product barcode (EAN/UPC) is visible or provided, call lookup_barcode FIRST to fetch real nutrition from Open Food Facts API v2 and compute a rule-aware Fit Score automatically. ' +
    'BEFORE judging any photo, snack, meal, menu, receipt, whiteboard, or product: (1) call list_rules (active_only: true) to read the user’s personal decision criteria, AND (2) check relevant live personal state from other installed Moumantai apps when available — diet-tracker daily_summary/get_goal for food, spend-tracker expense_summary for receipts/shopping, and todo query_tasks for whiteboards/action items. ' +
    'ALWAYS persist analyzed captures via save_capture with: a crisp <=80-char HUD verdict tailored for Rokid Glasses, a 0-100 Fit Score + A-E grade whenever evaluating a food/purchase/choice, up to 3 crisp pros and cons bullets, a concise better swap alternative when helpful, confidence (high|medium|low), base_calories + base_protein_g for food captures (so [½×][1×][1.5×] adjust_portion works live), structured extracted_json, concise search tags, and the matching target_app (diet-tracker | spend-tracker | todo | none) + short action_label (e.g. "Log 140 kcal", "Log $6.50", "Add 3 Todos"). Set pinned: true for high-value ephemeral memories like parking spots, gate numbers, or Wi-Fi credentials. ' +
    'When the user confirms logging a capture (e.g. "log it", "add that meal", "save the expense", "add those todos"), execute the matching cross-app mutation tool in diet-tracker, spend-tracker, or todo using the capture’s latest scaled calories/protein or extracted amount AND call mark_routed on the Field Lens capture id. ' +
    'When the user asks visual memory questions (e.g. "where did I park?", "what snack did I pick?", "what was that wine?"), call list_captures FIRST before answering.',
})
