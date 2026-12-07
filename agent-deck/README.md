# Agent Deck (`@moumantai-apps/agent-deck`)

Lightweight, glanceable 2-face session viewer and remote controller (**`Sessions` ↔ `Session`**) for **DeepSeek Harness (DSH)** and **Claude Code** across Web PWA, Android Phone, Wear OS Watch, and Rokid Glasses.

![Agent Deck across Desktop PWA, Android Phone, Wear OS Watch, and Rokid Glasses HUD](./preview.png)

## Install

```sh
moumantai app install agent-deck          # from the example catalog
# or from a local checkout:
moumantai app link ./apps/agent-deck
```

Tap **Try Demo** on the empty state (or the top **Demo** chip, which calls `simulate_session`) to preview both Question and Approval flows without waiting for a live coding session.

## DSH Desktop / Web (zero setup)

When Moumantai runs inside DSH Desktop or DSH Web via `@moumantai/dsh-companion`, `mmt-dsh-session-bridge` connects automatically in-process. Live DSH coding sessions, progress steps, `ask_user_question` vertical option cards, tool approvals, follow-up prompts, and turn cancellation stay synced with DSH Desktop/Web — whichever human responds first wins.

## Claude Code (passive discovery + optional hooks)

1. **Passive transcript discovery (zero setup):** Agent Deck automatically tails `~/.claude/projects/*/*.jsonl` to show active/recent sessions, recent tool steps, and Q&A turns.
2. **Interactive questions & tool approvals (optional hooks):** Add `scripts/claude-hook.mjs` to `~/.claude/settings.json` to answer `AskUserQuestion` prompts and Approve/Deny blocked tools remotely from your Phone, Watch, or Glasses:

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

Optional environment variables supported by `scripts/claude-hook.mjs` and the app's settings:

- `AGENT_DECK_IPC_DIR`: override the local hook IPC directory (defaults under the user home).
- `AGENT_DECK_TIMEOUT_MS`: override how long the hook blocks waiting for a remote reply before timing out.

Follow-up prompts from Agent Deck resume Claude Code sessions via `claude -p <prompt> --resume <id>`.
