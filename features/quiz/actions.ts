"use server";

import { revalidatePath } from "next/cache";
import { AppError } from "@/lib/errors";
import { quizSchema, type QuizInput } from "@/lib/validation";
import { requireStaffApi } from "@/services/auth-service";
import { deleteQuiz, duplicateQuiz, saveQuiz } from "@/services/quiz-service";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

async function run<T>(fn: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof AppError) return { ok: false, error: error.message };
    if (error instanceof Error && error.name === "ZodError") return { ok: false, error: "Please fix the highlighted fields." };
    console.error(error);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}

export async function saveQuizAction(input: QuizInput): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const { supabase } = await requireStaffApi();
    const quiz = quizSchema.parse(input);
    const id = await saveQuiz(supabase, quiz);
    revalidatePath("/host");
    revalidatePath("/host/quizzes");
    return { id };
  });
}

export async function deleteQuizAction(id: string): Promise<ActionResult> {
  return run(async () => {
    const { supabase } = await requireStaffApi();
    await deleteQuiz(supabase, id);
    revalidatePath("/host");
    revalidatePath("/host/quizzes");
    return undefined;
  });
}

export async function duplicateQuizAction(id: string): Promise<ActionResult<{ id: string }>> {
  return run(async () => {
    const { supabase } = await requireStaffApi();
    const newId = await duplicateQuiz(supabase, id);
    revalidatePath("/host/quizzes");
    return { id: newId };
  });
}
