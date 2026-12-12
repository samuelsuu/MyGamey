# Harvest Blitz

*by Lightworld City*

A live, multiplayer games platform for Lightworld City youth and community events.

- **Harvest Quiz Challenge**: a Kahoot-style live quiz. Questions show on the projector, players answer on their phones, and faster correct answers score more. The leaderboard animates after every question and the game ends with a podium celebration.
- **Pick the Color**: three fast color games. **Reaction** (tap the named color), **Memory** (repeat the flashing sequence) and **Reverse** (tap anything except the banned color). Groups play them live, and anyone can practise solo with no account.

Players join with a 6-digit PIN or a QR code; they don't need an account. Hosts and administrators sign in with Supabase Auth.

**Stack:** Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · Framer Motion · Supabase (Postgres, Auth, Realtime, Storage, Edge Functions) · Zod · React Hook Form · Zustand · Howler.js · date-fns · Vitest + PGlite.

---

## Contents

1. [Quick start](#quick-start)
2. [Running an event](#running-an-event)
3. [Project structure](#project-structure)
4. [Scripts](#scripts)
5. [Deployment](#deployment)
6. More detail:
   - [docs/architecture.md](docs/architecture.md): architecture, game engine, realtime model and security model
   - [docs/testing.md](docs/testing.md): what is tested and how to run it, including the 200-player load test

---

## Quick start

### 1. Prerequisites

- Node.js 20.9 or newer (developed on Node 24)
- A Supabase project: either hosted at [supabase.com](https://supabase.com), or local via `supabase start` (needs Docker)

### 2. Install

```bash
npm install
cp .env.example .env.local   # then fill in the values
```

| Variable | Where to find it | Exposed to browser? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | yes |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (anon / publishable key) | yes |
| `NEXT_PUBLIC_SITE_URL` | Your public URL (used in QR codes and email links) | yes |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API (service_role) | **no, server only** |
| `IP_HASH_SALT` | Any long random string (`openssl rand -hex 24`) | no |

### 3. Create the database

Hosted project, using the Supabase CLI:

```bash
npx supabase link --project-ref <your-ref>
npx supabase db push          # applies supabase/migrations/*
psql "$DATABASE_URL" -f supabase/seed.sql   # optional starter quizzes & categories
```

Without the CLI, paste each file in `supabase/migrations/` into the SQL editor **in filename order**, then `supabase/seed.sql`.

Local stack: `npx supabase start` applies the migrations and seed automatically. Copy the printed URL and keys into `.env.local`.

Then, in the Supabase dashboard:

- **Realtime:** public broadcast channels must be allowed. Under Realtime → Settings, leave "Allow public access" enabled.
- **Auth → URL Configuration:**
  - Set the Site URL to `NEXT_PUBLIC_SITE_URL`.
  - Add `<site>/auth/callback` to the redirect URLs.
- **Auth → Providers → Email:** enabled.
  - Disable open sign-ups if you want invite-only staff accounts. Invites come from the admin dashboard.

### 4. Create the first administrator

Sign up the first account in Supabase → Authentication → Users (**Add user**, with a password), then grant it the top role:

```bash
npm run admin:grant -- you@example.com super_admin
```

(SQL alternative: `select public.grant_role_by_email('you@example.com', 'super_admin');`)

After that, invite every other host or admin from **Admin → Users**.

### 5. Run

```bash
npm run dev          # http://localhost:3000
```

---

## Running an event

1. **Host:** sign in at `/auth/login`, then open `/host`.
   - **Quiz:** create a quiz (or use a seeded one), then click **Host live**.
   - **Pick the Color:** click **Host Pick the Color** and choose the mode, round length and lives.
2. Put the host screen on the projector. Full screen is in the top bar.
3. **Players** scan the QR code, or go to `<site>/join` and type the PIN, then pick a name.
4. The host clicks **Start game**.
   - **Quiz:** use **Show answer**, then **Show leaderboard**, then **Next question**. Space/Enter (or a presentation clicker) triggers the main action, and **P** pauses.
   - **Color:** the round runs on its own clock. Watch the live rankings, and pause or end the game whenever you like.
5. At the end you get the podium with confetti. **Play again** opens a new lobby with the same quiz and settings, and connected phones get a one-tap **Join the next game** button.

If a phone refreshes, sleeps or loses signal, the player reopens the page and is back in with the same score. Their game pass lives on the device, and the server holds the score.

---

## Project structure

```
app/                       Next.js routes (thin – compose features)
  (site)/                  Landing, games, public leaderboard (header/footer layout)
  join/  play/[sessionId]/ Player join flow and in-game shell
  practice/                Solo Pick the Color
  host/                    Host dashboard, quiz editor, history; sessions/[id] = projector
  admin/                   Admin dashboard (overview, quizzes, categories, sessions,
                           leaderboard, users)
  auth/                    Login, callback, sign-out, no-access
  api/play/*               Anonymous player API (token-authenticated)
  api/host/*               Host API (cookie-authenticated)
components/
  ui/                      Design-system primitives (Button, Card, Field, Modal, Toast…)
  game/                    Shared game components (GamePinInput, QRCodeDisplay,
                           WaitingRoom, CountdownTimer, Leaderboard, WinnerPodium,
                           ParticipantAvatar, ScoreDisplay, ColorTile, GameCard…)
  admin/                   AdminSidebar, DashboardStats, …
  layout/                  Logo, site header/footer, providers
features/
  quiz/                    QuestionCard, AnswerOption, quiz player/host views, editor, actions
  color-game/              Challenge engine, practice + multiplayer hooks and views
  lobby/                   Player/host sync hooks, join flow, shells, player API client
  leaderboard/  admin/  auth/  host/  marketing/
hooks/                     Realtime channel + server-clock hooks
lib/                       Env, Supabase clients, API helpers, errors, validation (Zod),
                           scoring, leaderboard maths, rate limiting, logging, sound
services/                  Server-only data access (participant, host, quiz, admin, auth)
stores/                    Zustand stores (sound settings)
types/                     DTO types mirroring the database snapshots
utils/                     Formatting, class names, secure randomness
supabase/
  migrations/              Schema, game engine functions, RLS & grants, storage & cron
  functions/session-cleanup/  Edge Function for scheduled cleanup
  seed.sql  config.toml
scripts/                   Sound generator, admin bootstrap, load test
tests/
  unit/                    Pure logic (scoring, color engine, leaderboard, validation)
  db/                      Real migrations in PGlite: flows, security, races, reconnects
public/sounds/             Generated sound effects (WAV)
```

---

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run typecheck` | Generates route types, then runs `tsc --noEmit` |
| `npm run lint` | ESLint (Next core-web-vitals and TypeScript rules) |
| `npm test` | All tests: unit tests plus database tests on the real migrations |
| `npm run test:unit` / `test:db` | Run one of the two suites |
| `npm run verify` | Typecheck, lint, test and build in one go (run this before deploying) |
| `npm run admin:grant -- <email> <role>` | Gives an existing account a role (uses the service role) |
| `npm run load-test -- --url … --pin … --players 200` | Simulates players through the real API |
| `npm run sounds` | Regenerates `public/sounds/*.wav` |

---

## Deployment

### Vercel (recommended)

1. Push the repo and import it into Vercel. The framework preset is detected automatically.
2. Add all the variables from `.env.example`. Set `NEXT_PUBLIC_SITE_URL` to the production URL.
3. In Supabase Auth → URL Configuration, add `https://<domain>/auth/callback`.
4. Deploy. Check `https://<domain>/api/health`: it should return `{"status":"ok","supabase":true}`.

Any Node host that can run `npm run build && npm start` works too (Docker, Render, Fly…).

### Database changes

All schema changes live in `supabase/migrations`. Apply them with `npx supabase db push`, and run `npm run test:db` first: it runs the same migrations in PGlite.

### Scheduled cleanup

Abandoned lobbies and games expire automatically.

- **With `pg_cron`** (Database → Extensions): migration 4 schedules `cleanup_stale_sessions()` every 10 minutes.
- **Without it,** deploy the Edge Function and call it from any scheduler:

```bash
npx supabase functions deploy session-cleanup --no-verify-jwt
npx supabase secrets set CRON_SECRET=$(openssl rand -hex 24)
# every 10 min:
curl -X POST https://<ref>.functions.supabase.co/session-cleanup -H "Authorization: Bearer <CRON_SECRET>"
```

### Production checklist

- [ ] `npm run verify` passes
- [ ] The service-role key is only in server env vars (no `NEXT_PUBLIC_` prefix)
- [ ] Migrations applied, and the `question-images` storage bucket exists (migration 4)
- [ ] Realtime public broadcast allowed, and the Auth redirect URL added
- [ ] First `super_admin` granted, open sign-ups disabled if staff are invite-only
- [ ] Load test run against staging at the expected crowd size (see [docs/testing.md](docs/testing.md))
- [ ] Supabase plan limits checked: Realtime concurrent connections and messages per second, plus database connections. The free tier allows 200 concurrent Realtime connections.
