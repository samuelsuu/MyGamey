import type { NextRequest } from "next/server";
import { handle, parseJson } from "@/lib/api";
import { createSessionSchema } from "@/lib/validation";
import { requireStaffApi } from "@/services/auth-service";
import { createSession } from "@/services/host-service";

/** POST /api/host/sessions → creates a live session with a fresh PIN. */
export async function POST(request: NextRequest) {
  return handle("api.host.create", async () => {
    const { supabase } = await requireStaffApi();
    const input = await parseJson(request, createSessionSchema);
    const sessionId = await createSession(supabase, input);
    return { sessionId };
  });
}
