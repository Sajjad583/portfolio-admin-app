/**
 * Tiny typed fetch helper. The browser only ever calls same-origin /api/...
 * (proxied to the Express API by next.config.ts rewrites).
 *
 * - Every mutating request sends `Content-Type: application/json` and a JSON
 *   body (`{}` when there is none) — the API's CSRF guard rejects anything else.
 * - Non-2xx responses throw an ApiError carrying the API's `error` message.
 * - A 401 sends the browser to /login (unless `noRedirect` is set).
 */

import { clearCachedUser } from "./session";

export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError extends Error {
  status: number;
  details?: Record<string, unknown>;
  constructor(message: string, status: number, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

type Options = {
  method?: Method;
  body?: unknown;
  /** Don't bounce to /login on 401 (used by the auth gate and login page). */
  noRedirect?: boolean;
  signal?: AbortSignal;
};

function responseErrorMessage(error: unknown): string | undefined {
  if (typeof error === "string" && error.trim()) return error;
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string" && error.message.trim()) {
    return error.message;
  }
  return undefined;
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const method = opts.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  const init: RequestInit = {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers,
    signal: opts.signal,
  };
  if (method !== "GET") {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(opts.body ?? {});
  }

  let res: Response;
  try {
    res = await fetch(path, init);
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError("Can't reach the server. Is the API running?", 0);
  }

  let data: unknown = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!res.ok) {
    const body = (data ?? {}) as { error?: unknown; details?: Record<string, unknown> };
    if (res.status === 401 && typeof window !== "undefined") clearCachedUser();
    if (res.status === 401 && !opts.noRedirect && typeof window !== "undefined") {
      if (window.location.pathname !== "/login") window.location.replace("/login");
    }
    const fallback =
      res.status === 502 || res.status === 503 || res.status === 504
        ? "The API is not responding."
        : res.status === 429
          ? "Too many requests right now. Wait a minute and try again."
          : `Request failed (${res.status}).`;
    throw new ApiError(responseErrorMessage(body.error) ?? fallback, res.status, body.details);
  }
  return data as T;
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
