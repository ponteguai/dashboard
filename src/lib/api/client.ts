import "server-only";
import { auth } from "@clerk/nextjs/server";
import { tagErrorScope } from "@/lib/observability/scope";
import { ApiError, errorFromResponse } from "./errors";
import { parseRetryAfter, parseTotalCount, type Page } from "./page";
import { buildApiUrl, type QueryValue } from "./url";

export interface ApiFetchOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** JSON body. */
  body?: unknown;
  query?: Record<string, QueryValue>;
  /** Sent as `x-tenant-id`. Required by every tenant-scoped route; the `/v1/admin` routes must NOT get one. */
  tenantId?: string;
  timeoutMs?: number;
  /** Extra request headers (e.g. `Idempotency-Key`). Never `Authorization`/`x-tenant-id`. */
  headers?: Record<string, string>;
  /** `Accept` of the request; JSON unless a CSV export is asked for. */
  accept?: string;
}

const DEFAULT_TIMEOUT_MS = 15_000;

function apiBaseUrl(): string {
  return process.env.API_URL || "http://localhost:3001";
}

async function send(path: string, options: ApiFetchOptions): Promise<Response> {
  const { method = "GET", body, query, tenantId, timeoutMs = DEFAULT_TIMEOUT_MS, accept = "application/json" } = options;
  // Identity headers are the client's business only: callers can add Idempotency-Key and the like, not impersonate
  const extra = Object.fromEntries(Object.entries(options.headers ?? {}).filter(([name]) => !/^(authorization|x-tenant-id)$/i.test(name)));

  const { getToken, userId } = await auth();
  tagErrorScope({ userId, tenantId });
  const token = await getToken();
  if (!token) throw new ApiError(401, "unauthenticated", "Missing session token");

  const headers: Record<string, string> = { ...extra, Accept: accept, Authorization: `Bearer ${token}` };
  if (tenantId) headers["x-tenant-id"] = tenantId;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  try {
    return await fetch(buildApiUrl(apiBaseUrl(), path, query), {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    throw timedOut
      ? new ApiError(0, "timeout", "The API did not answer in time")
      : new ApiError(0, "network_error", "Could not reach the API");
  }
}

async function request<T>(path: string, options: ApiFetchOptions): Promise<{ data: T; headers: Headers }> {
  const response = await send(path, options);

  const text = await response.text();
  if (!response.ok) throw errorFromResponse(response.status, text, parseRetryAfter(response.headers.get("retry-after")));
  if (response.status === 204 || text === "") return { data: undefined as T, headers: response.headers };

  try {
    return { data: JSON.parse(text) as T, headers: response.headers };
  } catch {
    throw new ApiError(502, "invalid_response", "The API returned a response that is not JSON");
  }
}

/**
 * Calls the platform API on behalf of the signed-in user (server only: the Clerk token never reaches the browser).
 * `path` is relative to the version prefix (`/orders` -> `/v1/orders`). JSON in, JSON out, never cached.
 * Throws {@link ApiError} for network failures, timeouts and non-2xx responses.
 */
export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  return (await request<T>(path, options)).data;
}

/** Like {@link apiFetch} but also returns the response headers (e.g. `Idempotent-Replayed`). */
export async function apiFetchMeta<T>(path: string, options: ApiFetchOptions = {}): Promise<{ data: T; headers: Headers }> {
  return request<T>(path, options);
}

/**
 * The successful upstream response as is (body not read), for streaming a download through our own route handler so the
 * bearer token never reaches the browser. Errors are mapped like every other call.
 */
export async function apiFetchRaw(path: string, options: ApiFetchOptions = {}): Promise<Response> {
  const response = await send(path, options);
  if (!response.ok) throw errorFromResponse(response.status, await response.text(), parseRetryAfter(response.headers.get("retry-after")));
  return response;
}

/**
 * Same as {@link apiFetch} for the paginated lists: the body stays a plain array and `X-Total-Count` (rows matching the
 * filters, ignoring limit/offset) becomes `total`. A missing or invalid header gives `total: null` (callers fall back to
 * "is there a next page" from the rows).
 */
export async function apiFetchPage<T>(path: string, options: ApiFetchOptions = {}): Promise<Page<T>> {
  const { data, headers } = await request<T[]>(path, options);
  return { items: Array.isArray(data) ? data : [], total: parseTotalCount(headers.get("x-total-count")) };
}
