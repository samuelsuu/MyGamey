import "server-only";

import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AppError, type ApiErrorBody } from "@/lib/errors";
import { ConfigError, serverEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { hashIp } from "@/lib/tokens";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, { ...init, headers: { ...NO_STORE, ...(init?.headers ?? {}) } });
}

export function fail(error: AppError) {
  const body: ApiErrorBody = {
    error: { code: error.code, message: error.message, details: error.status < 500 ? error.details : undefined },
  };
  const headers: Record<string, string> = { ...NO_STORE };
  if (error.code === "rate_limited") headers["Retry-After"] = "5";
  return NextResponse.json(body, { status: error.status, headers });
}

/** Wraps a route handler: consistent JSON errors, validation errors, and error logging. */
export async function handle<T>(source: string, fn: () => Promise<T>): Promise<NextResponse> {
  try {
    const result = await fn();
    return result instanceof NextResponse ? result : ok(result);
  } catch (error) {
    if (error instanceof AppError) {
      if (error.status >= 500) {
        await logger.error(source, error.message, { code: error.code, details: String(error.details ?? "") });
      }
      return fail(error);
    }
    if (error instanceof z.ZodError) {
      return fail(new AppError("validation_error", z.flattenError(error).fieldErrors, error.issues[0]?.message));
    }
    if (error instanceof ConfigError) {
      await logger.error(source, error.message);
      return fail(new AppError("not_configured"));
    }
    await logger.error(source, error instanceof Error ? error.message : "Unknown error", {
      stack: error instanceof Error ? error.stack?.split("\n").slice(0, 5).join(" | ") : undefined,
    });
    return fail(new AppError("internal_error"));
  }
}

export async function parseJson<S extends z.ZodType>(request: NextRequest | Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new AppError("validation_error", undefined, "Request body must be JSON.");
  }
  return schema.parse(body);
}

export function clientIp(request: NextRequest | Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "0.0.0.0";
}

export function clientIpHash(request: NextRequest | Request): string {
  return hashIp(clientIp(request), serverEnv().IP_HASH_SALT);
}

export function bearerToken(request: NextRequest | Request): string | null {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7).trim();
}
