/**
 * Step D batch-2 U1: classify a thrown error into a stable i18n key under
 * the `errors` namespace. Always logs the raw error to console.error for
 * developers, but returns ONLY the key — never the raw message — so toast
 * descriptions never leak `HTTP 500`, `Failed to fetch`, or
 * `AI_APICallError: Anthropic API error 529 Overloaded` to end users.
 *
 * Usage:
 *   const tErr = useTranslations('errors');
 *   try { ... }
 *   catch (e) { toast.error(t('saveError'), { description: tErr(humanizeError(e)) }); }
 */
export type ErrorKey =
  | 'network'
  | 'server'
  | 'client'
  | 'timeout'
  | 'aiBusy'
  | 'aiUnavailable'
  | 'streamError'
  | 'unknown';

export function humanizeError(err: unknown): ErrorKey {
  // Always log raw for developers — useful in DevTools / Sentry / Datadog.
  // The UI never sees this; only the i18n-translated key is shown.
  console.error('[humanizeError]', err);

  if (err == null) return 'unknown';

  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';

  // Browser network failure (fetch threw, never reached server).
  if (
    err instanceof TypeError &&
    /failed to fetch|network|load failed/i.test(msg)
  ) {
    return 'network';
  }

  // User aborted / request timed out.
  if (name === 'AbortError' || /AbortError|timed?\s*out/i.test(msg)) {
    return 'timeout';
  }

  // Our route handlers throw `new Error(`HTTP ${status}`)` — pick that up.
  const httpMatch = /^HTTP\s+(\d{3})/i.exec(msg);
  if (httpMatch) {
    const status = parseInt(httpMatch[1], 10);
    if (status === 429 || status === 529) return 'aiBusy';
    if (status >= 500) return 'server';
    if (status >= 400) return 'client';
  }

  // AI SDK errors. The message often contains the underlying provider name
  // (e.g. "Anthropic API error 529") — we strip provider identity to keep
  // Firefly branding consistent (PRD: never expose underlying LLM vendor).
  if (/AI_APICallError|Anthropic API error|RateLimitError/i.test(msg)) {
    if (/429|529|overload|rate.?limit/i.test(msg)) return 'aiBusy';
    return 'aiUnavailable';
  }

  // SSE streams that failed to open or were cut.
  if (/no SSE stream|stream.*(closed|disconnected|aborted)/i.test(msg)) {
    return 'streamError';
  }

  return 'unknown';
}
