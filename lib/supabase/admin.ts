import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/lib/env";

let adminClient: SupabaseClient | null = null;

/**
 * Service-role client. SERVER ONLY – bypasses RLS. Used exclusively by the participant API
 * (after authenticating the player's secret token) and privileged maintenance tasks.
 * The `server-only` import makes any accidental client-side import a build error.
 */
export function getAdminSupabase(): SupabaseClient {
  if (!adminClient) {
    adminClient = createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv().SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      db: { schema: "public" },
    });
  }
  return adminClient;
}
