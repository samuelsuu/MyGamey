import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError, toAppError } from "@/lib/errors";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { AppRole, GameType, SessionStatus } from "@/types/game";

/**
 * Administrator data access. Reads use the admin's own client (RLS grants admins full read
 * access); privileged writes go through SECURITY DEFINER functions that re-check is_admin().
 * Only the invite flow uses the service role, after requireAdminApi() has run.
 */

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------
export interface AdminOverview {
  total_games: number;
  total_participants: number;
  active_sessions: number;
  completed_sessions: number;
  cancelled_sessions: number;
  total_quizzes: number;
  published_quizzes: number;
  games_by_type: Partial<Record<GameType, number>>;
  participants_by_day: { day: string; count: number }[];
}

export async function getOverview(supabase: SupabaseClient): Promise<AdminOverview> {
  const { data, error } = await supabase.rpc("admin_overview");
  if (error) throw toAppError(error);
  return data as AdminOverview;
}

export interface LogEntry {
  id: number;
  level: "debug" | "info" | "warn" | "error";
  source: string;
  message: string;
  created_at: string;
}

export async function getRecentLogs(supabase: SupabaseClient, limit = 8): Promise<LogEntry[]> {
  const { data, error } = await supabase
    .from("app_logs")
    .select("id, level, source, message, created_at")
    .in("level", ["warn", "error"])
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw toAppError(error);
  return (data ?? []) as LogEntry[];
}

// ---------------------------------------------------------------------------
// Sessions
// ---------------------------------------------------------------------------
export const LIVE_STATUSES: SessionStatus[] = ["waiting", "active", "paused"];
export const HISTORY_STATUSES: SessionStatus[] = ["completed", "cancelled"];

export interface AdminSessionRow {
  id: string;
  pin: string;
  title: string;
  event_name: string | null;
  game_type: GameType;
  status: SessionStatus;
  phase: string;
  created_at: string;
  started_at: string | null;
  ended_at: string | null;
  host_name: string | null;
  participant_count: number;
}

type RawSession = Omit<AdminSessionRow, "host_name" | "participant_count"> & {
  host: { display_name: string | null; email: string | null } | { display_name: string | null; email: string | null }[] | null;
  game_participants: { count: number }[] | null;
};

function mapSession(row: RawSession): AdminSessionRow {
  const host = Array.isArray(row.host) ? row.host[0] : row.host;
  const { host: _host, game_participants, ...rest } = row;
  void _host;
  return {
    ...rest,
    host_name: host?.display_name ?? host?.email ?? null,
    participant_count: game_participants?.[0]?.count ?? 0,
  };
}

export async function listAdminSessions(
  supabase: SupabaseClient,
  opts: { group: "live" | "history" | "all"; gameType?: GameType; limit?: number },
): Promise<AdminSessionRow[]> {
  let query = supabase
    .from("game_sessions")
    .select(
      "id, pin, title, event_name, game_type, status, phase, created_at, started_at, ended_at, host:profiles!game_sessions_host_id_fkey(display_name, email), game_participants(count)",
    )
    .order("created_at", { ascending: false })
    .limit(opts.limit ?? 100);
  if (opts.group === "live") query = query.in("status", LIVE_STATUSES);
  if (opts.group === "history") query = query.in("status", HISTORY_STATUSES);
  if (opts.gameType) query = query.eq("game_type", opts.gameType);
  const { data, error } = await query;
  if (error) throw toAppError(error);
  return ((data ?? []) as unknown as RawSession[]).map(mapSession);
}

export interface SessionParticipantRow {
  id: string;
  display_name: string;
  status: "active" | "removed" | "left";
  avatar_seed: number;
  joined_at: string;
  last_seen_at: string;
  score: number;
  rank: number | null;
  correct_count: number;
  answered_count: number;
  lives: number;
  level: number;
  finished: boolean;
  /** Seen by the server within the heartbeat window (same 35 s rule as host_state). */
  connected: boolean;
}

export async function getSessionParticipants(supabase: SupabaseClient, sessionId: string): Promise<SessionParticipantRow[]> {
  const [{ data: participants, error }, { data: scores, error: scoreError }] = await Promise.all([
    supabase
      .from("game_participants")
      .select("id, display_name, status, avatar_seed, joined_at, last_seen_at")
      .eq("session_id", sessionId)
      .order("joined_at"),
    supabase
      .from("game_scores")
      .select("participant_id, score, rank, correct_count, answered_count, lives, level, finished_at")
      .eq("session_id", sessionId),
  ]);
  if (error) throw toAppError(error);
  if (scoreError) throw toAppError(scoreError);
  const byId = new Map((scores ?? []).map((s) => [s.participant_id as string, s]));
  const onlineSince = Date.now() - 35_000;
  return (participants ?? [])
    .map((p) => {
      const s = byId.get(p.id as string);
      return {
        id: p.id as string,
        display_name: p.display_name as string,
        status: p.status as SessionParticipantRow["status"],
        avatar_seed: p.avatar_seed as number,
        joined_at: p.joined_at as string,
        last_seen_at: p.last_seen_at as string,
        score: (s?.score as number | undefined) ?? 0,
        rank: (s?.rank as number | null | undefined) ?? null,
        correct_count: (s?.correct_count as number | undefined) ?? 0,
        answered_count: (s?.answered_count as number | undefined) ?? 0,
        lives: (s?.lives as number | undefined) ?? 0,
        level: (s?.level as number | undefined) ?? 1,
        finished: Boolean(s?.finished_at),
        connected: p.status === "active" && Date.parse(p.last_seen_at as string) > onlineSince,
      };
    })
    .sort((a, b) => b.score - a.score || a.display_name.localeCompare(b.display_name));
}

export async function endSession(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const { error } = await supabase.rpc("host_end_game", { p_session_id: sessionId });
  if (error) throw toAppError(error);
}

export async function cancelSession(supabase: SupabaseClient, sessionId: string): Promise<void> {
  const { error } = await supabase.rpc("host_cancel_session", { p_session_id: sessionId });
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Leaderboards
// ---------------------------------------------------------------------------
export interface LeaderboardFilters {
  gameType?: GameType;
  from?: string; // yyyy-mm-dd, inclusive
  to?: string; // yyyy-mm-dd, inclusive
  event?: string;
}

export interface PlayerAggregate {
  player_key: string;
  display_name: string;
  games_played: number;
  wins: number;
  total_score: number;
  best_score: number;
  avg_score: number;
  last_played: string | null;
}

/** Converts an inclusive yyyy-mm-dd "to" date into the exclusive bound the SQL expects. */
function exclusiveEnd(date: string | undefined): string | null {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

function inclusiveStart(date: string | undefined): string | null {
  if (!date) return null;
  const d = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function getTopPlayers(supabase: SupabaseClient, filters: LeaderboardFilters, limit = 50): Promise<PlayerAggregate[]> {
  const { data, error } = await supabase.rpc("leaderboard_players", {
    p_game_type: filters.gameType ?? null,
    p_from: inclusiveStart(filters.from),
    p_to: exclusiveEnd(filters.to),
    p_event: filters.event || null,
    p_limit: limit,
  });
  if (error) throw toAppError(error);
  return ((data ?? []) as PlayerAggregate[]).map((p) => ({
    ...p,
    games_played: Number(p.games_played),
    wins: Number(p.wins),
    total_score: Number(p.total_score),
    avg_score: Number(p.avg_score),
  }));
}

export interface ResultWithSession {
  id: string;
  display_name: string;
  final_rank: number;
  final_score: number;
  correct_count: number;
  answered_count: number;
  best_streak: number;
  session: { id: string; title: string; game_type: GameType; ended_at: string | null; event_name: string | null };
}

type RawResult = Omit<ResultWithSession, "session"> & { session: ResultWithSession["session"] | ResultWithSession["session"][] };

const RESULT_SELECT =
  "id, display_name, final_rank, final_score, correct_count, answered_count, best_streak, session:game_sessions!inner(id, title, game_type, ended_at, event_name, status)";

function mapResults(rows: RawResult[] | null): ResultWithSession[] {
  return (rows ?? []).map((r) => ({ ...r, session: Array.isArray(r.session) ? r.session[0] : r.session }));
}

export async function getHighestScores(supabase: SupabaseClient, filters: LeaderboardFilters, limit = 10): Promise<ResultWithSession[]> {
  let query = supabase
    .from("game_results")
    .select(RESULT_SELECT)
    .eq("session.status", "completed")
    .order("final_score", { ascending: false })
    .limit(limit);
  if (filters.gameType) query = query.eq("session.game_type", filters.gameType);
  if (filters.event) query = query.eq("session.event_name", filters.event);
  const from = inclusiveStart(filters.from);
  const to = exclusiveEnd(filters.to);
  if (from) query = query.gte("session.ended_at", from);
  if (to) query = query.lt("session.ended_at", to);
  const { data, error } = await query;
  if (error) throw toAppError(error);
  return mapResults(data as unknown as RawResult[]);
}

export async function listEventNames(supabase: SupabaseClient): Promise<string[]> {
  const { data, error } = await supabase
    .from("game_sessions")
    .select("event_name")
    .not("event_name", "is", null)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw toAppError(error);
  return [...new Set((data ?? []).map((r) => r.event_name as string))].sort((a, b) => a.localeCompare(b));
}

/** All results recorded under a (case-insensitive) display name. */
export async function getPlayerHistory(supabase: SupabaseClient, playerKey: string): Promise<ResultWithSession[]> {
  const escaped = playerKey.replace(/[\\%_]/g, (c) => `\\${c}`);
  const { data, error } = await supabase
    .from("game_results")
    .select(RESULT_SELECT)
    .ilike("display_name", escaped)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) throw toAppError(error);
  return mapResults(data as unknown as RawResult[]);
}

// ---------------------------------------------------------------------------
// Users & roles
// ---------------------------------------------------------------------------
export interface AdminUserRow {
  id: string;
  email: string | null;
  display_name: string | null;
  created_at: string;
  role: AppRole | null;
  role_granted_at: string | null;
}

export async function listUsers(supabase: SupabaseClient): Promise<AdminUserRow[]> {
  const [{ data: profiles, error }, { data: roles, error: roleError }] = await Promise.all([
    supabase.from("profiles").select("id, email, display_name, created_at").order("created_at", { ascending: false }).limit(1000),
    supabase.from("admin_roles").select("user_id, role, created_at"),
  ]);
  if (error) throw toAppError(error);
  if (roleError) throw toAppError(roleError);
  const roleById = new Map((roles ?? []).map((r) => [r.user_id as string, r]));
  return (profiles ?? []).map((p) => {
    const r = roleById.get(p.id as string);
    return {
      id: p.id as string,
      email: p.email as string | null,
      display_name: p.display_name as string | null,
      created_at: p.created_at as string,
      role: (r?.role as AppRole | undefined) ?? null,
      role_granted_at: (r?.created_at as string | undefined) ?? null,
    };
  });
}

export async function setUserRole(supabase: SupabaseClient, userId: string, role: AppRole): Promise<void> {
  const { error } = await supabase.rpc("set_user_role", { p_user_id: userId, p_role: role });
  if (error) throw toAppError(error);
}

export async function revokeUserRole(supabase: SupabaseClient, userId: string): Promise<void> {
  const { error } = await supabase.rpc("revoke_user_role", { p_user_id: userId });
  if (error) throw toAppError(error);
}

/**
 * Sends a Supabase invitation email and grants the role. If the person already has an
 * account the invite step is skipped and the role is granted directly.
 * Caller MUST have passed requireAdminApi() (and super-admin checks for admin roles).
 */
export async function inviteStaff(email: string, role: "admin" | "host", redirectTo: string): Promise<{ invited: boolean }> {
  const service = getAdminSupabase();
  const normalized = email.trim().toLowerCase();
  const { error: inviteError } = await service.auth.admin.inviteUserByEmail(normalized, { redirectTo });
  const alreadyRegistered = Boolean(inviteError && /already|registered|exists/i.test(inviteError.message));
  if (inviteError && !alreadyRegistered) {
    throw new AppError("validation_error", undefined, `Invite failed: ${inviteError.message}`);
  }
  const { error } = await service.rpc("grant_role_by_email", { p_email: normalized, p_role: role });
  if (error) throw toAppError(error);
  return { invited: !alreadyRegistered };
}
