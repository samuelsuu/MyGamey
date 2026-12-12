import type { LeaderboardRow } from "@/components/game/leaderboard";
import type { LeaderboardEntry } from "@/types/game";

/** Maps server leaderboard entries to the shared Leaderboard component rows. */
export function colorLeaderboardRows(entries: readonly LeaderboardEntry[]): LeaderboardRow[] {
  return entries.map((e) => ({
    id: e.participant_id,
    name: e.display_name,
    score: e.score,
    rank: e.rank,
    previousRank: null,
    previousScore: null,
    avatarSeed: e.avatar_seed,
    streak: e.streak,
    meta: e.finished || e.lives <= 0 ? `Out · level ${e.level}` : `Level ${e.level} · ${e.lives} ${e.lives === 1 ? "life" : "lives"} left`,
  }));
}
