import type { NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { requireStaffApi } from "@/services/auth-service";
import { removeParticipant } from "@/services/host-service";

/** DELETE /api/host/sessions/:sessionId/participants/:participantId → remove a player. */
export async function DELETE(
  _request: NextRequest,
  ctx: RouteContext<"/api/host/sessions/[sessionId]/participants/[participantId]">,
) {
  return handle("api.host.removeParticipant", async () => {
    const { participantId } = await ctx.params;
    const { supabase } = await requireStaffApi();
    await removeParticipant(supabase, participantId);
    return { ok: true };
  });
}
