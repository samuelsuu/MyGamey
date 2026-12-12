import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { AppError, toAppError } from "@/lib/errors";
import { DEFAULT_QUIZ_SCORING, type QuizScoringConfig } from "@/lib/scoring";
import type { QuizInput } from "@/lib/validation";
import type { QuestionType } from "@/types/game";

export interface Category {
  id: string;
  name: string;
  slug: string;
  color: string;
}

export interface QuizListItem {
  id: string;
  title: string;
  description: string | null;
  is_published: boolean;
  created_by: string | null;
  updated_at: string;
  category: Pick<Category, "id" | "name" | "color"> | null;
  question_count: number;
}

export interface QuizDetail {
  id: string;
  title: string;
  description: string | null;
  category_id: string | null;
  cover_image_url: string | null;
  is_published: boolean;
  created_by: string | null;
  scoring: QuizScoringConfig;
  questions: {
    id: string;
    position: number;
    question_type: QuestionType;
    prompt: string;
    image_url: string | null;
    time_limit_seconds: number;
    points: number;
    options: { position: number; label: string; is_correct: boolean }[];
  }[];
}

export async function listCategories(supabase: SupabaseClient): Promise<Category[]> {
  const { data, error } = await supabase.from("quiz_categories").select("id, name, slug, color").order("name");
  if (error) throw toAppError(error);
  return (data ?? []) as Category[];
}

export async function listQuizzes(
  supabase: SupabaseClient,
  opts: { ownerId?: string; publishedOnly?: boolean; search?: string } = {},
): Promise<QuizListItem[]> {
  let query = supabase
    .from("quizzes")
    .select("id, title, description, is_published, created_by, updated_at, category:quiz_categories(id, name, color), quiz_questions(count)")
    .order("updated_at", { ascending: false })
    .limit(200);
  if (opts.ownerId) query = query.eq("created_by", opts.ownerId);
  if (opts.publishedOnly) query = query.eq("is_published", true);
  if (opts.search) query = query.ilike("title", `%${opts.search.replace(/[%_]/g, "")}%`);
  const { data, error } = await query;
  if (error) throw toAppError(error);
  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: row.title as string,
    description: row.description as string | null,
    is_published: row.is_published as boolean,
    created_by: row.created_by as string | null,
    updated_at: row.updated_at as string,
    category: (Array.isArray(row.category) ? row.category[0] : row.category) as QuizListItem["category"],
    question_count: ((row.quiz_questions as { count: number }[] | null)?.[0]?.count ?? 0) as number,
  }));
}

export async function getQuiz(supabase: SupabaseClient, id: string): Promise<QuizDetail | null> {
  const { data, error } = await supabase
    .from("quizzes")
    .select(
      "id, title, description, category_id, cover_image_url, is_published, created_by, scoring, quiz_questions(id, position, question_type, prompt, image_url, time_limit_seconds, points, quiz_options(position, label, is_correct))",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw toAppError(error);
  if (!data) return null;
  type RawQuestion = Omit<QuizDetail["questions"][number], "options"> & { quiz_options: QuizDetail["questions"][number]["options"] };
  const questions = ((data.quiz_questions ?? []) as RawQuestion[])
    .sort((a, b) => a.position - b.position)
    .map(({ quiz_options, ...q }) => ({ ...q, options: [...quiz_options].sort((a, b) => a.position - b.position) }));
  return {
    id: data.id as string,
    title: data.title as string,
    description: data.description as string | null,
    category_id: data.category_id as string | null,
    cover_image_url: data.cover_image_url as string | null,
    is_published: data.is_published as boolean,
    created_by: data.created_by as string | null,
    scoring: { ...DEFAULT_QUIZ_SCORING, ...((data.scoring as Partial<QuizScoringConfig>) ?? {}) },
    questions,
  };
}

export async function saveQuiz(supabase: SupabaseClient, quiz: QuizInput): Promise<string> {
  const { data, error } = await supabase.rpc("save_quiz", { p_quiz: quiz });
  if (error) throw toAppError(error);
  return data as string;
}

export async function deleteQuiz(supabase: SupabaseClient, id: string): Promise<void> {
  const { error, count } = await supabase.from("quizzes").delete({ count: "exact" }).eq("id", id);
  if (error) throw toAppError(error);
  if (!count) throw new AppError("quiz_not_found");
}

export async function setQuizPublished(supabase: SupabaseClient, id: string, published: boolean): Promise<void> {
  const { error, count } = await supabase.from("quizzes").update({ is_published: published }, { count: "exact" }).eq("id", id);
  if (error) throw toAppError(error);
  if (!count) throw new AppError("quiz_not_found");
}

export async function duplicateQuiz(supabase: SupabaseClient, id: string): Promise<string> {
  const quiz = await getQuiz(supabase, id);
  if (!quiz) throw new AppError("quiz_not_found");
  return saveQuiz(supabase, {
    title: `${quiz.title} (copy)`.slice(0, 120),
    description: quiz.description ?? "",
    category_id: quiz.category_id ?? "",
    cover_image_url: quiz.cover_image_url ?? "",
    scoring: quiz.scoring,
    questions: quiz.questions.map((q) => ({
      question_type: q.question_type,
      prompt: q.prompt,
      image_url: q.image_url ?? "",
      time_limit_seconds: q.time_limit_seconds,
      points: q.points,
      options: q.options.map((o) => ({ label: o.label, is_correct: o.is_correct })),
    })),
  });
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50) || "category";
}

export async function createCategory(supabase: SupabaseClient, input: { name: string; color: string }): Promise<void> {
  const { error } = await supabase.from("quiz_categories").insert({ name: input.name, color: input.color, slug: slugify(input.name) });
  if (error) throw toAppError(error);
}

export async function updateCategory(supabase: SupabaseClient, id: string, input: { name: string; color: string }): Promise<void> {
  const { error } = await supabase.from("quiz_categories").update({ name: input.name, color: input.color, slug: slugify(input.name) }).eq("id", id);
  if (error) throw toAppError(error);
}

export async function deleteCategory(supabase: SupabaseClient, id: string): Promise<void> {
  const { error } = await supabase.from("quiz_categories").delete().eq("id", id);
  if (error) throw toAppError(error);
}
