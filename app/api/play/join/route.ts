import type { NextRequest } from "next/server";
import { clientIpHash, handle, parseJson } from "@/lib/api";
import { joinSchema } from "@/lib/validation";
import { joinGame } from "@/services/participant-service";

/**
 * POST /api/play/join { pin, displayName }
 * Returns a one-time secret token. The browser stores it (per session) and presents it as a
 * bearer token on every later call – that is the player's identity and reconnection key.
 */
export async function POST(request: NextRequest) {
  return handle("api.play.join", async () => {
    const input = await parseJson(request, joinSchema);
    return joinGame({ pin: input.pin, displayName: input.displayName, avatarSeed: input.avatarSeed, ipHash: clientIpHash(request) });
  });
}
