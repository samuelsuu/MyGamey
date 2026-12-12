import { AdminPageHeader } from "@/components/admin/page-header";
import { CategoryManager } from "@/features/admin/components/category-manager";
import { requireAdminPage } from "@/services/auth-service";
import { listCategories, listQuizzes } from "@/services/quiz-service";

export const metadata = { title: "Categories" };

export default async function AdminCategoriesPage() {
  const { supabase } = await requireAdminPage("/admin/categories");
  const [categories, quizzes] = await Promise.all([listCategories(supabase), listQuizzes(supabase)]);
  const counts = new Map<string, number>();
  for (const quiz of quizzes) {
    if (quiz.category) counts.set(quiz.category.id, (counts.get(quiz.category.id) ?? 0) + 1);
  }

  return (
    <>
      <AdminPageHeader eyebrow="Content" title="Categories" description="Group quizzes by theme so hosts can find the right one quickly." />
      <CategoryManager categories={categories.map((c) => ({ ...c, quiz_count: counts.get(c.id) ?? 0 }))} />
    </>
  );
}
