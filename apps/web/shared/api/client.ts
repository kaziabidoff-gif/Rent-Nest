// Shared API client: base URL, error type and the JSON envelope helpers every feature uses.

/** `pagination` block of GET /api/v1/listings (Module 2). */
export type Pagination = { page: number; limit: number; total: number; totalPages: number };

export type FieldIssue = { field: string; message: string };
/** Alias kept for the long-term listing and media components. */
export type ApiFieldError = FieldIssue;

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: FieldIssue[] = [],
  ) {
    super(message);
  }
}

export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/** Sends a JSON request to the API (with a Bearer token when given) and unwraps the `{ success, data | error }` envelope. */
export async function apiRequest<T>(
  path: string,
  token: string | null,
  init: RequestInit = {},
): Promise<T> {
  return (await apiEnvelope<T>(path, token, init)).data;
}

/** Like apiRequest but returns the whole success body, for list endpoints that add `pagination`. */
export async function apiEnvelope<T, Extra extends object = object>(
  path: string,
  token: string | null,
  init: RequestInit = {},
): Promise<{ data: T } & Extra> {
  let response: Response;
  try {
    // Callers that want caching set `cache` or `next` themselves (Next.js rejects both at once);
    // everything else defaults to uncached, since most of this API's data changes on every request.
    const cacheDefault = init.cache || init.next ? {} : { cache: "no-store" as const };
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...cacheDefault,
      ...init,
      headers: {
        ...(init.headers as Record<string, string> | undefined),
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError(
      0,
      "NETWORK_ERROR",
      "Could not reach the Rent & Nest API. Check that it is running.",
    );
  }
  const body = (await response.json().catch(() => null)) as
    | { success: true; data: T }
    | { success: false; error?: { code?: string; message?: string; details?: FieldIssue[] } }
    | null;
  if (!response.ok || !body || body.success !== true) {
    const error = body && body.success === false ? body.error : undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? `Request failed (${response.status}).`,
      error?.details ?? [],
    );
  }
  // The success body is `{ success, data, ...extra }`; Extra names the endpoint-specific fields (e.g. pagination).
  return body as unknown as { data: T } & Extra;
}

export function jsonBody(data: unknown): RequestInit["body"] {
  return JSON.stringify(data);
}
