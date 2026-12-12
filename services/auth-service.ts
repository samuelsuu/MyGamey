import "server-only";

import type { SupabaseClient, User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { AppError } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/env";
import { getServerSupabase } from "@/lib/supabase/server";
import type { AppRole } from "@/types/game";

export interface StaffContext {
  supabase: SupabaseClient;
  user: User;
  role: AppRole;
  displayName: string;
  isAdmin: boolean;
}

/** Current signed-in user and their staff role (if any). Cached per request. */
export const getViewer = cache(async (): Promise<{ supabase: SupabaseClient; user: User | null; role: AppRole | null; displayName: string | null }> => {
  const supabase = await getServerSupabase();
  const { data } = await supabase.auth.getUser();
  const user = data.user ?? null;
  if (!user) return { supabase, user: null, role: null, displayName: null };
  const [{ data: roleRow }, { data: profile }] = await Promise.all([
    supabase.from("admin_roles").select("role").eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  return {
    supabase,
    user,
    role: (roleRow?.role as AppRole | undefined) ?? null,
    displayName: (profile?.display_name as string | undefined) ?? user.email ?? null,
  };
});

function toContext(v: Awaited<ReturnType<typeof getViewer>>): StaffContext | null {
  if (!v.user || !v.role) return null;
  return {
    supabase: v.supabase,
    user: v.user,
    role: v.role,
    displayName: v.displayName ?? "Host",
    isAdmin: v.role === "admin" || v.role === "super_admin",
  };
}

/** For pages: redirects to login / no-access instead of throwing. */
export async function requireStaffPage(next: string): Promise<StaffContext> {
  // Staff pages are always per-request (never prerendered), regardless of build-time env.
  await connection();
  if (!isSupabaseConfigured()) redirect("/setup");
  const viewer = await getViewer();
  if (!viewer.user) redirect(`/auth/login?next=${encodeURIComponent(next)}`);
  const ctx = toContext(viewer);
  if (!ctx) redirect("/auth/no-access");
  return ctx;
}

export async function requireAdminPage(next: string): Promise<StaffContext> {
  const ctx = await requireStaffPage(next);
  if (!ctx.isAdmin) redirect("/host?error=admin_only");
  return ctx;
}

/** For route handlers / server actions: throws AppError (401/403). */
export async function requireStaffApi(): Promise<StaffContext> {
  const viewer = await getViewer();
  if (!viewer.user) throw new AppError("unauthenticated");
  const ctx = toContext(viewer);
  if (!ctx) throw new AppError("not_authorized");
  return ctx;
}

export async function requireAdminApi(): Promise<StaffContext> {
  const ctx = await requireStaffApi();
  if (!ctx.isAdmin) throw new AppError("not_authorized");
  return ctx;
}
