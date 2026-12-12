import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { toAppError } from "@/lib/errors";
import type { CreateSessionInput, HostAction } from "@/lib/validation";
import type { HostState } from "@/types/game";

/**
 * Host controls. Calls run with the host's own JWT; each database function re-checks that the
 * caller hosts the session (or is an admin), so a compromised UI cannot control other games.
 */

export async function createSession(supabase: SupabaseClient, input: CreateSessionInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_game_session", {
    p_game_type: input.gameType,
    p_quiz_id: input.gameType === "quiz" ? input.quizId : null,
    p_title: input.title || null,
    p_event_name: input.eventName || null,
    p_settings: input.settings,
  });
  if (error) throw toAppError(error);
  return data as string;
}

const ACTION_FUNCTIONS: Record<Exclude<HostAction, "restart">, string> = {
  start: "host_start_game",
  next: "host_next_question",
  close: "host_close_question",
  leaderboard: "host_show_leaderboard",
  pause: "host_pause",
  resume: "host_resume",
  end: "host_end_game",
  cancel: "host_cancel_session",
};

export async function runHostAction(
  supabase: SupabaseClient,
  sessionId: string,
  action: HostAction,
): Promise<{ nextSessionId?: string }> {
  if (action === "restart") {
    const { data, error } = await supabase.rpc("host_restart_session", { p_session_id: sessionId });
    if (error) throw toAppError(error);
    return { nextSessionId: data as string };
  }
  const { error } = await supabase.rpc(ACTION_FUNCTIONS[action], { p_session_id: sessionId });
  if (error) throw toAppError(error);
  return {};
}

export async function getHostState(supabase: SupabaseClient, sessionId: string): Promise<HostState> {
  const { data, error } = await supabase.rpc("host_state", { p_session_id: sessionId });
  if (error) throw toAppError(error);
  return data as HostState;
}

export async function removeParticipant(supabase: SupabaseClient, participantId: string): Promise<void> {
  const { error } = await supabase.rpc("host_remove_participant", { p_participant_id: participantId });
  if (error) throw toAppError(error);
}

export interface SessionListItem {
  id: string;
  pin: string;
  title: string;
  event_name: string | null;
  game_type: "quiz" | "color";
  status: string;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  host_id: string | null;
}

export async function listSessions(
  supabase: SupabaseClient,
  opts: { statuses?: string[]; hostId?: string; limit?: number; gameType?: "quiz" | "color" } = {},
): Promise<SessionListItem[]> {
  let query = supabase
    .from("game_sessions")
    .select("id, pin, title, event_name, game_type, status, created_at, started_at, ended_at, host_id")
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 50);
  if (opts.statuses?.length) query = query.in("status", opts.statuses);
  if (opts.hostId) query = query.eq("host_id", opts.hostId);
  if (opts.gameType) query = query.eq("game_type", opts.gameType);
  const { data, error } = await query;
  if (error) throw toAppError(error);
  return (data ?? []) as SessionListItem[];
}

export interface SessionResults {
  session: SessionListItem & { settings: Record<string, unknown> };
  results: {
    participant_id: string | null;
    display_name: string;
    final_rank: number;
    final_score: number;
    correct_count: number;
    answered_count: number;
    best_streak: number;
  }[];
  participantCount: number;
  rounds: { round_number: number; question_snapshot: Record<string, unknown> | null; answers: number }[];
}

export async function getSessionResults(supabase: SupabaseClient, sessionId: string): Promise<SessionResults | null> {
  const [{ data: session, error }, { data: results }, { count }, { data: rounds }] = await Promise.all([
    supabase
      .from("game_sessions")
      .select("id, pin, title, event_name, game_type, status, created_at, started_at, ended_at, host_id, settings")
      .eq("id", sessionId)
      .maybeSingle(),
    supabase
      .from("game_results")
      .select("participant_id, display_name, final_rank, final_score, correct_count, answered_count, best_streak")
      .eq("session_id", sessionId)
      .order("final_rank")
      .order("display_name"),
    supabase.from("game_participants").select("id", { count: "exact", head: true }).eq("session_id", sessionId),
    supabase
      .from("game_rounds")
      .select("round_number, question_snapshot, participant_answers(count)")
      .eq("session_id", sessionId)
      .order("round_number"),
  ]);
  if (error) throw toAppError(error);
  if (!session) return null;
  return {
    session: session as SessionResults["session"],
    results: (results ?? []) as SessionResults["results"],
    participantCount: count ?? 0,
    rounds: (rounds ?? []).map((r) => ({
      round_number: r.round_number as number,
      question_snapshot: r.question_snapshot as Record<string, unknown> | null,
      answers: ((r.participant_answers as { count: number }[] | null)?.[0]?.count ?? 0) as number,
    })),
  };
}
