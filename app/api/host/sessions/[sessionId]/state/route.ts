import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { requireStaffApi } from "@/services/auth-service";
import { getHostState } from "@/services/host-service";

/** GET /api/host/sessions/:sessionId/state → full host snapshot (includes correct answers). */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/host/sessions/[sessionId]/state">) {
  return handle("api.host.state", async () => {
    const { sessionId } = await ctx.params;
    const { supabase } = await requireStaffApi();
    return getHostState(supabase, sessionId);
  });
}
