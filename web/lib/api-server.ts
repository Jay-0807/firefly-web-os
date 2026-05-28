import { NextResponse } from 'next/server';
import { ZodError } from 'zod';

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
  | 'INTERNAL_ERROR';

const STATUS_MAP: Record<ApiErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_FAILED: 400,
  CONFLICT_STATE: 409,
  BUDGET_EXCEEDED: 429,
  APPROVAL_REQUIRED: 200,
  DEADLOCK_DETECTED: 200,
  AGENT_NOT_ACTIVE: 409,
  REVIEW_MAX_ROUNDS: 409,
  SAVE_FAILED: 500,
  // PARTIAL_FAILURE is signalled via apiOk with partialFailure=true, so the
  // HTTP status is 200. Code reserved here for explicit apiError usage.
  PARTIAL_FAILURE: 200,
  // 415 Unsupported Media Type — used by /api/knowledge/upload when the
  // user uploads a PDF/DOCX (coming soon) or any other unsupported format.
  UNSUPPORTED_FILE_TYPE: 415,
  INTERNAL_ERROR: 500,
};

export function apiError(code: ApiErrorCode, message: string, details?: unknown) {
  return NextResponse.json(
    { error: { code, message, details } },
    { status: STATUS_MAP[code] }
  );
}

export function apiOk<T>(data: T, meta?: Record<string, unknown>) {
  return NextResponse.json({ data, ...(meta ? { meta } : {}) });
}

export function handleZodError(err: unknown) {
  if (err instanceof ZodError) {
    return apiError('VALIDATION_FAILED', 'Invalid input', err.issues);
  }
  return null;
}
