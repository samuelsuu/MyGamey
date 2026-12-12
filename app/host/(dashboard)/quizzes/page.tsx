import { Plus, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { QuizLibrary } from "@/features/quiz/components/quiz-library";
import { requireStaffPage } from "@/services/auth-service";
import { listQuizzes } from "@/services/quiz-service";
import { cn } from "@/utils/cn";

export const metadata: Metadata = { title: "Quizzes" };

export default async function QuizzesPage({ searchParams }: PageProps<"/host/quizzes">) {
  const staff = await requireStaffPage("/host/quizzes");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 80) : "";
  const view = params.view === "library" ? "library" : "mine";
  const quizzes = await listQuizzes(staff.supabase, {
    ownerId: view === "mine" ? staff.user.id : undefined,
    publishedOnly: view === "library",
    search: q || undefined,
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-extrabold">Quizzes</h1>
          <p className="text-muted">Build quizzes once, host them at every event.</p>
        </div>
        <ButtonLink href="/host/quizzes/new">
          <Plus className="h-5 w-5" aria-hidden /> New quiz
        </ButtonLink>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav aria-label="Quiz views" className="flex gap-1 rounded-2xl bg-ink/5 p-1">
          {(
            [
              ["mine", "My quizzes"],
              ["library", "Published library"],
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              href={`/host/quizzes?view=${key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              aria-current={view === key ? "page" : undefined}
              className={cn("rounded-xl px-4 py-2 text-sm font-semibold", view === key ? "bg-white shadow-sm" : "text-muted")}
            >
              {label}
            </Link>
          ))}
        </nav>
        <form className="relative sm:w-72" role="search">
          <input type="hidden" name="view" value={view} />
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search quizzes"
            aria-label="Search quizzes"
            className="h-11 w-full rounded-2xl border-2 border-ink/15 bg-white pl-9 pr-3 text-sm focus:border-ink focus:outline-none"
          />
        </form>
      </div>
      <QuizLibrary
        quizzes={quizzes}
        currentUserId={staff.user.id}
        isAdmin={staff.isAdmin}
        emptyAction={view === "mine" ? <ButtonLink href="/host/quizzes/new">Create a quiz</ButtonLink> : undefined}
      />
    </div>
  );
}
