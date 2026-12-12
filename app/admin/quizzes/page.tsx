import { BookOpen, Plus, Search } from "lucide-react";
import { AdminPageHeader, FilterTabs } from "@/components/admin/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { Input } from "@/components/ui/form";
import { QuizRowActions } from "@/features/admin/components/quiz-row-actions";
import { requireAdminPage } from "@/services/auth-service";
import { listQuizzes, type QuizListItem } from "@/services/quiz-service";
import { timeAgo } from "@/utils/format";

export const metadata = { title: "Quizzes" };

type StatusFilter = "all" | "published" | "draft";

export default async function AdminQuizzesPage({ searchParams }: PageProps<"/admin/quizzes">) {
  const { supabase } = await requireAdminPage("/admin/quizzes");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const status: StatusFilter = params.status === "published" || params.status === "draft" ? params.status : "all";

  const all = await listQuizzes(supabase, { search: q || undefined });
  const quizzes = all.filter((quiz) => status === "all" || (status === "published" ? quiz.is_published : !quiz.is_published));
  const href = (s: StatusFilter) => `/admin/quizzes?${new URLSearchParams({ ...(q ? { q } : {}), ...(s !== "all" ? { status: s } : {}) })}`;

  return (
    <>
      <AdminPageHeader
        eyebrow="Content"
        title="Quizzes"
        description="Publish quizzes to make them available to every host. Drafts are only visible to their author and admins."
        actions={
          <ButtonLink href="/host/quizzes/new">
            <Plus className="h-4 w-4" aria-hidden /> New quiz
          </ButtonLink>
        }
      />

      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <FilterTabs
          label="Filter by status"
          items={[
            { href: href("all"), label: "All", active: status === "all", count: all.length },
            { href: href("published"), label: "Published", active: status === "published", count: all.filter((x) => x.is_published).length },
            { href: href("draft"), label: "Drafts", active: status === "draft", count: all.filter((x) => !x.is_published).length },
          ]}
        />
        <form role="search" className="relative w-full sm:w-72" action="/admin/quizzes">
          {status !== "all" ? <input type="hidden" name="status" value={status} /> : null}
          <label htmlFor="quiz-search" className="sr-only">
            Search quizzes
          </label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <Input id="quiz-search" name="q" defaultValue={q} placeholder="Search by title…" className="pl-10" />
        </form>
      </div>

      {quizzes.length === 0 ? (
        <EmptyState
          icon={<BookOpen aria-hidden />}
          title={q || status !== "all" ? "No quizzes match" : "No quizzes yet"}
          description={q || status !== "all" ? "Try a different search or filter." : "Create the first quiz for your next youth night."}
          action={
            <ButtonLink href="/host/quizzes/new" size="sm">
              Create a quiz
            </ButtonLink>
          }
        />
      ) : (
        <>
          <QuizTable quizzes={quizzes} />
          <ul className="space-y-3 md:hidden">
            {quizzes.map((quiz) => (
              <li key={quiz.id} className="rounded-2xl border-2 border-ink/10 bg-paper p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">{quiz.title}</p>
                    <p className="text-xs text-muted">
                      {quiz.question_count} questions · updated {timeAgo(quiz.updated_at)}
                    </p>
                  </div>
                  <PublishBadge published={quiz.is_published} />
                </div>
                {quiz.category ? <CategoryChip category={quiz.category} /> : null}
                <div className="mt-3">
                  <QuizRowActions quizId={quiz.id} title={quiz.title} published={quiz.is_published} />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function QuizTable({ quizzes }: { quizzes: QuizListItem[] }) {
  return (
    <div className="hidden overflow-hidden rounded-[var(--radius-card)] border-2 border-ink bg-paper md:block">
      <table className="w-full text-left text-sm">
        <caption className="sr-only">All quizzes</caption>
        <thead className="border-b-2 border-ink bg-sun/30 text-xs uppercase tracking-wider">
          <tr>
            <th scope="col" className="px-4 py-3">Quiz</th>
            <th scope="col" className="px-4 py-3">Category</th>
            <th scope="col" className="px-4 py-3 text-right">Questions</th>
            <th scope="col" className="px-4 py-3">Status</th>
            <th scope="col" className="px-4 py-3">Updated</th>
            <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y-2 divide-ink/5">
          {quizzes.map((quiz) => (
            <tr key={quiz.id} className="hover:bg-cream/60">
              <th scope="row" className="max-w-xs px-4 py-3 font-semibold">
                <span className="block truncate">{quiz.title}</span>
                {quiz.description ? <span className="block truncate text-xs font-normal text-muted">{quiz.description}</span> : null}
              </th>
              <td className="px-4 py-3">{quiz.category ? <CategoryChip category={quiz.category} /> : <span className="text-muted">—</span>}</td>
              <td className="px-4 py-3 text-right tabular">{quiz.question_count}</td>
              <td className="px-4 py-3"><PublishBadge published={quiz.is_published} /></td>
              <td className="whitespace-nowrap px-4 py-3 text-muted">{timeAgo(quiz.updated_at)}</td>
              <td className="px-4 py-3">
                <div className="flex justify-end">
                  <QuizRowActions quizId={quiz.id} title={quiz.title} published={quiz.is_published} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function PublishBadge({ published }: { published: boolean }) {
  return <Badge tone={published ? "leaf" : "neutral"}>{published ? "Published" : "Draft"}</Badge>;
}

function CategoryChip({ category }: { category: NonNullable<QuizListItem["category"]> }) {
  return (
    <span className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold">
      <span className="h-2.5 w-2.5 rounded-full border border-ink" style={{ backgroundColor: category.color }} aria-hidden />
      {category.name}
    </span>
  );
}
