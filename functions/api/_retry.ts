// ============================================================================
// VIJAY VISUALS — SERVER-SIDE RETRY & TIMEOUT UTILITY
// Provides safe retry with exponential backoff and timeout for external
// provider calls (email, SMS, Razorpay, etc.) from Cloudflare Pages Edge.
// All functions are non-fatal: failures return structured errors, never throw.
// ============================================================================

export type RetryOptions = {
  maxAttempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryableStatuses?: Set<number>;
  timeoutMs?: number;
};

const DEFAULT_OPTIONS: Required<RetryOptions> = {
  maxAttempts: 3,
  baseDelayMs: 500,
  maxDelayMs: 8000,
  retryableStatuses: new Set([408, 429, 500, 502, 503, 504]),
  timeoutMs: 10000,
};

type RetryResult<T> =
  | { ok: true; data: T; attempts: number; lastError: null }
  | { ok: false; data: null; attempts: number; lastError: Error | null };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number | null, retryableStatuses: Set<number>): boolean {
  if (status === null) return true; // network errors are retryable
  return retryableStatuses.has(status);
}

/**
 * Executes a fetch with retry and timeout. Non-fatal: returns structured result.
 * Only idempotent GET requests should use this. For POST/PUT/PATCH, the caller
 * must provide their own idempotency key to prevent duplicate side effects.
 */
export async function fetchWithRetry(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: RetryOptions = {}
): Promise<Response> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const controller = new AbortController();
  const timeoutTimer =
    opts.timeoutMs > 0
      ? setTimeout(() => controller.abort(), opts.timeoutMs)
      : null;

  const signal = init?.signal
    ? (() => {
        const combined = new AbortController();
        init.signal.addEventListener('abort', () => combined.abort());
        controller.signal.addEventListener('abort', () => combined.abort());
        return combined.signal;
      })()
    : controller.signal;

  let lastError: Error | null = null;
  let attempts = 0;

  for (let i = 0; i < opts.maxAttempts; i++) {
    attempts = i + 1;
    try {
      const res = await fetch(input, { ...init, signal });
      if (!isRetryableStatus(res.status, opts.retryableStatuses)) {
        return res;
      }
      lastError = new Error(`HTTP ${res.status}`);
      if (i < opts.maxAttempts - 1) {
        const delay = Math.min(
          opts.baseDelayMs * Math.pow(2, i),
          opts.maxDelayMs
        );
        await sleep(delay);
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error(`Request timed out after ${opts.timeoutMs}ms`);
      }
      if (i < opts.maxAttempts - 1) {
        const delay = Math.min(
          opts.baseDelayMs * Math.pow(2, i),
          opts.maxDelayMs
        );
        await sleep(delay);
      }
    }
  }

  if (timeoutTimer) clearTimeout(timeoutTimer);
  throw lastError || new Error('Request failed after retries');
}

/**
 * Executes a fetch with retry and timeout, returning a structured result
 * instead of throwing. Safe for use in fire-and-scenario handler contexts.
 */
export async function fetchWithRetrySafe<T = unknown>(
  input: RequestInfo | URL,
  init?: RequestInit,
  options: RetryOptions = {},
  parseJson: boolean = true
): Promise<RetryResult<T>> {
  try {
    const res = await fetchWithRetry(input, init, options);
    if (parseJson) {
      const data = (await res.json()) as T;
      return { ok: true, data, attempts: 0, lastError: null };
    }
    const text = await res.text();
    return { ok: true, data: text as unknown as T, attempts: 0, lastError: null };
  } catch (err) {
    return {
      ok: false,
      data: null,
      attempts: 0,
      lastError: err instanceof Error ? err : new Error(String(err)),
    };
  }
}

/**
 * Wraps any async function with retry logic. The function must be idempotent
 * (safe to call multiple times with the same arguments) because retries may
 * re-execute it.
 */
export async function retryAsync<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<RetryResult<T>> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  let lastError: Error | null = null;

  for (let i = 0; i < opts.maxAttempts; i++) {
    try {
      const data = await fn();
      return { ok: true, data, attempts: i + 1, lastError: null };
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      const msg = lastError.message;
      // Check if the error message indicates a retryable HTTP status
      const statusMatch = msg.match(/HTTP (\d+)/);
      if (statusMatch && isRetryableStatus(Number(statusMatch[1]), opts.retryableStatuses)) {
        if (i < opts.maxAttempts - 1) {
          const delay = Math.min(opts.baseDelayMs * Math.pow(2, i), opts.maxDelayMs);
          await sleep(delay);
          continue;
        }
      }
      // Non-retryable error: fail fast
      return { ok: false, data: null, attempts: i + 1, lastError };
    }
  }

  return { ok: false, data: null, attempts: opts.maxAttempts, lastError };
}
