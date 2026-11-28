import type { AppDatabase } from './app_database';

export interface QueryCacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface QueryCacheStats {
  size: number;
  hits: number;
  misses: number;
  invalidations: number;
}

/**
 * Bounded LRU + TTL application-level read-through query cache with instant write-invalidation.
 * Active on single-process Node runtimes; automatically bypassed on distributed Cloudflare D1
 * so multi-Worker isolates never observe stale cached reads across POPs.
 */
export class QueryCache {
  private entries = new Map<string, QueryCacheEntry<unknown>>();
  private hits = 0;
  private misses = 0;
  private invalidations = 0;

  constructor(
    private readonly maxEntries = 256,
    private readonly defaultTtlMs = 15_000,
    private readonly enabled = true
  ) {}

  get<T>(key: string, now = Date.now()): { hit: true; value: T } | { hit: false } {
    if (!this.enabled) {
      this.misses += 1;
      return { hit: false };
    }
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return { hit: false };
    }
    if (now > entry.expiresAt) {
      this.entries.delete(key);
      this.misses += 1;
      return { hit: false };
    }
    // Refresh LRU position
    this.entries.delete(key);
    this.entries.set(key, entry);
    this.hits += 1;
    return { hit: true, value: entry.value as T };
  }

  set<T>(key: string, value: T, ttlMs = this.defaultTtlMs, now = Date.now()): void {
    if (!this.enabled) return;
    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      for (const [k, v] of this.entries.entries()) {
        if (now > v.expiresAt) this.entries.delete(k);
      }
      while (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) break;
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(key, { value, expiresAt: now + ttlMs });
  }

  getOrCompute<T>(key: string, compute: () => T, ttlMs = this.defaultTtlMs): { value: T; cached: boolean } {
    if (!this.enabled) {
      return { value: compute(), cached: false };
    }
    const existing = this.get<T>(key);
    if (existing.hit) {
      return { value: existing.value, cached: true };
    }
    const fresh = compute();
    this.set(key, fresh, ttlMs);
    return { value: fresh, cached: false };
  }

  async getOrComputeAsync<T>(
    key: string,
    compute: () => Promise<T>,
    ttlMs = this.defaultTtlMs
  ): Promise<{ value: T; cached: boolean }> {
    if (!this.enabled) {
      return { value: await compute(), cached: false };
    }
    const existing = this.get<T>(key);
    if (existing.hit) {
      return { value: existing.value, cached: true };
    }
    const fresh = await compute();
    this.set(key, fresh, ttlMs);
    return { value: fresh, cached: false };
  }

  invalidatePrefix(prefix: string): number {
    let removed = 0;
    for (const k of this.entries.keys()) {
      if (k.startsWith(prefix)) {
        this.entries.delete(k);
        removed += 1;
      }
    }
    if (removed > 0) this.invalidations += 1;
    return removed;
  }

  invalidateAll(): void {
    if (this.entries.size > 0) {
      this.entries.clear();
      this.invalidations += 1;
    }
  }

  getStats(): QueryCacheStats {
    return {
      size: this.entries.size,
      hits: this.hits,
      misses: this.misses,
      invalidations: this.invalidations,
    };
  }
}

const cachesByDb = new WeakMap<object, QueryCache>();

/**
 * Returns the dedicated QueryCache bound to an AppDatabase instance (bypassed on remote D1).
 */
export function getQueryCache(db: AppDatabase): QueryCache {
  let cache = cachesByDb.get(db);
  if (!cache) {
    cache = new QueryCache(256, 15_000, !db.isRemoteD1);
    cachesByDb.set(db, cache);
  }
  return cache;
}
