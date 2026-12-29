/**
 * Shared sliding-window in-memory rate limiter for Express routes.
 * Extracted from server/meNetwork.ts during Phase B1 so non-ME routes
 * (such as /api/academy/submit-assessment and /api/academy/verify-attestation)
 * remain decoupled from legacy blockchain modules.
 */

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

export interface SlidingWindowRateLimiter {
  check: (bucketKey: string, maxRequests: number, windowMs: number) => RateLimitResult;
  reset: (bucketKey?: string) => void;
}

export function createSlidingWindowRateLimiter(
  nowFn: () => number = Date.now
): SlidingWindowRateLimiter {
  const rateLimitWindows = new Map<string, number[]>();

  return {
    check(bucketKey: string, maxRequests: number, windowMs: number): RateLimitResult {
      const now = nowFn();
      const timestamps = (rateLimitWindows.get(bucketKey) || []).filter(
        (t) => now - t < windowMs
      );
      if (timestamps.length >= maxRequests) {
        const oldest = timestamps[0] || now;
        const retryAfterSeconds = Math.max(
          1,
          Math.ceil((windowMs - (now - oldest)) / 1000)
        );
        rateLimitWindows.set(bucketKey, timestamps);
        return { allowed: false, retryAfterSeconds };
      }
      timestamps.push(now);
      rateLimitWindows.set(bucketKey, timestamps);
      return { allowed: true };
    },
    reset(bucketKey?: string): void {
      if (bucketKey === undefined) {
        rateLimitWindows.clear();
        return;
      }
      rateLimitWindows.delete(bucketKey);
    },
  };
}

const defaultRateLimiter = createSlidingWindowRateLimiter();

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  return defaultRateLimiter.check(bucketKey, maxRequests, windowMs);
}
