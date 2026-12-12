import { Activity, AlertTriangle, Brain, CheckCircle2, Gamepad2, Palette, Radio, Users } from "lucide-react";
import Link from "next/link";
import { DashboardStats } from "@/components/admin/dashboard-stats";
import { AdminPageHeader } from "@/components/admin/page-header";
import { ParticipantsChart } from "@/components/admin/participants-chart";
import { GameTypeBadge, SessionStatusBadge } from "@/components/admin/status-badge";
import { Card, CardDescription, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { getOverview, getRecentLogs, listAdminSessions } from "@/services/admin-service";
import { requireAdminPage } from "@/services/auth-service";
import { cn } from "@/utils/cn";
import { timeAgo } from "@/utils/format";

export const metadata = { title: "Overview" };

export default async function AdminOverviewPage() {
  const { supabase, displayName } = await requireAdminPage("/admin");
  const [overview, recent, logs] = await Promise.all([
    getOverview(supabase),
    listAdminSessions(supabase, { group: "all", limit: 10 }),
    getRecentLogs(supabase, 8),
  ]);

  const quizGames = overview.games_by_type.quiz ?? 0;
  const colorGames = overview.games_by_type.color ?? 0;
  const popular =
    quizGames === 0 && colorGames === 0 ? null : quizGames >= colorGames ? { name: "Harvest Quiz Challenge", icon: Brain, count: quizGames } : { name: "Pick the Color", icon: Palette, count: colorGames };
  const totalTyped = Math.max(1, quizGames + colorGames);

  return (
    <>
      <AdminPageHeader eyebrow="Admin" title={`Welcome back, ${displayName.split(" ")[0]}`} description="Here's how the Games Arena is doing." />

      <DashboardStats
        stats={[
          { label: "Games played", value: overview.total_games, icon: Gamepad2, tone: "harvest", hint: `${overview.cancelled_sessions} cancelled` },
          { label: "Participants", value: overview.total_participants, icon: Users, tone: "sky", hint: "All-time joins" },
          { label: "Live sessions", value: overview.active_sessions, icon: Radio, tone: "leaf", hint: "Waiting, active or paused" },
          { label: "Completed", value: overview.completed_sessions, icon: CheckCircle2, tone: "grape", hint: `${overview.published_quizzes}/${overview.total_quizzes} quizzes published` },
        ]}
      />

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardTitle>Players joining</CardTitle>
          <CardDescription>Participants per day, last 14 days</CardDescription>
          <div className="mt-5">
            <ParticipantsChart data={overview.participants_by_day} />
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardTitle>Most popular game</CardTitle>
          {popular ? (
            <>
              <div className="mt-4 flex items-center gap-3">
                <span className={cn("grid h-14 w-14 place-items-center rounded-2xl border-2 border-ink", popular.icon === Brain ? "bg-harvest" : "bg-grape text-white")}>
                  <popular.icon className="h-7 w-7" aria-hidden />
                </span>
                <div>
                  <p className="font-display text-xl font-extrabold">{popular.name}</p>
                  <p className="text-sm text-muted">{popular.count} completed games</p>
                </div>
              </div>
              <div className="mt-auto space-y-3 pt-6">
                <ShareBar label="Quiz" value={quizGames} total={totalTyped} className="bg-harvest" />
                <ShareBar label="Pick the Color" value={colorGames} total={totalTyped} className="bg-grape" />
              </div>
            </>
          ) : (
            <p className="mt-4 text-sm text-muted">No completed games yet. Host one to see stats here.</p>
          )}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-5 w-5 text-harvest" aria-hidden /> Recent activity
            </CardTitle>
            <Link href="/admin/sessions" className="text-sm font-semibold underline decoration-2 underline-offset-4">
              All sessions
            </Link>
          </div>
          {recent.length === 0 ? (
            <EmptyState className="mt-4" title="No games yet" description="Sessions appear here as soon as a host creates one." />
          ) : (
            <ul className="mt-4 divide-y-2 divide-ink/5">
              {recent.map((s) => (
                <li key={s.id}>
                  <Link href={`/admin/sessions/${s.id}`} className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-ink/5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{s.title}</p>
                      <p className="truncate text-xs text-muted">
                        {s.host_name ?? "Unknown host"} · {s.participant_count} players · {timeAgo(s.created_at)}
                      </p>
                    </div>
                    <span className="hidden sm:inline">
                      <GameTypeBadge type={s.game_type} />
                    </span>
                    <SessionStatusBadge status={s.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-berry" aria-hidden /> System warnings
          </CardTitle>
          <CardDescription>Latest server warnings and errors</CardDescription>
          {logs.length === 0 ? (
            <p className="mt-4 rounded-2xl bg-leaf/10 px-4 py-6 text-center text-sm font-semibold text-[#137a3f]">All quiet – no recent problems.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {logs.map((log) => (
                <li key={log.id} className="rounded-xl border-2 border-ink/5 bg-white px-3 py-2">
                  <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider">
                    <span className={log.level === "error" ? "text-berry" : "text-harvest-dark"}>{log.level}</span>
                    <span className="truncate text-muted">{log.source}</span>
                    <span className="ml-auto shrink-0 font-semibold normal-case tracking-normal text-muted">{timeAgo(log.created_at)}</span>
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-sm">{log.message}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}

function ShareBar({ label, value, total, className }: { label: string; value: number; total: number; className: string }) {
  const pct = Math.round((value / total) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm font-semibold">
        <span>{label}</span>
        <span className="tabular text-muted">
          {value} · {pct}%
        </span>
      </div>
      <div className="h-3 overflow-hidden rounded-full border-2 border-ink bg-white" role="presentation">
        <div className={cn("h-full", className)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
