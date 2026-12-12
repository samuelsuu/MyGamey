-- =============================================================================
-- Harvest of LC – Games Arena
-- Migration 1: core schema (types, tables, constraints, indexes, triggers)
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;

-- -----------------------------------------------------------------------------
-- Enumerated types
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('super_admin', 'admin', 'host');
create type public.game_type as enum ('quiz', 'color');
create type public.session_status as enum ('waiting', 'active', 'paused', 'completed', 'cancelled');
create type public.question_type as enum ('multiple_choice', 'true_false');
create type public.participant_status as enum ('active', 'removed', 'left');
create type public.color_mode as enum ('reaction', 'memory', 'reverse');

-- -----------------------------------------------------------------------------
-- Shared trigger: maintain updated_at
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- profiles: one row per authenticated user (hosts / administrators)
-- -----------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  avatar_url   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index profiles_email_idx on public.profiles (lower(email));
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- admin_roles: role-based access control. Absence of a row = no staff access.
-- -----------------------------------------------------------------------------
create table public.admin_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null unique references public.profiles (id) on delete cascade,
  role       public.app_role not null,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger admin_roles_touch before update on public.admin_roles
  for each row execute function public.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Quiz content
-- -----------------------------------------------------------------------------
create table public.quiz_categories (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 60),
  slug       text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  color      text not null default '#FF7A1A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  created_at timestamptz not null default now()
);
create unique index quiz_categories_name_key on public.quiz_categories (lower(name));

create table public.quizzes (
  id              uuid primary key default gen_random_uuid(),
  title           text not null check (char_length(title) between 1 and 120),
  description     text check (description is null or char_length(description) <= 500),
  category_id     uuid references public.quiz_categories (id) on delete set null,
  created_by      uuid references public.profiles (id) on delete set null,
  is_published    boolean not null default false,
  cover_image_url text,
  -- Scoring configuration. speed_bonus_ratio: fraction of points that depend on speed (0..1).
  -- streak_bonus: extra points per consecutive correct answer (capped at 5 in the engine).
  scoring         jsonb not null default '{"speed_bonus_ratio": 0.5, "streak_bonus": 0}'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint quizzes_scoring_valid check (
    jsonb_typeof(scoring -> 'speed_bonus_ratio') = 'number'
    and (scoring ->> 'speed_bonus_ratio')::numeric between 0 and 1
    and coalesce((scoring ->> 'streak_bonus')::numeric, 0) between 0 and 500
  )
);
create index quizzes_created_by_idx on public.quizzes (created_by);
create index quizzes_category_idx on public.quizzes (category_id);
create index quizzes_published_idx on public.quizzes (is_published) where is_published;
create trigger quizzes_touch before update on public.quizzes
  for each row execute function public.touch_updated_at();

create table public.quiz_questions (
  id                 uuid primary key default gen_random_uuid(),
  quiz_id            uuid not null references public.quizzes (id) on delete cascade,
  position           integer not null check (position >= 0),
  question_type      public.question_type not null default 'multiple_choice',
  prompt             text not null check (char_length(prompt) between 1 and 300),
  image_url          text,
  time_limit_seconds integer not null default 20 check (time_limit_seconds between 5 and 120),
  points             integer not null default 1000 check (points between 0 and 2000),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint quiz_questions_position_key unique (quiz_id, position) deferrable initially deferred
);
create trigger quiz_questions_touch before update on public.quiz_questions
  for each row execute function public.touch_updated_at();

create table public.quiz_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.quiz_questions (id) on delete cascade,
  position    smallint not null check (position between 0 and 3),
  label       text not null check (char_length(label) between 1 and 120),
  is_correct  boolean not null default false,
  constraint quiz_options_position_key unique (question_id, position) deferrable initially deferred
);

-- -----------------------------------------------------------------------------
-- Live sessions (shared lobby system for both games)
-- -----------------------------------------------------------------------------
create table public.game_sessions (
  id               uuid primary key default gen_random_uuid(),
  pin              text not null check (pin ~ '^[0-9]{6}$'),
  game_type        public.game_type not null,
  status           public.session_status not null default 'waiting',
  -- Fine-grained game phase. Quiz: lobby → question → reveal → leaderboard → … → finished.
  -- Color: lobby → playing → finished.
  phase            text not null default 'lobby'
                   check (phase in ('lobby', 'question', 'reveal', 'leaderboard', 'playing', 'finished')),
  title            text not null check (char_length(title) between 1 and 120),
  event_name       text check (event_name is null or char_length(event_name) <= 80),
  quiz_id          uuid references public.quizzes (id) on delete set null,
  host_id          uuid references public.profiles (id) on delete set null,
  settings         jsonb not null default '{}'::jsonb,
  current_round_id uuid,
  state_version    bigint not null default 0,
  next_session_id  uuid references public.game_sessions (id) on delete set null,
  started_at       timestamptz,
  ended_at         timestamptz,
  expires_at       timestamptz not null default now() + interval '8 hours',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint game_sessions_quiz_required check (game_type <> 'quiz' or quiz_id is not null or status in ('completed', 'cancelled'))
);
-- A PIN may only be used by one live (non-finished) session at a time.
create unique index game_sessions_live_pin_key on public.game_sessions (pin)
  where status in ('waiting', 'active', 'paused');
create index game_sessions_host_idx on public.game_sessions (host_id, created_at desc);
create index game_sessions_status_idx on public.game_sessions (status, created_at desc);
create index game_sessions_event_idx on public.game_sessions (event_name) where event_name is not null;
create trigger game_sessions_touch before update on public.game_sessions
  for each row execute function public.touch_updated_at();

create table public.game_participants (
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references public.game_sessions (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 24),
  -- SHA-256 hex of the participant's secret session token. The raw token never touches the DB.
  token_hash   text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  status       public.participant_status not null default 'active',
  avatar_seed  integer not null default (floor(random() * 1000000))::integer,
  team_id      uuid, -- reserved for team competitions
  ip_hash      text,
  joined_at    timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create unique index game_participants_name_key on public.game_participants (session_id, lower(display_name))
  where status <> 'removed';
create index game_participants_session_idx on public.game_participants (session_id, status);

create table public.game_rounds (
  id                uuid primary key default gen_random_uuid(),
  session_id        uuid not null references public.game_sessions (id) on delete cascade,
  round_number      integer not null check (round_number >= 1),
  question_id       uuid references public.quiz_questions (id) on delete set null,
  -- Immutable snapshot of the question as asked (prompt, options incl. correctness, points, limit).
  -- Scoring reads from here so editing a quiz mid-game or later never rewrites history.
  question_snapshot jsonb,
  started_at        timestamptz not null default now(),
  ends_at           timestamptz not null,
  paused_at         timestamptz,
  closed_at         timestamptz,
  created_at        timestamptz not null default now(),
  constraint game_rounds_number_key unique (session_id, round_number),
  constraint game_rounds_window check (ends_at > started_at)
);
create index game_rounds_session_idx on public.game_rounds (session_id, round_number desc);

alter table public.game_sessions
  add constraint game_sessions_current_round_fk
  foreign key (current_round_id) references public.game_rounds (id) on delete set null;

create table public.participant_answers (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.game_sessions (id) on delete cascade,
  round_id       uuid not null references public.game_rounds (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  option_index   smallint not null check (option_index between 0 and 3),
  is_correct     boolean not null,
  points         integer not null default 0 check (points >= 0),
  response_ms    integer not null check (response_ms >= 0),
  answered_at    timestamptz not null default now(),
  -- One answer per participant per question: enforced by the database.
  constraint participant_answers_once unique (round_id, participant_id)
);
create index participant_answers_session_idx on public.participant_answers (session_id);
create index participant_answers_participant_idx on public.participant_answers (participant_id);

-- Running aggregate per participant (both games). Written only by server-side functions.
create table public.game_scores (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.game_sessions (id) on delete cascade,
  participant_id uuid not null unique references public.game_participants (id) on delete cascade,
  score          integer not null default 0 check (score >= 0),
  previous_score integer not null default 0,
  rank           integer,
  previous_rank  integer,
  correct_count  integer not null default 0,
  answered_count integer not null default 0,
  streak         integer not null default 0,
  best_streak    integer not null default 0,
  lives          integer not null default 3,
  level          integer not null default 1,
  finished_at    timestamptz,
  updated_at     timestamptz not null default now()
);
create index game_scores_leaderboard_idx on public.game_scores (session_id, score desc);

-- -----------------------------------------------------------------------------
-- Pick the Color: server-issued challenges and their submissions
-- -----------------------------------------------------------------------------
create table public.color_challenges (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.game_sessions (id) on delete cascade,
  round_id       uuid references public.game_rounds (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  seq            integer not null check (seq >= 1),
  mode           public.color_mode not null,
  level          integer not null check (level >= 1),
  payload        jsonb not null,   -- what the player sees (tiles, instruction, sequence)
  expected       jsonb not null,   -- what counts as correct; never sent before submission
  display_ms     integer not null default 0 check (display_ms >= 0),
  time_limit_ms  integer not null check (time_limit_ms between 300 and 120000),
  issued_at      timestamptz not null default now(),
  expires_at     timestamptz not null,
  resolved_at    timestamptz,
  constraint color_challenges_seq_key unique (participant_id, seq)
);
create index color_challenges_open_idx on public.color_challenges (participant_id) where resolved_at is null;
create index color_challenges_session_idx on public.color_challenges (session_id);

create table public.color_submissions (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.game_sessions (id) on delete cascade,
  challenge_id   uuid not null unique references public.color_challenges (id) on delete cascade,
  participant_id uuid not null references public.game_participants (id) on delete cascade,
  selection      jsonb,            -- null = timed out
  is_correct     boolean not null,
  points         integer not null default 0 check (points >= 0),
  response_ms    integer,
  submitted_at   timestamptz not null default now()
);
create index color_submissions_participant_idx on public.color_submissions (participant_id);
create index color_submissions_session_idx on public.color_submissions (session_id);

-- -----------------------------------------------------------------------------
-- Final standings: written once when a session completes; history survives edits.
-- display_name is intentionally copied so results read cleanly forever.
-- -----------------------------------------------------------------------------
create table public.game_results (
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references public.game_sessions (id) on delete cascade,
  participant_id uuid references public.game_participants (id) on delete set null,
  display_name   text not null,
  final_rank     integer not null check (final_rank >= 1),
  final_score    integer not null check (final_score >= 0),
  correct_count  integer not null default 0,
  answered_count integer not null default 0,
  best_streak    integer not null default 0,
  created_at     timestamptz not null default now(),
  constraint game_results_participant_key unique (session_id, participant_id)
);
create index game_results_session_idx on public.game_results (session_id, final_rank);
create index game_results_name_idx on public.game_results (lower(display_name));

-- -----------------------------------------------------------------------------
-- Infrastructure tables
-- -----------------------------------------------------------------------------
-- Fixed-window rate limiting shared by every server instance.
create unlogged table public.rate_limits (
  key          text primary key,
  window_start timestamptz not null default now(),
  hits         integer not null default 0
);

-- Server-side error / audit log.
create table public.app_logs (
  id         bigint generated always as identity primary key,
  level      text not null check (level in ('debug', 'info', 'warn', 'error')),
  source     text not null,
  message    text not null,
  context    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index app_logs_created_idx on public.app_logs (created_at desc);

-- -----------------------------------------------------------------------------
-- Auth hook: create a profile for every new auth user
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), nullif(split_part(new.email, '@', 1), ''), 'Host'), 60)
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill profiles for accounts created before this migration ran.
insert into public.profiles (id, email, display_name)
select u.id, u.email,
       left(coalesce(nullif(u.raw_user_meta_data ->> 'display_name', ''), nullif(split_part(u.email, '@', 1), ''), 'Host'), 60)
  from auth.users u
on conflict (id) do nothing;
