/** Leaderboard maths shared by host, player and admin views. */

export interface ScoredEntry {
  id: string;
  score: number;
}

/**
 * Standard competition ranking ("1224"): equal scores share a rank and the next rank skips.
 * Matches SQL rank() over (order by score desc). Ties are ordered by the optional tiebreak.
 */
export function rankEntries<T extends ScoredEntry>(
  entries: readonly T[],
  tiebreak: (a: T, b: T) => number = () => 0,
): (T & { rank: number })[] {
  const sorted = [...entries].sort((a, b) => b.score - a.score || tiebreak(a, b));
  let previousScore: number | null = null;
  let previousRank = 0;
  return sorted.map((entry, index) => {
    const rank = previousScore !== null && entry.score === previousScore ? previousRank : index + 1;
    previousScore = entry.score;
    previousRank = rank;
    return { ...entry, rank };
  });
}

/** Positive = climbed that many places, negative = dropped, 0 = unchanged / new. */
export function rankMovement(rank: number | null | undefined, previousRank: number | null | undefined): number {
  if (rank == null || previousRank == null) return 0;
  return previousRank - rank;
}

export function scoreGain(score: number, previousScore: number | null | undefined): number {
  return Math.max(0, score - (previousScore ?? score));
}

/** Points needed to catch the player directly above (null for the leader). */
export function gapToNext<T extends ScoredEntry & { rank: number }>(entries: readonly T[], id: string): number | null {
  const sorted = [...entries].sort((a, b) => a.rank - b.rank);
  const index = sorted.findIndex((e) => e.id === id);
  if (index <= 0) return null;
  const me = sorted[index];
  const above = sorted.slice(0, index).reverse().find((e) => e.score > me.score);
  return above ? above.score - me.score : null;
}

export function podium<T extends { rank: number }>(entries: readonly T[]): { first: T[]; second: T[]; third: T[] } {
  return {
    first: entries.filter((e) => e.rank === 1),
    second: entries.filter((e) => e.rank === 2),
    third: entries.filter((e) => e.rank === 3),
  };
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}
