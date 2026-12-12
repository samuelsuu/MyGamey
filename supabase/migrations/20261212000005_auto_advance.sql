-- =============================================================================
-- Harvest of LC – Games Arena
-- Migration 5: quiz auto-advance.
--
-- When settings.auto_advance is on (default for quizzes), the server moves the game along
-- on its own: question (timer) → reveal (reveal_seconds) → leaderboard (leaderboard_seconds)
-- → next question … → final results. The host can still advance early at any point.
-- Pausing freezes the countdown; resuming gives the remaining time back.
-- =============================================================================

alter table public.game_sessions
  add column if not exists phase_changed_at timestamptz not null default now(),
  add column if not exists paused_at timestamptz;

-- Every phase change is timestamped by the database itself.
create or replace function public.stamp_phase_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.phase is distinct from old.phase then
    new.phase_changed_at := clock_timestamp();
  end if;
  return new;
end;
$$;

drop trigger if exists game_sessions_phase_stamp on public.game_sessions;
create trigger game_sessions_phase_stamp before update of phase on public.game_sessions
  for each row execute function public.stamp_phase_change();

-- When (server time) the current reveal/leaderboard screen should advance; null if not applicable.
create or replace function public._auto_next_at(p_session public.game_sessions)
returns timestamptz
language sql stable set search_path = ''
as $$
  select case
    when p_session.game_type <> 'quiz' or p_session.status <> 'active'
         or not coalesce((p_session.settings ->> 'auto_advance')::boolean, true) then null
    when p_session.phase = 'reveal' then
      p_session.phase_changed_at + make_interval(secs => coalesce((p_session.settings ->> 'reveal_seconds')::integer, 5))
    when p_session.phase = 'leaderboard' then
      p_session.phase_changed_at + make_interval(secs => coalesce((p_session.settings ->> 'leaderboard_seconds')::integer, 6))
    else null
  end;
$$;

-- Lazy sync, now with auto-advance. Transitions take the session lock with SKIP LOCKED so
-- hundreds of concurrent state reads never queue behind each other; exactly one advances.
create or replace function public._sync_session(p_session_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_session public.game_sessions;
  v_round   record;
  v_active  integer;
  v_done    integer;
  v_next_at timestamptz;
begin
  select * into v_session from public.game_sessions where id = p_session_id;
  if not found or v_session.status <> 'active' or v_session.current_round_id is null then
    return;
  end if;

  -- Quiz auto-advance (reveal → leaderboard → next question / finish).
  if v_session.game_type = 'quiz' and v_session.phase in ('reveal', 'leaderboard') then
    v_next_at := public._auto_next_at(v_session);
    if v_next_at is null or clock_timestamp() < v_next_at then
      return;
    end if;
    select * into v_session from public.game_sessions where id = p_session_id for no key update skip locked;
    if not found then
      return; -- another request is advancing right now
    end if;
    v_next_at := public._auto_next_at(v_session);
    if v_next_at is null or clock_timestamp() < v_next_at then
      return; -- already advanced / paused meanwhile
    end if;
    if v_session.phase = 'reveal' then
      update public.game_sessions set phase = 'leaderboard' where id = p_session_id;
      perform public.notify_session(p_session_id, 'leaderboard');
    elsif public._start_quiz_round(p_session_id) then
      perform public.notify_session(p_session_id, 'question_started');
    else
      perform public._finish_session(p_session_id);
      perform public.notify_session(p_session_id, 'game_completed');
    end if;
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

-- Pause/resume also freeze the auto-advance countdown.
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
  update public.game_sessions set status = 'paused', paused_at = clock_timestamp() where id = p_session_id;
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
      v_delta := clock_timestamp() - v_paused;
      update public.game_rounds
         set started_at = started_at + v_delta, ends_at = ends_at + v_delta, paused_at = null
       where id = v_session.current_round_id;
      update public.color_challenges
         set issued_at = issued_at + v_delta, expires_at = expires_at + v_delta
       where session_id = p_session_id and resolved_at is null;
    end if;
  end if;
  -- Give back the paused time on reveal/leaderboard screens too (no trigger: phase unchanged).
  update public.game_sessions
     set status = 'active',
         phase_changed_at = phase_changed_at + coalesce(clock_timestamp() - paused_at, interval '0'),
         paused_at = null
   where id = p_session_id;
  perform public.notify_session(p_session_id, 'resumed');
end;
$$;

-- -----------------------------------------------------------------------------
-- Session creation: accept auto-advance settings (wraps the original function).
-- -----------------------------------------------------------------------------
alter function public.create_game_session(public.game_type, uuid, text, text, jsonb)
  rename to _create_game_session_base;
revoke execute on function public._create_game_session_base(public.game_type, uuid, text, text, jsonb) from public, anon, authenticated;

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
  v_id uuid;
begin
  v_id := public._create_game_session_base(p_game_type, p_quiz_id, p_title, p_event_name, p_settings);
  if p_game_type = 'quiz' then
    update public.game_sessions
       set settings = settings || jsonb_build_object(
             'auto_advance', coalesce((p_settings ->> 'auto_advance')::boolean, true),
             'reveal_seconds', least(greatest(coalesce((p_settings ->> 'reveal_seconds')::integer, 5), 2), 60),
             'leaderboard_seconds', least(greatest(coalesce((p_settings ->> 'leaderboard_seconds')::integer, 6), 2), 60))
     where id = v_id;
  end if;
  return v_id;
end;
$$;
revoke execute on function public.create_game_session(public.game_type, uuid, text, text, jsonb) from public, anon;
grant execute on function public.create_game_session(public.game_type, uuid, text, text, jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Snapshots: expose auto_next_at so every screen can show "Next in 3…" and refresh on time.
-- -----------------------------------------------------------------------------
alter function public.participant_state(uuid) rename to _participant_state_base;
revoke execute on function public._participant_state_base(uuid) from public, anon, authenticated, service_role;

create or replace function public.participant_state(p_participant_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_state   jsonb := public._participant_state_base(p_participant_id);
  v_session public.game_sessions;
begin
  select * into v_session from public.game_sessions where id = (v_state #>> '{session,id}')::uuid;
  return jsonb_set(v_state, '{session,auto_next_at}', coalesce(to_jsonb(public._auto_next_at(v_session)), 'null'::jsonb));
end;
$$;
revoke execute on function public.participant_state(uuid) from public, anon, authenticated;
grant execute on function public.participant_state(uuid) to service_role;

alter function public.host_state(uuid) rename to _host_state_base;
revoke execute on function public._host_state_base(uuid) from public, anon, authenticated;

create or replace function public.host_state(p_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_state   jsonb := public._host_state_base(p_session_id);
  v_session public.game_sessions;
begin
  select * into v_session from public.game_sessions where id = p_session_id;
  return jsonb_set(v_state, '{session,auto_next_at}', coalesce(to_jsonb(public._auto_next_at(v_session)), 'null'::jsonb));
end;
$$;
revoke execute on function public.host_state(uuid) from public, anon;
grant execute on function public.host_state(uuid) to authenticated;

revoke execute on function public._auto_next_at(public.game_sessions) from public, anon, authenticated;
revoke execute on function public.stamp_phase_change() from public, anon, authenticated;
