import { Database } from "lucide-react";
import type { Metadata } from "next";
import { Logo } from "@/components/layout/logo";
import { isSupabaseConfigured } from "@/lib/env";

export const metadata: Metadata = { title: "Setup required" };

/** Friendly guide shown when the deployment has no Supabase configuration yet. */
export default function SetupPage() {
  const configured = isSupabaseConfigured();
  return (
    <main id="main" className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-seeds px-6 py-12">
      <Logo />
      <div className="w-full max-w-2xl rounded-[2rem] border-2 border-ink bg-paper p-8 shadow-pop">
        <Database className="h-10 w-10 text-harvest-dark" aria-hidden />
        <h1 className="mt-3 font-display text-3xl font-extrabold">{configured ? "Supabase is configured" : "Connect Supabase to start playing"}</h1>
        <ol className="mt-5 list-decimal space-y-3 pl-5 text-[15px]">
          <li>Create a Supabase project and run the SQL migrations in <code className="rounded bg-ink/5 px-1">supabase/migrations</code> (or <code className="rounded bg-ink/5 px-1">supabase db push</code>).</li>
          <li>Copy <code className="rounded bg-ink/5 px-1">.env.example</code> to <code className="rounded bg-ink/5 px-1">.env.local</code> and fill in the project URL, anon key and service-role key.</li>
          <li>Sign up your first host in Supabase Auth, then grant the role: <code className="rounded bg-ink/5 px-1">npm run admin:grant -- you@example.com super_admin</code>.</li>
          <li>Restart the app and sign in at <code className="rounded bg-ink/5 px-1">/auth/login</code>.</li>
        </ol>
        <p className="mt-5 text-sm text-muted">Full instructions are in the README. Solo practice mode works without any backend.</p>
      </div>
    </main>
  );
}
