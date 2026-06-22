# Moumantai example apps

Reference plugin apps for [Moumantai](https://github.com/xiang-deng/moumantai).
Each app is self-contained — schema (Drizzle), tools (`defineTool`), and faces
(`defineFace`) that render natively across the PWA, Android, Wear OS, and ESP32
clients. They double as worked examples for the
[`build-moumantai-app`](https://github.com/xiang-deng/moumantai) authoring workflow.

This repo is consumed as a git submodule of the main Moumantai repo (mounted at
`apps/`), and is also browsable as a standalone app registry (`registry.json`).

## Apps

| id | What it does |
|---|---|
| `spend-tracker` | Track daily expenses. |
| `diet-tracker` | Log meals; today's calories, last 7 days, daily goal progress. |
| `todo` | Track tasks — today, upcoming, inbox. |
| `scoreboard` | Live game scores, schedules, and followed teams across NHL, NBA, NFL, MLB. |
| `zellij` | Read-only viewer for local Zellij terminal sessions — panes, viewport, chat queries. |

## Install

With a Moumantai server set up (see the main repo's `server/README.md`):

```sh
# from a local checkout (dev) — paths resolve from server/, so use ../apps/
task server:cli -- app install ../apps/<id>

# or resolve by id from this registry
task server:cli -- app install <id> --from https://github.com/xiang-deng/moumantai-apps
```

Browse the catalog with `task server:cli -- app list --from <registry-url>`.

## License

[MIT](./LICENSE) — Copyright (c) 2026 Moumantai contributors.
