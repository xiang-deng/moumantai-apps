#!/usr/bin/env node
/**
 * Moumantai Agent Deck — Zero-dependency Claude Code hook bridge (v0.6).
 *
 * Cross-platform (Windows, macOS, Linux). Uses file-IPC under
 * `~/.moumantai/agent-deck/` (override with `AGENT_DECK_IPC_DIR`):
 *
 *   1. `PreToolUse` (`matcher: "AskUserQuestion"`):
 *      Writes `pending/<reqId>.req.json` with `kind: "question"` + structured
 *      options, polls `decisions/<reqId>.res.json`, and prints official Claude
 *      Code PreToolUse JSON with `permissionDecision: "allow"` +
 *      `updatedInput: { questions, answers }` so Phone / Watch / Glasses can
 *      answer Claude's multiple-choice prompts natively.
 *
 *   2. `PermissionRequest`:
 *      Writes `pending/<reqId>.req.json` with `kind: "approval"`, polls
 *      `decisions/<reqId>.res.json`, and prints official `PermissionRequest`
 *      decision JSON (`allow` / `deny`).
 *
 *   3. `Stop` / `Notification`:
 *      Writes `events/<sessionId>.json` so Agent Deck updates session status.
 */

import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const IPC_DIR =
  process.env.AGENT_DECK_IPC_DIR?.trim() ||
  path.join(os.homedir(), '.moumantai', 'agent-deck')
const PENDING_DIR = path.join(IPC_DIR, 'pending')
const DECISIONS_DIR = path.join(IPC_DIR, 'decisions')
const EVENTS_DIR = path.join(IPC_DIR, 'events')

const TIMEOUT_MS = Number(process.env.AGENT_DECK_TIMEOUT_MS || '120000')
const POLL_MS = 250

const HIGH_RISK_RES = [
  /\bgit\s+push\b/i,
  /\bgit\s+reset\s+--hard\b/i,
  /\brm\s+/i,
  /\bsudo\b/i,
  /\.env(\.[a-z0-9_-]+)?\b/i,
  /\bdrop\s+(table|database|schema)\b/i,
  /\bdelete\s+from\b/i,
  /\bchmod\s+777\b/i,
  /\bcurl\b[^|]*\|\s*(ba)?sh\b/i,
  /\bnpm\s+publish\b/i,
]

const LOW_RISK_TOOLS = new Set([
  'Read', 'Glob', 'Grep', 'LS', 'View', 'WebFetch', 'WebSearch',
])

const LOW_RISK_CMDS = [
  /^\s*(npm|pnpm|yarn)\s+(run\s+)?(test|lint|typecheck|build)\b/i,
  /^\s*(npx\s+)?(vitest|jest|pytest|tsc\b.*--noEmit)\b/i,
  /^\s*git\s+(status|diff|log|branch)\b/i,
]

function ellipsize(str, max) {
  const clean = String(str ?? '').replace(/\s+/g, ' ').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max - 1)}…`
}

function repoFromCwd(cwd) {
  const cleaned = String(cwd || '').replace(/[\\/]+$/, '')
  if (!cleaned) return 'workspace'
  const parts = cleaned.split(/[\\/]/)
  return parts[parts.length - 1] || 'workspace'
}

function formatPreview(toolName, toolInput) {
  if (typeof toolInput === 'string') return ellipsize(toolInput, 100) || toolName
  if (toolInput && typeof toolInput === 'object') {
    if (typeof toolInput.command === 'string' && toolInput.command.trim()) {
      return ellipsize(toolInput.command, 100)
    }
    const fp = toolInput.file_path || toolInput.path || toolInput.target_file
    if (typeof fp === 'string' && fp.trim()) {
      return ellipsize(`${toolName}: ${fp.split(/[\\/]/).slice(-2).join('/')}`, 100)
    }
    try {
      return ellipsize(JSON.stringify(toolInput), 100)
    } catch {
      return toolName
    }
  }
  return toolName
}

function classify(toolName, preview) {
  const combined = `${toolName} ${preview}`
  if (HIGH_RISK_RES.some((re) => re.test(combined))) return 'high'
  if (LOW_RISK_TOOLS.has(toolName)) return 'low'
  if (LOW_RISK_CMDS.some((re) => re.test(preview))) return 'low'
  return 'medium'
}

function sanitizeId(raw) {
  return String(raw || 'session').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80)
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const body = JSON.stringify(data, null, 2)
  const tmp = `${filePath}.${process.pid}.tmp`
  try {
    fs.writeFileSync(tmp, body, 'utf8')
    fs.renameSync(tmp, filePath)
  } catch {
    fs.writeFileSync(filePath, body, 'utf8')
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp) } catch {}
  }
}

async function readStdin() {
  const chunks = []
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function cleanupFile(filePath) {
  try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath) } catch {}
}

async function pollDecision(decisionFile, timeoutMs) {
  const deadline = Date.now() + (Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 120000)
  while (Date.now() < deadline) {
    if (fs.existsSync(decisionFile)) {
      try {
        const raw = fs.readFileSync(decisionFile, 'utf8')
        return JSON.parse(raw)
      } catch {
        // file may still be flushing
      }
    }
    await sleep(POLL_MS)
  }
  return null
}

async function main() {
  const payload = await readStdin()
  const toolName = typeof payload.tool_name === 'string' ? payload.tool_name : ''
  const eventName =
    payload.hook_event_name ||
    process.argv[2] ||
    (toolName === 'AskUserQuestion' ? 'PreToolUse' : toolName ? 'PermissionRequest' : 'Notification')

  const sessionId = sanitizeId(payload.session_id || payload.sessionId || 'claude-default')
  const cwd = typeof payload.cwd === 'string' ? payload.cwd : process.cwd()
  const repoName = repoFromCwd(cwd)

  // 1. Stop / Notification events
  if (eventName === 'Stop' || eventName === 'Notification') {
    const eventFile = path.join(EVENTS_DIR, `${sessionId}.json`)
    writeJsonAtomic(eventFile, {
      event: eventName,
      session_id: sessionId,
      provider: 'claude',
      cwd,
      repo_name: repoName,
      message:
        typeof payload.message === 'string'
          ? payload.message
          : eventName === 'Stop'
            ? 'Claude Code finished turn'
            : 'Claude Code needs attention',
      timestamp: new Date().toISOString(),
    })
    return
  }

  const reqId = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`
  const pendingFile = path.join(PENDING_DIR, `${reqId}.req.json`)
  const decisionFile = path.join(DECISIONS_DIR, `${reqId}.res.json`)
  const toolInput = payload.tool_input && typeof payload.tool_input === 'object' ? payload.tool_input : {}

  // 2. PreToolUse: AskUserQuestion -> answerable via Phone / Watch / Glasses!
  if (eventName === 'PreToolUse' && toolName === 'AskUserQuestion') {
    const rawQuestions = Array.isArray(toolInput.questions) ? toolInput.questions : []
    const first = rawQuestions[0]
    if (!first || typeof first.question !== 'string') {
      return // fall through to Claude Code's native terminal UI
    }

    const options = Array.isArray(first.options)
      ? first.options.slice(0, 6).map((o) => ({
          label: ellipsize(String(o.label ?? ''), 140),
          ...(typeof o.description === 'string' && o.description.trim()
            ? { description: ellipsize(o.description, 200) }
            : {}),
        })).filter((o) => o.label.length > 0)
      : []

    writeJsonAtomic(pendingFile, {
      request_id: reqId,
      session_id: sessionId,
      provider: 'claude',
      kind: 'question',
      cwd,
      repo_name: repoName,
      title: ellipsize(first.header || 'Question', 40),
      prompt: ellipsize(first.question, 800),
      options,
      question_id: first.question,
      tool_name: 'AskUserQuestion',
      tool_input: toolInput,
      risk_level: 'low',
      decision_file: decisionFile,
      created_at: new Date().toISOString(),
    })

    const decision = await pollDecision(decisionFile, TIMEOUT_MS)
    cleanupFile(pendingFile)
    cleanupFile(decisionFile)

    if (!decision) {
      // Timeout: exit cleanly with no stdout so Claude falls back to local terminal UI
      return
    }

    if (decision.behavior === 'deny') {
      process.stdout.write(
        `${JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: decision.message || 'Cancelled from Agent Deck',
          },
        })}\n`,
      )
      return
    }

    const chosenText = String(decision.custom || decision.answer || '').trim()
    if (!chosenText) return

    const answers = {}
    for (let i = 0; i < rawQuestions.length; i++) {
      const q = rawQuestions[i]
      if (!q || typeof q.question !== 'string') continue
      answers[q.question] = i === 0
        ? chosenText
        : (Array.isArray(q.options) && q.options[0]?.label) || chosenText
    }

    process.stdout.write(
      `${JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'allow',
          updatedInput: {
            ...toolInput,
            answers,
          },
        },
      })}\n`,
    )
    return
  }

  // 3. PermissionRequest flow
  const effectiveTool = toolName || 'Bash'
  const preview = formatPreview(effectiveTool, toolInput)
  const riskLevel = classify(effectiveTool, preview)
  const riskSummary = ellipsize(
    effectiveTool === 'Bash' ? `Run: ${preview}` : `${effectiveTool}: ${preview}`,
    72,
  )

  writeJsonAtomic(pendingFile, {
    request_id: reqId,
    session_id: sessionId,
    provider: 'claude',
    kind: 'approval',
    cwd,
    repo_name: repoName,
    title: ellipsize(effectiveTool, 32),
    prompt: riskSummary,
    options: [],
    tool_name: effectiveTool,
    tool_input: toolInput,
    command_preview: preview,
    risk_level: riskLevel,
    risk_summary: riskSummary,
    decision_file: decisionFile,
    created_at: new Date().toISOString(),
  })

  const decision = await pollDecision(decisionFile, TIMEOUT_MS)
  cleanupFile(pendingFile)
  cleanupFile(decisionFile)

  if (!decision) {
    // Timeout: exit cleanly so Claude Code falls back to terminal prompt
    return
  }

  const behavior = decision.behavior === 'allow' ? 'allow' : 'deny'
  const message = typeof decision.message === 'string' ? decision.message : undefined
  process.stdout.write(
    `${JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PermissionRequest',
        decision: {
          behavior,
          ...(message ? { message } : {}),
        },
      },
    })}\n`,
  )
}

main().catch(() => {
  // Never crash Claude Code hooks on unexpected IPC errors.
})
