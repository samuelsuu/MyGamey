import "server-only";

import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";

/**
 * Per-request Supabase client acting as the signed-in user (RLS enforced).
 * Use in Server Components, Server Actions and Route Handlers.
 */
export async function getServerSupabase(): Promise<SupabaseClient> {
  // Read cookies first: this marks the route as dynamic before any config validation runs.
  const cookieStore = await cookies();
  const env = publicEnv();
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a Server Component: cookies are read-only there. The proxy refreshes
          // sessions, so this is safe to ignore.
        }
      },
    },
  });
}
