/**
 * File-IPC bridge helpers for Claude Code hooks (zero port conflicts; Windows/macOS/Linux safe).
 *
 * Protocol (`~/.moumantai/agent-deck/`):
 *   - Hook writes `pending/<reqId>.req.json` for `PreToolUse:AskUserQuestion` or `PermissionRequest`
 *   - Agent Deck writes `decisions/<reqId>.res.json` on answer / approve / deny
 *   - Hook writes `events/<sessionId>.json` on `Stop` / `Notification`
 */

import fs from 'node:fs'
import path from 'node:path'

import type { QuestionOption } from './risk.ts'

export interface IpcPendingRequest {
  request_id: string
  session_id: string
  provider?: 'claude'
  kind?: 'question' | 'approval'
  cwd?: string
  repo_name?: string
  branch?: string
  title?: string
  prompt?: string
  options?: QuestionOption[]
  question_id?: string
  tool_name: string
  tool_input?: unknown
  command_preview?: string
  risk_level?: 'low' | 'medium' | 'high'
  risk_summary?: string
  decision_file?: string
  created_at?: string
}

export interface IpcDecisionPayload {
  request_id: string
  kind?: 'question' | 'approval'
  behavior: 'allow' | 'deny'
  answer?: string
  custom?: string
  message: string
  decided_at: string
}

export interface IpcEventPayload {
  event: 'Stop' | 'Notification' | string
  session_id: string
  provider?: 'claude'
  cwd?: string
  repo_name?: string
  branch?: string
  message?: string
  timestamp?: string
}

export function writeIpcDecision(opts: {
  ipcFile: string
  requestId: string
  kind?: 'question' | 'approval'
  behavior: 'allow' | 'deny'
  answer?: string
  custom?: string
  message?: string
  pendingFile?: string
}): boolean {
  try {
    const dir = path.dirname(opts.ipcFile)
    fs.mkdirSync(dir, { recursive: true })

    const payload: IpcDecisionPayload = {
      request_id: opts.requestId,
      ...(opts.kind ? { kind: opts.kind } : {}),
      behavior: opts.behavior,
      ...(opts.answer !== undefined ? { answer: opts.answer } : {}),
      ...(opts.custom !== undefined ? { custom: opts.custom } : {}),
      message:
        opts.message && opts.message.trim().length > 0
          ? opts.message.trim()
          : opts.behavior === 'allow'
            ? 'Approved via Agent Deck'
            : 'Denied via Agent Deck',
      decided_at: new Date().toISOString(),
    }

    const body = JSON.stringify(payload, null, 2)
    const tmpFile = `${opts.ipcFile}.${process.pid}.${Date.now()}.tmp`
    try {
      fs.writeFileSync(tmpFile, body, 'utf8')
      fs.renameSync(tmpFile, opts.ipcFile)
    } catch {
      fs.writeFileSync(opts.ipcFile, body, 'utf8')
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile)
      } catch {
        // ignore cleanup error
      }
    }

    if (opts.pendingFile) {
      try {
        if (fs.existsSync(opts.pendingFile)) fs.unlinkSync(opts.pendingFile)
      } catch {
        // non-fatal
      }
    }

    return true
  } catch {
    return false
  }
}

export function pendingPathForDecision(ipcFile: string): string | undefined {
  const fileName = path.basename(ipcFile)
  if (!fileName.endsWith('.res.json')) return undefined
  const reqId = fileName.slice(0, -'.res.json'.length)
  const ipcRoot = path.dirname(path.dirname(ipcFile))
  return path.join(ipcRoot, 'pending', `${reqId}.req.json`)
}
