import { Eye } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StartQuizButton } from "@/features/quiz/components/start-quiz-dialog";
import { QuizEditor } from "@/features/quiz/components/editor/quiz-editor";
import { requireStaffPage } from "@/services/auth-service";
import { getQuiz, listCategories } from "@/services/quiz-service";

export const metadata: Metadata = { title: "Edit quiz" };

export default async function EditQuizPage({ params }: PageProps<"/host/quizzes/[quizId]/edit">) {
  const { quizId } = await params;
  const staff = await requireStaffPage(`/host/quizzes/${quizId}/edit`);
  const [quiz, categories] = await Promise.all([getQuiz(staff.supabase, quizId), listCategories(staff.supabase)]);
  if (!quiz) notFound();
  if (!staff.isAdmin && quiz.created_by !== staff.user.id) redirect(`/host/quizzes/${quizId}/preview`);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-4xl font-extrabold">Edit quiz</h1>
        <div className="flex items-center gap-2">
          <Link href={`/host/quizzes/${quiz.id}/preview`} className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold hover:bg-ink/5">
            <Eye className="h-4 w-4" aria-hidden /> Preview
          </Link>
          {quiz.questions.length > 0 ? <StartQuizButton quizId={quiz.id} quizTitle={quiz.title} /> : null}
        </div>
      </div>
      <QuizEditor
        key={quiz.id}
        categories={categories}
        isPublished={quiz.is_published}
        initial={{
          id: quiz.id,
          title: quiz.title,
          description: quiz.description ?? "",
          category_id: quiz.category_id ?? "",
          cover_image_url: quiz.cover_image_url ?? "",
          scoring: quiz.scoring,
          questions: quiz.questions.map((q) => ({
            id: q.id,
            question_type: q.question_type,
            prompt: q.prompt,
            image_url: q.image_url ?? "",
            time_limit_seconds: q.time_limit_seconds,
            points: q.points,
            options: q.options.map((o) => ({ label: o.label, is_correct: o.is_correct })),
          })),
        }}
      />
    </div>
  );
}
