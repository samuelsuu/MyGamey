import type { NextRequest } from "next/server";
import { handle, parseJson } from "@/lib/api";
import { enforceRateLimit } from "@/lib/rate-limit";
import { hostActionSchema } from "@/lib/validation";
import { requireStaffApi } from "@/services/auth-service";
import { runHostAction } from "@/services/host-service";

/** POST /api/host/sessions/:sessionId/action { action } → start/next/close/pause/… */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/host/sessions/[sessionId]/action">) {
  return handle("api.host.action", async () => {
    const { sessionId } = await ctx.params;
    const { supabase, user } = await requireStaffApi();
    await enforceRateLimit("hostAction", user.id);
    const { action } = await parseJson(request, hostActionSchema);
    return runHostAction(supabase, sessionId, action);
  });
}
