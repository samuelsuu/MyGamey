import type { NextRequest } from "next/server";
import { z } from "zod";
import { bearerToken, handle } from "@/lib/api";
import { authenticateParticipant, leaveGame } from "@/services/participant-service";

const bodySchema = z.object({ token: z.string().optional(), soft: z.boolean().optional() });

/**
 * POST /api/play/:sessionId/leave
 * - soft (default): tab closed / backgrounded → host sees the player as disconnected.
 * - hard ({ soft: false }): the player chose to leave.
 * Accepts the token in the JSON body because navigator.sendBeacon cannot set headers.
 */
export async function POST(request: NextRequest, ctx: RouteContext<"/api/play/[sessionId]/leave">) {
  return handle("api.play.leave", async () => {
    const { sessionId } = await ctx.params;
    let body: z.infer<typeof bodySchema> = {};
    try {
      body = bodySchema.parse(JSON.parse((await request.text()) || "{}"));
    } catch {
      body = {};
    }
    const participant = await authenticateParticipant(bearerToken(request) ?? body.token ?? null, sessionId);
    await leaveGame(participant, body.soft ?? true);
    return { ok: true };
  });
}
