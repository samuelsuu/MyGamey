import type { LeaderboardRow } from "@/components/game/leaderboard";
import type { LeaderboardEntry } from "@/types/game";

/** Maps server leaderboard entries to the presentational Leaderboard rows. */
export function toLeaderboardRows(entries: LeaderboardEntry[], meta?: (e: LeaderboardEntry) => string | undefined): LeaderboardRow[] {
  return entries.map((e) => ({
    id: e.participant_id,
    name: e.display_name,
    score: e.score,
    rank: e.rank,
    previousRank: e.previous_rank,
    previousScore: e.previous_score,
    avatarSeed: e.avatar_seed,
    streak: e.streak,
    meta: meta?.(e),
  }));
}
