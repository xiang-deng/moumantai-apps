# Todo — design

> Design contract for `apps/todo/`.

## Product brief

A minimalist todo list: glanceable on a watch, full-featured on a phone.
Core split is **Today / Upcoming / Inbox** — the three-view structure common to
Things 3, Todoist, and TickTick.

**User stories**
- US-1: As a user, I can capture a task quickly (title, optional due date, optional priority) so nothing is forgotten.
- US-2: As a user, I can glance at today to see what I owe myself right now, with a progress ring of how much of today I've knocked out.
- US-3: As a user, I can see what's coming in the next 7 days so I can plan ahead.
- US-4: As a user, I can park unscheduled ideas in an Inbox and schedule them later.
- US-5: As a user, I can mark a task complete (or undo if I misclicked).
- US-6: As a user, I can reschedule or delete a task I no longer need where it is.

**Non-goals**: subtasks, projects/areas grouping, tags, reminders/notifications,
recurring tasks, natural-language date parsing (the LLM handles date language on input),
collaboration. A single flat list — priority + due date is sufficient structure.

## Primary action

Every phone face hosts a top-of-column "Add task" chip wired to `invokeTool('add_task')`
with no args. The framework escalates to chat for the missing required `title`; the user
replies in natural language ("buy milk tomorrow 5pm high"), and the LLM resolves priority
+ due_date and calls `add_task` with typed args.

**Why a top-of-column chip and not `scaffold.fab`**: the framework's chat FAB sits at
`bottom: 16px; right: 16px` (z-index 50); `scaffold.fab` renders at the same anchor
with z-index 5 — they overlap. Plugin apps own the body column, not the corners.
Diet-tracker follows the same convention.

Watch (compact) faces omit the chip entirely. Wrist screens steer via voice/chat, not
on-screen affordances.

## View params and filter chips

Each face declares `params` and gets an auto-synthesized `view_<id>` tool. The filter
chip rail fires `invokeTool('view_<id>', {...})` to update view-state; the LLM can steer
the same params via the same tool ("show me only high priority", "look 30 days ahead").

| Face | Params | Chip rail |
|---|---|---|
| `today` | `priority_filter: 'all'\|'high'` | All · High |
| `upcoming` | `priority_filter: 'all'\|'high'`, `range_days: 7\|14\|30` | All · High · 7 days · 14 days · 30 days |
| `inbox` | `priority_filter: 'all'\|'high'`, `sort: 'priority'\|'newest'` | All · High · Priority · Newest |

Each chip's `selected` prop binds to a resolver-baked `<param>_<value>_selected` boolean,
and its `action` invokes the view tool with the target value.

**Today's filter affects pending only.** The Logbook (Completed today) is a record, not
a queue — never filtered. The Logbook is always visible when ≥1 task was completed today
(see *State × time semantics* in `references/ux.md`).

## Data model

### `tasks`

| Column | Type | Notes | Justified by |
|---|---|---|---|
| id | uuid | auto via `...id()` | — |
| title | text notnull | short label shown in lists | US-1 |
| priority | text notnull default `'medium'` | `'low' \| 'medium' \| 'high'` | US-1 |
| due_date | text nullable | ISO `YYYY-MM-DD`; `null` = inbox (unscheduled) | US-1, US-3, US-4 |
| notes | text nullable | optional longer detail, phone-only | US-1 |
| completed_at | text nullable | ISO timestamp; `null` = incomplete | US-5 |
| created_at / updated_at | via `...timestamps()` | — | — |

One table is deliberate. "Inbox" is not a separate table — it's the query `due_date IS NULL`.
"Today" is `due_date = <today UTC>`. This keeps the query builder boring and correct.

## Tool inventory

### `add_task`
- Purpose: append one task row.
- Params: `title:string(req)`, `priority:string?` (`low|medium|high`, default `medium`), `due_date:string?` (ISO `YYYY-MM-DD`, omit for inbox), `notes:string?`.
- Success: `return { result: { success: true, id: <uuid> } }`; DB state: one new row with `completed_at = null`.
- Failure: `return { result: null, error: '...' }` on empty title or invalid priority.
- Story: US-1, US-4.

### `complete_task`
- Purpose: mark a task completed (set `completed_at` to now ISO).
- Params: `id:string(req)`.
- Success: `return { result: { success: true, id } }`; `completed_at` becomes non-null.
- Failure: `{ result: null, error: 'Task not found' }` when id doesn't exist.
- Story: US-5.

### `uncomplete_task`
- Purpose: undo a completion (clear `completed_at`).
- Params: `id:string(req)`.
- Success: `return { result: { success: true, id } }`; `completed_at` becomes null.
- Failure: `{ result: null, error: 'Task not found' }`.
- Story: US-5.

### `delete_task`
- Purpose: remove a task row.
- Params: `id:string(req)`.
- Success: `return { result: { success: true, id } }`; row is gone.
- Failure: `{ result: null, error: 'Task not found' }`.
- Story: US-6.

### `reschedule_task`
- Purpose: change or clear the due date (clear = move to inbox).
- Params: `id:string(req)`, `due_date:string?` (ISO; omit/empty to move to inbox).
- Success: `return { result: { success: true, id, due_date } }` (echoes new value, may be null).
- Failure: `{ result: null, error: 'Task not found' }`.
- Story: US-3, US-4, US-6.

### `query_tasks`
- Purpose: list tasks for chat/LLM context (not used by faces — they query Drizzle directly).
- Params: `filter:string?` (`today|upcoming|inbox|completed|all`, default `all`), `limit:number?` (default 20).
- Success: `return { result: { tasks: [{ id, title, priority, due_date, completed_at }] } }`.
- Failure: none expected (empty array is a valid result).
- Story: US-2, US-3, US-4.

## Face inventory

### `today` (position: 0) — primary landing view

**Purpose**: concentrate the user's day — what's left (Pending) and what got done
(Logbook), in one view. Pending uses *plan-date* anchors (`due_date`); Logbook uses
*activity-date* anchors (`completed_at`). Both always visible — see the **State × time
semantics** rule in `references/ux.md` for the underlying principle.

**Phone hero**: dense stat line `<n> to do · <m> overdue · <k> done today`, each
span hidden when zero. When pending = 0, the stat line collapses and a celebration
block (`All clear for today` + optional `<k> done today`) takes its place.

**Watch hero**: circular progress ring with OVERDUE / ALL CLEAR pill overlays + a
one-line `watch_headline`. Watch keeps the ring because circular progress is the
most glanceable hero on a small screen.

**Resolver output shape (the contract):**
```ts
{
  summary: {
    date: string,                          // "2026-05-07" (UTC)
    weekday_date_label: string,            // "Tuesday, May 7"
    // Counts
    pending_today_count: number,           // due_date = today AND completed_at IS NULL
    overdue_count: number,                 // due_date < today AND completed_at IS NULL
    completed_today_count: number,         // ANY task with completed_at falling on today UTC
    // Phone stat line — three spans, each gated by show_stat_*
    stat_pending_text, stat_overdue_text, stat_done_text: string,
    show_stat_pending, show_stat_overdue, show_stat_done: boolean,
    show_stat_line: boolean,               // false when pending=0 (celebration takes over)
    // Phone empty-state celebration
    show_celebration: boolean,
    celebration_headline: string,          // "All clear for today"
    celebration_done_text: string,         // "2 done today" or ""
    show_celebration_done: boolean,
    // Watch ring (compact-only consumers)
    ring_label, ring_sublabel: string,
    percent_complete: number,              // plan-date metric: completed-from-plan / scheduled-today
    watch_headline: string,                // "1 to do" / "Plan clear" / "Nothing today"
    show_overdue_pill, show_clear_pill: boolean,
    overdue_pill_text: string,             // "OVERDUE 3"
    // Section headers — visibility-gated
    show_overdue_section: boolean, overdue_section_label: string,         // "Overdue · 1"
    show_today_section: boolean, today_section_label: string,             // "Today · 2"
    show_completed_section: boolean, completed_section_label: string,     // "Completed today · 2"
    // Filter chip selected-state (pending sections only — Logbook is unfiltered)
    filter_all_selected, filter_high_selected: boolean,
  },
  overdue_tasks: TaskRow[],                // pending, due_date < today; filtered by priority_filter
  today_tasks: TaskRow[],                  // pending, due_date = today; filtered by priority_filter
  completed_today_tasks: TaskRow[],        // ANY completed_at on today UTC; UNFILTERED
}

type TaskRow = {
  id, title, priority,
  has_due_label: boolean,                  // gates the supporting line
  due_label: string,                       // pending: "Overdue · May 6" / ""
                                           // logbook: "May 7" / "May 6" / "Inbox"
  priority_icon, priority_label, priority_chip_label: string,
  priority_is_high: boolean,               // selects the chip's filled visual
  show_priority_chip: boolean,             // hidden for low pending; ALWAYS hidden in Logbook
}
```

**Tap behavior on row checkboxes**: pending rows fire `complete_task(id)`; Logbook
rows fire `uncomplete_task(id)` (the undo affordance).

**Variants:**
- `faces/today/today.ts` — compact (watch/iot-small): ring + status pill overlay + watch_headline. No list, no chip rail, no Add chip — wrist screens are pending-glance only.
- `faces/today/today.expanded.ts` — phone: TopBar → Add-task chip → filter chip rail → date title → stat line OR celebration → Overdue / Today / Completed-today sections of outlined-card rows.

### `upcoming` (position: 1) — the next N days, day-grouped

**Purpose**: glanceable "what's coming." Day-grouped so the eye skims by day, not by row.
The default look-ahead is 7 days (params steer to 14 / 30).

**Resolver output shape:**
```ts
{
  range: {
    start: string,                      // today UTC
    end: string,                        // today + range_days - 1
    days: 7 | 14 | 30,
  },
  summary: {
    total_count: number,                // incomplete tasks in the visible range
    range_label: string,                // "Apr 20 – Apr 26"
    headline: string,                   // "Apr 20 – Apr 26  ·  12 scheduled" / "...Clear week ahead"
    has_tasks: boolean,
    filter_all_selected: boolean,
    filter_high_selected: boolean,
    range_7_selected: boolean,
    range_14_selected: boolean,
    range_30_selected: boolean,
  },
  tasks: TaskRow[],                     // flat; first row of each day carries show_day_header
}

type TaskRow = {
  id, title, priority,
  due_date: string,                     // ISO
  day_label: string,                    // 'Today' | 'Tomorrow' | 'Wed, Apr 23'
  show_day_header: boolean,             // true for the first task of each day group
  day_header_label: string,             // "Wed, Apr 23 · 2"  (or '' when show_day_header=false)
  ...PriorityRowFields,                 // priority_icon / priority_label / priority_chip_label / etc
}
```

**Variants:**
- `faces/upcoming/upcoming.ts` — compact (watch): headline + bare listItem rows with title primary, day_label supporting.
- `faces/upcoming/upcoming.expanded.ts` — phone: TopBar; chip rail; range header; day-grouped outlined-card rows (single list with the per-row `show_day_header` flag rendering inline day headers); FAB.

### `inbox` (position: 2) — unscheduled parking lot

**Purpose**: everything captured without a date. The "someday" pile. The FAB is the
loudest affordance here — Inbox is where capture happens.

**Resolver output shape:**
```ts
{
  summary: {
    total_count: number,                 // incomplete tasks with due_date IS NULL
    headline: string,                    // "5 unscheduled" / "Inbox empty"
    hint: string,                        // "Tap + to capture an idea" / "Tap a row's circle to complete"
    has_tasks: boolean,
    filter_all_selected: boolean,
    filter_high_selected: boolean,
    sort_priority_selected: boolean,
    sort_newest_selected: boolean,
  },
  tasks: TaskRow[],                      // sorted per `sort` param (priority|newest)
}

type TaskRow = {
  id, title, priority,
  ...PriorityRowFields,                  // priority_icon / priority_label / priority_chip_label / etc
}
```

**Variants:**
- `faces/inbox/inbox.ts` — compact (watch): headline + hint + bare listItem rows with leading priority icon and title primary.
- `faces/inbox/inbox.expanded.ts` — phone: TopBar; chip rail; headline + hint; outlined-card rows (no chevron, no lying tap-to-complete on the row itself — checkbox is the unambiguous completion affordance); FAB.

## Size-class plan

| Aspect | Compact (watch / iot-small) | Expanded (phone) |
|---|---|---|
| TopBar | no | yes |
| Spacing | 8 | 16 |
| Padding | 0 | 16 |
| Chip rail | no | yes (filter chips bound to face params) |
| Add affordance | no | top-of-column `chip` "Add task" invoking `add_task` (NOT `scaffold.fab` — collides with chat FAB) |
| Today hero | ring + OVERDUE/ALL CLEAR pill overlay + watch_headline | dense stat line `<n> to do · <m> overdue · <k> done today` (or "All clear" celebration when pending=0) |
| Today layout | hero only — no list, no Logbook | chip rail → date title → stat line/celebration → Overdue / Today / **Completed today** sections of outlined-card rows |
| Upcoming layout | headline + bare `listItem` rows (title primary, day_label supporting) | chip rail → range header → day-grouped outlined-card rows |
| Inbox layout | headline + hint + bare `listItem` rows (priority icon leading + title primary) | chip rail → headline + hint → outlined-card rows |
| Row treatment | bare `listItem` (action: complete_task) | outlined `card` containing `row(checkbox + col(title, sub) + chip)` |
| Priority indicator | leading `icon` (priority_icon) | trailing filter `chip` with `selected: priority_is_high`, hidden for low |

**Medium (hmi-panel)**: falls back to default compact variant — the dashboards this targets already work at 240dp.

## Test plan

Server tests must not import from `apps/` (separate submodule per `agents.md`).
Verification is via server typecheck + manual phone/watch simulator review.

### Manual verification checklist
- **Boot + registration**: app boots, migrates, registers 6 tools + 3 faces.
- **`today` resolver**: seed 1 overdue (high, pending), 2 today (low pending, med pending), 1 completed-today scheduled-today, 1 completed-today scheduled-yesterday (was overdue, completed today), 1 inbox completed today.
  - `overdue_tasks.length === 1`; `today_tasks.length === 2`; `completed_today_tasks.length === 3`.
  - `pending_today_count === 2`, `overdue_count === 1`, `completed_today_count === 3`.
  - Stat line: `stat_pending_text === '2 to do'`, `stat_overdue_text === '1 overdue'`, `stat_done_text === '3 done today'`; `show_stat_line === true`, `show_celebration === false`.
  - Logbook supporting lines: scheduled-today completion → `due_label === 'May DD'`; overdue completion → `due_label === 'May DD-1'`; inbox completion → `due_label === 'Inbox'`.
  - `show_priority_chip` is `false` for every Logbook row.
  - Watch ring math: `percent_complete === Math.round(1/3 * 100)` (1 of 3 scheduled-today completed). `ring_label === '1/3'`. `show_overdue_pill === true`, `overdue_pill_text === 'OVERDUE 1'`.
  - With `params.priority_filter='high'`, pending sections filter to high-priority only; Logbook stays unfiltered.
  - Empty state: with no pending, `show_celebration === true`, `celebration_done_text === '<n> done today'` when there are completions, else empty.
- **`upcoming` resolver**: same seed; `tasks[0].show_day_header === true` for each first-of-day row; `day_header_label` formatted "Wed, Apr 22 · 2"; `summary.range_label === 'Apr DD – Apr DD'`. Switching `params.range_days=14` extends the visible window.
- **`inbox` resolver**: same seed; `summary.headline === '<n> unscheduled'`; `params.sort='newest'` orders by `createdAt desc`.
- **Phone Today**: chip rail (`All` selected) at top; date title; stat line `2 to do · 1 overdue · 3 done today`; "Overdue · 1" / "Today · 2" / "Completed today · 3" sections; Logbook rows show ☑ checkboxes + due-context supporting lines; tap a Logbook ☑ → row moves back to its plan section (uncomplete); tap a pending ◯ → row moves to Logbook.
- **Watch Today**: ring + OVERDUE 1 pill + `2 to do` headline; no list, no chip rail.
