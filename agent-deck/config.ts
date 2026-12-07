/**
 * Agent Deck technical settings schema and path resolution (v0.6).
 *
 * Defaults to cross-platform locations under `os.homedir()` so the app works
 * out-of-the-box on Windows, macOS, and Linux.
 */

import os from 'node:os'
import path from 'node:path'
import { z } from 'zod'

export const config = z.object({
  ipc_dir: z.string().default('').describe(
    'Directory for Claude Code file-IPC (pending/, decisions/, events/). ' +
    'Defaults to "~/.moumantai/agent-deck".',
  ),
  claude_dir: z.string().default('').describe(
    'Path to local Claude Code state directory. Defaults to "~/.claude".',
  ),
  session_max_age_hours: z.number().int().positive().default(24).describe(
    'Maximum age in hours for passively discovered Claude Code session logs (default 24).',
  ),
})

export type AgentDeckConfig = z.infer<typeof config>

export interface ResolvedAgentDeckPaths {
  ipcDir: string
  pendingDir: string
  decisionsDir: string
  eventsDir: string
  claudeProjectsDir: string
  sessionMaxAgeMs: number
}

function expandHome(raw: string): string {
  if (raw === '~') return os.homedir()
  if (raw.startsWith('~/') || raw.startsWith('~\\')) {
    return path.join(os.homedir(), raw.slice(2))
  }
  return raw
}

function nonEmptyString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim().length > 0 ? v.trim() : undefined
}

export function resolveAgentDeckPaths(
  settings: Record<string, unknown> | undefined,
): ResolvedAgentDeckPaths {
  const bag = settings ?? {}
  const home = os.homedir()

  const rawIpc =
    nonEmptyString(bag['ipc_dir']) ??
    nonEmptyString(process.env['AGENT_DECK_IPC_DIR'])
  const ipcDir = rawIpc ? expandHome(rawIpc) : path.join(home, '.moumantai', 'agent-deck')

  const rawClaude = nonEmptyString(bag['claude_dir'])
  const claudeBase = rawClaude ? expandHome(rawClaude) : path.join(home, '.claude')

  const rawHours = bag['session_max_age_hours']
  const hours =
    typeof rawHours === 'number' && Number.isFinite(rawHours) && rawHours > 0
      ? rawHours
      : 24

  return {
    ipcDir,
    pendingDir: path.join(ipcDir, 'pending'),
    decisionsDir: path.join(ipcDir, 'decisions'),
    eventsDir: path.join(ipcDir, 'events'),
    claudeProjectsDir: path.join(claudeBase, 'projects'),
    sessionMaxAgeMs: hours * 60 * 60 * 1000,
  }
}
