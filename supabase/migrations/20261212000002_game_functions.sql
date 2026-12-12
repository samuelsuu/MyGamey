-- =============================================================================
-- Harvest of LC – Games Arena
-- Migration 2: authorization helpers + authoritative game engine (PL/pgSQL)
--
-- Conventions
--   * Functions prefixed with "_" are internal; EXECUTE is revoked from every API role.
--   * Errors are raised as short machine-readable codes (e.g. 'time_up') that the
--     Next.js API layer maps to friendly messages and HTTP statuses.
--   * Session rows are locked with FOR NO KEY UPDATE (never FOR UPDATE) so they never
--     conflict with the FOR KEY SHARE locks taken by foreign-key checks on answer inserts.
--   * clock_timestamp() is used for every timing decision (not transaction-start now()).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Authorization helpers (used by RLS policies and host functions)
-- -----------------------------------------------------------------------------
create or replace function public.app_user_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select role from public.admin_roles where user_id = (select auth.uid());
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.admin_roles where user_id = (select auth.uid()));
$$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid()) and role in ('super_admin', 'admin')
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid()) and role = 'super_admin'
  );
$$;

create or replace function public.can_manage_session(p_session_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.game_sessions s
    where s.id = p_session_id and s.host_id = (select auth.uid()) and public.is_staff()
  );
$$;

create or replace function public.can_manage_quiz(p_quiz_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1 from public.quizzes q
    where q.id = p_quiz_id and q.created_by = (select auth.uid()) and public.is_staff()
  );
$$;

create or replace function public.can_view_quiz(p_quiz_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.can_manage_quiz(p_quiz_id) or (
    public.is_staff() and exists (select 1 from public.quizzes q where q.id = p_quiz_id and q.is_published)
  );
$$;

create or replace function public.question_quiz_id(p_question_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select quiz_id from public.quiz_questions where id = p_question_id;
$$;

-- Only administrators may publish / unpublish. Service-role contexts (auth.uid() is null,
-- e.g. seeds and maintenance scripts) are allowed.
create or replace function public.guard_quiz_publish()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    return new;
  end if;
  if tg_op = 'INSERT' and new.is_published and not public.is_admin() then
    raise exception 'only_admin_can_publish';
  end if;
  if tg_op = 'UPDATE' and new.is_published is distinct from old.is_published and not public.is_admin() then
    raise exception 'only_admin_can_publish';
  end if;
  return new;
end;
$$;

create trigger quizzes_guard_publish before insert or update on public.quizzes
  for each row execute function public.guard_quiz_publish();

-- -----------------------------------------------------------------------------
-- Scoring formulas (pure). Mirrored 1:1 in lib/scoring.ts; parity is tested.
-- -----------------------------------------------------------------------------
create or replace function public.quiz_points(
  p_base integer,
  p_elapsed_ms numeric,
  p_limit_ms numeric,
  p_speed_ratio numeric,
  p_streak integer,
  p_streak_bonus numeric
)
returns integer
language sql immutable parallel safe set search_path = ''
as $$
  select greatest(0, round(
      p_base * (1 - least(1, greatest(0, p_speed_ratio))
                  * least(1, greatest(0, p_elapsed_ms / nullif(p_limit_ms, 0))))
    + least(greatest(p_streak, 0), 5) * greatest(p_streak_bonus, 0)
  ))::integer;
$$;

create or replace function public.color_points(
  p_mode public.color_mode,
  p_level integer,
  p_sequence_length integer,
  p_elapsed_ms numeric,
  p_window_ms numeric,
  p_streak integer
)
returns integer
language sql immutable parallel safe set search_path = ''
as $$
  select round(
    (case when p_mode = 'memory' then 40 * greatest(p_sequence_length, 1)
          else 100 + 10 * (greatest(p_level, 1) - 1) end)
    * (0.5 + 0.5 * (1 - least(1, greatest(0, p_elapsed_ms / nullif(p_window_ms, 0)))))
    * (1 + least(greatest(p_streak, 0), 10) * 0.1)
  )::integer;
$$;

-- -----------------------------------------------------------------------------
-- Infrastructure: PIN generation, realtime notification, rate limiting, logging
-- -----------------------------------------------------------------------------
-- Cryptographically random 6-digit PIN in [100000, 999999].
create or replace function public.generate_pin()
returns text
language sql volatile set search_path = ''
as $$
  select (100000 + (('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint % 900000))::text;
$$;

-- Publishes a lightweight "something changed" hint on the session's public broadcast topic.
-- Payloads never contain answers: clients re-fetch a role-appropriate snapshot.
--   p_bump = true  → state transition: increments state_version, event "state"
--   p_bump = false → lobby chatter (joins/leaves): event "lobby", no row lock taken
create or replace function public.notify_session(p_session_id uuid, p_event text, p_bump boolean default true)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_version bigint;
  v_status  public.session_status;
  v_phase   text;
begin
  if p_bump then
    update public.game_sessions
       set state_version = state_version + 1
     where id = p_session_id
     returning state_version, status, phase into v_version, v_status, v_phase;
  else
    select state_version, status, phase into v_version, v_status, v_phase
      from public.game_sessions where id = p_session_id;
  end if;

  begin
    perform realtime.send(
      jsonb_build_object('version', v_version, 'event', p_event, 'status', v_status, 'phase', v_phase),
      case when p_bump then 'state' else 'lobby' end,
      'game:' || p_session_id::text,
      false
    );
  exception when others then
    -- Realtime unavailable: clients still converge via their fallback polling.
    null;
  end;
  return v_version;
end;
$$;

-- Fixed-window rate limiter shared across all server instances. Returns true when allowed.
create or replace function public.check_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_hits integer;
begin
  insert into public.rate_limits as r (key, window_start, hits)
  values (p_key, clock_timestamp(), 1)
  on conflict (key) do update
    set hits = case when r.window_start < clock_timestamp() - make_interval(secs => p_window_seconds)
                    then 1 else r.hits + 1 end,
        window_start = case when r.window_start < clock_timestamp() - make_interval(secs => p_window_seconds)
                            then clock_timestamp() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

create or replace function public.log_event(p_level text, p_source text, p_message text, p_context jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.app_logs (level, source, message, context)
  values (p_level, left(p_source, 100), left(p_message, 2000), coalesce(p_context, '{}'::jsonb));
$$;

-- -----------------------------------------------------------------------------
-- Internal engine
-- -----------------------------------------------------------------------------
-- Recompute stored ranks (quiz: after each question; both: at finish).
create or replace function public._rerank(p_session_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  with ranked as (
    select s.id, rank() over (order by s.score desc) as rk
      from public.game_scores s
      join public.game_participants p on p.id = s.participant_id
     where s.session_id = p_session_id and p.status <> 'removed'
  )
  update public.game_scores s
     set previous_rank = s.rank, rank = ranked.rk
    from ranked
   where s.id = ranked.id;
$$;

-- Closes a quiz round exactly once and applies its points. Returns false if already closed.
-- The conditional UPDATE on closed_at is the idempotency guard against duplicate scoring.
create or replace function public._close_round(p_round_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  update public.game_rounds
     set closed_at = clock_timestamp(), paused_at = null
   where id = p_round_id and closed_at is null
   returning session_id into v_session_id;

  if v_session_id is null then
    return false;
  end if;

  update public.game_scores s
     set previous_score = s.score,
         score          = s.score + coalesce(x.points, 0),
         answered_count = s.answered_count + (x.answer_id is not null)::integer,
         correct_count  = s.correct_count + coalesce(x.is_correct, false)::integer,
         streak         = case when coalesce(x.is_correct, false) then s.streak + 1 else 0 end,
         best_streak    = greatest(s.best_streak, case when coalesce(x.is_correct, false) then s.streak + 1 else 0 end),
         updated_at     = clock_timestamp()
    from (
      select gs.id as score_id, a.id as answer_id, a.points, a.is_correct
        from public.game_scores gs
        left join public.participant_answers a
          on a.participant_id = gs.participant_id and a.round_id = p_round_id
       where gs.session_id = v_session_id
    ) x
   where s.id = x.score_id;

  perform public._rerank(v_session_id);

  update public.game_sessions set phase = 'reveal' where id = v_session_id and phase = 'question';
  return true;
end;
$$;

-- Starts the next quiz question (after an optional "get ready" lead-in).
-- Returns false when there are no questions left.
create or replace function public._start_quiz_round(p_session_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_quiz_id   uuid;
  v_number    integer;
  v_total     integer;
  v_question  record;
  v_snapshot  jsonb;
  v_lead_in   integer;
  v_round_id  uuid;
  v_start     timestamptz;
begin
  select quiz_id, coalesce((settings ->> 'lead_in_seconds')::integer, 3)
    into v_quiz_id, v_lead_in
    from public.game_sessions where id = p_session_id;

  select coalesce(max(round_number), 0) + 1 into v_number
    from public.game_rounds where session_id = p_session_id;

  select count(*) into v_total from public.quiz_questions where quiz_id = v_quiz_id;

  select q.* into v_question
    from public.quiz_questions q
   where q.quiz_id = v_quiz_id
   order by q.position
   offset v_number - 1 limit 1;

  if not found then
    return false;
  end if;

  v_snapshot := jsonb_build_object(
    'question_id', v_question.id,
    'prompt', v_question.prompt,
    'image_url', v_question.image_url,
    'question_type', v_question.question_type,
    'time_limit_seconds', v_question.time_limit_seconds,
    'points', v_question.points,
    'options', (
      select coalesce(jsonb_agg(jsonb_build_object('index', o.position, 'label', o.label, 'is_correct', o.is_correct)
                                order by o.position), '[]'::jsonb)
        from public.quiz_options o where o.question_id = v_question.id
    )
  );

  v_start := clock_timestamp() + make_interval(secs => v_lead_in);

  insert into public.game_rounds (session_id, round_number, question_id, question_snapshot, started_at, ends_at)
  values (p_session_id, v_number, v_question.id, v_snapshot, v_start,
          v_start + make_interval(secs => v_question.time_limit_seconds))
  returning id into v_round_id;

  update public.game_sessions
     set current_round_id = v_round_id,
         phase = 'question',
         settings = jsonb_set(settings, '{total_questions}', to_jsonb(v_total))
   where id = p_session_id;
  return true;
end;
$$;

-- Freezes the session: closes any open round, writes final standings, completes it.
create or replace function public._finish_session(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session record;
begin
  select * into v_session from public.game_sessions where id = p_session_id for no key update;
  if v_session.status in ('completed', 'cancelled') then
    return;
  end if;

  if v_session.game_type = 'quiz' and v_session.current_round_id is not null then
    perform public._close_round(v_session.current_round_id);
  end if;

  if v_session.game_type = 'color' and v_session.current_round_id is not null then
    update public.game_rounds set closed_at = coalesce(closed_at, clock_timestamp()), paused_at = null
     where id = v_session.current_round_id;
    update public.color_challenges set resolved_at = clock_timestamp()
     where session_id = p_session_id and resolved_at is null;
    update public.game_scores set finished_at = coalesce(finished_at, clock_timestamp())
     where session_id = p_session_id;
  end if;

  perform public._rerank(p_session_id);

  insert into public.game_results (session_id, participant_id, display_name, final_rank, final_score,
                                   correct_count, answered_count, best_streak)
  select s.session_id, s.participant_id, p.display_name,
         rank() over (order by s.score desc), s.score, s.correct_count, s.answered_count, s.best_streak
    from public.game_scores s
    join public.game_participants p on p.id = s.participant_id
   where s.session_id = p_session_id and p.status <> 'removed'
  on conflict (session_id, participant_id) do nothing;

  update public.game_sessions
     set status = 'completed', phase = 'finished', ended_at = clock_timestamp()
   where id = p_session_id;
end;
$$;

-- Lazy, idempotent housekeeping run before every state read. Makes the server – not any
-- browser timer – authoritative for round expiry:
--   quiz : closes the open round when its time is up or every active player has answered
--   color: finishes the game when the round clock runs out or every player is out of lives
create or replace function public._sync_session(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session record;
  v_round   record;
  v_active  integer;
  v_done    integer;
begin
  select id, game_type, status, phase, current_round_id into v_session
    from public.game_sessions where id = p_session_id;

  if not found or v_session.status <> 'active' or v_session.current_round_id is null then
    return;
  end if;

  select * into v_round from public.game_rounds where id = v_session.current_round_id;
  if v_round.closed_at is not null or v_round.paused_at is not null then
    return;
  end if;

  if v_session.game_type = 'quiz' and v_session.phase = 'question' then
    if clock_timestamp() > v_round.ends_at + interval '400 milliseconds' then
      if public._close_round(v_round.id) then
        perform public.notify_session(p_session_id, 'round_closed');
      end if;
      return;
    end if;

    select count(*) into v_active from public.game_participants
     where session_id = p_session_id and status = 'active';
    select count(*) into v_done from public.participant_answers where round_id = v_round.id;
    if v_active > 0 and v_done >= v_active then
      if public._close_round(v_round.id) then
        perform public.notify_session(p_session_id, 'round_closed');
      end if;
    end if;

  elsif v_session.game_type = 'color' and v_session.phase = 'playing' then
    select count(*) filter (where p.status = 'active'),
           count(*) filter (where p.status = 'active' and s.finished_at is not null)
      into v_active, v_done
      from public.game_participants p
      join public.game_scores s on s.participant_id = p.id
     where p.session_id = p_session_id;

    if clock_timestamp() > v_round.ends_at or (v_active > 0 and v_done >= v_active) then
      perform public._finish_session(p_session_id);
      perform public.notify_session(p_session_id, 'game_completed');
    end if;
  end if;
end;
$$;

create or replace function public.sync_session(p_session_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  select public._sync_session(p_session_id);
$$;

-- Applies a missed/expired colour challenge to a player's running score.
create or replace function public._color_apply_miss(p_score_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.game_scores
     set lives = greatest(lives - 1, 0),
         streak = 0,
         answered_count = answered_count + 1,
         finished_at = case when lives - 1 <= 0 then coalesce(finished_at, clock_timestamp()) else finished_at end,
         updated_at = clock_timestamp()
   where id = p_score_id;
$$;

-- -----------------------------------------------------------------------------
-- Host / admin API (called with the user's JWT; authorization enforced here)
-- -----------------------------------------------------------------------------
create or replace function public._lock_managed_session(p_session_id uuid)
returns public.game_sessions
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  if not public.can_manage_session(p_session_id) then
    raise exception 'not_authorized';
  end if;
  select * into v_session from public.game_sessions where id = p_session_id for no key update;
  if not found then
    raise exception 'session_not_found';
  end if;
  return v_session;
end;
$$;

create or replace function public.create_game_session(
  p_game_type  public.game_type,
  p_quiz_id    uuid default null,
  p_title      text default null,
  p_event_name text default null,
  p_settings   jsonb default '{}'::jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid       uuid := auth.uid();
  v_quiz      record;
  v_count     integer;
  v_title     text;
  v_settings  jsonb;
  v_mode      text;
  v_id        uuid;
  v_attempt   integer := 0;
  v_max       integer := least(greatest(coalesce((p_settings ->> 'max_participants')::integer, 300), 2), 1000);
  v_late      boolean := coalesce((p_settings ->> 'allow_late_join')::boolean, true);
begin
  if v_uid is null or not public.is_staff() then
    raise exception 'not_authorized';
  end if;

  if p_game_type = 'quiz' then
    select id, title, scoring, created_by, is_published into v_quiz
      from public.quizzes where id = p_quiz_id;
    if not found then
      raise exception 'quiz_not_found';
    end if;
    if not (v_quiz.is_published or v_quiz.created_by = v_uid or public.is_admin()) then
      raise exception 'not_authorized';
    end if;
    select count(*) into v_count from public.quiz_questions where quiz_id = p_quiz_id;
    if v_count = 0 then
      raise exception 'quiz_empty';
    end if;
    v_title := coalesce(nullif(btrim(p_title), ''), v_quiz.title);
    v_settings := jsonb_build_object(
      'scoring', v_quiz.scoring,
      'total_questions', v_count,
      'lead_in_seconds', least(greatest(coalesce((p_settings ->> 'lead_in_seconds')::integer, 3), 0), 10),
      'max_participants', v_max,
      'allow_late_join', v_late
    );
  else
    v_mode := coalesce(p_settings ->> 'mode', 'reaction');
    if v_mode not in ('reaction', 'memory', 'reverse') then
      raise exception 'invalid_settings';
    end if;
    v_title := coalesce(nullif(btrim(p_title), ''), 'Pick the Color');
    v_settings := jsonb_build_object(
      'mode', v_mode,
      'duration_seconds', least(greatest(coalesce((p_settings ->> 'duration_seconds')::integer, 90), 30), 600),
      'lives', least(greatest(coalesce((p_settings ->> 'lives')::integer, 3), 1), 10),
      'lead_in_seconds', least(greatest(coalesce((p_settings ->> 'lead_in_seconds')::integer, 3), 0), 10),
      'max_participants', v_max,
      'allow_late_join', v_late
    );
    p_quiz_id := null;
  end if;

  loop
    v_attempt := v_attempt + 1;
    begin
      insert into public.game_sessions (pin, game_type, title, event_name, quiz_id, host_id, settings)
      values (public.generate_pin(), p_game_type, left(v_title, 120),
              nullif(left(btrim(coalesce(p_event_name, '')), 80), ''), p_quiz_id, v_uid, v_settings)
      returning id into v_id;
      exit;
    exception when unique_violation then
      if v_attempt >= 25 then
        raise exception 'pin_exhausted';
      end if;
    end;
  end loop;

  return v_id;
end;
$$;

create or replace function public.host_start_game(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_start   timestamptz;
  v_round   uuid;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.status <> 'waiting' then
    raise exception 'invalid_state';
  end if;
  if not exists (select 1 from public.game_participants where session_id = p_session_id and status = 'active') then
    raise exception 'no_participants';
  end if;

  update public.game_sessions set status = 'active', started_at = clock_timestamp() where id = p_session_id;

  if v_session.game_type = 'quiz' then
    if not public._start_quiz_round(p_session_id) then
      raise exception 'quiz_empty';
    end if;
  else
    v_start := clock_timestamp() + make_interval(secs => coalesce((v_session.settings ->> 'lead_in_seconds')::integer, 3));
    insert into public.game_rounds (session_id, round_number, started_at, ends_at)
    values (p_session_id, 1, v_start,
            v_start + make_interval(secs => coalesce((v_session.settings ->> 'duration_seconds')::integer, 90)))
    returning id into v_round;
    update public.game_sessions set phase = 'playing', current_round_id = v_round
     where id = p_session_id;
  end if;

  perform public.notify_session(p_session_id, 'game_started');
end;
$$;

create or replace function public.host_next_question(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.game_type <> 'quiz' or v_session.status <> 'active' then
    raise exception 'invalid_state';
  end if;
  if v_session.current_round_id is not null then
    perform public._close_round(v_session.current_round_id);
  end if;
  if not public._start_quiz_round(p_session_id) then
    perform public._finish_session(p_session_id);
    perform public.notify_session(p_session_id, 'game_completed');
    return;
  end if;
  perform public.notify_session(p_session_id, 'question_started');
end;
$$;

create or replace function public.host_close_question(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.game_type <> 'quiz' or v_session.status not in ('active', 'paused') then
    raise exception 'invalid_state';
  end if;
  if v_session.phase = 'question' and v_session.current_round_id is not null then
    if v_session.status = 'paused' then
      update public.game_sessions set status = 'active' where id = p_session_id;
    end if;
    if public._close_round(v_session.current_round_id) then
      perform public.notify_session(p_session_id, 'round_closed');
    end if;
  end if;
end;
$$;

create or replace function public.host_show_leaderboard(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.game_type <> 'quiz' or v_session.status <> 'active' or v_session.phase <> 'reveal' then
    raise exception 'invalid_state';
  end if;
  update public.game_sessions set phase = 'leaderboard' where id = p_session_id;
  perform public.notify_session(p_session_id, 'leaderboard');
end;
$$;

create or replace function public.host_pause(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.status <> 'active' then
    raise exception 'invalid_state';
  end if;
  if v_session.current_round_id is not null then
    update public.game_rounds set paused_at = clock_timestamp()
     where id = v_session.current_round_id and closed_at is null and paused_at is null;
  end if;
  update public.game_sessions set status = 'paused' where id = p_session_id;
  perform public.notify_session(p_session_id, 'paused');
end;
$$;

create or replace function public.host_resume(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_paused  timestamptz;
  v_delta   interval;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.status <> 'paused' then
    raise exception 'invalid_state';
  end if;
  if v_session.current_round_id is not null then
    select paused_at into v_paused from public.game_rounds where id = v_session.current_round_id;
    if v_paused is not null then
      -- Shift the round window so paused time never counts against players.
      v_delta := clock_timestamp() - v_paused;
      update public.game_rounds
         set started_at = started_at + v_delta, ends_at = ends_at + v_delta, paused_at = null
       where id = v_session.current_round_id;
      update public.color_challenges
         set issued_at = issued_at + v_delta, expires_at = expires_at + v_delta
       where session_id = p_session_id and resolved_at is null;
    end if;
  end if;
  update public.game_sessions set status = 'active' where id = p_session_id;
  perform public.notify_session(p_session_id, 'resumed');
end;
$$;

-- Ends the game. A session that never started is cancelled instead of completed.
create or replace function public.host_end_game(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.status in ('completed', 'cancelled') then
    return;
  end if;
  if v_session.status = 'waiting' then
    update public.game_sessions set status = 'cancelled', phase = 'finished', ended_at = clock_timestamp()
     where id = p_session_id;
    perform public.notify_session(p_session_id, 'cancelled');
    return;
  end if;
  if v_session.status = 'paused' then
    update public.game_sessions set status = 'active' where id = p_session_id;
  end if;
  perform public._finish_session(p_session_id);
  perform public.notify_session(p_session_id, 'game_completed');
end;
$$;

-- Moderation: immediately stops a session without writing standings (abandoned/inappropriate).
create or replace function public.host_cancel_session(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.status in ('completed', 'cancelled') then
    return;
  end if;
  update public.game_rounds set closed_at = coalesce(closed_at, clock_timestamp()), paused_at = null
   where session_id = p_session_id and closed_at is null;
  update public.game_sessions set status = 'cancelled', phase = 'finished', ended_at = clock_timestamp()
   where id = p_session_id;
  perform public.notify_session(p_session_id, 'cancelled');
end;
$$;

create or replace function public.host_remove_participant(p_participant_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  select session_id into v_session_id from public.game_participants where id = p_participant_id;
  if v_session_id is null then
    raise exception 'participant_not_found';
  end if;
  perform public._lock_managed_session(v_session_id);
  update public.game_participants set status = 'removed' where id = p_participant_id;
  update public.color_challenges set resolved_at = clock_timestamp()
   where participant_id = p_participant_id and resolved_at is null;
  perform public._rerank(v_session_id);
  perform public.notify_session(v_session_id, 'participant_removed');
end;
$$;

-- "Play again": clones a finished session (same quiz/settings) under a fresh PIN and links it,
-- so connected players can hop over with one tap while the original results stay in history.
create or replace function public.host_restart_session(p_session_id uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_new_id  uuid;
begin
  v_session := public._lock_managed_session(p_session_id);
  if v_session.status not in ('completed', 'cancelled') then
    raise exception 'invalid_state';
  end if;
  if v_session.next_session_id is not null then
    return v_session.next_session_id;
  end if;
  v_new_id := public.create_game_session(
    v_session.game_type, v_session.quiz_id, v_session.title, v_session.event_name, v_session.settings);
  update public.game_sessions set next_session_id = v_new_id where id = p_session_id;
  perform public.notify_session(p_session_id, 'restarted');
  return v_new_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Participant API (service_role only – the Next.js server resolves the caller's
-- identity from their secret token before calling these)
-- -----------------------------------------------------------------------------
create or replace function public.join_session(
  p_pin          text,
  p_display_name text,
  p_token_hash   text,
  p_ip_hash      text default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_session     record;
  v_name        text := btrim(regexp_replace(coalesce(p_display_name, ''), '\s+', ' ', 'g'));
  v_count       integer;
  v_participant uuid;
begin
  if char_length(v_name) < 1 or char_length(v_name) > 24 then
    raise exception 'invalid_name';
  end if;

  select id, game_type, status, settings into v_session
    from public.game_sessions
   where pin = p_pin and status in ('waiting', 'active', 'paused');
  if not found then
    raise exception 'session_not_found';
  end if;

  if v_session.status <> 'waiting' and not coalesce((v_session.settings ->> 'allow_late_join')::boolean, true) then
    raise exception 'late_join_disabled';
  end if;

  select count(*) into v_count from public.game_participants
   where session_id = v_session.id and status = 'active';
  if v_count >= coalesce((v_session.settings ->> 'max_participants')::integer, 300) then
    raise exception 'session_full';
  end if;

  begin
    insert into public.game_participants (session_id, display_name, token_hash, ip_hash)
    values (v_session.id, v_name, p_token_hash, p_ip_hash)
    returning id into v_participant;
  exception when unique_violation then
    raise exception 'name_taken';
  end;

  insert into public.game_scores (session_id, participant_id, lives)
  values (v_session.id, v_participant, coalesce((v_session.settings ->> 'lives')::integer, 3));

  perform public.notify_session(v_session.id, 'participant_joined', false);

  return jsonb_build_object(
    'participant_id', v_participant,
    'session_id', v_session.id,
    'game_type', v_session.game_type,
    'display_name', v_name
  );
end;
$$;

-- Soft leave (tab closed) marks the player as disconnected; hard leave removes them from
-- "active" counts while preserving their points in the standings.
create or replace function public.leave_session(p_participant_id uuid, p_soft boolean default true)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  if p_soft then
    update public.game_participants set last_seen_at = clock_timestamp() - interval '1 hour'
     where id = p_participant_id and status = 'active'
     returning session_id into v_session_id;
  else
    update public.game_participants set status = 'left'
     where id = p_participant_id and status = 'active'
     returning session_id into v_session_id;
  end if;
  if v_session_id is not null then
    perform public.notify_session(v_session_id, 'participant_left', false);
  end if;
end;
$$;

create or replace function public.submit_quiz_answer(
  p_participant_id uuid,
  p_round_id       uuid,
  p_option_index   integer
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_now         timestamptz := clock_timestamp();
  v_participant record;
  v_session     record;
  v_round       record;
  v_option      jsonb;
  v_limit_ms    numeric;
  v_elapsed_ms  numeric;
  v_correct     boolean;
  v_points      integer := 0;
  v_streak      integer;
  v_answer_id   uuid;
begin
  select id, session_id, status into v_participant
    from public.game_participants where id = p_participant_id;
  if not found or v_participant.status <> 'active' then
    raise exception 'participant_inactive';
  end if;

  select id, status, phase, current_round_id, settings into v_session
    from public.game_sessions where id = v_participant.session_id;
  if v_session.status = 'paused' then
    raise exception 'game_paused';
  end if;
  if v_session.status <> 'active' then
    raise exception 'game_not_active';
  end if;
  if v_session.phase <> 'question' or v_session.current_round_id is distinct from p_round_id then
    raise exception 'round_closed';
  end if;

  -- FOR SHARE: concurrent answers proceed in parallel, but a concurrent close waits for
  -- them (so every accepted answer is scored) and later answers see closed_at.
  select * into v_round from public.game_rounds where id = p_round_id for share;
  if v_round.closed_at is not null then
    raise exception 'round_closed';
  end if;
  if v_round.paused_at is not null then
    raise exception 'game_paused';
  end if;
  if v_now < v_round.started_at then
    raise exception 'round_not_started';
  end if;
  if v_now > v_round.ends_at + interval '400 milliseconds' then
    raise exception 'time_up';
  end if;

  select o into v_option
    from jsonb_array_elements(v_round.question_snapshot -> 'options') o
   where (o ->> 'index')::integer = p_option_index;
  if v_option is null then
    raise exception 'invalid_option';
  end if;

  v_limit_ms := extract(epoch from (v_round.ends_at - v_round.started_at)) * 1000;
  v_elapsed_ms := least(v_limit_ms, greatest(0, extract(epoch from (v_now - v_round.started_at)) * 1000));
  v_correct := coalesce((v_option ->> 'is_correct')::boolean, false);

  if v_correct then
    select streak into v_streak from public.game_scores where participant_id = p_participant_id;
    v_points := public.quiz_points(
      coalesce((v_round.question_snapshot ->> 'points')::integer, 1000),
      v_elapsed_ms, v_limit_ms,
      coalesce((v_session.settings #>> '{scoring,speed_bonus_ratio}')::numeric, 0.5),
      coalesce(v_streak, 0),
      coalesce((v_session.settings #>> '{scoring,streak_bonus}')::numeric, 0)
    );
  end if;

  insert into public.participant_answers (session_id, round_id, participant_id, option_index, is_correct, points, response_ms)
  values (v_session.id, p_round_id, p_participant_id, p_option_index, v_correct, v_points, round(v_elapsed_ms)::integer)
  on conflict (round_id, participant_id) do nothing
  returning id into v_answer_id;

  if v_answer_id is null then
    raise exception 'already_answered';
  end if;

  -- Correctness is deliberately NOT returned until the round closes.
  return jsonb_build_object(
    'accepted', true,
    'round_id', p_round_id,
    'option_index', p_option_index,
    'response_ms', round(v_elapsed_ms)::integer
  );
end;
$$;

-- Issues the next colour challenge (generated by the server-side TS engine) for a player.
-- If the player already has a live challenge it is returned instead (no re-rolling for easier
-- boards); an expired one is resolved as a miss first.
create or replace function public.issue_color_challenge(
  p_participant_id uuid,
  p_mode           public.color_mode,
  p_level          integer,
  p_payload        jsonb,
  p_expected       jsonb,
  p_display_ms     integer,
  p_time_limit_ms  integer
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_now         timestamptz := clock_timestamp();
  v_participant record;
  v_session     record;
  v_round       record;
  v_score       record;
  v_open        record;
  v_seq         integer;
  v_id          uuid;
  v_expires     timestamptz;
begin
  select id, session_id, status into v_participant from public.game_participants where id = p_participant_id;
  if not found or v_participant.status <> 'active' then
    raise exception 'participant_inactive';
  end if;

  -- Per-player serialization point (same lock order as submit_color_answer).
  select * into v_score from public.game_scores where participant_id = p_participant_id for update;

  select id, status, phase, game_type, current_round_id, settings into v_session
    from public.game_sessions where id = v_participant.session_id;
  if v_session.game_type <> 'color' then
    raise exception 'invalid_state';
  end if;
  if v_session.status = 'paused' then
    raise exception 'game_paused';
  end if;
  if v_session.status <> 'active' or v_session.phase <> 'playing' then
    raise exception 'game_not_active';
  end if;
  if (v_session.settings ->> 'mode') <> p_mode::text then
    raise exception 'invalid_mode';
  end if;

  select * into v_round from public.game_rounds where id = v_session.current_round_id;
  if v_now < v_round.started_at then
    raise exception 'round_not_started';
  end if;
  if v_now > v_round.ends_at or v_round.closed_at is not null then
    raise exception 'time_up';
  end if;

  select * into v_open from public.color_challenges
   where participant_id = p_participant_id and resolved_at is null
   order by seq desc limit 1
   for update;

  if found then
    if v_now <= v_open.expires_at + interval '300 milliseconds' then
      return jsonb_build_object('status', 'existing', 'challenge', jsonb_build_object(
        'id', v_open.id, 'seq', v_open.seq, 'mode', v_open.mode, 'level', v_open.level,
        'payload', v_open.payload, 'display_ms', v_open.display_ms, 'time_limit_ms', v_open.time_limit_ms,
        'issued_at', v_open.issued_at, 'expires_at', v_open.expires_at));
    end if;
    -- Expired without an answer → counts as a miss.
    update public.color_challenges set resolved_at = v_now where id = v_open.id;
    insert into public.color_submissions (session_id, challenge_id, participant_id, selection, is_correct, points)
    values (v_session.id, v_open.id, p_participant_id, null, false, 0);
    perform public._color_apply_miss(v_score.id);
    select * into v_score from public.game_scores where id = v_score.id;
  end if;

  if v_score.finished_at is not null or v_score.lives <= 0 then
    return jsonb_build_object('status', 'finished');
  end if;

  if p_level <> v_score.level then
    raise exception 'stale_level';
  end if;

  select coalesce(max(seq), 0) + 1 into v_seq from public.color_challenges where participant_id = p_participant_id;
  v_expires := v_now + make_interval(secs => (p_display_ms + p_time_limit_ms) / 1000.0);
  -- Never let a challenge outlive the round.
  if v_expires > v_round.ends_at then
    v_expires := v_round.ends_at;
  end if;

  insert into public.color_challenges (session_id, round_id, participant_id, seq, mode, level, payload, expected,
                                       display_ms, time_limit_ms, issued_at, expires_at)
  values (v_session.id, v_round.id, p_participant_id, v_seq, p_mode, p_level, p_payload, p_expected,
          p_display_ms, p_time_limit_ms, v_now, v_expires)
  returning id into v_id;

  return jsonb_build_object('status', 'issued', 'challenge', jsonb_build_object(
    'id', v_id, 'seq', v_seq, 'mode', p_mode, 'level', p_level, 'payload', p_payload,
    'display_ms', p_display_ms, 'time_limit_ms', p_time_limit_ms, 'issued_at', v_now, 'expires_at', v_expires));
end;
$$;

create or replace function public.submit_color_answer(
  p_participant_id uuid,
  p_challenge_id   uuid,
  p_selection      jsonb
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_now        timestamptz := clock_timestamp();
  v_score      record;
  v_challenge  record;
  v_status     public.session_status;
  v_elapsed_ms numeric;
  v_correct    boolean := false;
  v_expired    boolean := false;
  v_points     integer := 0;
  v_index      integer;
  v_seq_len    integer;
  v_new_level  integer;
begin
  select * into v_score from public.game_scores where participant_id = p_participant_id for update;
  if not found then
    raise exception 'participant_inactive';
  end if;

  select * into v_challenge from public.color_challenges
   where id = p_challenge_id and participant_id = p_participant_id
   for update;
  if not found then
    raise exception 'challenge_not_found';
  end if;
  if v_challenge.resolved_at is not null then
    raise exception 'already_answered';
  end if;

  select status into v_status from public.game_sessions where id = v_challenge.session_id;
  if v_status = 'paused' then
    raise exception 'game_paused';
  end if;
  if v_status <> 'active' then
    raise exception 'game_not_active';
  end if;
  if exists (select 1 from public.game_participants where id = p_participant_id and status <> 'active') then
    raise exception 'participant_inactive';
  end if;

  v_expired := v_now > v_challenge.expires_at + interval '300 milliseconds';
  v_elapsed_ms := greatest(0, extract(epoch from (v_now - v_challenge.issued_at)) * 1000 - v_challenge.display_ms);

  if not v_expired then
    if v_challenge.mode = 'memory' then
      v_correct := jsonb_typeof(p_selection -> 'sequence') = 'array'
                   and (p_selection -> 'sequence') = (v_challenge.expected -> 'sequence');
    else
      if jsonb_typeof(p_selection -> 'index') = 'number' then
        v_index := (p_selection ->> 'index')::integer;
        v_correct := (v_challenge.expected -> 'valid') @> to_jsonb(v_index);
      end if;
    end if;
  end if;

  if v_correct then
    v_seq_len := coalesce(jsonb_array_length(v_challenge.expected -> 'sequence'), 0);
    v_points := public.color_points(v_challenge.mode, v_challenge.level, v_seq_len,
                                    v_elapsed_ms, v_challenge.time_limit_ms, v_score.streak);
  end if;

  update public.color_challenges set resolved_at = v_now where id = v_challenge.id;
  insert into public.color_submissions (session_id, challenge_id, participant_id, selection, is_correct, points, response_ms)
  values (v_challenge.session_id, v_challenge.id, p_participant_id, p_selection, v_correct, v_points, round(v_elapsed_ms)::integer);

  if v_correct then
    v_new_level := case when v_challenge.mode = 'memory' then v_score.level + 1
                        else 1 + (v_score.correct_count + 1) / 5 end;
    update public.game_scores
       set score = score + v_points,
           previous_score = score,
           correct_count = correct_count + 1,
           answered_count = answered_count + 1,
           streak = streak + 1,
           best_streak = greatest(best_streak, streak + 1),
           level = v_new_level,
           updated_at = v_now
     where id = v_score.id;
  else
    perform public._color_apply_miss(v_score.id);
  end if;

  select * into v_score from public.game_scores where id = v_score.id;

  return jsonb_build_object(
    'correct', v_correct,
    'expired', v_expired,
    'points', v_points,
    'expected', v_challenge.expected,
    'score', v_score.score,
    'lives', v_score.lives,
    'streak', v_score.streak,
    'level', v_score.level,
    'finished', v_score.finished_at is not null
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- State snapshots (one round-trip per refresh; role-appropriate content)
-- -----------------------------------------------------------------------------
create or replace function public._leaderboard(p_session_id uuid, p_limit integer)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.rank, t.display_name), '[]'::jsonb)
    from (
      select p.id as participant_id, p.display_name, p.avatar_seed, s.score, s.previous_score,
             rank() over (order by s.score desc)::integer as rank,
             s.previous_rank, s.correct_count, s.streak, s.lives, s.level,
             s.finished_at is not null as finished
        from public.game_scores s
        join public.game_participants p on p.id = s.participant_id
       where s.session_id = p_session_id and p.status <> 'removed'
       order by s.score desc, p.display_name
       limit p_limit
    ) t;
$$;

create or replace function public.participant_state(p_participant_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_participant record;
  v_session     record;
  v_score       record;
  v_round       record;
  v_answer      record;
  v_next_pin    text;
  v_my_rank     integer;
  v_round_json  jsonb;
  v_color_json  jsonb;
  v_open        record;
  v_count       integer;
begin
  select * into v_participant from public.game_participants where id = p_participant_id;
  if not found then
    raise exception 'participant_not_found';
  end if;

  perform public._sync_session(v_participant.session_id);

  -- Heartbeat (throttled) – drives the host's connection indicators.
  if v_participant.last_seen_at < clock_timestamp() - interval '10 seconds' and v_participant.status = 'active' then
    update public.game_participants set last_seen_at = clock_timestamp() where id = p_participant_id;
  end if;

  select * into v_session from public.game_sessions where id = v_participant.session_id;
  select * into v_score from public.game_scores where participant_id = p_participant_id;
  select count(*) into v_count from public.game_participants where session_id = v_session.id and status = 'active';

  if v_session.next_session_id is not null then
    select pin into v_next_pin from public.game_sessions
     where id = v_session.next_session_id and status in ('waiting', 'active', 'paused');
  end if;

  select 1 + count(*) into v_my_rank
    from public.game_scores s join public.game_participants p on p.id = s.participant_id
   where s.session_id = v_session.id and p.status <> 'removed' and s.score > coalesce(v_score.score, 0);

  if v_session.game_type = 'quiz' and v_session.current_round_id is not null then
    select * into v_round from public.game_rounds where id = v_session.current_round_id;
    select option_index, is_correct, points, response_ms into v_answer
      from public.participant_answers where round_id = v_round.id and participant_id = p_participant_id;

    v_round_json := jsonb_build_object(
      'id', v_round.id,
      'number', v_round.round_number,
      'total', coalesce((v_session.settings ->> 'total_questions')::integer, v_round.round_number),
      'prompt', v_round.question_snapshot ->> 'prompt',
      'image_url', v_round.question_snapshot ->> 'image_url',
      'question_type', v_round.question_snapshot ->> 'question_type',
      'time_limit_seconds', (v_round.question_snapshot ->> 'time_limit_seconds')::integer,
      'points', (v_round.question_snapshot ->> 'points')::integer,
      'started_at', v_round.started_at,
      'ends_at', v_round.ends_at,
      'paused_at', v_round.paused_at,
      'closed', v_round.closed_at is not null,
      -- Options WITHOUT correctness flags.
      'options', (select coalesce(jsonb_agg(jsonb_build_object('index', (o ->> 'index')::integer, 'label', o ->> 'label')
                                            order by (o ->> 'index')::integer), '[]'::jsonb)
                    from jsonb_array_elements(v_round.question_snapshot -> 'options') o),
      'my_answer', case when v_answer.option_index is null then null
                        else jsonb_build_object('option_index', v_answer.option_index) end,
      'reveal', case when v_round.closed_at is null then null else jsonb_build_object(
        'correct_indices', (select coalesce(jsonb_agg((o ->> 'index')::integer), '[]'::jsonb)
                              from jsonb_array_elements(v_round.question_snapshot -> 'options') o
                             where (o ->> 'is_correct')::boolean),
        'my_result', case when v_answer.option_index is null then null else jsonb_build_object(
          'is_correct', v_answer.is_correct, 'points', v_answer.points, 'response_ms', v_answer.response_ms) end,
        'distribution', (select coalesce(jsonb_agg(jsonb_build_object('index', d.option_index, 'count', d.n)), '[]'::jsonb)
                           from (select option_index, count(*) as n from public.participant_answers
                                  where round_id = v_round.id group by option_index) d)
      ) end
    );
  end if;

  if v_session.game_type = 'color' and v_session.current_round_id is not null then
    select * into v_round from public.game_rounds where id = v_session.current_round_id;
    select * into v_open from public.color_challenges
     where participant_id = p_participant_id and resolved_at is null and expires_at > clock_timestamp()
     order by seq desc limit 1;
    v_color_json := jsonb_build_object(
      'round', jsonb_build_object('id', v_round.id, 'started_at', v_round.started_at, 'ends_at', v_round.ends_at,
                                  'paused_at', v_round.paused_at, 'closed', v_round.closed_at is not null),
      'open_challenge', case when v_open.id is null then null else jsonb_build_object(
        'id', v_open.id, 'seq', v_open.seq, 'mode', v_open.mode, 'level', v_open.level, 'payload', v_open.payload,
        'display_ms', v_open.display_ms, 'time_limit_ms', v_open.time_limit_ms,
        'issued_at', v_open.issued_at, 'expires_at', v_open.expires_at) end
    );
  end if;

  return jsonb_build_object(
    'server_now', clock_timestamp(),
    'session', jsonb_build_object(
      'id', v_session.id, 'pin', v_session.pin, 'title', v_session.title, 'event_name', v_session.event_name,
      'game_type', v_session.game_type, 'status', v_session.status, 'phase', v_session.phase,
      'state_version', v_session.state_version,
      'settings', jsonb_build_object(
        'mode', v_session.settings ->> 'mode',
        'duration_seconds', (v_session.settings ->> 'duration_seconds')::integer,
        'lives', (v_session.settings ->> 'lives')::integer,
        'total_questions', (v_session.settings ->> 'total_questions')::integer),
      'participant_count', v_count,
      'next_session_pin', v_next_pin,
      'started_at', v_session.started_at, 'ended_at', v_session.ended_at),
    'me', jsonb_build_object(
      'id', v_participant.id, 'display_name', v_participant.display_name, 'status', v_participant.status,
      'avatar_seed', v_participant.avatar_seed,
      'score', coalesce(v_score.score, 0), 'previous_score', coalesce(v_score.previous_score, 0),
      'rank', v_my_rank, 'previous_rank', v_score.previous_rank,
      'streak', coalesce(v_score.streak, 0), 'best_streak', coalesce(v_score.best_streak, 0),
      'lives', coalesce(v_score.lives, 0), 'level', coalesce(v_score.level, 1),
      'correct_count', coalesce(v_score.correct_count, 0), 'answered_count', coalesce(v_score.answered_count, 0),
      'finished', v_score.finished_at is not null),
    'round', v_round_json,
    'color', v_color_json,
    'leaderboard', case when v_session.phase in ('reveal', 'leaderboard', 'finished', 'playing')
                        then public._leaderboard(v_session.id, 10) else '[]'::jsonb end
  );
end;
$$;

create or replace function public.host_state(p_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_session   record;
  v_round     record;
  v_round_json jsonb;
  v_next_pin  text;
begin
  if not public.can_manage_session(p_session_id) then
    raise exception 'not_authorized';
  end if;

  perform public._sync_session(p_session_id);

  select * into v_session from public.game_sessions where id = p_session_id;
  if not found then
    raise exception 'session_not_found';
  end if;

  if v_session.next_session_id is not null then
    select pin into v_next_pin from public.game_sessions where id = v_session.next_session_id;
  end if;

  if v_session.current_round_id is not null then
    select * into v_round from public.game_rounds where id = v_session.current_round_id;
    v_round_json := jsonb_build_object(
      'id', v_round.id,
      'number', v_round.round_number,
      'total', coalesce((v_session.settings ->> 'total_questions')::integer, v_round.round_number),
      'question', v_round.question_snapshot,
      'started_at', v_round.started_at,
      'ends_at', v_round.ends_at,
      'paused_at', v_round.paused_at,
      'closed', v_round.closed_at is not null,
      'answer_count', (select count(*) from public.participant_answers where round_id = v_round.id),
      'distribution', (select coalesce(jsonb_agg(jsonb_build_object('index', d.option_index, 'count', d.n)), '[]'::jsonb)
                         from (select option_index, count(*) as n from public.participant_answers
                                where round_id = v_round.id group by option_index) d)
    );
  end if;

  return jsonb_build_object(
    'server_now', clock_timestamp(),
    'session', jsonb_build_object(
      'id', v_session.id, 'pin', v_session.pin, 'title', v_session.title, 'event_name', v_session.event_name,
      'game_type', v_session.game_type, 'status', v_session.status, 'phase', v_session.phase,
      'state_version', v_session.state_version, 'settings', v_session.settings, 'quiz_id', v_session.quiz_id,
      'next_session_id', v_session.next_session_id, 'next_session_pin', v_next_pin,
      'started_at', v_session.started_at, 'ended_at', v_session.ended_at, 'created_at', v_session.created_at,
      'expires_at', v_session.expires_at),
    'round', v_round_json,
    'participants', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'id', p.id, 'display_name', p.display_name, 'status', p.status, 'avatar_seed', p.avatar_seed,
               'joined_at', p.joined_at, 'last_seen_at', p.last_seen_at,
               'connected', p.status = 'active' and p.last_seen_at > clock_timestamp() - interval '35 seconds',
               'score', s.score, 'previous_score', s.previous_score, 'rank', s.rank, 'previous_rank', s.previous_rank,
               'correct_count', s.correct_count, 'answered_count', s.answered_count, 'streak', s.streak,
               'lives', s.lives, 'level', s.level, 'finished', s.finished_at is not null,
               'answered_current', exists (select 1 from public.participant_answers a
                                            where a.participant_id = p.id and a.round_id = v_session.current_round_id)
             ) order by s.score desc, p.joined_at), '[]'::jsonb)
        from public.game_participants p
        join public.game_scores s on s.participant_id = p.id
       where p.session_id = p_session_id and p.status <> 'removed'
    ),
    'leaderboard', public._leaderboard(p_session_id, 50)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Quiz authoring: atomic save of a quiz with all questions & options (RLS applies)
-- -----------------------------------------------------------------------------
create or replace function public.save_quiz(p_quiz jsonb)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  v_id        uuid := nullif(p_quiz ->> 'id', '')::uuid;
  v_question  jsonb;
  v_q_index   integer;
  v_q_id      uuid;
  v_option    jsonb;
  v_o_index   integer;
  v_correct   integer;
  v_n_options integer;
  v_keep      uuid[] := '{}';
begin
  if auth.uid() is null or not public.is_staff() then
    raise exception 'not_authorized';
  end if;
  if jsonb_typeof(p_quiz -> 'questions') <> 'array' then
    raise exception 'invalid_quiz';
  end if;
  if jsonb_array_length(p_quiz -> 'questions') > 100 then
    raise exception 'too_many_questions';
  end if;

  if v_id is null then
    insert into public.quizzes (title, description, category_id, created_by, cover_image_url, scoring)
    values (p_quiz ->> 'title', nullif(p_quiz ->> 'description', ''), nullif(p_quiz ->> 'category_id', '')::uuid,
            auth.uid(), nullif(p_quiz ->> 'cover_image_url', ''),
            coalesce(p_quiz -> 'scoring', '{"speed_bonus_ratio": 0.5, "streak_bonus": 0}'::jsonb))
    returning id into v_id;
  else
    update public.quizzes
       set title = p_quiz ->> 'title',
           description = nullif(p_quiz ->> 'description', ''),
           category_id = nullif(p_quiz ->> 'category_id', '')::uuid,
           cover_image_url = nullif(p_quiz ->> 'cover_image_url', ''),
           scoring = coalesce(p_quiz -> 'scoring', scoring)
     where id = v_id;
    if not found then
      raise exception 'quiz_not_found';
    end if;
  end if;

  for v_question, v_q_index in
    select value, ordinality - 1 from jsonb_array_elements(p_quiz -> 'questions') with ordinality
  loop
    v_n_options := jsonb_array_length(coalesce(v_question -> 'options', '[]'::jsonb));
    select count(*) into v_correct from jsonb_array_elements(coalesce(v_question -> 'options', '[]'::jsonb)) o
     where coalesce((o ->> 'is_correct')::boolean, false);
    if v_n_options < 2 or v_n_options > 4 then
      raise exception 'invalid_option_count';
    end if;
    if (v_question ->> 'question_type') = 'true_false' and v_n_options <> 2 then
      raise exception 'invalid_option_count';
    end if;
    if v_correct <> 1 then
      raise exception 'exactly_one_correct';
    end if;

    v_q_id := coalesce(nullif(v_question ->> 'id', '')::uuid, gen_random_uuid());

    insert into public.quiz_questions (id, quiz_id, position, question_type, prompt, image_url, time_limit_seconds, points)
    values (v_q_id, v_id, v_q_index,
            coalesce((v_question ->> 'question_type')::public.question_type, 'multiple_choice'),
            v_question ->> 'prompt', nullif(v_question ->> 'image_url', ''),
            coalesce((v_question ->> 'time_limit_seconds')::integer, 20),
            coalesce((v_question ->> 'points')::integer, 1000))
    on conflict (id) do update
      set position = excluded.position,
          question_type = excluded.question_type,
          prompt = excluded.prompt,
          image_url = excluded.image_url,
          time_limit_seconds = excluded.time_limit_seconds,
          points = excluded.points
      where public.quiz_questions.quiz_id = v_id;

    if not exists (select 1 from public.quiz_questions where id = v_q_id and quiz_id = v_id) then
      raise exception 'invalid_quiz';
    end if;

    v_keep := v_keep || v_q_id;

    delete from public.quiz_options where question_id = v_q_id;
    for v_option, v_o_index in
      select value, ordinality - 1 from jsonb_array_elements(v_question -> 'options') with ordinality
    loop
      insert into public.quiz_options (question_id, position, label, is_correct)
      values (v_q_id, v_o_index, btrim(v_option ->> 'label'), coalesce((v_option ->> 'is_correct')::boolean, false));
    end loop;
  end loop;

  delete from public.quiz_questions where quiz_id = v_id and not (id = any (v_keep));

  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Administration
-- -----------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  return jsonb_build_object(
    'total_games', (select count(*) from public.game_sessions where status = 'completed'),
    'total_participants', (select count(*) from public.game_participants),
    'active_sessions', (select count(*) from public.game_sessions where status in ('waiting', 'active', 'paused')),
    'completed_sessions', (select count(*) from public.game_sessions where status = 'completed'),
    'cancelled_sessions', (select count(*) from public.game_sessions where status = 'cancelled'),
    'total_quizzes', (select count(*) from public.quizzes),
    'published_quizzes', (select count(*) from public.quizzes where is_published),
    'games_by_type', (select coalesce(jsonb_object_agg(game_type, n), '{}'::jsonb)
                        from (select game_type, count(*) as n from public.game_sessions
                               where status = 'completed' group by game_type) t),
    'participants_by_day', (select coalesce(jsonb_agg(jsonb_build_object('day', d, 'count', n) order by d), '[]'::jsonb)
                              from (select date_trunc('day', joined_at)::date as d, count(*) as n
                                      from public.game_participants
                                     where joined_at > now() - interval '14 days'
                                     group by 1) t)
  );
end;
$$;

-- Aggregated cross-session standings. Players are anonymous per session, so a "player" is
-- identified by their (case-insensitive) display name.
create or replace function public.leaderboard_players(
  p_game_type public.game_type default null,
  p_from      timestamptz default null,
  p_to        timestamptz default null,
  p_event     text default null,
  p_limit     integer default 50
)
returns table (
  player_key   text,
  display_name text,
  games_played bigint,
  wins         bigint,
  total_score  bigint,
  best_score   integer,
  avg_score    numeric,
  last_played  timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select lower(r.display_name) as player_key,
         (array_agg(r.display_name order by r.created_at desc))[1] as display_name,
         count(*) as games_played,
         count(*) filter (where r.final_rank = 1) as wins,
         sum(r.final_score)::bigint as total_score,
         max(r.final_score) as best_score,
         round(avg(r.final_score), 0) as avg_score,
         max(s.ended_at) as last_played
    from public.game_results r
    join public.game_sessions s on s.id = r.session_id
   where s.status = 'completed'
     and (p_game_type is null or s.game_type = p_game_type)
     and (p_from is null or s.ended_at >= p_from)
     and (p_to is null or s.ended_at < p_to)
     and (p_event is null or s.event_name = p_event)
   group by lower(r.display_name)
   order by total_score desc, wins desc
   limit least(greatest(coalesce(p_limit, 50), 1), 500);
$$;

create or replace function public.set_user_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_current public.app_role;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_change_own_role';
  end if;
  select role into v_current from public.admin_roles where user_id = p_user_id;
  -- Only super admins may grant or modify admin-level roles.
  if (p_role in ('super_admin', 'admin') or v_current in ('super_admin', 'admin')) and not public.is_super_admin() then
    raise exception 'not_authorized';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'user_not_found';
  end if;
  insert into public.admin_roles (user_id, role, granted_by)
  values (p_user_id, p_role, auth.uid())
  on conflict (user_id) do update set role = excluded.role, granted_by = excluded.granted_by;
end;
$$;

create or replace function public.revoke_user_role(p_user_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_current public.app_role;
begin
  if not public.is_admin() then
    raise exception 'not_authorized';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'cannot_change_own_role';
  end if;
  select role into v_current from public.admin_roles where user_id = p_user_id;
  if v_current in ('super_admin', 'admin') and not public.is_super_admin() then
    raise exception 'not_authorized';
  end if;
  delete from public.admin_roles where user_id = p_user_id;
end;
$$;

-- Bootstrap helper for the very first administrator (service role / SQL editor only).
create or replace function public.grant_role_by_email(p_email text, p_role public.app_role)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid;
begin
  select id into v_user from public.profiles where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'user_not_found';
  end if;
  insert into public.admin_roles (user_id, role)
  values (v_user, p_role)
  on conflict (user_id) do update set role = excluded.role;
  return v_user;
end;
$$;

-- -----------------------------------------------------------------------------
-- Maintenance: expire abandoned sessions, prune rate-limit and log tables
-- -----------------------------------------------------------------------------
create or replace function public.cleanup_stale_sessions()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_row   record;
  v_count integer := 0;
begin
  for v_row in
    select id, status, current_round_id from public.game_sessions
     where status in ('waiting', 'active', 'paused')
       and (expires_at < now() or updated_at < now() - interval '3 hours')
  loop
    if v_row.status = 'waiting' or v_row.current_round_id is null then
      update public.game_sessions set status = 'cancelled', phase = 'finished', ended_at = now()
       where id = v_row.id;
      perform public.notify_session(v_row.id, 'cancelled');
    else
      update public.game_sessions set status = 'active' where id = v_row.id and status = 'paused';
      perform public._finish_session(v_row.id);
      perform public.notify_session(v_row.id, 'game_completed');
    end if;
    v_count := v_count + 1;
  end loop;

  delete from public.rate_limits where window_start < now() - interval '1 hour';
  delete from public.app_logs where created_at < now() - interval '30 days';
  return v_count;
end;
$$;
