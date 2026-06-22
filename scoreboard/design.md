# Scoreboard — design

> Sports scores viewer using ESPN's unofficial public API. Reference
> implementation for the external-data plugin pattern (`defineRefreshTask`,
> `ctx.http`, `ctx.cacheAsset`, `ctx.staleness`, config + context).

## Product brief

Live scoreboards, schedules, and team-following across the US sports (NHL,
NBA, NFL, MLB) and soccer (FIFA World Cup, MLS), backed by ESPN's unofficial
public API.

Leagues are a **data-driven registry** (`leagues.ts`): each entry is
`{ label, sport, slug }`, so adding a competition (e.g. Premier League =
`{ 'Premier League', 'soccer', 'eng.1' }`) is a one-line edit — the faces,
tools, refresh loop, and param validators all derive from it. Soccer-specific
semantics (draws, count-up clock, halves, stage/round) are isolated in
`sources/espn.ts`, keyed on `sport`, so every soccer competition shares them.

**User stories**
- US-1: As a user, I can see today's games (live + later) and yesterday's
  finals at a glance, filtered to a chosen league (incl. the World Cup).
- US-2: As a user, I can tap a game card to see scores + period/clock +
  records + team stats + last-play, and have it auto-refresh every 5–30s.
- US-3: As a user, I can ask the assistant to follow / unfollow a team,
  and the followed teams render with a star prefix on cards.
- US-4: As a user, I can express a league preference ("I prefer NBA")
  and have it persist via `update_context` so future opens default to it.

**Non-goals**
- Push notifications for game start / score change.
- Live play-by-play scrubbing or boxscore drilldown.
- Multi-league fantasy aggregation.
- Authenticated ESPN+ feeds.

## Data model

Three upstream-mirrored `cache_*` tables (Rule 1: refresh tasks write,
resolvers read) and one user-owned table.

### `cache_games`

| Column | Type | Notes |
|---|---|---|
| `id` | text primary key | ESPN gameId |
| `league` | text notnull | registry key: `'nhl' \| 'nba' \| 'nfl' \| 'mlb' \| 'wc' \| 'mls'` |
| `date` | text notnull | YYYY-MM-DD (UTC slice of `start_time` — see Date bucketing) |
| `status` | text notnull | `'pre' \| 'live' \| 'final' \| 'postponed'` |
| `period` | text | `'1st' \| 'OT' \| '2nd Half'` (display) |
| `clock` | text | `'13:18' \| "61'" \| ''` |
| `home_team_id` / `away_team_id` | text notnull | sport-prefixed id (`soccer-627`); FK conceptually |
| `home_score` / `away_score` | int default 0 | |
| `start_time` | text notnull | ISO 8601 UTC |
| `venue` | text | |
| `round` | text | stage/round, soccer (`'Group F'`, `'Round of 16'`); null for league play |
| `fetched_at` | int notnull | unix seconds |

### `cache_teams`

| Column | Type | Notes |
|---|---|---|
| `id` | text primary key | sport-prefixed ESPN teamId (`hockey-15`, `soccer-627`) — see Team identity |
| `league` | text notnull | registry key (`nhl`…`mls`) |
| `name` | text notnull | "Toronto Maple Leafs" |
| `abbreviation` | text notnull | "TOR" |
| `short_name` | text notnull | "Maple Leafs" |
| `logo_url` | text | `/apps/scoreboard/assets/<hash>.png` (or upstream URL until first cache hit) |
| `primary_color` / `secondary_color` | text | `'#003E7E'` |
| `record` | text | `'9-6-2'` (display string) |
| `fetched_at` | int notnull | |

### `cache_game_detail`

| Column | Type | Notes |
|---|---|---|
| `game_id` | text primary key, FK to `cache_games.id` | |
| `status_detail` | text | "1st Period - 13:18 left" |
| `last_play` | text | "Maple Leafs goal by Matthews (4:32)" |
| `team_stats_json` | text | `{home: TeamStat[], away: TeamStat[]}` |
| `fetched_at` | int notnull | |

### `followed_teams` (user-owned)

| Column | Type | Notes |
|---|---|---|
| `team_id` | text primary key, FK to `cache_teams.id` | |
| `followed_at` | int notnull | unix seconds |

## Team identity (sport-prefixed ids)

ESPN's numeric team-id namespace is scoped to the **sport**, not the league:
id `15` is a different team in hockey/baseball/basketball/football, but within
soccer a club/nation keeps ONE id across every competition (e.g. `20232` is
Inter Miami in MLS, the Champions Cup, …; `627` is Japan in the World Cup and
qualifiers alike). `teamIdFor` therefore prefixes by **sport**
(`${sport}-${rawId}` → `hockey-15`, `soccer-20232`). This keeps the
`cache_teams` PK unique across sports AND lets a followed soccer team span all
its competitions once more soccer leagues are enabled.

> **Migration note for existing installs:** this re-keys teams from the old
> `<league>-<id>` form to `<sport>-<id>`. Stale cached rows + `followed_teams`
> orphan silently. One-time fix: `task server:cli -- app cache-clear scoreboard`,
> then re-follow. No-op on fresh installs.

## Day navigation + windowed refresh

The scoreboard shows **one day at a time**, selected by a relative `dayOffset`
param (0 = today, ±`NAV_WINDOW_DAYS` = ±7). To make every day in range
instantly sliceable without a per-navigation fetch (resolvers never touch the
network — Rule 2), the app-level `refresh_games` task fetches a **rolling
window** per league — `[today−8 … today+8]` (the navigable ±7 plus a 1-day
fetch pad) — in **one ranged ESPN request** (`?dates=START-END`). The resolver
then filters `cache_games` to the selected `date`. Live cadence is keyed on
**today's** games only, so future "pre" games in the window don't force fast
polling. Retention (30d) covers the past window; future rows are never pruned.

## Date bucketing (UTC, intentional)

`date` is the UTC slice of `start_time` (`start_time.slice(0,10)`), the
`dayOffset`→date math is UTC, and the ranged-fetch window is formatted in UTC —
write and read use the **same** convention, so filtering is self-consistent.
Caveat: evening/late kickoffs (common for the World Cup) fall on the next UTC
calendar day, so they can appear under the adjacent day during US evening hours.
This is pre-existing (affects all leagues) and intentionally **not** changed
here; an ET-anchored bucketing pass is a possible follow-up.

## Tool inventory

| Tool | Purpose | Story |
|---|---|---|
| `search_teams` | Resolve user-spoken team name → team_id (substring match on name + short_name + abbreviation). | US-3 |
| `follow_team` | Insert into `followed_teams`. Validates `team_id` exists in `cache_teams`. | US-3 |
| `unfollow_team` | Delete from `followed_teams`. | US-3 |
| `list_followed_teams` | Read followed_teams JOIN cache_teams. | US-3 |
| `refresh_scoreboard` | Manual trigger sharing the body with the `refresh_games` task (re-fetches the current ±7-day window). Counts against the per-app upstream budget. | US-1 |
| `refresh_game_detail` | Manual trigger sharing the body with the game face's refresh. | US-2 |
| `update_context` (synthesized by framework) | Persists user preferences (`default_league`). | US-4 |
| `view_scoreboard`, `view_game`, `view_following` (synthesized by framework per-face) | Steers face params (no mutation). | — |

## Face inventory

### `scoreboard` (position 0)

- Params: `dayOffset` (integer days from today, 0 = today, clamped ±7),
  `league` (registry key: `nhl | nba | nfl | mlb | wc | mls`). Day defaults to
  today; league defaults from `ctx.context.default_league`. Soccer game cards
  show the `round`/stage label (expanded only; omitted on the compact watch card).
- Layout (size-aware controls):
  - **Expanded:** header → **day stepper** (`◀ [day label] ▶` + Today reset;
    arrows are icon-only buttons disabled at the window edge) → league chips →
    sections (Live / Scheduled / Final for the selected day). Rich 3-column game
    card `[logo, abbr+record, score-or-clock, abbr+record, logo]`, star prefix
    for followed teams. Tap → `view_game({game_id, league})`.
  - **Compact:** 2-line header — a **league stepper** (`◀ NHL ▶`, wraps the 6
    leagues) on top, day label + staleness below; day defaults to today (changed
    via chat). Same sections; simplified 2-row card.
- Resolver: `cache_games` left-joined to `cache_teams` (home/away aliases) and
  `followed_teams` (twice), filtered by league + the selected day's exact date.
- Refresh: app-level `refresh_games` task (windowed ±7-day fetch), Profile B
  cadence keyed on today's games (live=10s, kickoff=30s, pregame=5m, today=15m,
  done=1h, idle=2h).

### `game` (position 1)

- Params: `game_id` (required), `league` (required, propagated from
  scoreboard's `view_game` action).
- Layout: status row (pill + label + staleness) → hero card (away |
  center | home with logos + scores + records + league badge) → venue
  → last-play card (live only) → team-stats list → empty state.
- Resolver: `cache_games` joined with team aliases + `cache_game_detail`.
- Refresh: face-bound `refresh: { every: '30s', run }`. Cadence drops to
  5s when status is `live`. Worker is one per distinct (faceId, params)
  across all clients (refresh-scheduler dedup contract). Warmup runs on
  mount so direct navigation populates the row before first render.
- **Soccer note:** the soccer `summary` endpoint returns the same envelope as
  the US sports, so this refresh updates the game row (score/period/clock/round),
  teams, and team stats the same way — soccer's stat set differs (possession,
  shots, cards, offsides) but renders through the generic stats list. The
  summary carries no play-by-play, so `last_play` stays null and the last-play
  card (live-only) simply never appears for soccer.

### `following` (position 2)

- Params: none.
- Layout: header → empty state (conversational hint) → list of team
  cards (`logo + name + record + league chip`); tap navigates to
  `view_scoreboard({league})`.
- Resolver: `followed_teams INNER JOIN cache_teams`, ordered by league
  then name.

## Three-tier data model

| Tier | Storage | Schema | Used for |
|---|---|---|---|
| **config** (technical) | `<home>/apps/scoreboard/config.json` + `.env` | `z.object({})` (empty — ESPN keyless) | Future API key when swapping providers |
| **context** (LLM-visible) | `<home>/apps/scoreboard/context.json` | `default_league` | Resolver default league; LLM steers via `update_context` (day defaults to today) |
| **data** | `<home>/apps/scoreboard/db.sqlite` | 4 Drizzle tables (3 cache_*, 1 user-owned) | Game state, followed teams |

