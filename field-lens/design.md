# Field Lens — design

> Design contract for `apps/field-lens/` (`@moumantai-apps/field-lens`).

## Current implementation status (v0.5)

- **Manifest capabilities**: `capabilities: ["http"]` (Open Food Facts v2 zero-API-key barcode nutrition lookup).
- **Modes**: `Auto`, `Compare`, `Scan`, `Save` (`set_mode` / `cycle_mode`).
- **Tools & UI**: Yuka-style Fit Score (`0–100` + letter grade) rendered in `lens`, Cal AI portion scaling via `adjust_portion` (`0.5×`, `1×`, `1.5×`), native modal `lookup_barcode` (`ui: 'direct'`), List ↔ Detail navigation between `vault` and `lens({ capture_id })`, and cross-app routing (`mark_routed`) into `diet-tracker`, `spend-tracker`, or `todo`.

## 1. Product brief

**Field Lens** turns real-world POV captures (snacks, menus, receipts, whiteboards, parking spots, wine bottles) into personalized, glanceable HUD verdicts and lasting searchable visual memory — judged against the user's own decision rules and routed seamlessly into Moumantai's `diet-tracker`, `spend-tracker`, and `todo` apps.

**User stories**

- **US-1 (Mode steering on HUD)**: As a Rokid Glasses / Wear OS / Phone user, I can switch the active lens mode (`Compare`, `Scan`, `Remember`) with a single tap so the AI knows how to analyze my next capture.
- **US-2 (Personalized verdicts)**: As a user, when I capture snacks, receipts, or menus, the AI checks my personal decision rules (plus my live diet/budget/task state in sibling apps) and saves a crisp ≤80-char HUD verdict alongside full phone details.
- **US-3 (One-tap cross-app routing)**: As a user, I can confirm routing a capture into `diet-tracker`, `spend-tracker`, or `todo` and track which captures have already been logged.
- **US-4 (Pinned visual memory & recall)**: As a user, I can pin high-value captures (like my parking spot or Wi-Fi password) to the top of my HUD and search past captures anytime ("where did I park?").
- **US-5 (Personal decision criteria)**: As a user, I can add, toggle, and delete diet/budget/shopping/general decision rules that guide every future capture verdict.

**Non-goals**: Direct camera capture hardware APIs (handled by the client + multimodal chat pipeline), raw image blob storage (structured verdicts + extracted JSON keep memory fast and monochrome-HUD native), automated background polling.

## 2. Data model

### `captures`

| Column                      | Type                           | Notes                                                                    | Justified by |
| --------------------------- | ------------------------------ | ------------------------------------------------------------------------ | ------------ |
| `id`                        | uuid                           | via `...id()`                                                            | —            |
| `mode`                      | text not null                  | `'compare' \| 'scan' \| 'remember'`                                      | US-1, US-2   |
| `title`                     | text not null                  | short 2–5 word label (e.g. `"Greek Yogurt vs Bar"`)                      | US-2, US-4   |
| `verdict`                   | text not null                  | crisp ≤80 char 1–2 line HUD verdict                                      | US-2         |
| `details`                   | text not null                  | multi-line breakdown for expanded Phone/Web view                         | US-2         |
| `extracted_json`            | text nullable                  | structured JSON string (calories, amount, items, location)               | US-2, US-3   |
| `target_app`                | text not null default `'none'` | `'diet-tracker' \| 'spend-tracker' \| 'todo' \| 'none'`                  | US-3         |
| `action_label`              | text nullable                  | short HUD CTA label (e.g. `"Log 140 kcal"`, `"Log $6.50"`)               | US-3         |
| `routed`                    | integer not null default `0`   | `0` = pending, `1` = confirmed routed                                    | US-3         |
| `routed_at`                 | text nullable                  | ISO-8601 timestamp recorded by `mark_routed`                             | US-3         |
| `pinned`                    | integer not null default `0`   | `0` = normal, `1` = pinned to HUD & top of Vault                         | US-4         |
| `tags`                      | text not null default `''`     | comma-separated lowercase tags for search                                | US-4         |
| `captured_at`               | text not null                  | ISO-8601 timestamp of capture                                            | US-2, US-4   |
| `score`                     | integer nullable               | `0..100` personal Yuka-style Fit Score                                   | US-2         |
| `grade`                     | text nullable                  | `'A' \| 'B' \| 'C' \| 'D' \| 'E'` Fit Score grade                        | US-2         |
| `pros_json`                 | text nullable                  | JSON string array of up to 3 `+` bullets                                 | US-2         |
| `cons_json`                 | text nullable                  | JSON string array of up to 3 `⚠` bullets                                 | US-2         |
| `alternative`               | text nullable                  | concise better swap suggestion                                           | US-2         |
| `confidence`                | text not null default `'high'` | `'high' \| 'medium' \| 'low'`                                            | US-2         |
| `portion_multiplier`        | real not null default `1`      | `0.5 \| 1 \| 1.5` Cal AI portion scaling                                 | US-2, US-3   |
| `base_calories`             | real nullable                  | baseline kcal at `1.0×`                                                  | US-2, US-3   |
| `base_protein_g`            | real nullable                  | baseline protein grams at `1.0×`                                         | US-2, US-3   |
| `barcode`                   | text nullable                  | EAN/UPC code from Open Food Facts lookup                                 | US-2         |
| `image_url`                 | text nullable                  | product/capture thumbnail URL for expanded Phone/Web view                | US-2         |
| `created_at` / `updated_at` | text not null                  | via `...timestamps()`                                                    | —            |

### `decision_rules`

| Column                      | Type                         | Notes                                                  | Justified by |
| --------------------------- | ---------------------------- | ------------------------------------------------------ | ------------ |
| `id`                        | uuid                         | via `...id()`                                          | —            |
| `category`                  | text not null                | `'diet' \| 'budget' \| 'shopping' \| 'general'`        | US-5         |
| `label`                     | text not null                | short rule title (e.g. `"High protein snack"`)         | US-5         |
| `rule_text`                 | text not null                | full preference read by the AI before judging captures | US-2, US-5   |
| `active`                    | integer not null default `1` | `1` = active, `0` = paused                             | US-5         |
| `created_at` / `updated_at` | text not null                | via `...timestamps()`                                  | —            |

### Context (`context.ts`)

- `active_mode`: `'auto' | 'compare' | 'scan' | 'remember'` (default `'auto'`). Persisted in app context so both the HUD and the LLM always agree on the user's current lens mode.

## 3. Tool inventory

| Tool                   | Invocation                     | Zod Input                                                                                                                                      | Success Criterion                                                                                 | Story      |
| ---------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------- |
| `set_mode`             | `model: true, ui: 'direct'`    | `{ mode: 'auto'\|'compare'\|'scan'\|'remember' }`                                                                                              | Updates `context.active_mode` and returns `{ success: true, active_mode, label, hint }`           | US-1       |
| `cycle_mode`           | `model: true, ui: 'direct'`    | `{}`                                                                                                                                           | Cycles `'auto' -> 'compare' -> 'scan' -> 'remember' -> 'auto'` in `context.active_mode`          | US-1       |
| `lookup_barcode`       | `model: true, ui: 'direct'`    | `{ barcode, save?, pinned? }`                                                                                                                  | Queries Open Food Facts v2 via `ctx.http`, scores against `decision_rules`, and saves capture     | US-2, US-3 |
| `adjust_portion`       | `model: true, ui: 'direct'`    | `{ id, multiplier?: 0.5\|1\|1.5 }`                                                                                                             | Scales portion (`0.5×`/`1×`/`1.5×`) & updates kcal, protein, verdict, and route CTA                | US-2, US-3 |
| `save_capture`         | `model: true, ui: 'forbidden'` | `{ mode, title, verdict, details?, score?, grade?, pros?, cons?, alternative?, base_calories?, base_protein_g?, barcode?, target_app?, ... }`  | Inserts row in `captures`, returns `{ success: true, capture }`                                   | US-2       |
| `list_captures`        | `model: true, ui: 'forbidden'` | `{ mode?, query?, pinned_only?, unrouted_only?, limit? }`                                                                                      | Returns matching captures `{ count, captures }` ordered by pinned/recency                         | US-4       |
| `mark_routed`          | `model: true, ui: 'direct'`    | `{ id }`                                                                                                                                       | Sets `routed = 1`, `routed_at = now` and returns `{ success: true, id, routed: true, routed_at }` | US-3       |
| `toggle_pin`           | `model: true, ui: 'direct'`    | `{ id }`                                                                                                                                       | Flips `pinned` (`0 <-> 1`) and returns `{ success: true, id, pinned }`                            | US-4       |
| `delete_capture`       | `model: true, ui: 'direct'`    | `{ id }`                                                                                                                                       | Deletes row and returns `{ success: true, id }` (error if missing)                                | US-4       |
| `add_rule`             | `model: true, ui: 'direct'`    | `{ category, label, rule_text, active? }`                                                                                                      | Inserts row in `decision_rules` and returns `{ success: true, rule }`                             | US-5       |
| `toggle_rule`          | `model: true, ui: 'direct'`    | `{ id }`                                                                                                                                       | Flips `active` (`0 <-> 1`) and returns `{ success: true, id, active }`                            | US-5       |
| `delete_rule`          | `model: true, ui: 'direct'`    | `{ id }`                                                                                                                                       | Deletes rule and returns `{ success: true, id }` (error if missing)                               | US-5       |
| `list_rules`           | `model: true, ui: 'forbidden'` | `{ category?, active_only? }`                                                                                                                  | Returns `{ count, active_count, rules }`                                                          | US-2, US-5 |
| `seed_sample_captures` | `model: true, ui: 'direct'`    | `{ force? }`                                                                                                                                   | Inserts 3 office-demo captures (92 & 78 Fit Score + Parking) + 2 starter rules if empty           | US-1..5    |

## 4. Face inventory

### `lens` (position: 0 — default landing & detail view, params: `{ capture_id? }`)

- **Purpose**: Active mode switcher + centered Fit Score hero (`0–100`, grade, pros/cons) + portion scaling (`0.5× / 1× / 1.5×`) + barcode lookup modal + instant route/pin actions + pinned memory recall. Accepts `capture_id` for List ↔ Detail drill-down from `vault`.
- **Resolver output (`lens.resolve.ts`)**:
  - `mode`: `{ active, label, short_label, hint, is_auto, is_compare, is_scan, is_remember }`
  - `has_capture`, `is_empty`, `is_detail_view`, `total_captures`, `vault_chip_label`
  - `latest`: `{ id, title, verdict, details, compact_headline, score, has_score, grade, pros_line, cons_line, alternative, portion_label, portion_is_half, portion_is_one, portion_is_one_half, has_macros, macro_summary, target_label, route_button_label, show_route_action, pinned, pin_button_label, image_url, has_image }`
  - `has_pinned`, `top_pinned`, `pinned_items`: `PinnedRow[]`
- **Variants**: `lens.compact.ts`, `lens.expanded.ts`.

### `vault` (position: 1 — Visual Memory Vault)

- **Purpose**: Browse, filter, inspect detail (`view_lens({ capture_id })`), pin, route, and clean up past visual memories.
- **Params**: `mode_filter?: 'all' | 'compare' | 'scan' | 'remember' | 'pinned'`, `query?: string`.
- **Resolver output (`vault.resolve.ts`)**:
  - `summary`: `{ total_count, filtered_count, pinned_count, unrouted_count, headline, filter_*_selected, query_label, has_query }`
  - `compact_captures`: `CaptureRow[]` (capped at 4 items)
  - `captures`: `CaptureRow[]` (up to 30 items)
  - `is_empty`: `boolean`
- **Variants**: `vault.compact.ts`, `vault.expanded.ts`.

### `rules` (position: 2 — Personal Decision Criteria)

- **Purpose**: Manage the active personal diet/budget/shopping/general preferences read by the AI and barcode scorer.
- **Params**: `category?: 'all' | 'diet' | 'budget' | 'shopping' | 'general'`.
- **Resolver output (`rules.resolve.ts`)**:
  - `summary`: `{ total_count, active_count, headline, filter_*_selected }`
  - `compact_rules`: `RuleRow[]` (capped at 3 items)
  - `rules`: `RuleRow[]` (up to 30 items)
  - `is_empty`: `boolean`
- **Variants**: `rules.compact.ts`, `rules.expanded.ts`.

## 5. Size-class plan

| Face    | `compact` (Wear OS & Rokid Glasses HUD)                                                                                                                                                                        | `expanded` (Phone & Web)                                                                                                                                                                          |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lens`  | No TopBar. `[Mode: Auto]` cycle button + concise latest Fit Score (`92 · Greek Yogurt (A)`) & verdict card + 2-action `Row` (`Route` / `Pin`) + 1-line pinned memory (or `[Demo]` empty state).                  | TopBar (`Lens`) → Centered Mode bar (`Auto`, `Compare`, `Scan`, `Save`) + `[Vault (N)]` / `[Barcode]` row → Centered 96dp Fit Score hero card + `[½×][1×][1.5×]` portion row + Route/Pin → Pinned. |
| `vault` | No TopBar. Concise summary + up to 4 recent captures (`listItem` tapping into `view_lens({ capture_id })`).                                                                                                    | TopBar (`Vault`) → Mode/Pinned filter chips + clickable capture rows (`view_lens({ capture_id })`) and empty state.                                                                                |
| `rules` | No TopBar. Summary + up to 3 active rules (`listItem` tapping `toggle_rule`).                                                                                                                                  | TopBar (`Rules`) → `+ Rule` native modal button → Category filter bar → Rule rows with toggle/delete actions.                                                                                      |

## 6. Test plan

- **Tool unit tests** (`tests/field-lens.test.ts` on an in-memory SQLite Drizzle DB):
  - `set_mode` & `cycle_mode`: persists and cycles `active_mode` across all 4 modes (`auto`, `compare`, `scan`, `remember`).
  - `lookup_barcode`: queries Open Food Facts v2 via mocked `ctx.http`, scores against active `decision_rules`, and saves structured capture.
  - `adjust_portion`: scales calories/protein (`0.5×`, `1×`, `1.5×`) and updates verdict + CTA label.
  - `save_capture` & `list_captures`: creates captures, filters by `mode`, `query` (title/verdict/tags), `pinned_only`, `unrouted_only`, and normalizes tags.
  - `mark_routed`: marks capture routed with ISO `routed_at` timestamp; returns clean error on missing id.
  - `toggle_pin` & `delete_capture`: toggles pin state twice; deletes capture and verifies missing-id error.
  - `add_rule`, `toggle_rule`, `delete_rule`, `list_rules`: full CRUD + `active_only` / `category` filtering.
  - `seed_sample_captures`: inserts 3 captures + 2 rules on empty DB, idempotent no-op on second call unless `force: true`.
- **Resolver & face validation tests**:
  - Every face (`lens`, `vault`, `rules`) × both variants (`compact`, `expanded`) passes `enforceFaceValidation` with zero errors.
  - Resolvers are strictly synchronous (not returning a Promise), handle empty DB cleanly with zero `undefined`/`NaN`, and enforce compact caps (`<= 4` vault items, `<= 3` rules).
  - Verify `lens.resolve` reads `context.active_mode`, surfaces latest verdict + extracted JSON summary + pinned memory, and updates cleanly after `mark_routed` and `toggle_pin`.
