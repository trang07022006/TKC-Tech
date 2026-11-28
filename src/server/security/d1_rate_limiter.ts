// Distributed Rate Limiter backed by Cloudflare D1 / SQLite `rate_limit_buckets` table.
// Operates consistently across multiple Cloudflare Worker isolates without paid add-ons.

import { AppDatabase } from '../db/app_database';
import { createSlidingRateLimiter, SlidingRateLimiter } from './security_guards';

export class D1RateLimiter {
  private fallback: SlidingRateLimiter;
  private lastPruneMs = 0;

  constructor(
    private readonly db: AppDatabase,
    private readonly defaults: {
      maxAttempts: number;
      windowMs: number;
      lockoutMs?: number;
    }
  ) {
    this.fallback = createSlidingRateLimiter({
      maxAttempts: defaults.maxAttempts,
      windowMs: defaults.windowMs,
      lockoutMs: defaults.lockoutMs,
      maxKeys: 5000,
    });
  }

  private async maybePrune(now: number): Promise<void> {
    if (now - this.lastPruneMs < 10 * 60 * 1000) return;
    this.lastPruneMs = now;
    try {
      const cutoff = now - Math.max(this.defaults.windowMs, this.defaults.lockoutMs ?? 0, 15 * 60 * 1000) * 2;
      await this.db
        .prepare('DELETE FROM rate_limit_buckets WHERE window_start_ms < ? AND locked_until_ms < ?')
        .bind(cutoff, now)
        .run();
    } catch {
      // Ignore cleanup errors
    }
  }

  /**
   * Atomically consumes 1 attempt in a sliding/fixed window stored in D1.
   * Returns true if allowed, false if rate limit exceeded.
   */
  async consume(
    key: string,
    opts: { maxAttempts?: number; windowMs?: number; now?: number } = {}
  ): Promise<boolean> {
    const maxAttempts = opts.maxAttempts ?? this.defaults.maxAttempts;
    const windowMs = opts.windowMs ?? this.defaults.windowMs;
    const now = opts.now ?? Date.now();

    try {
      const row = await this.db
        .prepare(
          `INSERT INTO rate_limit_buckets (bucket_key, count, window_start_ms, locked_until_ms)
           VALUES (?, 1, ?, 0)
           ON CONFLICT(bucket_key) DO UPDATE SET
             count = CASE
               WHEN (? - rate_limit_buckets.window_start_ms) >= ? THEN 1
               ELSE rate_limit_buckets.count + 1
             END,
             window_start_ms = CASE
               WHEN (? - rate_limit_buckets.window_start_ms) >= ? THEN ?
               ELSE rate_limit_buckets.window_start_ms
             END
           RETURNING count`
        )
        .bind(key, now, now, windowMs, now, windowMs, now)
        .first<{ count: number }>();

      void this.maybePrune(now);
      return Number(row?.count ?? 1) <= maxAttempts;
    } catch {
      return this.fallback.consume(key, now, { maxAttempts, windowMs });
    }
  }

  /**
   * Returns remaining lockout milliseconds for login brute-force protection.
   */
  async getRetryAfterMs(key: string, now = Date.now()): Promise<number> {
    try {
      const row = await this.db
        .prepare('SELECT locked_until_ms FROM rate_limit_buckets WHERE bucket_key = ?')
        .bind(key)
        .first<{ locked_until_ms: number }>();

      if (row && Number(row.locked_until_ms) > now) {
        return Number(row.locked_until_ms) - now;
      }
      return 0;
    } catch {
      return this.fallback.getRetryAfterMs(key, now);
    }
  }

  /**
   * Records a failed login attempt and applies lockout once maxAttempts is reached.
   */
  async recordFailure(key: string, now = Date.now()): Promise<{ count: number; lockedUntil: number }> {
    const windowMs = this.defaults.windowMs;
    const maxAttempts = this.defaults.maxAttempts;
    const lockoutMs = this.defaults.lockoutMs ?? windowMs;
    const candidateLockUntil = now + lockoutMs;

    try {
      const row = await this.db
        .prepare(
          `INSERT INTO rate_limit_buckets (bucket_key, count, window_start_ms, locked_until_ms)
           VALUES (?, 1, ?, CASE WHEN 1 >= ? THEN ? ELSE 0 END)
           ON CONFLICT(bucket_key) DO UPDATE SET
             count = CASE
               WHEN (? - rate_limit_buckets.window_start_ms) >= ? THEN 1
               ELSE rate_limit_buckets.count + 1
             END,
             window_start_ms = CASE
               WHEN (? - rate_limit_buckets.window_start_ms) >= ? THEN ?
               ELSE rate_limit_buckets.window_start_ms
             END,
             locked_until_ms = CASE
               WHEN (CASE WHEN (? - rate_limit_buckets.window_start_ms) >= ? THEN 1 ELSE rate_limit_buckets.count + 1 END) >= ?
                 THEN ?
               ELSE 0
             END
           RETURNING count, locked_until_ms`
        )
        .bind(
          key,
          now,
          maxAttempts,
          candidateLockUntil,
          now,
          windowMs,
          now,
          windowMs,
          now,
          now,
          windowMs,
          maxAttempts,
          candidateLockUntil
        )
        .first<{ count: number; locked_until_ms: number }>();

      void this.maybePrune(now);
      return {
        count: Number(row?.count ?? 1),
        lockedUntil: Number(row?.locked_until_ms ?? 0),
      };
    } catch {
      const fb = this.fallback.recordFailure(key, now);
      return { count: fb.failures, lockedUntil: fb.lockedUntil };
    }
  }

  /**
   * Clears a single bucket (e.g. after successful login) or all buckets (for tests).
   */
  async reset(key?: string): Promise<void> {
    this.fallback.reset(key);
    try {
      if (key) {
        await this.db.prepare('DELETE FROM rate_limit_buckets WHERE bucket_key = ?').bind(key).run();
      } else {
        await this.db.prepare('DELETE FROM rate_limit_buckets').run();
      }
    } catch {
      // Ignore if table unavailable
    }
  }
}
