import "server-only";

import { getAdminSupabase } from "@/lib/supabase/admin";

type Level = "debug" | "info" | "warn" | "error";

/**
 * Structured server logger. Everything goes to stdout (picked up by the hosting platform);
 * warnings and errors are also persisted to public.app_logs for the admin dashboard.
 * Persisting is best-effort and never throws.
 */
export async function log(level: Level, source: string, message: string, context: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, source, message, ...context, at: new Date().toISOString() });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);

  if (level === "warn" || level === "error") {
    try {
      await getAdminSupabase().rpc("log_event", {
        p_level: level,
        p_source: source,
        p_message: message,
        p_context: context,
      });
    } catch {
      // Logging must never break a request.
    }
  }
}

export const logger = {
  info: (source: string, message: string, context?: Record<string, unknown>) => log("info", source, message, context),
  warn: (source: string, message: string, context?: Record<string, unknown>) => log("warn", source, message, context),
  error: (source: string, message: string, context?: Record<string, unknown>) => log("error", source, message, context),
};
