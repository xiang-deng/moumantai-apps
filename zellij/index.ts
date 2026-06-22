/**
 * Zellij plugin app — read-only terminal session monitor.
 *
 * Polls `zellij action ...` on the same host; stores state in `cache_panes`.
 * Two faces (Dashboard, Pane), three tools (list_panes, read_pane,
 * refresh_panes). No HTTP, no mutations. Semantic queries ("anything
 * waiting?") are answered by the chat agent via `read_pane`.
 */

import type { AppDefinition } from 'moumantai'
import { resolve } from 'path'
import { fileURLToPath } from 'url'

import { manifest } from './manifest.js'
import { config } from './config.js'
import { context } from './context.js'
import * as schema from './schema.js'

import refreshPanes from './refresh-tasks/refresh-panes.js'

import listPanes from './tools/list-panes.js'
import readPane from './tools/read-pane.js'
import refreshPanesTool from './tools/refresh-panes.js'

import dashboardFace from './faces/dashboard/dashboard.compact.js'
import paneFace from './faces/pane/pane.compact.js'

const __dirname = fileURLToPath(new URL('.', import.meta.url))

export function createZellijDef(): AppDefinition {
  return {
    manifest,
    schema,
    migrationsFolder: resolve(__dirname, 'drizzle'),
    config,
    context,
    refreshTasks: [refreshPanes],
    tools: [listPanes, readPane, refreshPanesTool],
    faces: [dashboardFace, paneFace],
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
  }
}
