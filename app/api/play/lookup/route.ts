import type { NextRequest } from "next/server";
import { clientIpHash, handle } from "@/lib/api";
import { pinSchema } from "@/lib/validation";
import { lookupPin } from "@/services/participant-service";

/** GET /api/play/lookup?pin=123456 → basic info about a live game (step 1 of joining). */
export async function GET(request: NextRequest) {
  return handle("api.play.lookup", async () => {
    const pin = pinSchema.parse(request.nextUrl.searchParams.get("pin") ?? "");
    const session = await lookupPin(pin, clientIpHash(request));
    return { session };
  });
}
