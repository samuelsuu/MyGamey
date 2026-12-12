import type { NextRequest } from "next/server";
import { bearerToken, handle, parseJson } from "@/lib/api";
import { answerSchema } from "@/lib/validation";
import { authenticateParticipant, submitQuizAnswer } from "@/services/participant-service";

/**
 * POST /api/play/:sessionId/answer { roundId, optionIndex }
 * Timing, correctness and points are computed in the database; the response deliberately
 * contains no correctness information until the question closes.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/play/[sessionId]/answer">) {
  return handle("api.play.answer", async () => {
    const { sessionId } = await ctx.params;
    const participant = await authenticateParticipant(bearerToken(request), sessionId);
    const input = await parseJson(request, answerSchema);
    return submitQuizAnswer(participant, input.roundId, input.optionIndex);
  });
}
