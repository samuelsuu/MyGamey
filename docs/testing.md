# Testing

```bash
npm test            # everything (≈7 s)
npm run test:unit   # pure TypeScript logic
npm run test:db     # real SQL migrations in PGlite
npm run verify      # typecheck + lint + tests + production build
```

## How the database tests work

`tests/db/harness.ts` starts **PGlite**, a real PostgreSQL build compiled to WebAssembly, in-process. It then runs every file in `supabase/migrations/` unchanged. A short prelude stands in for the few Supabase platform pieces the migrations depend on:

- the `anon`, `authenticated` and `service_role` roles and their default privileges,
- `auth.users` and `auth.uid()`, driven by `request.jwt.claim.sub` the same way PostgREST sets it,
- `realtime.send()`, which records messages so tests can check what would have been broadcast.

Each test switches role with `SET LOCAL ROLE` inside a transaction. So RLS policies, column grants and function `EXECUTE` privileges are enforced exactly as they would be for the Supabase Data API. No Docker or Supabase CLI is needed.

PGlite has a single connection. Truly parallel transactions are therefore tested against a real deployment with the load test below. The race-safety design (a unique constraint plus the conditional `closed_at` update) is covered in [architecture.md](architecture.md).

## Coverage map

| Requirement | Tests |
|---|---|
| Quiz scoring (formula, speed bonus, streaks, clamping, configurability) | `unit/scoring.test.ts`; SQL ⇄ TS parity in `db/quiz-flow.test.ts` |
| Answer validation (invalid option, wrong round, payload shape) | `db/quiz-flow.test.ts`, `unit/validation.test.ts` |
| Timer expiration (late answers rejected, lazy server-side close) | `db/quiz-flow.test.ts` ("enforces the timer server-side"), `db/color-flow.test.ts` |
| Duplicate submissions and replays | `db/quiz-flow.test.ts`, `db/security.test.ts` (30 players × double submit), `db/color-flow.test.ts` |
| Exactly-once scoring when a round closes | `db/quiz-flow.test.ts` (closed twice), `db/security.test.ts` (sum of scores = sum of answer points) |
| Session creation and state machine | `db/quiz-flow.test.ts` (lobby → question → reveal → leaderboard → next → completed, restart) |
| PIN generation and uniqueness | `db/security.test.ts` (40 live sessions, partial unique index, reuse after completion) |
| Participant reconnection | `db/reconnect.test.ts` (same participant and score after disconnect; heartbeat; explicit leave) |
| Pause / resume fairness | `db/quiz-flow.test.ts` (paused time added back to the deadline) |
| Color game scoring and levels | `unit/color-engine.test.ts`, `unit/scoring.test.ts`, `db/color-flow.test.ts` |
| Color memory sequence validation | `unit/color-engine.test.ts` (`checkMemoryProgress`, `isCorrectSelection`), `db/color-flow.test.ts` |
| Server-issued challenges (no re-rolling, private answers, ownership) | `db/color-flow.test.ts` |
| Leaderboard ranking (ties, movement, gaps, podium) | `unit/leaderboard.test.ts`, final standings in `db/quiz-flow.test.ts` |
| Authorization (roles, host isolation, publishing, role escalation) | `db/security.test.ts`, `db/quiz-flow.test.ts` |
| Database security (RLS for anon, column grants, function privileges, no direct writes) | `db/security.test.ts` |
| Rate limiting | `db/security.test.ts` |
| Every database error code has a user-facing message | `unit/validation.test.ts` (scans the migrations) |
| Multiple simulated participants | `db/quiz-flow.test.ts` (4 players), `db/security.test.ts` (30 players), `scripts/load-test.ts` (N players over HTTP) |

## Load and multiplayer testing against a deployment

```bash
# 1. As a host, open a lobby (quiz or color) on staging and note the PIN.
# 2. In another terminal:
npm run load-test -- --url https://staging.example.org --pin 482917 --players 200
# 3. Start the game from the host screen and play it through. Ctrl+C prints the summary.
```

Each simulated player:

- joins at a random moment within about 20 s,
- polls like a real phone,
- answers each question at a random time, and double-submits 10% of the time on purpose,
- plays color challenges with about 80% accuracy.

The summary reports join latency (p50, p95, p99), accepted answers, how many duplicates and late answers were correctly rejected, and any unexpected error codes. What to look for:

- `Unexpected errors: none`. An occasional `rate_limited` is fine and means the limiter is working.
- Duplicate rejections close to 10% of answers.
- On the host screen, the answer count reaching the player count, and leaderboard totals that match the summary.

## Manual QA checklist (per release)

- [ ] Join by QR code on iOS Safari and on Android Chrome; join by PIN on a desktop
- [ ] Lock and unlock the phone mid-question: the score is kept and the current phase resumes
- [ ] Turn on airplane mode for 10 s mid-game: the "Reconnecting…" banner appears, then the game recovers
- [ ] Host closes the question early; pauses and resumes during a question; ends the game early
- [ ] Remove a player from the lobby and in-game: their phone shows "You've been removed"
- [ ] Play again: phones show "Join the next game"
- [ ] Reduced motion on (OS setting): no confetti or big animations
- [ ] Mute toggle works, and stays muted after a refresh
- [ ] Keyboard only: join form, answer buttons (Tab/Enter), color tiles (keys 1–9), host shortcuts (Space, P)
- [ ] Screen reader: answer buttons announce colour, shape and label; timers and results are announced
