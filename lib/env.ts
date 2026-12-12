import { z } from "zod";

/**
 * Environment access. Public values are inlined by Next.js at build time; server values are
 * read lazily so that importing this module never crashes a build that lacks secrets.
 */
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  NEXT_PUBLIC_SITE_URL: z.url().optional(),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  /** Salt for hashing client IPs before they are stored or used as rate-limit keys. */
  IP_HASH_SALT: z.string().min(16).default("harvest-of-lc-default-ip-salt"),
});

/** Thrown when required configuration is missing (mapped to HTTP 503 by the API layer). */
export class ConfigError extends Error {
  override name = "ConfigError";
}

let cachedPublic: z.infer<typeof publicSchema> | null = null;
let cachedServer: z.infer<typeof serverSchema> | null = null;

export function publicEnv() {
  if (!cachedPublic) {
    const parsed = publicSchema.safeParse({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL || undefined,
    });
    if (!parsed.success) {
      throw new ConfigError(
        "Supabase is not configured. Copy .env.example to .env.local and set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
      );
    }
    cachedPublic = parsed.data;
  }
  return cachedPublic;
}

export function serverEnv() {
  if (typeof window !== "undefined") {
    throw new Error("serverEnv() must never be called in the browser");
  }
  if (!cachedServer) {
    const parsed = serverSchema.safeParse({
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      IP_HASH_SALT: process.env.IP_HASH_SALT || undefined,
    });
    if (!parsed.success) {
      throw new ConfigError("SUPABASE_SERVICE_ROLE_KEY is missing. Set it in .env.local (server only – never NEXT_PUBLIC_).");
    }
    cachedServer = parsed.data;
  }
  return cachedServer;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}
