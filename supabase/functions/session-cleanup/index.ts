// Supabase Edge Function: session-cleanup
//
// Expires abandoned lobbies/games and prunes rate-limit + log tables by calling the
// public.cleanup_stale_sessions() database function. Use it when pg_cron is not available:
// schedule it from Supabase "Cron" / any external scheduler every ~10 minutes.
//
//   supabase functions deploy session-cleanup --no-verify-jwt
//   supabase secrets set CRON_SECRET=<random string>
//   curl -X POST https://<project>.functions.supabase.co/session-cleanup -H "Authorization: Bearer <CRON_SECRET>"
//
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically by the platform.

import { createClient } from "npm:@supabase/supabase-js@2.120.0";

Deno.serve(async (request: Request) => {
  const secret = Deno.env.get("CRON_SECRET");
  const auth = request.headers.get("Authorization") ?? "";
  if (!secret || auth !== `Bearer ${secret}`) {
    return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data, error } = await supabase.rpc("cleanup_stale_sessions");
  if (error) {
    console.error("cleanup failed", error.message);
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { "Content-Type": "application/json" } });
  }
  return new Response(JSON.stringify({ cleaned: data, at: new Date().toISOString() }), {
    headers: { "Content-Type": "application/json" },
  });
});
