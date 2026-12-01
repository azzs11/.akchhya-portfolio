/*
  ratelab's token bucket, ported line for line for the playground
  (crates/core/src/algorithms/token_bucket.rs in azzs11/RateLab).

  `limit` tokens per `window`: the bucket holds `limit` tokens, starts full and
  refills continuously at limit / window. like the rust version it keeps the
  level in token × window units, so every refill is whole-number arithmetic
  (here in milliseconds rather than nanoseconds) and partial refills are exact.

  one key only: the playground has one caller.
*/

export interface Decision {
  allowed: boolean;
  /** whole tokens left after this decision */
  remaining: number;
  /** ms until the bucket is full again */
  resetAfterMs: number;
  /** on a refusal, ms until the same request could succeed; null if it never can */
  retryAfterMs: number | null;
}

export class TokenBucket {
  readonly limit: number;
  readonly windowMs: number;
  private level: number; // tokens × windowMs
  private last: number; // ms

  constructor(limit: number, windowMs: number, nowMs: number) {
    if (!(limit >= 1) || !(windowMs > 0)) throw new Error('limit must be ≥ 1 and window > 0');
    this.limit = limit;
    this.windowMs = windowMs;
    this.level = limit * windowMs;
    this.last = nowMs;
  }

  private get capacity() {
    return this.limit * this.windowMs;
  }

  /** level after refilling up to `nowMs`, without changing anything */
  private refilled(nowMs: number) {
    const elapsed = Math.max(0, nowMs - this.last);
    return Math.min(this.capacity, this.level + elapsed * this.limit);
  }

  /** tokens in the bucket at `nowMs`, fractional, for drawing the refill */
  tokens(nowMs: number) {
    return this.refilled(nowMs) / this.windowMs;
  }

  /** checks and charges `cost` tokens at `nowMs` */
  check(nowMs: number, cost = 1): Decision {
    this.level = this.refilled(nowMs);
    this.last = Math.max(this.last, nowMs); // time never moves backwards

    const need = cost * this.windowMs;
    const allowed = this.level >= need;
    if (allowed) this.level -= need;

    const remaining = Math.floor(this.level / this.windowMs);
    const resetAfterMs = Math.ceil((this.capacity - this.level) / this.limit);
    const retryAfterMs = allowed || cost > this.limit ? null : Math.ceil((need - this.level) / this.limit);
    return { allowed, remaining, resetAfterMs, retryAfterMs };
  }
}

/*
  response headers, as ratelab's server writes them (crates/server/src/headers.rs),
  following the ietf httpapi ratelimit-headers draft. the draft counts in whole
  seconds, so values round up: a client that waits that long never retries early.
*/
const ceilSecs = (ms: number) => Math.ceil(ms / 1000);

export const policyHeader = (name: string, limit: number, windowMs: number) =>
  `"${name}";q=${limit};w=${ceilSecs(windowMs)}`;

export const rateLimitHeader = (name: string, d: Decision) => `"${name}";r=${d.remaining};t=${ceilSecs(d.resetAfterMs)}`;

/** seconds, at least 1; null when the request can never succeed */
export const retryAfterHeader = (d: Decision) => (d.retryAfterMs === null ? null : Math.max(1, ceilSecs(d.retryAfterMs)));
