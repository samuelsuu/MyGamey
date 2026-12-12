import type { Metadata } from "next";
import { EMPTY_QUIZ, QuizEditor } from "@/features/quiz/components/editor/quiz-editor";
import { requireStaffPage } from "@/services/auth-service";
import { listCategories } from "@/services/quiz-service";

export const metadata: Metadata = { title: "New quiz" };

export default async function NewQuizPage() {
  const staff = await requireStaffPage("/host/quizzes/new");
  const categories = await listCategories(staff.supabase);
  return (
    <div className="space-y-6">
      <h1 className="font-display text-4xl font-extrabold">New quiz</h1>
      <QuizEditor initial={EMPTY_QUIZ} categories={categories} />
    </div>
  );
}
