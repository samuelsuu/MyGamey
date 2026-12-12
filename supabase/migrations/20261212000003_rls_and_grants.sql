-- =============================================================================
-- Harvest of LC – Games Arena
-- Migration 3: Row Level Security + function privileges
--
-- Model
--   * anon (browsers of players) gets NO table access at all. Players talk only to the
--     Next.js API, which uses the service role after authenticating their secret token.
--   * authenticated users only see data through policies below; staff = row in admin_roles.
--   * All writes to live game tables happen inside SECURITY DEFINER functions.
-- =============================================================================

alter table public.profiles            enable row level security;
alter table public.admin_roles         enable row level security;
alter table public.quiz_categories     enable row level security;
alter table public.quizzes             enable row level security;
alter table public.quiz_questions      enable row level security;
alter table public.quiz_options        enable row level security;
alter table public.game_sessions       enable row level security;
alter table public.game_participants   enable row level security;
alter table public.game_rounds         enable row level security;
alter table public.participant_answers enable row level security;
alter table public.game_scores         enable row level security;
alter table public.color_challenges    enable row level security;
alter table public.color_submissions   enable row level security;
alter table public.game_results        enable row level security;
alter table public.rate_limits         enable row level security;
alter table public.app_logs            enable row level security;

-- profiles --------------------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- admin_roles (writes only via set_user_role / revoke_user_role) ----------------
create policy admin_roles_select on public.admin_roles for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- quiz_categories -------------------------------------------------------------
create policy quiz_categories_select on public.quiz_categories for select to authenticated
  using (public.is_staff());
create policy quiz_categories_insert on public.quiz_categories for insert to authenticated
  with check (public.is_admin());
create policy quiz_categories_update on public.quiz_categories for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy quiz_categories_delete on public.quiz_categories for delete to authenticated
  using (public.is_admin());

-- quizzes ---------------------------------------------------------------------
create policy quizzes_select on public.quizzes for select to authenticated
  using (public.is_admin() or created_by = (select auth.uid()) or (is_published and public.is_staff()));
create policy quizzes_insert on public.quizzes for insert to authenticated
  with check (public.is_staff() and created_by = (select auth.uid()));
create policy quizzes_update on public.quizzes for update to authenticated
  using (public.can_manage_quiz(id)) with check (public.can_manage_quiz(id));
create policy quizzes_delete on public.quizzes for delete to authenticated
  using (public.can_manage_quiz(id));

-- quiz_questions --------------------------------------------------------------
create policy quiz_questions_select on public.quiz_questions for select to authenticated
  using (public.can_view_quiz(quiz_id));
create policy quiz_questions_insert on public.quiz_questions for insert to authenticated
  with check (public.can_manage_quiz(quiz_id));
create policy quiz_questions_update on public.quiz_questions for update to authenticated
  using (public.can_manage_quiz(quiz_id)) with check (public.can_manage_quiz(quiz_id));
create policy quiz_questions_delete on public.quiz_questions for delete to authenticated
  using (public.can_manage_quiz(quiz_id));

-- quiz_options ----------------------------------------------------------------
create policy quiz_options_select on public.quiz_options for select to authenticated
  using (public.can_view_quiz(public.question_quiz_id(question_id)));
create policy quiz_options_insert on public.quiz_options for insert to authenticated
  with check (public.can_manage_quiz(public.question_quiz_id(question_id)));
create policy quiz_options_update on public.quiz_options for update to authenticated
  using (public.can_manage_quiz(public.question_quiz_id(question_id)))
  with check (public.can_manage_quiz(public.question_quiz_id(question_id)));
create policy quiz_options_delete on public.quiz_options for delete to authenticated
  using (public.can_manage_quiz(public.question_quiz_id(question_id)));

-- live game tables: read-only to the session's host and administrators ----------
create policy game_sessions_select on public.game_sessions for select to authenticated
  using (host_id = (select auth.uid()) or public.is_admin());
create policy game_participants_select on public.game_participants for select to authenticated
  using (public.can_manage_session(session_id));
create policy game_rounds_select on public.game_rounds for select to authenticated
  using (public.can_manage_session(session_id));
create policy participant_answers_select on public.participant_answers for select to authenticated
  using (public.can_manage_session(session_id));
create policy game_scores_select on public.game_scores for select to authenticated
  using (public.can_manage_session(session_id));
create policy color_challenges_select on public.color_challenges for select to authenticated
  using (public.can_manage_session(session_id));
create policy color_submissions_select on public.color_submissions for select to authenticated
  using (public.can_manage_session(session_id));
create policy game_results_select on public.game_results for select to authenticated
  using (public.can_manage_session(session_id));

-- infrastructure ----------------------------------------------------------------
create policy app_logs_select on public.app_logs for select to authenticated
  using (public.is_admin());
-- rate_limits: no policies → inaccessible except to the service role.

revoke all on public.rate_limits from anon, authenticated;
revoke all on public.app_logs from anon, authenticated;
grant select on public.app_logs to authenticated;
-- Participant token hashes and IP hashes are never readable through the Data API:
-- replace the table-wide grant with an explicit column list (a column-level REVOKE alone
-- would not override Supabase's default table-level grant).
revoke all on public.game_participants from anon, authenticated;
grant select (id, session_id, display_name, status, avatar_seed, team_id, joined_at, last_seen_at)
  on public.game_participants to authenticated;
-- Live game tables are written exclusively by SECURITY DEFINER functions.
revoke insert, update, delete, truncate on
  public.game_sessions, public.game_rounds, public.participant_answers, public.game_scores,
  public.color_challenges, public.color_submissions, public.game_results, public.admin_roles
  from anon, authenticated;

-- =============================================================================
-- Function privileges: deny by default, then grant precisely.
-- =============================================================================
revoke execute on all functions in schema public from public, anon, authenticated;

-- RLS helper predicates must be executable by any role that evaluates a policy.
grant execute on function
  public.app_user_role(),
  public.is_staff(),
  public.is_admin(),
  public.is_super_admin(),
  public.can_manage_session(uuid),
  public.can_manage_quiz(uuid),
  public.can_view_quiz(uuid),
  public.question_quiz_id(uuid),
  public.quiz_points(integer, numeric, numeric, numeric, integer, numeric),
  public.color_points(public.color_mode, integer, integer, numeric, numeric, integer)
to anon, authenticated;

-- Host & admin API (authorization enforced inside each function via auth.uid()).
grant execute on function
  public.create_game_session(public.game_type, uuid, text, text, jsonb),
  public.host_start_game(uuid),
  public.host_next_question(uuid),
  public.host_close_question(uuid),
  public.host_show_leaderboard(uuid),
  public.host_pause(uuid),
  public.host_resume(uuid),
  public.host_end_game(uuid),
  public.host_cancel_session(uuid),
  public.host_remove_participant(uuid),
  public.host_restart_session(uuid),
  public.host_state(uuid),
  public.save_quiz(jsonb),
  public.admin_overview(),
  public.leaderboard_players(public.game_type, timestamptz, timestamptz, text, integer),
  public.set_user_role(uuid, public.app_role),
  public.revoke_user_role(uuid)
to authenticated;

-- Participant API + infrastructure: server-only.
grant execute on function
  public.join_session(text, text, text, text),
  public.leave_session(uuid, boolean),
  public.participant_state(uuid),
  public.submit_quiz_answer(uuid, uuid, integer),
  public.issue_color_challenge(uuid, public.color_mode, integer, jsonb, jsonb, integer, integer),
  public.submit_color_answer(uuid, uuid, jsonb),
  public.sync_session(uuid),
  public.check_rate_limit(text, integer, integer),
  public.log_event(text, text, text, jsonb),
  public.leaderboard_players(public.game_type, timestamptz, timestamptz, text, integer),
  public.grant_role_by_email(text, public.app_role),
  public.cleanup_stale_sessions()
to service_role;
