import type { ApiErrorBody, ErrorCode } from "@/lib/errors";

/** Client-side error carrying the server's machine-readable code and friendly message. */
export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | "network_error",
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(input: string, init: RequestInit & { token?: string } = {}): Promise<T> {
  const { token, headers, ...rest } = init;
  let response: Response;
  try {
    response = await fetch(input, {
      ...rest,
      cache: "no-store",
      headers: {
        ...(rest.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    throw new ApiError("network_error", "You appear to be offline. Reconnecting…", 0);
  }
  if (!response.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      body = null;
    }
    throw new ApiError(
      body?.error.code ?? "internal_error",
      body?.error.message ?? "Something went wrong. Please try again.",
      response.status,
    );
  }
  return (await response.json()) as T;
}
