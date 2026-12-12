-- =============================================================================
-- Harvest of LC – Games Arena
-- Migration 6: per-session question timer + "first correct answer takes the points".
--
-- settings.time_limit_seconds   – optional fixed timer for every question (5–120 s)
-- settings.scoring_mode         – 'speed'          : every correct answer scores, faster = more
--                                 'first_correct'  : only the earliest correct answer scores,
--                                                    and it earns the question's full points
-- The winner is decided by the server's own answer timestamps when the round closes.
-- =============================================================================

-- Session creation: accept the new settings (replaces the wrapper from migration 5).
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
  v_id    uuid;
  v_limit integer := (p_settings ->> 'time_limit_seconds')::integer;
begin
  v_id := public._create_game_session_base(p_game_type, p_quiz_id, p_title, p_event_name, p_settings);
  if p_game_type = 'quiz' then
    update public.game_sessions
       set settings = settings || jsonb_build_object(
             'auto_advance', coalesce((p_settings ->> 'auto_advance')::boolean, true),
             'reveal_seconds', least(greatest(coalesce((p_settings ->> 'reveal_seconds')::integer, 5), 2), 60),
             'leaderboard_seconds', least(greatest(coalesce((p_settings ->> 'leaderboard_seconds')::integer, 6), 2), 60),
             'scoring_mode', case when p_settings ->> 'scoring_mode' = 'first_correct' then 'first_correct' else 'speed' end,
             'time_limit_seconds', case when v_limit is null then null else least(greatest(v_limit, 5), 120) end)
     where id = v_id;
  end if;
  return v_id;
end;
$$;

-- Question start: honour the session-wide timer when set.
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
  v_limit     integer;
  v_override  integer;
  v_round_id  uuid;
  v_start     timestamptz;
begin
  select quiz_id, coalesce((settings ->> 'lead_in_seconds')::integer, 3), (settings ->> 'time_limit_seconds')::integer
    into v_quiz_id, v_lead_in, v_override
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

  v_limit := coalesce(v_override, v_question.time_limit_seconds);

  v_snapshot := jsonb_build_object(
    'question_id', v_question.id,
    'prompt', v_question.prompt,
    'image_url', v_question.image_url,
    'question_type', v_question.question_type,
    'time_limit_seconds', v_limit,
    'points', v_question.points,
    'options', (
      select coalesce(jsonb_agg(jsonb_build_object('index', o.position, 'label', o.label, 'is_correct', o.is_correct)
                                order by o.position), '[]'::jsonb)
        from public.quiz_options o where o.question_id = v_question.id
    )
  );

  v_start := clock_timestamp() + make_interval(secs => v_lead_in);

  insert into public.game_rounds (session_id, round_number, question_id, question_snapshot, started_at, ends_at)
  values (p_session_id, v_number, v_question.id, v_snapshot, v_start, v_start + make_interval(secs => v_limit))
  returning id into v_round_id;

  update public.game_sessions
     set current_round_id = v_round_id,
         phase = 'question',
         settings = jsonb_set(settings, '{total_questions}', to_jsonb(v_total))
   where id = p_session_id;
  return true;
end;
$$;

-- The earliest correct answer of a round (server timestamps; ties broken by response time, then id).
create or replace function public._round_first_correct(p_round_id uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select a.id
    from public.participant_answers a
    join public.game_participants p on p.id = a.participant_id
   where a.round_id = p_round_id and a.is_correct and p.status <> 'removed'
   order by a.answered_at, a.response_ms, a.id
   limit 1;
$$;

-- Round close: in first_correct mode, rewrite the round's points before they are applied.
-- Still runs exactly once per round (same closed_at guard as before).
create or replace function public._close_round(p_round_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_session_id uuid;
  v_mode       text;
  v_winner     uuid;
begin
  update public.game_rounds
     set closed_at = clock_timestamp(), paused_at = null
   where id = p_round_id and closed_at is null
   returning session_id into v_session_id;

  if v_session_id is null then
    return false;
  end if;

  select settings ->> 'scoring_mode' into v_mode from public.game_sessions where id = v_session_id;
  if v_mode = 'first_correct' then
    v_winner := public._round_first_correct(p_round_id);
    update public.participant_answers a
       set points = case when a.id = v_winner
                         then coalesce((select (question_snapshot ->> 'points')::integer from public.game_rounds where id = p_round_id), 1000)
                         else 0 end
     where a.round_id = p_round_id;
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

-- Who got the current (closed) question first – null while the question is open or nobody was right.
create or replace function public._round_winner_json(p_session public.game_sessions)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case
    when p_session.current_round_id is null
         or coalesce(p_session.settings ->> 'scoring_mode', 'speed') <> 'first_correct' then null
    else (
      select jsonb_build_object('participant_id', p.id, 'display_name', p.display_name,
                                'avatar_seed', p.avatar_seed, 'response_ms', a.response_ms, 'points', a.points)
        from public.game_rounds r
        join public.participant_answers a on a.id = public._round_first_correct(r.id)
        join public.game_participants p on p.id = a.participant_id
       where r.id = p_session.current_round_id and r.closed_at is not null
    )
  end;
$$;

-- Snapshots: add scoring_mode and the round winner (replaces the wrappers from migration 5).
create or replace function public.participant_state(p_participant_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_state   jsonb := public._participant_state_base(p_participant_id);
  v_session public.game_sessions;
begin
  select * into v_session from public.game_sessions where id = (v_state #>> '{session,id}')::uuid;
  v_state := jsonb_set(v_state, '{session,auto_next_at}', coalesce(to_jsonb(public._auto_next_at(v_session)), 'null'::jsonb));
  v_state := jsonb_set(v_state, '{session,scoring_mode}', to_jsonb(coalesce(v_session.settings ->> 'scoring_mode', 'speed')));
  return v_state || jsonb_build_object('round_winner', public._round_winner_json(v_session));
end;
$$;

create or replace function public.host_state(p_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_state   jsonb := public._host_state_base(p_session_id);
  v_session public.game_sessions;
begin
  select * into v_session from public.game_sessions where id = p_session_id;
  v_state := jsonb_set(v_state, '{session,auto_next_at}', coalesce(to_jsonb(public._auto_next_at(v_session)), 'null'::jsonb));
  return v_state || jsonb_build_object('round_winner', public._round_winner_json(v_session));
end;
$$;

revoke execute on function public._round_first_correct(uuid) from public, anon, authenticated;
revoke execute on function public._round_winner_json(public.game_sessions) from public, anon, authenticated;
