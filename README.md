# Moumantai example apps

Reference plugin apps for [Moumantai](https://github.com/xiang-deng/moumantai).
Each app is a self-contained **npm package**: a `package.json#moumantai` manifest,
a Drizzle schema, `defineTool` tools, and `defineFace` faces that render natively
across the PWA, Android, Wear OS, Rokid Glasses, and ESP32 clients. They double as worked
examples for the
[`build-moumantai-app`](https://github.com/xiang-deng/moumantai) authoring workflow.

This repo is consumed as a git submodule of the main Moumantai repo (mounted at
`apps/`), and is also browsable as a catalog (`registry.json`).

## Apps

| id              | package                         | Capabilities     | What it does                                                                                                                                     |
| --------------- | ------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `spend-tracker` | `@moumantai-apps/spend-tracker` | —                | Track daily expenses.                                                                                                                            |
| `diet-tracker`  | `@moumantai-apps/diet-tracker`  | —                | Log meals; today's calories, last 7 days, daily goal progress.                                                                                   |
| `todo`          | `@moumantai-apps/todo`          | —                | Track tasks — today, upcoming, inbox.                                                                                                            |
| `scoreboard`    | `@moumantai-apps/scoreboard`    | `http`, `assets` | Live game scores, schedules, and followed teams across NBA, NFL, NHL, MLB, and Premier League (EPL).                                             |
| `zellij`        | `@moumantai-apps/zellij`        | —                | Read-only viewer for local Zellij terminal sessions — panes, viewport, chat queries.                                                             |
| [`agent-deck`](./agent-deck/README.md) | `@moumantai-apps/agent-deck` | — | Lightweight 2-face session viewer & remote control for DSH and Claude Code — live progress, structured questions, approvals, and follow-ups. |
| `field-lens`    | `@moumantai-apps/field-lens`    | `http`           | Active POV vision, Yuka-style Fit Scorecards, Cal AI portion scaling, Open Food Facts barcode lookup, visual memory vault, and cross-app router. |
| `market-pulse`  | `@moumantai-apps/market-pulse`  | `http`           | Live AI market, portfolio, and catalyst radar for stocks, ETFs, and crypto.                                                                      |

## Install

With a Moumantai host running (see the main repo's README):

```sh
# from a local checkout (dev) — the host keeps a live link to the directory
moumantai app link ./<id>

# or install a copy from a path or git spec, granting what it asks for
moumantai app install ./<id> --approve
moumantai app list
```

An app that requests capabilities lands in `staged` until they are granted:
`moumantai app approve <id>`. Apps requesting permissions here: `scoreboard` (`http` for ESPN public API, `assets` for team logos), `field-lens` (`http` for Open Food Facts barcode lookup), and `market-pulse` (`http` for Yahoo Finance & Alternative.me). For `agent-deck` optional Claude Code hooks (and zero-setup DSH companion bridge), see [`agent-deck/README.md`](./agent-deck/README.md).

## Anatomy of an app

```
<id>/
  package.json          # npm identity + the `moumantai` manifest (id, icon, color, capabilities, sdk)
  index.ts              # `export default defineApp({ schema, tools, faces, skill, … })`
  schema.ts             # Drizzle tables (`id()`, `timestamps()` from '@moumantai/app')
  tools/*.ts            # `defineTool({ name, description, input: z.object({…}), execute })`
  faces/<face>/
    <face>.compact.ts   # `defineFace({ kind: 'compact', … })` — Watch / Rokid Glasses HUD
    <face>.expanded.ts  # `defineFace({ kind: 'expanded', … })` — Phone / Tablet / Web / 320dp HMI
    <face>.parts.ts     # shared component builders
    <face>.resolve.ts   # the resolver both variants share
  drizzle/              # generated migrations (`npm run migrate-gen`)
```

Both size variants of a face are entries in the SAME `faces` array, sharing one
`id` and differing by `kind` — an app is built into one artifact, so a variant is
not a file the host discovers on disk.

`icon` is a [Material Symbols](https://fonts.google.com/icons) name (the wire
contract), never a file path.

## Generating migrations

Edit `schema.ts`, then from the app directory:

```sh
npm install          # drizzle-kit is the app's own devDependency
npm run migrate-gen  # = moumantai app migrate-gen .
```

The new `.sql` and the updated `drizzle/meta/_journal.json` are committed with
the schema change: the host migrates from `drizzle/`, and the journal's hash is
what tells it a migration is needed.

## License

[MIT](./LICENSE) — Copyright (c) 2026 Moumantai contributors.
