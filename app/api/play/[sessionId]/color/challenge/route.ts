import type { NextRequest } from "next/server";
import { bearerToken, handle } from "@/lib/api";
import { authenticateParticipant, requestColorChallenge } from "@/services/participant-service";

/** POST /api/play/:sessionId/color/challenge → the player's next server-generated challenge. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/play/[sessionId]/color/challenge">) {
  return handle("api.play.color.challenge", async () => {
    const { sessionId } = await ctx.params;
    const participant = await authenticateParticipant(bearerToken(request), sessionId);
    return requestColorChallenge(participant);
  });
}
