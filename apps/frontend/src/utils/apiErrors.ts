/**
 * API error text and fetch helpers shared by client modules.
 */
/**
 * Timeout wrapper for fetch requests
 */
/**
 * withTimeout.
 * @example
 * const _ = true;
 */
export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              `Request timeout after ${timeoutMs / 1000}s - Backend may be unreachable`,
            ),
          ),
        timeoutMs,
      ),
    ),
  ]);
}

/**
 * Message of an API error answer (`{ code, message, hint }`).
 * @param error - Parsed error body
 * @param fallback - Text when the body has no message
 * @example
 * // apiErrorMessage({ message: 'x' }, 'HTTP 422'); // 'x'
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  const message = (error as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message ? message : fallback;
}
