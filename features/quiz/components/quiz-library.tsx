"use client";

import { Copy, Eye, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, EmptyState } from "@/components/ui/feedback";
import { ConfirmDialog } from "@/components/ui/modal";
import { toast } from "@/components/ui/toast";
import type { QuizListItem } from "@/services/quiz-service";
import { timeAgo } from "@/utils/format";
import { deleteQuizAction, duplicateQuizAction } from "../actions";
import { StartQuizButton } from "./start-quiz-dialog";

export function QuizLibrary({ quizzes, currentUserId, isAdmin, emptyAction }: { quizzes: QuizListItem[]; currentUserId: string; isAdmin: boolean; emptyAction?: React.ReactNode }) {
  const router = useRouter();
  const [toDelete, setToDelete] = useState<QuizListItem | null>(null);
  const [busy, setBusy] = useState(false);

  if (quizzes.length === 0) {
    return <EmptyState title="No quizzes yet" description="Create your first quiz – it only takes a minute." action={emptyAction} />;
  }

  async function duplicate(id: string) {
    const result = await duplicateQuizAction(id);
    if (result.ok) {
      toast.success("Quiz duplicated");
      router.push(`/host/quizzes/${result.data.id}/edit`);
    } else toast.error(result.error);
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setBusy(true);
    const result = await deleteQuizAction(toDelete.id);
    setBusy(false);
    if (result.ok) {
      toast.success("Quiz deleted");
      setToDelete(null);
      router.refresh();
    } else toast.error(result.error);
  }

  return (
    <>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quizzes.map((quiz) => {
          const canEdit = isAdmin || quiz.created_by === currentUserId;
          return (
            <li key={quiz.id} className="flex flex-col rounded-[var(--radius-card)] border-2 border-ink bg-paper p-5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {quiz.category ? (
                    <span className="rounded-full px-2.5 py-0.5 text-xs font-bold text-white" style={{ backgroundColor: quiz.category.color }}>
                      {quiz.category.name}
                    </span>
                  ) : null}
                  <Badge tone={quiz.is_published ? "leaf" : "neutral"}>{quiz.is_published ? "Published" : "Draft"}</Badge>
                </div>
                {canEdit ? (
                  <details className="relative">
                    <summary className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-lg hover:bg-ink/5" aria-label={`More actions for ${quiz.title}`}>
                      <MoreHorizontal className="h-5 w-5" />
                    </summary>
                    <div className="absolute right-0 z-10 mt-1 w-44 rounded-2xl border-2 border-ink bg-white p-1 shadow-soft">
                      <button type="button" onClick={() => void duplicate(quiz.id)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-ink/5">
                        <Copy className="h-4 w-4" aria-hidden /> Duplicate
                      </button>
                      <button type="button" onClick={() => setToDelete(quiz)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-berry hover:bg-berry/10">
                        <Trash2 className="h-4 w-4" aria-hidden /> Delete
                      </button>
                    </div>
                  </details>
                ) : null}
              </div>
              <h3 className="mt-3 font-display text-xl font-extrabold leading-tight">{quiz.title}</h3>
              {quiz.description ? <p className="mt-1 line-clamp-2 text-sm text-muted">{quiz.description}</p> : null}
              <p className="mt-3 text-xs text-muted">
                {quiz.question_count} {quiz.question_count === 1 ? "question" : "questions"} · updated {timeAgo(quiz.updated_at)}
              </p>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                {quiz.question_count > 0 ? <StartQuizButton quizId={quiz.id} quizTitle={quiz.title} /> : null}
                {canEdit ? (
                  <Link href={`/host/quizzes/${quiz.id}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-ink/5">
                    <Pencil className="h-4 w-4" aria-hidden /> Edit
                  </Link>
                ) : null}
                <Link href={`/host/quizzes/${quiz.id}/preview`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-ink/5">
                  <Eye className="h-4 w-4" aria-hidden /> Preview
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this quiz?"
        message={
          <>
            <strong className="text-ink">{toDelete?.title}</strong> and all its questions will be deleted. Results of games already played stay in history.
          </>
        }
        confirmLabel="Delete quiz"
        loading={busy}
        onConfirm={() => void confirmDelete()}
        onClose={() => setToDelete(null)}
      />
    </>
  );
}
