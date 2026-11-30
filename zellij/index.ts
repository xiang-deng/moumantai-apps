/**
 * Zellij plugin app — read-only terminal session monitor.
 *
 * Polls `zellij action ...` on the same host; stores state in `cache_panes`.
 * Two faces, each registered once per size class; three tools (list_panes,
 * read_pane, refresh_panes). No HTTP, no mutations. Semantic queries
 * ("anything waiting?") are answered by the chat agent via `read_pane`.
 */
import { defineApp } from '@moumantai/app'

import { config } from './config.ts'
import { context } from './context.ts'
import * as schema from './schema.ts'

import refreshPanes from './refresh-tasks/refresh-panes.ts'

import listPanes from './tools/list-panes.ts'
import readPane from './tools/read-pane.ts'
import refreshPanesTool from './tools/refresh-panes.ts'

import dashboardCompact from './faces/dashboard/dashboard.compact.ts'
import dashboardExpanded from './faces/dashboard/dashboard.expanded.ts'
import paneCompact from './faces/pane/pane.compact.ts'
import paneExpanded from './faces/pane/pane.expanded.ts'

export default defineApp({
  schema,
  // v1's `config` is v2's `settings` — this app's one knob is the zellij
  // binary path, read by both the refresh task and `refresh_panes`.
  settings: config,
  context,
  refreshTasks: [refreshPanes],
  tools: [listPanes, readPane, refreshPanesTool],
  faces: [
    dashboardCompact, dashboardExpanded,
    paneCompact, paneExpanded,
  ],
  skill:
    'You help the user monitor terminal panes running in a local Zellij ' +
    'multiplexer. Use `list_panes` to enumerate panes (each row has a ' +
    'pane_key like "session:terminal_5", a command, cwd, and tail line). ' +
    'Use `read_pane(pane_key)` to fetch the cached viewport text when the ' +
    'user asks "what\'s in pane X?" or "is anything waiting?". You can ' +
    'interpret terminal output yourself — recognize shell prompts, build ' +
    'progress, agent UI patterns (Claude Code, aider, etc.), and exit ' +
    'messages. Call `refresh_panes` only when the user asks for fresh data ' +
    'or the dashboard looks stale. Use `view_pane({pane_key})` to navigate ' +
    'the UI to a specific pane\'s detail view.',
})
