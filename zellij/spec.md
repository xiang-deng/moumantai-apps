# `apps/zellij` — spec

## Purpose

Read-only viewer for a Zellij terminal multiplexer running on the same host
as the Moumantai server. Polls `zellij list-sessions` + `list-panes --json` +
`dump-screen` on an adaptive cadence and serves a Dashboard (all panes,
sectioned by status) and a Pane detail view (one pane's viewport).

## Public API

### Tools

| Name | Params | Returns | Purpose |
|---|---|---|---|
| `list_panes` | — | `{ panes: PaneSummary[], count }` | Slim list for chat queries ("what's running?"). |
| `read_pane` | `pane_key: string` (req) | `{ pane_key, session_name, command, cwd, ..., viewport: string }` | Cached viewport text for the chat agent to interpret. |
| `refresh_panes` | — | `{ ok, total_panes, sessions, zellij_missing, next_run }` | Manual re-poll; shares body with the cron task. |

Plus framework-synthesized:
- `view_dashboard()` — open the Dashboard face.
- `view_pane({ pane_key })` — open the Detail face for one pane.

### Faces

| ID | Position | Variants | Params |
|---|---|---|---|
| `dashboard` | 0 | compact + expanded | — |
| `pane` | 1 | compact + expanded | `{ pane_key: string }` (required) |

### Refresh tasks

- `refresh_panes` — app-level, adaptive cadence (`2s` / `10s` / `60s`).
  `mountedOnly: true` (default), `warmup: true` (default).

### Schema

One table: `cache_panes` (see `schema.ts`).

## Dependencies

- **Zellij CLI** on PATH (or configured via `zellij_binary` in
  `~/.moumantai/apps/zellij/config.json`). Verified compatible with the
  `--short` / `--json` / `--pane-id` flags as of zellij 0.43+.
- Node.js `child_process.execFile` (no shell, no shell injection risk).
- Drizzle ORM `better-sqlite3` (provided by the framework).
- `'moumantai'` SDK + `'moumantai/ui'` components (provided by the workspace).

## Constraints

- **Same-host only**. Moumantai server must run on the same machine as
  zellij. No SSH bridging in v1.
- **Read-only**. No `send-keys`, no `close-pane`, no mutations from chat.
- **No pinning / followed-panes**. All panes are shown; curation is in
  zellij itself.
- **Viewport is proportional font, line-by-line**. The TextComponent proto
  has no `font_family` field and the 23-component oneof is locked.
  Whitespace alignment in terminal output won't render correctly until a
  renderer-side `'bodyMonospace'` typography value is added (future
  framework enhancement).
- **No history beyond current viewport** (~5KB, ~50 lines per pane).
- **Pane keys don't survive a zellij restart** — without pinning, there's
  nothing to migrate.

## Example

Happy path on a Linux host with zellij installed:

```bash
# 1. Install the plugin app
task server:cli -- app install ./apps/zellij

# 2. Start zellij with a few representative panes
zellij
  # Inside zellij, create panes:
  #   pane 1: `cargo watch`            → Active
  #   pane 2: `bash` (just idle)       → Quiet (after 30s)
  #   pane 3: `bash -c 'sleep 1 && exit 42'`  → Failed
  #   pane 4: `bash -c 'echo done'`    → Done (exit 0, briefly visible)

# 3. Start the Moumantai server
task server:dev

# 4. Open the web client at the configured URL.
#    Dashboard populates within the first warmup poll (~2s).
#    Tap a card → Pane detail; viewport refreshes every 2s while active.
```

Chat interactions:
```
User:  "What's in my cargo watch pane?"
Agent: (calls list_panes → finds 'session:terminal_2' with command='cargo watch')
       (calls read_pane('session:terminal_2'))
Agent: "Cargo is compiling tokio v1.35.1; it's been running 14m and is
        emitting ~250 lines/min."

User:  "Is anything waiting for me?"
Agent: (calls list_panes, iterates over panes, reads each viewport)
Agent: "No, none of your panes are showing input prompts. Three are running
        commands, one is an idle shell."
```

## Failure-mode contract

| Situation | Behavior |
|---|---|
| `zellij` not on PATH | Refresh task logs once/min, slow-polls at 60s. Dashboard renders empty-state with install hint. Auto-recovers on first successful invocation. |
| No active zellij sessions | Same empty-state path. |
| `list-panes` fails for one session | Skip that session this tick; its panes will be missed, debounce absorbs single-tick anomalies. |
| `dump-screen` fails for one pane (closed mid-poll) | Skip that pane this tick. |
| Detail face opened with stale `pane_key` | Resolver returns empty-state ("Pane closed"); user navigates back. |

## What this plugin does NOT do

(Explicit non-goals — see `design.md` for rationale.)

- No pinning / favorites / watch list.
- No filter chips (session/tab/status).
- No activity feed / event history.
- No push notifications.
- No background LLM parser.
- No mutations.
- No `subscribe` stream / live-tail.
- No multi-host support.
- No ANSI color rendering.
- No monospace rendering (v1 limitation pending framework change).
