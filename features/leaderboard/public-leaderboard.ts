import "server-only";

import { isSupabaseConfigured } from "@/lib/env";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { GameType } from "@/types/game";

export interface PublicPlayerRow {
  player_key: string;
  display_name: string;
  games_played: number;
  wins: number;
  total_score: number;
  best_score: number;
  avg_score: number;
  last_played: string | null;
}

/**
 * Public, aggregated standings (display names and scores only – nothing sensitive).
 * Returns null when the backend is not configured so pages can render an empty state.
 */
export async function getPublicLeaderboard(
  opts: { gameType?: GameType | null; limit?: number; since?: Date | null; event?: string | null } = {},
): Promise<PublicPlayerRow[] | null> {
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const { data, error } = await getAdminSupabase().rpc("leaderboard_players", {
      p_game_type: opts.gameType ?? null,
      p_from: opts.since ? opts.since.toISOString() : null,
      p_to: null,
      p_event: opts.event ?? null,
      p_limit: opts.limit ?? 20,
    });
    if (error) return null;
    return (data ?? []) as PublicPlayerRow[];
  } catch {
    return null;
  }
}

export interface RecentWinner {
  session_id: string;
  title: string;
  game_type: GameType;
  ended_at: string;
  winner: string;
  score: number;
}

export async function getRecentWinners(limit = 6): Promise<RecentWinner[] | null> {
  if (!isSupabaseConfigured() || !process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  try {
    const { data, error } = await getAdminSupabase()
      .from("game_results")
      .select("session_id, display_name, final_score, game_sessions!inner(title, game_type, ended_at, status)")
      .eq("final_rank", 1)
      .eq("game_sessions.status", "completed")
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) return null;
    return (data ?? []).map((row) => {
      const s = (Array.isArray(row.game_sessions) ? row.game_sessions[0] : row.game_sessions) as {
        title: string;
        game_type: GameType;
        ended_at: string;
      };
      return {
        session_id: row.session_id as string,
        title: s.title,
        game_type: s.game_type,
        ended_at: s.ended_at,
        winner: row.display_name as string,
        score: row.final_score as number,
      };
    });
  } catch {
    return null;
  }
}
