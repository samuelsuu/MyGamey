import { Brain, Palette, Plus, Radio } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { GameResultCard } from "@/components/game/game-result-card";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, Notice } from "@/components/ui/feedback";
import { QuizLibrary } from "@/features/quiz/components/quiz-library";
import { requireStaffPage } from "@/services/auth-service";
import { listSessions } from "@/services/host-service";
import { listQuizzes } from "@/services/quiz-service";
import type { SessionStatus } from "@/types/game";
import { formatPin } from "@/utils/format";

export const metadata: Metadata = { title: "Host dashboard" };

export default async function HostDashboard({ searchParams }: PageProps<"/host">) {
  const staff = await requireStaffPage("/host");
  const params = await searchParams;
  const [mine, live, recent] = await Promise.all([
    listQuizzes(staff.supabase, { ownerId: staff.user.id }),
    listSessions(staff.supabase, { hostId: staff.user.id, statuses: ["waiting", "active", "paused"], limit: 10 }),
    listSessions(staff.supabase, { hostId: staff.user.id, statuses: ["completed", "cancelled"], limit: 5 }),
  ]);

  return (
    <div className="space-y-12">
      {params.error === "admin_only" ? <Notice tone="error">That area is for administrators only.</Notice> : null}

      <section className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div className="rounded-[2rem] border-2 border-ink bg-harvest p-6 shadow-pop sm:p-8">
          <p className="text-sm font-extrabold uppercase tracking-[0.2em] text-ink/70">Welcome back</p>
          <h1 className="mt-1 font-display text-4xl font-extrabold">{staff.displayName}</h1>
          <p className="mt-2 max-w-md text-ink/80">Ready to fill the room with noise? Pick a game to open a lobby on the big screen.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href="/host/quizzes/new" variant="dark">
              <Plus className="h-5 w-5" aria-hidden /> New quiz
            </ButtonLink>
            <ButtonLink href="/host/color/new" variant="outline">
              <Palette className="h-5 w-5" aria-hidden /> Host Pick the Color
            </ButtonLink>
          </div>
        </div>
        <div className="rounded-[2rem] border-2 border-ink bg-paper p-6">
          <h2 className="flex items-center gap-2 font-display text-xl font-extrabold">
            <Radio className="h-5 w-5 text-berry" aria-hidden /> Live now
          </h2>
          {live.length === 0 ? (
            <p className="mt-4 text-sm text-muted">No open games. Start one from a quiz below or host Pick the Color.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {live.map((s) => (
                <li key={s.id}>
                  <Link href={`/host/sessions/${s.id}`} className="flex items-center gap-3 rounded-2xl border-2 border-ink/10 bg-white p-3 hover:border-ink">
                    {s.game_type === "quiz" ? <Brain className="h-5 w-5 text-harvest-dark" aria-hidden /> : <Palette className="h-5 w-5 text-grape" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate font-semibold">{s.title}</span>
                    <span className="font-display font-extrabold tabular">{formatPin(s.pin)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <section aria-labelledby="my-quizzes">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="my-quizzes" className="font-display text-2xl font-extrabold">
            My quizzes
          </h2>
          <Link href="/host/quizzes" className="text-sm font-semibold hover:underline">
            Browse the library →
          </Link>
        </div>
        <QuizLibrary
          quizzes={mine.slice(0, 6)}
          currentUserId={staff.user.id}
          isAdmin={staff.isAdmin}
          emptyAction={<ButtonLink href="/host/quizzes/new">Create a quiz</ButtonLink>}
        />
      </section>

      <section aria-labelledby="recent-games">
        <div className="mb-4 flex items-end justify-between gap-4">
          <h2 id="recent-games" className="font-display text-2xl font-extrabold">
            Recent games
          </h2>
          <Link href="/host/history" className="text-sm font-semibold hover:underline">
            Full history →
          </Link>
        </div>
        {recent.length === 0 ? (
          <EmptyState title="No finished games yet" description="Results appear here after your first game." />
        ) : (
          <div className="space-y-2">
            {recent.map((s) => (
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
      </section>
    </div>
  );
}
