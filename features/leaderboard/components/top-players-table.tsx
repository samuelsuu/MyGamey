import { Crown } from "lucide-react";
import { ParticipantAvatar } from "@/components/game/participant-avatar";
import { EmptyState } from "@/components/ui/feedback";
import { cn } from "@/utils/cn";
import { formatScore } from "@/utils/format";
import type { PublicPlayerRow } from "../public-leaderboard";

function seedFor(key: string): number {
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}

export function TopPlayersTable({ rows, compact = false }: { rows: PublicPlayerRow[] | null; compact?: boolean }) {
  if (!rows || rows.length === 0) {
    return (
      <EmptyState
        title="The leaderboard is waiting"
        description={rows === null ? "Scores appear here once games are played on this server." : "No games have finished yet. Be the first name up here!"}
        icon={<Crown aria-hidden />}
      />
    );
  }
  return (
    <ol className="space-y-2" aria-label="Top players">
      {rows.map((row, i) => (
        <li
          key={row.player_key}
          className={cn(
            "flex items-center gap-3 rounded-2xl border-2 bg-white px-3 py-2.5 sm:px-4",
            i === 0 ? "border-ink shadow-pop-sm" : "border-ink/10",
          )}
        >
          <span
            className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-xl font-display text-lg font-extrabold",
              i === 0 ? "bg-sun" : i === 1 ? "bg-[#dfe3ee]" : i === 2 ? "bg-[#f0b27a]" : "bg-ink/5",
            )}
          >
            {i + 1}
          </span>
          <ParticipantAvatar name={row.display_name} seed={seedFor(row.player_key)} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{row.display_name}</p>
            {!compact ? (
              <p className="text-xs text-muted">
                {row.games_played} {row.games_played === 1 ? "game" : "games"} · {row.wins} {row.wins === 1 ? "win" : "wins"} · best {formatScore(row.best_score)}
              </p>
            ) : null}
          </div>
          <span className="font-display text-lg font-extrabold tabular">{formatScore(row.total_score)}</span>
        </li>
      ))}
    </ol>
  );
}
