import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Logo } from "@/components/layout/logo";
import { FullScreenLoader } from "@/components/ui/spinner";
import { LoginForm } from "@/features/auth/login-form";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Host sign in" };

export default async function LoginPage() {
  await connection();
  if (!isSupabaseConfigured()) redirect("/setup");
  return (
    <main id="main" className="flex min-h-dvh flex-col bg-seeds">
      <div className="mx-auto w-full max-w-md px-5 pt-6">
        <Logo />
      </div>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
        <Suspense fallback={<FullScreenLoader />}>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
