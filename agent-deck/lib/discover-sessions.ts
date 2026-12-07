/**
 * Local Claude Code session & file-IPC discovery (v0.6).
 *
 * Scans:
 *   1. File-IPC pending questions & approvals (`<ipcDir>/pending/*.req.json`)
 *   2. File-IPC hook events (`<ipcDir>/events/*.json`)
 *   3. Claude Code transcripts (`~/.claude/projects/<proj>/<id>.jsonl`, modified within maxAge)
 *
 * Every scan is non-fatal and bounded to recent tail reads.
 */

import fs from 'node:fs'
import path from 'node:path'

import type { ResolvedAgentDeckPaths } from '../config.ts'
import type { IpcEventPayload, IpcPendingRequest } from './ipc.ts'
import {
  classifyRisk,
  ellipsize,
  formatCommandPreview,
  repoNameFromCwd,
  type ConversationTurn,
  type InteractionKind,
  type Provider,
  type QuestionOption,
  type RiskLevel,
  type SessionStatus,
  type SessionStep,
} from './risk.ts'

export interface DiscoveredSession {
  session_key: string
  provider: Provider
  repo_name: string
  cwd: string
  branch: string
  status: SessionStatus
  summary: string
  last_tool: string
  recent_steps: SessionStep[]
  turns: ConversationTurn[]
  last_assistant_note: string | null
  last_activity_at: string
}

export interface DiscoveredInteraction {
  interaction_key: string
  session_key: string
  provider: Provider
  repo_name: string
  cwd: string
  branch: string
  kind: InteractionKind
  title: string
  prompt: string
  options: QuestionOption[]
  call_id?: string
  question_id?: string
  tool_name: string
  risk_level: RiskLevel
  ipc_file?: string
  created_at: string
}

export interface DiscoveredEvent {
  session_key: string
  provider: Provider
  event: string
  cwd: string
  repo_name: string
  branch: string
  message: string
  timestamp: string
}

export interface DiscoverySnapshot {
  interactions: DiscoveredInteraction[]
  events: DiscoveredEvent[]
  sessions: DiscoveredSession[]
}

const MAX_TAIL_BYTES = 48 * 1024
const MAX_HEAD_BYTES = 8 * 1024
const MAX_SESSION_FILES = 12
const ACTIVE_WINDOW_MS = 2 * 60 * 1000

function readJsonSafe<T>(filePath: string): T | undefined {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as T
  } catch {
    return undefined
  }
}

function readTailText(filePath: string, maxBytes: number): string {
  let fd: number | undefined
  try {
    const size = fs.statSync(filePath).size
    if (size <= 0) return ''
    const len = Math.min(size, maxBytes)
    const offset = size - len
    const buf = Buffer.allocUnsafe(len)
    fd = fs.openSync(filePath, 'r')
    fs.readSync(fd, buf, 0, len, offset)
    const text = buf.toString('utf8')
    if (offset > 0) {
      const nl = text.indexOf('\n')
      return nl >= 0 ? text.slice(nl + 1) : text
    }
    return text
  } catch {
    return ''
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd) } catch {}
    }
  }
}

function readHeadText(filePath: string, maxBytes: number): string {
  let fd: number | undefined
  try {
    const len = Math.min(fs.statSync(filePath).size, maxBytes)
    if (len <= 0) return ''
    const buf = Buffer.allocUnsafe(len)
    fd = fs.openSync(filePath, 'r')
    fs.readSync(fd, buf, 0, len, 0)
    return buf.toString('utf8')
  } catch {
    return ''
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd) } catch {}
    }
  }
}

function listRecentJsonlFiles(
  rootDir: string,
  maxAgeMs: number,
  nowMs: number,
  maxDepth: number,
): Array<{ filePath: string; mtimeMs: number }> {
  const results: Array<{ filePath: string; mtimeMs: number }> = []
  if (!fs.existsSync(rootDir)) return results
  const cutoff = nowMs - maxAgeMs

  function walk(dir: string, depth: number): void {
    if (depth > maxDepth) return
    let entries: fs.Dirent[]
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full, depth + 1)
      } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
        try {
          const stat = fs.statSync(full)
          if (stat.mtimeMs >= cutoff) {
            results.push({ filePath: full, mtimeMs: stat.mtimeMs })
          }
        } catch {
          // ignore race
        }
      }
    }
  }

  walk(rootDir, 0)
  results.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return results.slice(0, MAX_SESSION_FILES)
}

function extractTextFromClaudeContent(content: unknown): string {
  if (typeof content === 'string') return ellipsize(content, 600)
  if (!Array.isArray(content)) return ''
  for (let i = content.length - 1; i >= 0; i--) {
    const block = content[i] as Record<string, unknown> | undefined
    if (!block) continue
    if (block['type'] === 'text' && typeof block['text'] === 'string' && block['text'].trim()) {
      return ellipsize(block['text'], 600)
    }
  }
  return ''
}

function parseClaudeJsonl(
  filePath: string,
  mtimeMs: number,
  nowMs: number,
): DiscoveredSession | undefined {
  const head = readHeadText(filePath, MAX_HEAD_BYTES)
  const tail = readTailText(filePath, MAX_TAIL_BYTES)
  const rawLines = [...head.split(/\r?\n/), ...tail.split(/\r?\n/)]

  let sessionId = path.basename(filePath, '.jsonl')
  let cwd = ''
  let branch = ''
  let lastTool = ''
  let lastText = ''
  let lastAssistantNote: string | null = null
  let lastTsIso = new Date(mtimeMs).toISOString()

  const steps: SessionStep[] = []
  const turns: ConversationTurn[] = []
  const seenTurnKeys = new Set<string>()
  const seenLines = new Set<string>()

  for (const line of rawLines) {
    const trimmed = line.trim()
    if (!trimmed || seenLines.has(trimmed)) continue
    seenLines.add(trimmed)

    let obj: Record<string, unknown>
    try {
      obj = JSON.parse(trimmed) as Record<string, unknown>
    } catch {
      continue
    }

    if (typeof obj['sessionId'] === 'string' && obj['sessionId']) sessionId = obj['sessionId']
    if (typeof obj['cwd'] === 'string' && obj['cwd']) cwd = obj['cwd']
    if (typeof obj['gitBranch'] === 'string' && obj['gitBranch']) branch = obj['gitBranch']
    if (typeof obj['timestamp'] === 'string' && obj['timestamp']) lastTsIso = obj['timestamp']

    const entryType = typeof obj['type'] === 'string' ? obj['type'] : ''
    const message = obj['message'] as Record<string, unknown> | undefined
    const role = typeof message?.['role'] === 'string' ? message['role'] : entryType
    const content = message?.['content'] ?? obj['content']

    if (Array.isArray(content)) {
      for (const rawBlock of content) {
        if (!rawBlock || typeof rawBlock !== 'object') continue
        const block = rawBlock as Record<string, unknown>
        if (block['type'] === 'tool_use') {
          const name = typeof block['name'] === 'string' ? block['name'] : ''
          const input = block['input'] as Record<string, unknown> | undefined
          if (name) {
            lastTool = name
            const detail = formatCommandPreview(name, input ?? {})
            steps.push({ tool: name, detail: ellipsize(detail, 56), status: 'done' })
          }
        }
      }
    }

    const text = extractTextFromClaudeContent(content)
    if (text) {
      lastText = text
      const turnRole: 'user' | 'agent' | null =
        role === 'assistant' ? 'agent' : role === 'user' ? 'user' : null
      if (turnRole) {
        if (turnRole === 'agent') lastAssistantNote = text
        const dedupeKey = `${turnRole}:${text.slice(0, 48)}`
        if (!seenTurnKeys.has(dedupeKey)) {
          seenTurnKeys.add(dedupeKey)
          turns.push({ role: turnRole, text, at: lastTsIso })
        }
      }
    }
  }

  const recentSteps = steps.slice(-6)
  const isActive = nowMs - mtimeMs <= ACTIVE_WINDOW_MS
  if (isActive && recentSteps.length > 0) {
    recentSteps[recentSteps.length - 1]!.status = 'running'
  }

  const repoName = cwd ? repoNameFromCwd(cwd) : path.basename(path.dirname(filePath)) || 'claude'
  const summary =
    lastAssistantNote ||
    lastText ||
    (lastTool ? `Used ${lastTool}` : 'Claude Code session')

  return {
    session_key: `claude:${sessionId}`,
    provider: 'claude',
    repo_name: repoName,
    cwd,
    branch,
    status: isActive ? 'running' : 'idle',
    summary: ellipsize(summary, 84),
    last_tool: lastTool,
    recent_steps: recentSteps,
    turns: turns.slice(-6),
    last_assistant_note: lastAssistantNote ? ellipsize(lastAssistantNote, 180) : null,
    last_activity_at: lastTsIso,
  }
}

export function discoverClaudeSessions(
  paths: ResolvedAgentDeckPaths,
  nowMs = Date.now(),
): DiscoverySnapshot {
  const interactions: DiscoveredInteraction[] = []
  const events: DiscoveredEvent[] = []
  const sessions: DiscoveredSession[] = []

  // 1. Scan IPC pending/*.req.json (both AskUserQuestion and PermissionRequest)
  if (fs.existsSync(paths.pendingDir)) {
    try {
      const files = fs.readdirSync(paths.pendingDir).filter((f) => f.endsWith('.req.json'))
      for (const file of files) {
        const fullPath = path.join(paths.pendingDir, file)
        const payload = readJsonSafe<IpcPendingRequest>(fullPath)
        if (!payload || !payload.request_id) continue

        const sessionId = payload.session_id || 'claude-default'
        const cwd = payload.cwd ?? ''
        const repoName = payload.repo_name || repoNameFromCwd(cwd)
        const kind: InteractionKind = payload.kind === 'question' ? 'question' : 'approval'
        const toolName = payload.tool_name || (kind === 'question' ? 'AskUserQuestion' : 'Bash')
        const preview = payload.command_preview || formatCommandPreview(toolName, payload.tool_input)
        const classified = classifyRisk(toolName, preview)

        const options: QuestionOption[] = Array.isArray(payload.options)
          ? payload.options.slice(0, 6).filter((o) => typeof o?.label === 'string' && o.label.trim().length > 0)
          : []

        const ipcFile =
          payload.decision_file ||
          path.join(paths.decisionsDir, `${payload.request_id}.res.json`)

        interactions.push({
          interaction_key: `ipc:${payload.request_id}`,
          session_key: `claude:${sessionId}`,
          provider: 'claude',
          repo_name: repoName,
          cwd,
          branch: payload.branch ?? '',
          kind,
          title: ellipsize(payload.title || (kind === 'question' ? 'Question' : toolName), 40),
          prompt: ellipsize(payload.prompt || payload.risk_summary || classified.summary, 800),
          options,
          ...(payload.question_id ? { question_id: payload.question_id } : {}),
          tool_name: toolName,
          risk_level: kind === 'question' ? 'low' : (payload.risk_level ?? classified.risk_level),
          ipc_file: ipcFile,
          created_at: payload.created_at || new Date(nowMs).toISOString(),
        })
      }
    } catch {
      // non-fatal
    }
  }

  // 2. Scan IPC events/*.json
  if (fs.existsSync(paths.eventsDir)) {
    try {
      const files = fs.readdirSync(paths.eventsDir).filter((f) => f.endsWith('.json'))
      for (const file of files) {
        const fullPath = path.join(paths.eventsDir, file)
        const payload = readJsonSafe<IpcEventPayload>(fullPath)
        if (!payload || !payload.session_id) continue
        const cwd = payload.cwd ?? ''
        events.push({
          session_key: `claude:${payload.session_id}`,
          provider: 'claude',
          event: payload.event || 'Notification',
          cwd,
          repo_name: payload.repo_name || repoNameFromCwd(cwd),
          branch: payload.branch ?? '',
          message: ellipsize(payload.message || payload.event || 'Session updated', 84),
          timestamp: payload.timestamp || new Date(nowMs).toISOString(),
        })
      }
    } catch {
      // non-fatal
    }
  }

  // 3. Passively scan ~/.claude/projects/*/*.jsonl
  const claudeFiles = listRecentJsonlFiles(paths.claudeProjectsDir, paths.sessionMaxAgeMs, nowMs, 3)
  for (const { filePath, mtimeMs } of claudeFiles) {
    const parsed = parseClaudeJsonl(filePath, mtimeMs, nowMs)
    if (parsed) sessions.push(parsed)
  }

  return { interactions, events, sessions }
}
