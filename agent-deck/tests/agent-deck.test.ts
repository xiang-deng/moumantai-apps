/**
 * Agent Deck v0.6 comprehensive test suite:
 *   1. Face authoring discipline (0 errors & 0 warnings across all 4 faces)
 *   2. DSH-native session bridge sync + answerQuestion + decideApproval + sendFollowUp + cancelSession
 *   3. Claude Code PreToolUse:AskUserQuestion hook end-to-end IPC round-trip
 *   4. Claude Code PermissionRequest hook end-to-end IPC round-trip
 *   5. Claude Code passive JSONL transcript discovery
 *   6. simulate_session + Deck & Session face resolvers (compact & expanded)
 *   7. stop_session & send_prompt
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ToolContext } from '@moumantai/app'
import { enforceFaceValidation } from '@moumantai/app/face-validation'

import appDef from '../index.ts'
import { resolveAgentDeckPaths } from '../config.ts'
import { DSH_SESSION_BRIDGE_SYMBOL, type DshSessionBridge } from '../lib/dsh-bridge.ts'
import { syncAgentDeck } from '../lib/sync-sessions.ts'

import answerQuestionTool from '../tools/answer-question.ts'
import approveRequestTool from '../tools/approve-request.ts'
import denyRequestTool from '../tools/deny-request.ts'
import listSessionsTool from '../tools/list-sessions.ts'
import sendPromptTool from '../tools/send-prompt.ts'
import simulateSessionTool from '../tools/simulate-session.ts'
import stopSessionTool from '../tools/stop-session.ts'

import { resolve as resolveDeck } from '../faces/deck/deck.resolve.ts'
import { resolve as resolveSession } from '../faces/session/session.resolve.ts'

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const HOOK_SCRIPT = path.join(APP_ROOT, 'scripts', 'claude-hook.mjs')
const MIGRATIONS_DIR = path.join(APP_ROOT, 'drizzle')

const tempDirs: string[] = []
function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function createTestDb(): { sqlite: Database.Database; db: BetterSQLite3Database } {
  const sqlite = new Database(':memory:')
  const db = drizzle(sqlite)
  migrate(db, { migrationsFolder: MIGRATIONS_DIR })
  return { sqlite, db }
}

function makeCtx(db: BetterSQLite3Database, settings: Record<string, unknown> = {}): ToolContext {
  return {
    db,
    kv: {
      get: () => undefined,
      set: () => {},
      delete: () => {},
      keys: () => [],
    },
    settings,
    appId: 'agent-deck',
    signal: new AbortController().signal,
  } as unknown as ToolContext
}

afterEach(() => {
  delete (globalThis as Record<PropertyKey, unknown>)[DSH_SESSION_BRIDGE_SYMBOL]
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    try {
      fs.rmSync(dir, { recursive: true, force: true })
    } catch {
      // ignore Windows handle cleanup races
    }
  }
})

describe('Agent Deck v0.6 — 2-face Session Skin', () => {
  it('validates all 4 registered faces with 0 errors and 0 warnings', () => {
    const warnings: string[] = []
    expect(appDef.faces).toHaveLength(4)
    for (const face of appDef.faces) {
      enforceFaceValidation(face, `${face.id}.${face.kind}`, (msg: string) =>
        warnings.push(`${face.id}.${face.kind}: ${msg}`),
      )
    }
    expect(warnings).toEqual([])
  })

  it('seeds demo sessions (DSH Question + Claude Approval) and resolves Deck + Session faces cleanly', async () => {
    const { sqlite, db } = createTestDb()
    const ctx = makeCtx(db)
    try {
      const seeded = await simulateSessionTool.execute(ctx, {})
      expect(seeded.error).toBeUndefined()
      expect((seeded.result as { seeded: boolean }).seeded).toBe(true)

      // Deck resolver (all)
      const deckAll = resolveDeck({ db, params: {}, settings: {} } as never) as Record<string, any>
      expect(deckAll['kpi']).toEqual({ waiting: '2', active: '2', total: '2' })
      expect(deckAll['hero']['has_question']).toBe(true)
      expect(deckAll['question_cards']).toHaveLength(1)
      expect(deckAll['question_cards'][0]['status_label']).toBe('3 choices')
      expect(deckAll['approval_cards']).toHaveLength(1)
      expect(deckAll['sessions_other_compact']).toHaveLength(1)

      // Deck provider filter ('dsh' vs 'claude')
      const deckDsh = resolveDeck({ db, params: { provider: 'dsh' }, settings: {} } as never) as Record<string, any>
      expect(deckDsh['question_cards']).toHaveLength(1)
      expect(deckDsh['approval_cards']).toHaveLength(0)

      // Session detail for DSH Question session (vertical full-width options list)
      const sessionData = resolveSession({
        db,
        params: { session_key: 'sim:dsh-sync' },
        settings: {},
      } as never) as Record<string, any>
      expect(sessionData['question']['has']).toBe(true)
      expect(sessionData['question']['has_options']).toBe(true)
      expect(sessionData['question']['options']).toHaveLength(3)
      expect(sessionData['question']['options'][0]['headline']).toContain('Keep SQLite with local write-through cache')
      expect(sessionData['question']['options'][0]['supporting']).toContain('Zero external setup')
      expect(sessionData['steps']).toHaveLength(3)
      expect(sessionData['turns']).toHaveLength(2)

      // Answer the question by tapping the first vertical option row
      const chosenOption = sessionData['question']['options'][0]['value']
      const ans = await answerQuestionTool.execute(ctx, {
        interaction_id: sessionData['question']['id'],
        answer: chosenOption,
      })
      expect(ans.error).toBeUndefined()

      // Verify question cleared and Q&A conversation updated
      const afterAns = resolveSession({
        db,
        params: { session_key: 'sim:dsh-sync' },
        settings: {},
      } as never) as Record<string, any>
      expect(afterAns['question']['has']).toBe(false)
      expect(afterAns['turns'].some((t: { role: string; text: string }) => t.role === 'user' && t.text.includes('Keep SQLite'))).toBe(true)

      // Send a follow-up prompt
      const follow = await sendPromptTool.execute(ctx, {
        session_key: 'sim:dsh-sync',
        prompt: 'Add a quick healthcheck test too.',
      })
      expect(follow.error).toBeUndefined()

      // Stop session
      const stopped = await stopSessionTool.execute(ctx, { session_key: 'sim:claude-auth' })
      expect(stopped.error).toBeUndefined()
      expect((stopped.result as { closed_interactions: number }).closed_interactions).toBe(1)
    } finally {
      sqlite.close()
    }
  })

  it('syncs live DSH sessions via DshSessionBridge and delivers answers, approvals, follow-ups, and cancel', async () => {
    const { sqlite, db } = createTestDb()
    const tempDir = makeTempDir('agent-deck-dsh-')
    const paths = resolveAgentDeckPaths({ ipc_dir: tempDir, claude_dir: tempDir })

    const answerSpy = vi.fn(async () => ({ ok: true, message: 'Answered in DSH' }))
    const approveSpy = vi.fn(async () => ({ ok: true, message: 'Approved in DSH' }))
    const followSpy = vi.fn(async () => ({ ok: true, message: 'Sent to DSH' }))
    const cancelSpy = vi.fn(async () => ({ ok: true, message: 'Cancelled in DSH' }))

    const mockBridge: DshSessionBridge = {
      available: true,
      listSessions: async () => [
        {
          session_id: 'dsh-42',
          title: 'Rokid HUD Polish',
          repo_name: 'moumantai',
          cwd: '/workspace/moumantai',
          status: 'waiting_question',
          summary: 'Choose target API?',
          last_tool: 'ask_user_question',
          recent_steps: [{ tool: 'edit_file', detail: 'HudScreen.kt', status: 'done' }],
          turns: [
            { role: 'user', text: 'Polish glasses HUD', at: new Date().toISOString() },
            { role: 'agent', text: 'Which API should I wire?', at: new Date().toISOString() },
          ],
          last_assistant_note: 'Which API should I wire?',
          last_activity_at: new Date().toISOString(),
          interactions: [
            {
              interaction_key: 'dsh:q:call-99',
              session_id: 'dsh-42',
              kind: 'question',
              title: 'API',
              prompt: 'Which API should I wire?',
              options: [{ label: 'Bridge' }, { label: 'Hooks' }],
              call_id: 'call-99',
              question_id: 'api_choice',
              risk_level: 'low',
              created_at: new Date().toISOString(),
              source: 'live-waterfall',
            },
          ],
        },
        {
          session_id: 'dsh-43',
          title: 'Deploy Script',
          repo_name: 'infra',
          cwd: '/workspace/infra',
          status: 'waiting_approval',
          summary: 'Run deploy',
          last_tool: 'bash',
          recent_steps: [],
          turns: [],
          last_assistant_note: null,
          last_activity_at: new Date().toISOString(),
          interactions: [
            {
              interaction_key: 'dsh:a:ap-1',
              session_id: 'dsh-43',
              kind: 'approval',
              title: 'bash',
              prompt: 'Run: npm run build',
              options: [],
              tool_name: 'bash',
              risk_level: 'low',
              created_at: new Date().toISOString(),
              source: 'live-waterfall',
            },
          ],
        },
      ],
      answerQuestion: answerSpy,
      decideApproval: approveSpy,
      sendFollowUp: followSpy,
      cancelSession: cancelSpy,
    }

    ;(globalThis as Record<PropertyKey, unknown>)[DSH_SESSION_BRIDGE_SYMBOL] = mockBridge

    try {
      const syncRes = await syncAgentDeck({ db, paths })
      expect(syncRes.dsh_connected).toBe(true)
      expect(syncRes.pending_total).toBe(2)

      const ctx = makeCtx(db)
      const listed = await listSessionsTool.execute(ctx, { provider: 'dsh' })
      const pending = (listed.result as { pending_interactions: Array<{ id: string; kind: string }> }).pending_interactions
      const q = pending.find((p) => p.kind === 'question')!
      const a = pending.find((p) => p.kind === 'approval')!

      const ansRes = await answerQuestionTool.execute(ctx, { interaction_id: q.id, answer: 'Bridge' })
      expect(ansRes.error).toBeUndefined()
      expect(answerSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          interactionKey: 'dsh:q:call-99',
          sessionId: 'dsh-42',
          answer: 'Bridge',
          callId: 'call-99',
          questionId: 'api_choice',
        }),
      )

      const appRes = await approveRequestTool.execute(ctx, { request_id: a.id })
      expect(appRes.error).toBeUndefined()
      expect(approveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          interactionKey: 'dsh:a:ap-1',
          sessionId: 'dsh-43',
          allow: true,
        }),
      )

      const fuRes = await sendPromptTool.execute(ctx, {
        session_key: 'dsh:dsh-42',
        prompt: 'Proceed with verification',
      })
      expect(fuRes.error).toBeUndefined()
      expect(followSpy).toHaveBeenCalledWith(
        expect.objectContaining({ sessionId: 'dsh-42', prompt: 'Proceed with verification' }),
      )

      const stopRes = await stopSessionTool.execute(ctx, { session_key: 'dsh:dsh-42' })
      expect(stopRes.error).toBeUndefined()
      expect(cancelSpy).toHaveBeenCalledWith({ sessionId: 'dsh-42' })
    } finally {
      sqlite.close()
    }
  })

  it('handles Claude Code PreToolUse:AskUserQuestion hook end-to-end and outputs updatedInput.answers', async () => {
    const { sqlite, db } = createTestDb()
    const ipcDir = makeTempDir('agent-deck-hook-q-')
    const paths = resolveAgentDeckPaths({ ipc_dir: ipcDir, claude_dir: ipcDir })

    const hookPayload = {
      hook_event_name: 'PreToolUse',
      session_id: 'claude-q-1',
      cwd: '/workspace/moumantai',
      tool_name: 'AskUserQuestion',
      tool_input: {
        questions: [
          {
            header: 'Auth',
            question: 'Which auth flow should I implement?',
            options: [
              { label: 'JWT', description: 'Stateless bearer tokens' },
              { label: 'Session Cookie', description: 'HttpOnly server sessions' },
            ],
          },
        ],
      },
    }

    const child = spawn(process.execPath, [HOOK_SCRIPT], {
      env: { ...process.env, AGENT_DECK_IPC_DIR: ipcDir, AGENT_DECK_TIMEOUT_MS: '8000' },
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    child.stdout.on('data', (chunk) => { stdout += String(chunk) })
    child.stdin.end(JSON.stringify(hookPayload))

    try {
      // Wait for pending/*.req.json to appear
      const deadline = Date.now() + 5000
      while (Date.now() < deadline) {
        if (fs.existsSync(paths.pendingDir) && fs.readdirSync(paths.pendingDir).some((f) => f.endsWith('.req.json'))) {
          break
        }
        await new Promise((r) => setTimeout(r, 50))
      }

      const syncRes = await syncAgentDeck({ db, paths })
      expect(syncRes.interactions_discovered).toBe(1)

      const ctx = makeCtx(db)
      const ans = await answerQuestionTool.execute(ctx, { answer: 'JWT' })
      expect(ans.error).toBeUndefined()

      await new Promise<void>((resolve) => child.on('close', () => resolve()))

      const parsed = JSON.parse(stdout.trim())
      expect(parsed).toEqual({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'allow',
          updatedInput: {
            questions: hookPayload.tool_input.questions,
            answers: {
              'Which auth flow should I implement?': 'JWT',
            },
          },
        },
      })
    } finally {
      child.kill()
      sqlite.close()
    }
  })

  it('handles Claude Code PermissionRequest hook end-to-end and outputs deny decision', async () => {
    const { sqlite, db } = createTestDb()
    const ipcDir = makeTempDir('agent-deck-hook-a-')
    const paths = resolveAgentDeckPaths({ ipc_dir: ipcDir, claude_dir: ipcDir })

    const child = spawn(process.execPath, [HOOK_SCRIPT], {
      env: { ...process.env, AGENT_DECK_IPC_DIR: ipcDir, AGENT_DECK_TIMEOUT_MS: '8000' },
      stdio: ['pipe', 'pipe', 'pipe'],
    })

    let stdout = ''
    child.stdout.on('data', (chunk) => { stdout += String(chunk) })
    child.stdin.end(
      JSON.stringify({
        hook_event_name: 'PermissionRequest',
        session_id: 'claude-a-1',
        cwd: '/workspace/moumantai',
        tool_name: 'Bash',
        tool_input: { command: 'git push --force origin main' },
      }),
    )

    try {
      const deadline = Date.now() + 5000
      while (Date.now() < deadline) {
        if (fs.existsSync(paths.pendingDir) && fs.readdirSync(paths.pendingDir).some((f) => f.endsWith('.req.json'))) {
          break
        }
        await new Promise((r) => setTimeout(r, 50))
      }

      const syncRes = await syncAgentDeck({ db, paths })
      expect(syncRes.interactions_discovered).toBe(1)

      const ctx = makeCtx(db)
      const denied = await denyRequestTool.execute(ctx, { reason: 'Never force push main' })
      expect(denied.error).toBeUndefined()

      await new Promise<void>((resolve) => child.on('close', () => resolve()))

      const parsed = JSON.parse(stdout.trim())
      expect(parsed.hookSpecificOutput.hookEventName).toBe('PermissionRequest')
      expect(parsed.hookSpecificOutput.decision.behavior).toBe('deny')
      expect(parsed.hookSpecificOutput.decision.message).toContain('Never force push main')
    } finally {
      child.kill()
      sqlite.close()
    }
  })

  it('passively discovers Claude Code JSONL transcripts with steps and Q&A turns', async () => {
    const { sqlite, db } = createTestDb()
    const tempDir = makeTempDir('agent-deck-jsonl-')
    const projDir = path.join(tempDir, 'projects', 'moumantai')
    fs.mkdirSync(projDir, { recursive: true })

    const lines = [
      JSON.stringify({
        sessionId: 'sess-jsonl-1',
        cwd: '/workspace/moumantai',
        gitBranch: 'feat/rokid-glasses',
        type: 'user',
        message: { role: 'user', content: 'Fix the flaky test in session-bridge' },
        timestamp: new Date().toISOString(),
      }),
      JSON.stringify({
        sessionId: 'sess-jsonl-1',
        type: 'assistant',
        message: {
          role: 'assistant',
          content: [
            { type: 'tool_use', name: 'Edit', input: { file_path: 'packages/dsh-companion/src/session-bridge.ts' } },
            { type: 'text', text: 'Updated ctx.get fallback so Cordis services resolve cleanly.' },
          ],
        },
        timestamp: new Date().toISOString(),
      }),
    ]
    fs.writeFileSync(path.join(projDir, 'sess-jsonl-1.jsonl'), `${lines.join('\n')}\n`, 'utf8')

    try {
      const paths = resolveAgentDeckPaths({ ipc_dir: tempDir, claude_dir: tempDir })
      const res = await syncAgentDeck({ db, paths })
      expect(res.sessions_synced).toBe(1)

      const s = resolveSession({
        db,
        params: { session_key: 'claude:sess-jsonl-1' },
        settings: {},
      } as never) as Record<string, any>
      expect(s['has_session']).toBe(true)
      expect(s['steps']).toHaveLength(1)
      expect(s['turns']).toHaveLength(2)
    } finally {
      sqlite.close()
    }
  })
})
