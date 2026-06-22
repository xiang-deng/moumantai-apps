# Zellij — design

> Read-only viewer for a local Zellij terminal multiplexer. CLI-driven
> (no HTTP, no upstream API), polling-based, intentionally minimal.

## Product brief

Glance at the panes running in your local Zellij session from a phone, watch,
or web client. See what's active, what's quiet, what failed. Drill into one
pane to see its viewport. Ask the chat agent about pane contents.

**User stories**
- US-1: As a user, I can see all active panes across all zellij sessions on
  this host, grouped by observable status (Failed / Active / Quiet / Done).
- US-2: As a user, I can tap a pane card to see its rendered viewport
  (~50 lines), auto-refreshing every 2s while the pane is producing output.
- US-3: As a user, I can ask the assistant "what's in my dev server pane?"
  or "is anything waiting for me?" — the agent reads the cached viewport
  text via `read_pane` and answers using its own interpretation.
- US-4: As a user on a watch, I can glance at the hero tile and immediately
  see whether anything failed or whether everything is fine.

**Non-goals**
- Mutations: no `send-keys`, no `close-pane`, no `focus-pane` from chat.
- Multi-host / SSH bridging. Server must run on the same host as zellij.
- Pinning / followed-panes. All panes are shown; curation happens in zellij.
- Background LLM parser. Semantic interpretation is on-demand via the agent.
- Push notifications (pending framework primitive).
- Activity feed / event log.
- Monospace viewport rendering. `TextComponent` has no `font_family` field;
  the proto oneof is locked. Proportional font ships; monospace requires a
  renderer-side framework change (`'bodyMonospace'` typography value).

## Architecture

Two faces, one table, three tools, one refresh task.

### Data flow

```
       zellij CLI
           |
    listSessions()
    listPanesJson()        ← refresh-tasks/refresh-panes.ts
    dumpScreen()              (app-level, app-engine-scheduled)
           |
           v
    cache_panes (Drizzle / SQLite)
           |
           v
    dashboard.resolve.ts   ← faces/dashboard (compact + expanded)
    pane.resolve.ts        ← faces/pane (compact + expanded)
           |
           v
       client UI
```

Resolvers never call zellij. The chat agent reads cached viewport text via
`read_pane` on demand — no background LLM, no precomputed labels.

### Data model — `cache_panes`

| Column | Type | Notes |
|---|---|---|
| `pane_key` | text PK | `${session_name}:${pane_id}` |
| `session_name` | text notnull | zellij session token (e.g. `quietly-elegant-mole`) |
| `pane_id` | text notnull | `terminal_<n>` from `list-panes --json` |
| `tab_id` / `tab_name` | text | |
| `command` / `cwd` | text | from `pane_command` / `pane_cwd` |
| `is_focused` / `is_floating` | int 0/1 default 0 | |
| `exited` | int 0/1 default 0 | |
| `exit_status` | int | null until exited |
| `viewport_text` | text | ~5KB cap; plain text (no ANSI) |
| `viewport_hash` | text | sha-256 of viewport_text |
| `last_changed_at` | int notnull | unix sec; bumped when hash changes |
| `output_rate_per_min` | int default 0 | smoothed lines/min over rolling 60s |
| `tail_line` | text | last non-blank visible line |
| `first_seen_at` / `polled_at` | int notnull | |

Indexes on `session_name` and `last_changed_at` (used by resolver sectioning).

**Transient in-memory state** (refresh task module, not DB):
- `missedCount: Map<pane_key, number>` — 2-tick prune debounce.
- `outputRateWindows: Map<pane_key, RateWindow>` — rolling-60s rate samples.

Neither is load-bearing across restarts; both rebuild safely on cold start.

## Faces

### `dashboard` (id=0)

All panes, sectioned by observable status. Empty sections collapse.

- **Expanded** (phone/tablet/web): TopBar + 4 sections (Failed / Active /
  Quiet / Done), each a list of pane cards. Card = status dot + command +
  cwd + tail line + runtime/exit label.
- **Compact** (watch): scrollable list sorted Failed → Active → Quiet → Done.
  Each row is a tappable mini-card (status dot + command + state + tail line).
  A single hero was rejected because "all quiet" gave zero useful info on a
  glance device — the dev wants to see what's actually running.

### `pane` (id=1)

One pane's viewport rendered line-by-line, with a header band showing
status pill + command + cwd + runtime/exit label.

- **Expanded**: TopBar + header row + `list` of one-line text components.
- **Compact** (watch): thin header + last 6 lines from `viewport_lines_compact`.
- Face-bound refresh inline (`refreshSinglePane`); cadence adapts to
  pane state (2s active / 10s quiet / 60s exited).

## Sectioning rules

```
exited && exit_status != 0                      → failed
!exited && (now - last_changed_at) <= 30        → active
!exited && (now - last_changed_at) > 30         → quiet
exited && exit_status == 0 && polled within 1h  → done
exited cleanly more than 1h ago                 → hidden
```

## Cadence

App-level `refresh_panes` task:
- any pane changed in last 30s → `2s`
- all running, none changed in last 30s → `10s`
- all exited / no panes / zellij missing → `60s`

Face-bound `pane.refresh` (per-mount, dedup'd across viewers):
- exited → `60s`
- changed in last 30s → `2s`
- quiet running → `10s`

## Tools

- `list_panes()` — slim list for chat answers.
- `read_pane(pane_key)` — cached viewport text for one pane. Used by the
  chat agent when answering "what's in pane X?" or "is anything waiting?".
- `refresh_panes()` — manual re-poll; shares body with the cron task.

Plus the framework-synthesized:
- `view_dashboard()` — navigate to dashboard.
- `view_pane({pane_key})` — navigate to detail.

## Failure modes

- **zellij binary missing**: `ENOENT` from `execFile` → log once, slow-poll
  at 60s, dashboard shows empty-state with installation hint. Recovers
  automatically on next successful invocation.
- **No active sessions**: `list-sessions --short` returns empty → same
  empty-state path. Treated as "user hasn't started zellij yet."
- **Pane closed mid-poll**: `dump-screen` fails for one pane → skip that
  pane this tick; missed-count debounce (2 ticks) prunes it.
- **Transient zellij hiccup**: missing pane is forgiven for 1 tick; deletion after 2 consecutive misses.
- **Stale pane_key in detail view**: resolver returns `empty: {shown: true,
  message: 'Pane closed.'}` for unknown pane_key.

## Verified constraints

- `zellij action list-panes --json` returns the documented fields
  ([zellij.dev/documentation/cli-actions](https://zellij.dev/documentation/cli-actions)).
- `zellij list-sessions --short` (top-level command) prints one session name
  per line with no formatting (verified against `zellij-utils/src/cli.rs`).
- `zellij action dump-screen --pane-id ID` (no `--full`, no `--ansi`)
  returns plain-text viewport (~50 lines).
- `TextComponent` has no `font_family` field; the 23-component oneof is
  locked. Monospace rendering is not available in this release.

## Out-of-scope

- Mutation tools (`send_keys`, `close_pane`, `focus_pane`).
- `subscribe` stream for live-tail of a hot pane.
- Multi-host config (SSH bridge / `host` param on tools).
- Renderer-side `'bodyMonospace'` typography value for proper terminal
  rendering — a separate framework task.
- Push notifications when a watched pane exits non-zero — pending
  framework primitive.
