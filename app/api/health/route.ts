import { ok } from "@/lib/api";
import { isSupabaseConfigured } from "@/lib/env";

/** GET /api/health → liveness probe for uptime monitors and deploy checks. */
export function GET() {
  return ok({ status: "ok", supabase: isSupabaseConfigured(), time: new Date().toISOString() });
}
