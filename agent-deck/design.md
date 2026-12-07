# Agent Deck (v0.6) — Clean 2-Face Session Skin for DSH & Claude Code

Agent Deck is a lightweight, glanceable session viewer and remote controller for **DeepSeek Harness (DSH)** and **Claude Code** across **Web PWA**, **Android Phone**, **Wear OS Watch**, and **Rokid Glasses**.

## Architecture

- **DSH-Native Companion Bridge (zero setup)**: When Moumantai runs inside DSH Desktop or DSH Web via `@moumantai/dsh-companion`, `mmt-dsh-session-bridge` (`packages/dsh-companion/src/session-bridge.ts`) exposes live DSH coding sessions, recent tool progress, Q&A turns, structured questions (`ctx.userQuestions` + live `'user-questions/request'` waterfall), approvals (`ctx.approval` + live `'approval/request'` waterfall), follow-up prompts (`ctx.sessionController.prompt`), and turn cancel (`ctx.sessionController.cancel`) directly in-process. Both DSH Desktop UI and Phone/Watch/Glasses stay in sync — whichever human answers first wins.
- **Claude Code External Adapter**:
  - Passive transcript tailing (`~/.claude/projects/*/*.jsonl`) for session progress and Q&A turns.
  - Zero-dependency cross-platform hook script (`scripts/claude-hook.mjs`) supporting:
    - `PreToolUse` (`matcher: "AskUserQuestion"`): answers Claude's multiple-choice prompts natively from Phone, Watch, or Rokid Glasses via `permissionDecision: "allow"` + `updatedInput: { questions, answers }`.
    - `PermissionRequest`: 1-tap Allow/Deny for blocked tool calls.
    - `Stop` / `Notification`: instant status updates.
  - Follow-ups via `claude -p <prompt> --resume <id>`.

### Optional Claude Code Hook Configuration (`~/.claude/settings.json`)

```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "AskUserQuestion",
        "hooks": [
          {
            "type": "command",
            "command": "node /abs/path/to/apps/agent-deck/scripts/claude-hook.mjs"
          }
        ]
      }
    ],
    "PermissionRequest": [
      {
        "matcher": "*",
        "hooks": [
          {
            "type": "command",
            "command": "node /abs/path/to/apps/agent-deck/scripts/claude-hook.mjs"
          }
        ]
      }
    ],
    "Notification": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node /abs/path/to/apps/agent-deck/scripts/claude-hook.mjs"
          }
        ]
      }
    ],
    "Stop": [
      {
        "hooks": [
          {
            "type": "command",
            "command": "node /abs/path/to/apps/agent-deck/scripts/claude-hook.mjs"
          }
        ]
      }
    ]
  }
}
```

## 2 Faces (List ↔ Detail)

1. **`deck` (`Sessions`, position 0)** — Provider filter (`All` / `DSH` / `Claude`), balanced KPI strip, scannable Question cards (preview + choice count opening full `Session` detail so long options are never clipped into horizontal pills), Approval cards (`[Allow] [Deny]`), and Active/Recent sessions.
2. **`session` (`Session`, position 1)** — Full readable agent question/messages (up to 800 chars), **vertical full-width stacked option cards** (up to 6 choices with full titles + descriptions on Phone/PWA and vertical `listItem` rows on Watch/Glasses) + `[Type Custom Answer]` native modal, compact Progress strip, full Q&A Conversation feed, and centered `[Send Follow-Up]` + quick prompts (`Status`, `Run Tests`, `Summarize`).
