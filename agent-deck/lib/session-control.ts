/**
 * Session follow-up & control helpers for DSH-native bridge, Claude Code CLI,
 * and demo (`sim:*`) sessions.
 */

import { execFile } from 'node:child_process'
import fs from 'node:fs'
import { promisify } from 'node:util'

import { getDshSessionBridge } from './dsh-bridge.ts'
import type { Provider } from './risk.ts'

const execFileAsync = promisify(execFile)
const PROMPT_TIMEOUT_MS = 45_000

export interface SendPromptOptions {
  provider: Provider
  sessionKey: string
  cwd: string
  prompt: string
  signal?: AbortSignal
}

export interface SendPromptResult {
  dispatched: boolean
  simulated: boolean
  reply_summary: string
  error?: string
}

function stripPrefix(sessionKey: string): string {
  const idx = sessionKey.indexOf(':')
  return idx >= 0 ? sessionKey.slice(idx + 1) : sessionKey
}

export async function sendPromptToSession(
  opts: SendPromptOptions,
): Promise<SendPromptResult> {
  // 1. Demo / simulated sessions respond cleanly in-memory
  if (opts.sessionKey.startsWith('sim:') || opts.sessionKey.startsWith('sim-')) {
    return {
      dispatched: true,
      simulated: true,
      reply_summary: `Got it — continuing with: "${opts.prompt.slice(0, 80)}"`,
    }
  }

  const rawSessionId = stripPrefix(opts.sessionKey)

  // 2. DSH-native in-process bridge (`ctx.sessionController.prompt`)
  if (opts.provider === 'dsh' || opts.sessionKey.startsWith('dsh:')) {
    const bridge = getDshSessionBridge()
    if (!bridge) {
      return {
        dispatched: false,
        simulated: false,
        reply_summary: '',
        error: 'DSH session bridge is not active in this runtime.',
      }
    }
    try {
      const res = await bridge.sendFollowUp({
        sessionId: rawSessionId,
        prompt: opts.prompt,
        mode: 'queue',
      })
      return {
        dispatched: res.ok,
        simulated: false,
        reply_summary: res.ok ? `Sent to DSH: "${opts.prompt.slice(0, 72)}"` : '',
        ...(res.ok ? {} : { error: res.message }),
      }
    } catch (err) {
      return {
        dispatched: false,
        simulated: false,
        reply_summary: '',
        error: err instanceof Error ? err.message : String(err),
      }
    }
  }

  // 3. Claude Code headless resume (`claude -p <prompt> --resume <id>`)
  const validCwd = opts.cwd && fs.existsSync(opts.cwd) ? opts.cwd : process.cwd()
  try {
    const { stdout } = await execFileAsync(
      'claude',
      ['-p', opts.prompt, '--resume', rawSessionId, '--output-format', 'json'],
      {
        cwd: validCwd,
        timeout: PROMPT_TIMEOUT_MS,
        maxBuffer: 1024 * 1024,
        windowsHide: true,
        ...(opts.signal ? { signal: opts.signal } : {}),
      },
    )
    const trimmed = stdout.trim()
    try {
      const parsed = JSON.parse(trimmed) as { result?: string; text?: string }
      const text = parsed.result ?? parsed.text ?? trimmed
      return {
        dispatched: true,
        simulated: false,
        reply_summary: text.slice(0, 220) || 'Follow-up delivered to Claude Code.',
      }
    } catch {
      return {
        dispatched: true,
        simulated: false,
        reply_summary: trimmed.slice(0, 220) || 'Follow-up delivered to Claude Code.',
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    return {
      dispatched: false,
      simulated: false,
      reply_summary: '',
      error: `Failed to resume Claude Code session: ${msg}`,
    }
  }
}
