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

  const data = parseBody(await res.text());
  if (!res.ok) throw failure(res.status, data, opts.noRedirect);
  return data as T;
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Builds the ApiError for a non-2xx response (and bounces to /login on 401 unless `noRedirect`). */
function failure(status: number, data: unknown, noRedirect?: boolean): ApiError {
  const body = (data ?? {}) as { error?: unknown; details?: Record<string, unknown> };
  if (status === 401 && typeof window !== "undefined") clearCachedUser();
  if (status === 401 && !noRedirect && typeof window !== "undefined") {
    if (window.location.pathname !== "/login") window.location.replace("/login");
  }
  const fallback =
    status === 502 || status === 503 || status === 504
      ? "The API is not responding."
      : status === 429
        ? "Too many requests right now. Wait a minute and try again."
        : status === 413
          ? "That file is too large (max 10 MB)."
          : `Request failed (${status}).`;
  return new ApiError(responseErrorMessage(body.error) ?? fallback, status, body.details);
}

/* ---------- Media (Cloudinary, through the API) ---------- */

export type MediaItem = {
  url: string;
  publicId: string;
  format: string;
  bytes: number;
  width?: number;
  height?: number;
  createdAt: string;
};

export const MEDIA_MAX_BYTES = 10 * 1024 * 1024;
const MEDIA_TYPES = /^(image\/(jpeg|png|webp|gif|avif|svg\+xml)|application\/pdf)$/;
export const MEDIA_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/avif,image/svg+xml,application/pdf";

/** Client-side check mirroring the API's limits, so a wrong file fails before it is sent. */
export function mediaFileProblem(file: File): string | null {
  if (file.type && !MEDIA_TYPES.test(file.type)) return "Only images (JPG, PNG, WebP, GIF, AVIF, SVG) and PDFs.";
  if (file.size > MEDIA_MAX_BYTES) return "Files must be under 10 MB.";
  return null;
}

/**
 * POST /api/admin/media (multipart: file, optional folder). Uses XHR so callers can show upload progress (0–100).
 * The browser sets the multipart Content-Type; `X-Requested-With: fetch` is the API's CSRF guard for this route.
 */
export function uploadMedia(
  file: File,
  folder?: string,
  opts: { onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<MediaItem> {
  const problem = mediaFileProblem(file);
  if (problem) return Promise.reject(new ApiError(problem, 400));
  const form = new FormData();
  if (folder) form.append("folder", folder);
  form.append("file", file);

  return new Promise<MediaItem>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/admin/media");
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("X-Requested-With", "fetch");
    const report = opts.onProgress;
    if (report) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) report(Math.min(100, Math.round((e.loaded / e.total) * 100)));
      };
    }
    xhr.onload = () => {
      const data = parseBody(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) {
        const item = (data as { item?: MediaItem } | null)?.item;
        if (item?.url) resolve(item);
        else reject(new ApiError("The upload finished but no file came back.", xhr.status));
      } else {
        reject(failure(xhr.status, data));
      }
    };
    xhr.onerror = () => reject(new ApiError("Can't reach the server. Is the API running?", 0));
    xhr.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    if (opts.signal) {
      if (opts.signal.aborted) return reject(new DOMException("Upload cancelled", "AbortError"));
      opts.signal.addEventListener("abort", () => xhr.abort(), { once: true });
    }
    xhr.send(form);
  });
}

/** GET /api/admin/media?cursor= — newest first; `next` is the cursor for the following page. */
export function listMedia(cursor?: string, signal?: AbortSignal) {
  const q = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
  return api<{ items: MediaItem[]; next?: string }>(`/api/admin/media${q}`, { signal });
}

/** DELETE /api/admin/media?id=<publicId> */
export function deleteMedia(publicId: string) {
  return api<{ deleted: true }>(`/api/admin/media?id=${encodeURIComponent(publicId)}`, { method: "DELETE" });
}

export type Health = { ok: boolean; db?: string; mail?: boolean; auth?: boolean; media?: boolean };

/** GET /api/health. It answers 503 with the same body when the DB is down, so the body is read either way. */
export async function getHealth(signal?: AbortSignal): Promise<Health> {
  let res: Response;
  try {
    res = await fetch("/api/health", {
      credentials: "same-origin",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (err) {
    if ((err as Error)?.name === "AbortError") throw err;
    throw new ApiError("Can't reach the server. Is the API running?", 0);
  }
  const data = parseBody(await res.text());
  if (data && typeof data === "object" && "ok" in data) return data as Health;
  throw failure(res.status, data, true);
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
