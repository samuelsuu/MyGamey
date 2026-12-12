import { Gamepad2 } from "lucide-react";
import Link from "next/link";
import { AdminPageHeader, FilterTabs } from "@/components/admin/page-header";
import { GameTypeBadge, SessionStatusBadge } from "@/components/admin/status-badge";
import { EmptyState } from "@/components/ui/feedback";
import { SessionControls } from "@/features/admin/components/session-controls";
import { listAdminSessions, type AdminSessionRow } from "@/services/admin-service";
import { requireAdminPage } from "@/services/auth-service";
import type { GameType } from "@/types/game";
import { formatDate, formatPin, timeAgo } from "@/utils/format";

export const metadata = { title: "Sessions" };

type Tab = "live" | "history";

export default async function AdminSessionsPage({ searchParams }: PageProps<"/admin/sessions">) {
  const { supabase } = await requireAdminPage("/admin/sessions");
  const params = await searchParams;
  const tab: Tab = params.tab === "history" ? "history" : "live";
  const type: GameType | undefined = params.type === "quiz" || params.type === "color" ? params.type : undefined;

  const [live, history] = await Promise.all([
    listAdminSessions(supabase, { group: "live", gameType: type }),
    listAdminSessions(supabase, { group: "history", gameType: type, limit: 100 }),
  ]);
  const sessions = tab === "live" ? live : history;
  const href = (t: Tab, g?: GameType) => `/admin/sessions?${new URLSearchParams({ tab: t, ...(g ? { type: g } : {}) })}`;

  return (
    <>
      <AdminPageHeader
        eyebrow="Games"
        title="Sessions"
        description="Monitor live games, step in on abandoned or inappropriate sessions, and browse game history."
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs
          label="Session state"
          items={[
            { href: href("live", type), label: "Live now", active: tab === "live", count: live.length },
            { href: href("history", type), label: "History", active: tab === "history", count: history.length },
          ]}
        />
        <FilterTabs
          label="Game type"
          items={[
            { href: href(tab), label: "All games", active: !type },
            { href: href(tab, "quiz"), label: "Quiz", active: type === "quiz" },
            { href: href(tab, "color"), label: "Pick the Color", active: type === "color" },
          ]}
        />
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          icon={<Gamepad2 aria-hidden />}
          title={tab === "live" ? "No live games right now" : "No finished games yet"}
          description={tab === "live" ? "When a host opens a lobby it shows up here in real time on refresh." : "Completed and cancelled sessions will be listed here."}
        />
      ) : (
        <ul className="space-y-3">
          {sessions.map((s) => (
            <SessionRow key={s.id} session={s} live={tab === "live"} />
          ))}
        </ul>
      )}
    </>
  );
}

function SessionRow({ session: s, live }: { session: AdminSessionRow; live: boolean }) {
  return (
    <li className="flex flex-col gap-3 rounded-2xl border-2 border-ink/10 bg-paper p-4 lg:flex-row lg:items-center">
      <Link href={`/admin/sessions/${s.id}`} className="min-w-0 flex-1 rounded-xl hover:underline">
        <p className="flex flex-wrap items-center gap-2">
          <span className="truncate font-semibold">{s.title}</span>
          <GameTypeBadge type={s.game_type} />
          <SessionStatusBadge status={s.status} />
        </p>
        <p className="mt-1 text-xs text-muted">
          PIN {formatPin(s.pin)} · {s.participant_count} players · host {s.host_name ?? "unknown"}
          {s.event_name ? ` · ${s.event_name}` : ""} · {live ? `opened ${timeAgo(s.created_at)}` : formatDate(s.ended_at ?? s.created_at)}
          {live && s.status !== "waiting" ? ` · phase: ${s.phase}` : ""}
        </p>
      </Link>
      {live ? (
        <SessionControls sessionId={s.id} title={s.title} compact />
      ) : (
        <Link href={`/admin/sessions/${s.id}`} className="text-sm font-semibold underline decoration-2 underline-offset-4">
          View results
        </Link>
      )}
    </li>
  );
}
