import type { NextRequest } from "next/server";
import { bearerToken, handle, parseJson } from "@/lib/api";
import { colorSubmitSchema } from "@/lib/validation";
import { authenticateParticipant, submitColorAnswer } from "@/services/participant-service";

/** POST /api/play/:sessionId/color/submit { challengeId, selection } → validated result. */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/play/[sessionId]/color/submit">) {
  return handle("api.play.color.submit", async () => {
    const { sessionId } = await ctx.params;
    const participant = await authenticateParticipant(bearerToken(request), sessionId);
    const input = await parseJson(request, colorSubmitSchema);
    return submitColorAnswer(participant, input.challengeId, input.selection);
  });
}
