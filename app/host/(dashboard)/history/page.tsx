import type { Metadata } from "next";
import Link from "next/link";
import { GameResultCard } from "@/components/game/game-result-card";
import { EmptyState } from "@/components/ui/feedback";
import { requireStaffPage } from "@/services/auth-service";
import { listSessions } from "@/services/host-service";
import type { SessionStatus } from "@/types/game";
import { cn } from "@/utils/cn";

export const metadata: Metadata = { title: "Game history" };

export default async function HistoryPage({ searchParams }: PageProps<"/host/history">) {
  const staff = await requireStaffPage("/host/history");
  const params = await searchParams;
  const type = params.type === "quiz" || params.type === "color" ? params.type : undefined;
  const sessions = await listSessions(staff.supabase, {
    hostId: staff.isAdmin && params.all === "1" ? undefined : staff.user.id,
    statuses: ["completed", "cancelled"],
    gameType: type,
    limit: 100,
  });

  const filters = [
    { key: undefined, label: "All games" },
    { key: "quiz", label: "Quiz" },
    { key: "color", label: "Pick the Color" },
  ] as const;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-4xl font-extrabold">Game history</h1>
        <p className="text-muted">Every finished game and its final standings.</p>
      </div>
      <nav aria-label="Filter by game" className="flex flex-wrap gap-2">
        {filters.map((f) => (
          <Link
            key={f.label}
            href={f.key ? `/host/history?type=${f.key}` : "/host/history"}
            aria-current={type === f.key ? "page" : undefined}
            className={cn("rounded-full border-2 px-4 py-1.5 text-sm font-semibold", type === f.key ? "border-ink bg-ink text-white" : "border-ink/15 bg-white hover:border-ink")}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {sessions.length === 0 ? (
        <EmptyState title="Nothing here yet" description="Finished games will be listed here with their results." />
      ) : (
        <div className="space-y-2">
          {sessions.map((s) => (
            <GameResultCard
              key={s.id}
              href={`/host/history/${s.id}`}
              title={s.title}
              gameType={s.game_type}
              status={s.status as SessionStatus}
              date={s.ended_at ?? s.created_at}
              eventName={s.event_name}
            />
          ))}
        </div>
      )}
    </div>
  );
}
