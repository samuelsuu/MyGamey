import { Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TopPlayersTable } from "@/features/leaderboard/components/top-players-table";
import { getPublicLeaderboard, getRecentWinners } from "@/features/leaderboard/public-leaderboard";
import type { GameType } from "@/types/game";
import { cn } from "@/utils/cn";
import { formatScore, timeAgo } from "@/utils/format";

export const metadata: Metadata = { title: "Leaderboard" };

const FILTERS: { key: string; label: string; gameType: GameType | null; days: number | null }[] = [
  { key: "all", label: "All time", gameType: null, days: null },
  { key: "month", label: "This month", gameType: null, days: 30 },
  { key: "quiz", label: "Quiz", gameType: "quiz", days: null },
  { key: "color", label: "Pick the Color", gameType: "color", days: null },
];

function daysAgo(days: number | null): Date | null {
  return days ? new Date(Date.now() - days * 86_400_000) : null;
}

export default async function LeaderboardPage({ searchParams }: PageProps<"/leaderboard">) {
  const params = await searchParams;
  const active = FILTERS.find((f) => f.key === params.view) ?? FILTERS[0];
  const [rows, winners] = await Promise.all([
    getPublicLeaderboard({
      gameType: active.gameType,
      since: daysAgo(active.days),
      limit: 50,
    }),
    getRecentWinners(6),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-harvest-dark">Hall of fame</p>
          <h1 className="mt-1 font-display text-5xl font-extrabold">Leaderboard</h1>
          <p className="mt-2 text-muted">Total points across every completed game. Players are matched by display name.</p>
        </div>
        <nav aria-label="Leaderboard filters" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "all" ? "/leaderboard" : `/leaderboard?view=${f.key}`}
              aria-current={f.key === active.key ? "page" : undefined}
              className={cn(
                "rounded-full border-2 px-4 py-2 text-sm font-semibold transition-colors",
                f.key === active.key ? "border-ink bg-ink text-white" : "border-ink/15 bg-white hover:border-ink",
              )}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </header>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <TopPlayersTable rows={rows} />
        <aside aria-labelledby="recent-winners">
          <h2 id="recent-winners" className="flex items-center gap-2 font-display text-2xl font-extrabold">
            <Trophy className="h-6 w-6 text-harvest-dark" aria-hidden /> Recent champions
          </h2>
          {winners && winners.length > 0 ? (
            <ul className="mt-4 space-y-2">
              {winners.map((w) => (
                <li key={w.session_id} className="rounded-2xl border-2 border-ink/10 bg-white px-4 py-3">
                  <p className="font-semibold">{w.winner}</p>
                  <p className="text-xs text-muted">
                    {w.title} · {formatScore(w.score)} pts · {timeAgo(w.ended_at)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-2xl bg-ink/5 px-4 py-6 text-center text-sm text-muted">Champions will be crowned here after the first game.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
