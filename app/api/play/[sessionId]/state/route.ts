import type { NextRequest } from "next/server";
import { bearerToken, handle } from "@/lib/api";
import { authenticateParticipant, getParticipantState } from "@/services/participant-service";

/** GET /api/play/:sessionId/state → the caller's personal, answer-safe snapshot. */
export async function GET(request: NextRequest, ctx: RouteContext<"/api/play/[sessionId]/state">) {
  return handle("api.play.state", async () => {
    const { sessionId } = await ctx.params;
    const participant = await authenticateParticipant(bearerToken(request), sessionId);
    return getParticipantState(participant);
  });
}
