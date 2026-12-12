import { ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/layout/logo";
import { ButtonLink } from "@/components/ui/button";
import { isSupabaseConfigured } from "@/lib/env";
import { getViewer } from "@/services/auth-service";

export const metadata: Metadata = { title: "No access" };

export default async function NoAccessPage() {
  await connection();
  if (!isSupabaseConfigured()) redirect("/setup");
  const viewer = await getViewer();
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-seeds px-6 text-center">
      <Logo />
      <div className="max-w-md rounded-[2rem] border-2 border-ink bg-paper p-8 shadow-pop">
        <ShieldAlert className="mx-auto h-12 w-12 text-berry" aria-hidden />
        <h1 className="mt-4 font-display text-3xl font-extrabold">Host access needed</h1>
        <p className="mt-2 text-muted">
          {viewer.user ? (
            <>
              You&apos;re signed in as <strong className="text-ink">{viewer.user.email}</strong>, but this account hasn&apos;t been given a host
              or administrator role yet. Ask a Harvest Blitz administrator at Lightworld City to grant you access.
            </>
          ) : (
            "Please sign in with a host account."
          )}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
          <ButtonLink href="/join" variant="primary">
            Join a game instead
          </ButtonLink>
          {viewer.user ? (
            <form action="/auth/signout" method="post">
              <button type="submit" className="h-11 w-full rounded-2xl border-2 border-ink px-5 font-semibold hover:bg-cream">
                Sign out
              </button>
            </form>
          ) : (
            <ButtonLink href="/auth/login" variant="outline">
              Sign in
            </ButtonLink>
          )}
        </div>
      </div>
    </main>
  );
}
