interface FixedWindowRateLimitBucket {
  count: number;
  resetAt: number;
  windowMs: number;
  limit: number;
}

export interface FixedWindowRateLimitPolicy {
  windowMs: number;
  limit: number;
}

export interface FixedWindowRateLimitDecision {
  allowed: boolean;
  count: number;
  limit: number;
  remaining: number;
  retryAfterMs: number;
  resetAt: number;
}

export class FixedWindowRateLimiter {
  private readonly buckets = new Map<string, FixedWindowRateLimitBucket>();

  consume(
    key: string,
    policy: FixedWindowRateLimitPolicy,
    now = Date.now(),
  ): FixedWindowRateLimitDecision {
    this.pruneExpired(now);

    const bucket = this.getOrCreateBucket(key, policy, now);
    bucket.count += 1;

    const allowed = bucket.count <= policy.limit;
    return {
      allowed,
      count: bucket.count,
      limit: policy.limit,
      remaining: allowed ? Math.max(policy.limit - bucket.count, 0) : 0,
      retryAfterMs: Math.max(bucket.resetAt - now, 0),
      resetAt: bucket.resetAt,
    };
  }

  reset(key: string): void {
    this.buckets.delete(key);
  }

  private getOrCreateBucket(
    key: string,
    policy: FixedWindowRateLimitPolicy,
    now: number,
  ): FixedWindowRateLimitBucket {
    const existing = this.buckets.get(key);
    if (
      existing
      && existing.resetAt > now
      && existing.windowMs === policy.windowMs
      && existing.limit === policy.limit
    ) {
      return existing;
    }

    const freshBucket: FixedWindowRateLimitBucket = {
      count: 0,
      resetAt: now + policy.windowMs,
      windowMs: policy.windowMs,
      limit: policy.limit,
    };
    this.buckets.set(key, freshBucket);
    return freshBucket;
  }

  private pruneExpired(now: number): void {
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
      }
    }
  }
}
