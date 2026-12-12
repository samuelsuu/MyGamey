import { Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuizPreview } from "@/features/quiz/components/quiz-preview";
import { StartQuizButton } from "@/features/quiz/components/start-quiz-dialog";
import { requireStaffPage } from "@/services/auth-service";
import { getQuiz } from "@/services/quiz-service";

export const metadata: Metadata = { title: "Preview quiz" };

export default async function PreviewQuizPage({ params }: PageProps<"/host/quizzes/[quizId]/preview">) {
  const { quizId } = await params;
  const staff = await requireStaffPage(`/host/quizzes/${quizId}/preview`);
  const quiz = await getQuiz(staff.supabase, quizId);
  if (!quiz) notFound();
  const canEdit = staff.isAdmin || quiz.created_by === staff.user.id;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-bold uppercase tracking-[0.2em] text-harvest-dark">Preview</p>
          <h1 className="font-display text-4xl font-extrabold">{quiz.title}</h1>
          {quiz.description ? <p className="mt-1 text-muted">{quiz.description}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          {canEdit ? (
            <Link href={`/host/quizzes/${quiz.id}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-ink/5">
              <Pencil className="h-4 w-4" aria-hidden /> Edit
            </Link>
          ) : null}
          {quiz.questions.length > 0 ? <StartQuizButton quizId={quiz.id} quizTitle={quiz.title} /> : null}
        </div>
      </div>
      <QuizPreview questions={quiz.questions} />
    </div>
  );
}
