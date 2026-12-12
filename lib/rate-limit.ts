import "server-only";

import { AppError } from "@/lib/errors";
import { getAdminSupabase } from "@/lib/supabase/admin";

/** Named limits so they are tuned in one place. [max hits, window seconds] */
export const LIMITS = {
  pinLookup: [30, 60],
  joinPerIp: [20, 60],
  joinPerPin: [400, 60],
  answer: [8, 10],
  colorAction: [60, 10],
  state: [90, 30],
  hostAction: [60, 60],
} as const satisfies Record<string, readonly [number, number]>;

/**
 * Shared, database-backed fixed-window limiter (works across serverless instances).
 * Fails open if the limiter itself errors so gameplay is never blocked by infrastructure.
 */
export async function enforceRateLimit(name: keyof typeof LIMITS, key: string): Promise<void> {
  const [limit, windowSeconds] = LIMITS[name];
  const { data, error } = await getAdminSupabase().rpc("check_rate_limit", {
    p_key: `${name}:${key}`,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) return;
  if (data === false) throw new AppError("rate_limited");
}
