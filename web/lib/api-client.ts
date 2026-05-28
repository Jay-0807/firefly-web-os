/**
 * Step D batch-2 C3: thin client-side wrapper for API calls.
 *
 * Why: 30 components currently repeat the same boilerplate ~68 times —
 *
 *   const res = await fetch(url, { method, credentials: 'include',
 *     headers: { 'Content-Type': 'application/json' },
 *     body: JSON.stringify(payload) });
 *   if (!res.ok) throw new Error(`HTTP ${res.status}`);
 *   const body = await res.json();
 *   ...
 *
 * Each call site re-derives error handling differently — some toast, some
 * silently swallow, some surface the raw HTTP code. This wrapper centralizes:
 *
 *   • credentials: 'include'  always
 *   • Content-Type: application/json  when there's a JSON body
 *   • Server's `apiError` shape (`{error: {code, message, details}}`) is
 *     parsed and surfaced as a typed `ApiClientError`
 *   • Network failures land in the same error class — call sites only need
 *     one `try/catch` shape regardless of failure mode
 *
 * NOTE: this util is shipped but NOT yet retrofitted across the 30 call
 * sites — that migration is intentionally left for a daytime PR (mechanical
 * codemod + visual review of each component's error UX). New code should
 * reach for `apiFetch` instead of raw `fetch('/api/...')`.
 */

export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT_STATE'
  | 'BUDGET_EXCEEDED'
  | 'APPROVAL_REQUIRED'
  | 'DEADLOCK_DETECTED'
  | 'AGENT_NOT_ACTIVE'
  | 'REVIEW_MAX_ROUNDS'
  | 'SAVE_FAILED'
  | 'PARTIAL_FAILURE'
  | 'UNSUPPORTED_FILE_TYPE'
  | 'INTERNAL_ERROR'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE';

export class ApiClientError extends Error {
  code: ApiErrorCode;
  status: number;
  details: unknown;
  constructor(opts: { code: ApiErrorCode; message: string; status: number; details?: unknown }) {
    super(opts.message);
    this.name = 'ApiClientError';
    this.code = opts.code;
    this.status = opts.status;
    this.details = opts.details;
  }
}

export type ApiFetchInit = Omit<RequestInit, 'body'> & {
  /** Convenience: pass any JSON-serializable value; we'll stringify and set the header. */
  json?: unknown;
  /** Raw body if you need non-JSON (FormData, Blob, …). Mutually exclusive with `json`. */
  body?: BodyInit;
};

/**
 * Fetch wrapper that:
 *   - always sends cookies (`credentials: 'include'`)
 *   - JSON-encodes `init.json` if provided
 *   - parses `{data}` on success and returns it directly
 *   - throws `ApiClientError` on non-2xx, network failure, or malformed response
 */
export async function apiFetch<T = unknown>(path: string, init: ApiFetchInit = {}): Promise<T> {
  const { json, body, headers, ...rest } = init;

  const finalHeaders = new Headers(headers ?? {});
  let finalBody: BodyInit | undefined = body;
  if (json !== undefined) {
    finalBody = JSON.stringify(json);
    if (!finalHeaders.has('Content-Type')) {
      finalHeaders.set('Content-Type', 'application/json');
    }
  }

  let res: Response;
  try {
    res = await fetch(path, {
      ...rest,
      credentials: 'include',
      headers: finalHeaders,
      body: finalBody,
    });
  } catch (err) {
    throw new ApiClientError({
      code: 'NETWORK_ERROR',
      message: err instanceof Error ? err.message : 'Network request failed',
      status: 0,
      details: err,
    });
  }

  type ApiPayload = { data?: T; error?: { code?: ApiErrorCode; message?: string; details?: unknown } };
  let payload: ApiPayload | null = null;
  try {
    payload = (await res.json()) as ApiPayload;
  } catch {
    // Non-JSON response (e.g. 502 from edge proxy). Build a synthetic error.
    if (!res.ok) {
      throw new ApiClientError({
        code: res.status >= 500 ? 'INTERNAL_ERROR' : 'INVALID_RESPONSE',
        message: `HTTP ${res.status}`,
        status: res.status,
      });
    }
    // 2xx with no JSON body — caller asked for a void endpoint. Return undefined as T.
    return undefined as T;
  }

  if (!res.ok || payload?.error) {
    throw new ApiClientError({
      code: payload?.error?.code ?? (res.status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_FAILED'),
      message: payload?.error?.message ?? `HTTP ${res.status}`,
      status: res.status,
      details: payload?.error?.details,
    });
  }

  return (payload?.data ?? (undefined as T)) as T;
}

/** Convenience helpers — keeps call sites short. */
export const api = {
  get: <T>(path: string, init?: ApiFetchInit) => apiFetch<T>(path, { ...init, method: 'GET' }),
  post: <T>(path: string, json?: unknown, init?: ApiFetchInit) =>
    apiFetch<T>(path, { ...init, method: 'POST', json }),
  patch: <T>(path: string, json?: unknown, init?: ApiFetchInit) =>
    apiFetch<T>(path, { ...init, method: 'PATCH', json }),
  delete: <T>(path: string, init?: ApiFetchInit) =>
    apiFetch<T>(path, { ...init, method: 'DELETE' }),
};
