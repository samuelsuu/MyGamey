# Architecture

## Principles

1. **The database is the referee.** Timing, correctness, scoring, duplicate protection and the state machine all live in PL/pgSQL functions that run as single transactions (`supabase/migrations/20261212000002_game_functions.sql`). The browser never sends a score, a timestamp it expects to be trusted, a correct answer or a player id.
2. **Identity is a secret, not an id.** When a player joins they get 256 bits of randomness. The server stores only its SHA-256 hash, and every player request presents the token as a bearer credential. The same token is what lets a player reconnect.
3. **Realtime carries hints, not data.** Broadcasts say "session X moved to version N". Each client then fetches a snapshot built for its role. Answers can't leak, and duplicate, missed or out-of-order messages don't matter.
4. **Thin routes, fat services, pure engines.** Route handlers validate (Zod), rate-limit and authenticate. Services own data access. Pure modules (`lib/scoring.ts`, `features/color-game/engine.ts`, `lib/leaderboard.ts`) hold the logic and are unit-tested.

## Request flow

```
Phone (player)                       Next.js server                        Postgres (Supabase)
──────────────                       ──────────────                        ───────────────────
POST /api/play/join {pin,name}  ──▶  zod · rate limit (IP, PIN)       ──▶  join_session()            ─┐
◀── {token, sessionId}               token = random(32); store sha256       unique name, capacity       │ realtime.send
                                                                                                         ▼ ("lobby")
GET /api/play/:id/state  ─────────▶  sha256(token) → participant      ──▶  participant_state()
  (Bearer token)                     rate limit                              ├ _sync_session(): close expired
◀── answer-safe snapshot                                                     │   rounds / finish colour games
                                                                             ├ heartbeat (last_seen_at)
POST /api/play/:id/answer ────────▶  validate {roundId, optionIndex}  ──▶  submit_quiz_answer()
◀── {accepted}  (no correctness)     rate limit                              ├ FOR SHARE on round, window check
                                 ──▶ sync_session() (separate tx)            ├ points from immutable snapshot
                                                                             └ UNIQUE(round, participant)

Projector (host)
GET /api/host/sessions/:id/state ─▶  Supabase session cookie (RLS)    ──▶  host_state()  (checks host/admin)
POST …/action {next|close|pause…} ─▶ same                             ──▶  host_*() → notify_session() ─▶ realtime.send("state")
```

## Data model

| Table | Purpose |
|---|---|
| `profiles`, `admin_roles` | Staff accounts. Role is one of `super_admin`, `admin` or `host`. No row means no access. |
| `quiz_categories`, `quizzes`, `quiz_questions`, `quiz_options` | Authoring. `quizzes.scoring` holds the scoring settings as JSON. |
| `game_sessions` | One live game. Holds the PIN, `status` (waiting, active, paused, completed, cancelled), `phase` and `state_version`. |
| `game_participants` | Anonymous players. Holds `token_hash`, `status` and `last_seen_at`. `team_id` is reserved for team games. |
| `game_rounds` | A quiz question as asked, or a color round. Holds an **immutable `question_snapshot`** plus server `started_at`, `ends_at`, `paused_at` and `closed_at`. |
| `participant_answers` | One row per player per round (`UNIQUE`). Points are computed when the answer is accepted. |
| `game_scores` | Running totals per player: score, rank, streak, lives, level. |
| `color_challenges` / `color_submissions` | Challenges issued by the server, with `expected` kept private, plus exactly one resolution per challenge (`UNIQUE`). |
| `game_results` | Final standings, written once when a session completes. Survives later quiz edits. |
| `rate_limits` (unlogged), `app_logs` | Infrastructure. |

PIN uniqueness among live sessions is a **partial unique index**: `(pin) WHERE status IN ('waiting','active','paused')`. A finished session frees its PIN.

## Quiz state machine

```
waiting/lobby ──start──▶ active/question ──(timer | all answered | host "close")──▶ reveal
                               ▲                                                     │
                               └──────────── next ◀── leaderboard ◀──────────────────┘
                                             next on last question ──▶ completed/finished
pause/resume possible during any active phase; end → completed (or cancelled from the lobby)
```

- **Lead-in:** `started_at` is set a few seconds in the future. Phones show "3-2-1" and reject early taps (`round_not_started`).
- **Closing happens exactly once.** `_close_round` runs `UPDATE game_rounds SET closed_at = now() WHERE closed_at IS NULL`, and only the transaction that wins that update applies points. The others do nothing, so a round can't be scored twice even if the host and the timer close it at the same moment.
- **Accepted answers always count.** Submissions take `FOR SHARE` on the round row, and closing needs an exclusive lock on the same row. So closing waits for in-flight answers and scores them, and anything that arrives later sees `closed_at` and gets `round_closed`. Session rows are locked with `FOR NO KEY UPDATE`, which doesn't conflict with foreign-key share locks, so the two can't deadlock.
- **The server decides when time is up, not a browser.** `_sync_session` runs at the start of every snapshot read and closes overdue rounds. As long as any phone or the projector is connected, rounds close within about 1 second of the deadline. The answer check also allows a 400 ms grace for network delay.
- **Pause** stores `paused_at`. **Resume** shifts `started_at` and `ends_at` (and open color challenges) by the time spent paused, so nobody loses time.

## Scoring

Quiz (`quiz_points`, mirrored in `lib/scoring.ts`):

```
correct = round(base × (1 − speed_bonus_ratio × elapsed/limit)) + min(streak,5) × streak_bonus
wrong / no answer = 0
```

With the defaults (`base 1000`, `ratio 0.5`, `streak_bonus 0`), an instant answer scores 1000 and an answer at the buzzer scores 500. Each quiz sets the ratio and streak bonus in the editor, and each question sets its own points (0, 500, 1000 or 2000). Points are applied to scores only when the round closes, so a player's score can't reveal whether they were right before the reveal.

Color (`color_points`):

```
base = memory ? 40 × sequence length : 100 + 10 × (level − 1)
points = round(base × (0.5 + 0.5 × time left fraction) × (1 + 0.1 × min(streak,10)))
```

The database test suite checks that the SQL and TypeScript versions of both formulas give the same results.

## Pick the Color: server-issued challenges

1. A player asks for a challenge (`POST /color/challenge`). The server reads their level, generates the board with `features/color-game/engine.ts` using crypto randomness, and calls `issue_color_challenge`. That function stores `payload` (sent to the phone) and `expected` (never sent).
2. If the player already has a live challenge, **that same challenge** is returned, so they can't keep asking until they get an easy board. An expired one is first recorded as a miss and costs a life.
3. `submit_color_answer` locks the player's score row and then the challenge row, always in that order. It rejects replays (`already_answered`) and other players' challenges, and checks the deadline with 300 ms of grace. It then validates the selection against `expected`, computes points, updates lives, streak and level, and reveals the answer.
4. Level-ups: Reaction and Reverse go up a level every 5 correct answers. Memory goes up after every completed sequence (length is 2 + level). Time limits shrink and boards grow as the level rises. From level 3 the instruction text can be printed in a decoy color (the Stroop effect), and from level 4 Reverse bans two colors.
5. The session ends when the round clock runs out, when every active player is out of lives, or when the host ends it.

Practice mode runs the same engine and scoring entirely in the browser, with no server.

## Realtime and synchronisation

- **Topic:** `game:<sessionId>` (public broadcast).
  - `state` event: sent on phase or status changes, and bumps `state_version`.
  - `lobby` event: sent on joins and leaves. It doesn't touch the session row, so 200 simultaneous joins don't queue up behind one row lock, and players' phones ignore it.
- **Players** (`usePlayerSession`) refetch their snapshot when they:
  - get a hint (with a random 0–450 ms delay so 200 phones don't fire at once),
  - (re)subscribe to the channel,
  - reach a server deadline (just after `ends_at`),
  - regain focus or come back online,
  - or hit the 12–15 s fallback poll, which also serves as the heartbeat.

  Only the response to the most recent request is applied, so a slow old response can't overwrite a newer one.
- **The host** (`useHostSession`) polls every 1.5 s during live play (answer counts, live color rankings) and refetches immediately on any hint.
- **Clock:** every snapshot includes `server_now`. `useServerClock` estimates the offset NTP-style, taking the sample with the smallest round-trip time, and every countdown is drawn on server time.
- **Connection status:** a player counts as connected if `last_seen_at` is within the last 35 s. The heartbeat is throttled to one write per 10 s. When a tab is closed, `navigator.sendBeacon` sends a soft leave so the host sees the disconnect immediately.

Why not Supabase Presence or Postgres Changes? Presence sends every join to every client, which is O(n²) messages for a 200-person room. Postgres Changes would need table reads open to `anon`. Hints plus snapshots keep message volume at O(n) per state change and keep every table closed to anonymous users.

## Security model

| Concern | Control |
|---|---|
| Anonymous access | RLS on every table. `anon` has **no** policies and no execute rights on any game function. Players can only use `/api/play/*`. |
| Player identity | Bearer token (256-bit, stored as a SHA-256 hash). The token must belong to the session in the URL. Token hashes are not readable through the Data API (column grants). |
| Staff access | Supabase Auth plus `admin_roles`. The proxy redirects signed-out users, the layouts check roles, and every host function re-checks `can_manage_session` in the database. |
| Role changes | `set_user_role` / `revoke_user_role`: only super admins can grant admin roles, nobody can change their own role, and the bootstrap function is service-role only. |
| Publishing | A trigger allows only admins to change `is_published`. |
| Writes to game tables | No `INSERT/UPDATE/DELETE` grants for API roles. All writes go through `SECURITY DEFINER` functions with `search_path = ''`. |
| Correct answers | Live answers stay in `game_rounds.question_snapshot`. The player snapshot leaves out `is_correct` until `closed_at` is set. Broadcast payloads are four scalar fields. |
| Abuse | Database-backed rate limits that hold across serverless instances: joins per IP (hashed) and per PIN, answers, color actions, state polling and host actions. Capacity is capped per session. |
| Inputs | Zod validation on every route, plus database CHECK constraints. Display names use a character whitelist, and React escapes everything it renders. |
| Secrets | The service-role key is used only in `server-only` modules, so importing one from client code is a build error. |
| Headers | `nosniff`, `X-Frame-Options: DENY`, a strict referrer policy and a permissions policy. Every API response is `no-store`. |
| Logging | Structured JSON to stdout. Warnings and errors are also saved to `app_logs` and shown on the admin overview. |

## Capacity notes (200+ players)

- Joining takes one insert plus one score row, with no lock on the session row.
- Each answer is one transaction that takes a shared lock on the round row, so many answers run in parallel.
- Each state read is one RPC call that returns one JSON object. Rough load at 200 players:
  - fallback polling: about 15 requests/s in steady state;
  - after a phase change: about 200 requests spread over 450 ms;
  - in the color game: about 1–2 requests/s per active player.
- Realtime messages: one per state change per subscriber.
- Measure your own deployment with `npm run load-test`. On the Supabase free tier, expect to hit the Realtime connection limit (200) first. The app keeps working on polling alone if Realtime is saturated.

## Extending

- **Team competitions:** `game_participants.team_id` already exists. Add a `teams` table and team aggregates in `_rerank` and `_finish_session`.
- **New question types:** add a value to the `question_type` enum, make sure the snapshot builder includes everything the new type needs, and add a branch to `submit_quiz_answer`.
- **New color modes:** add a value to the `color_mode` enum, a generator in `engine.ts`, and a validation branch in `submit_color_answer`.
