"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { siteUrl } from "@/lib/env";
import { categorySchema, inviteSchema, roleSchema } from "@/lib/validation";
import { cancelSession, endSession, inviteStaff, revokeUserRole, setUserRole } from "@/services/admin-service";
import { requireAdminApi } from "@/services/auth-service";
import {
  createCategory,
  deleteCategory,
  deleteQuiz,
  duplicateQuiz,
  setQuizPublished,
  updateCategory,
} from "@/services/quiz-service";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const idSchema = z.uuid();

function toError(error: unknown): { ok: false; error: string } {
  if (error instanceof AppError) return { ok: false, error: error.message };
  if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "Invalid input." };
  console.error("[admin action]", error);
  return { ok: false, error: "Something went wrong. Please try again." };
}

// ---------------------------------------------------------------------------
// Quizzes
// ---------------------------------------------------------------------------
export async function setQuizPublishedAction(quizId: string, published: boolean): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    await setQuizPublished(supabase, idSchema.parse(quizId), z.boolean().parse(published));
    revalidatePath("/admin/quizzes");
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function duplicateQuizAction(quizId: string): Promise<ActionResult<{ id: string }>> {
  try {
    const { supabase } = await requireAdminApi();
    const id = await duplicateQuiz(supabase, idSchema.parse(quizId));
    revalidatePath("/admin/quizzes");
    return { ok: true, data: { id } };
  } catch (e) {
    return toError(e);
  }
}

export async function deleteQuizAction(quizId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    await deleteQuiz(supabase, idSchema.parse(quizId));
    revalidatePath("/admin/quizzes");
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------
export async function createCategoryAction(input: { name: string; color: string }): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    await createCategory(supabase, categorySchema.parse(input));
    revalidatePath("/admin/categories");
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function updateCategoryAction(id: string, input: { name: string; color: string }): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    await updateCategory(supabase, idSchema.parse(id), categorySchema.parse(input));
    revalidatePath("/admin/categories");
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function deleteCategoryAction(id: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    await deleteCategory(supabase, idSchema.parse(id));
    revalidatePath("/admin/categories");
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

// ---------------------------------------------------------------------------
// Sessions (moderation)
// ---------------------------------------------------------------------------
export async function endSessionAction(sessionId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    const id = idSchema.parse(sessionId);
    await endSession(supabase, id);
    revalidatePath("/admin/sessions");
    revalidatePath(`/admin/sessions/${id}`);
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function cancelSessionAction(sessionId: string): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    const id = idSchema.parse(sessionId);
    await cancelSession(supabase, id);
    revalidatePath("/admin/sessions");
    revalidatePath(`/admin/sessions/${id}`);
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

// ---------------------------------------------------------------------------
// Users & roles
// ---------------------------------------------------------------------------
export async function setUserRoleAction(userId: string, role: "super_admin" | "admin" | "host" | null): Promise<ActionResult> {
  try {
    const { supabase } = await requireAdminApi();
    const input = roleSchema.parse({ userId, role });
    if (input.role === null) await revokeUserRole(supabase, input.userId);
    else await setUserRole(supabase, input.userId, input.role);
    revalidatePath("/admin/users");
    return { ok: true };
  } catch (e) {
    return toError(e);
  }
}

export async function inviteUserAction(input: { email: string; role: "admin" | "host" }): Promise<ActionResult<{ invited: boolean }>> {
  try {
    const ctx = await requireAdminApi();
    const parsed = inviteSchema.parse(input);
    if (parsed.role === "admin" && ctx.role !== "super_admin") {
      throw new AppError("not_authorized", undefined, "Only super admins can invite administrators.");
    }
    const result = await inviteStaff(parsed.email, parsed.role, `${siteUrl()}/auth/callback?next=/host`);
    revalidatePath("/admin/users");
    return { ok: true, data: result };
  } catch (e) {
    return toError(e);
  }
}
