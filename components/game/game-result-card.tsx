import { Brain, Palette, Trophy, Users } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/feedback";
import type { GameType, SessionStatus } from "@/types/game";
import { formatDate } from "@/utils/format";

const STATUS_TONE: Record<SessionStatus, "leaf" | "sky" | "sun" | "neutral" | "berry"> = {
  waiting: "sky",
  active: "leaf",
  paused: "sun",
  completed: "neutral",
  cancelled: "berry",
};

/** Compact summary of a game session for history lists. */
export function GameResultCard({
  href,
  title,
  gameType,
  status,
  date,
  players,
  winner,
  eventName,
}: {
  href: string;
  title: string;
  gameType: GameType;
  status: SessionStatus;
  date: string | null;
  players?: number;
  winner?: { name: string; score: number } | null;
  eventName?: string | null;
}) {
  const Icon = gameType === "quiz" ? Brain : Palette;
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-2xl border-2 border-ink/10 bg-white p-4 transition-all hover:-translate-y-0.5 hover:border-ink"
    >
      <span className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl border-2 border-ink ${gameType === "quiz" ? "bg-harvest" : "bg-grape text-white"}`}>
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{title}</p>
        <p className="truncate text-xs text-muted">
          {formatDate(date)}
          {eventName ? ` · ${eventName}` : ""}
        </p>
      </div>
      <div className="hidden flex-col items-end gap-1 text-right text-xs sm:flex">
        {winner ? (
          <span className="inline-flex items-center gap-1 font-semibold">
            <Trophy className="h-3.5 w-3.5 text-harvest" aria-hidden /> {winner.name}
          </span>
        ) : null}
        {players !== undefined ? (
          <span className="inline-flex items-center gap-1 text-muted">
            <Users className="h-3.5 w-3.5" aria-hidden /> {players}
          </span>
        ) : null}
      </div>
      <Badge tone={STATUS_TONE[status]}>{status}</Badge>
    </Link>
  );
}
