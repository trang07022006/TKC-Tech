// Cloudflare D1 Adapter for Local Node / Test Environment using native node:sqlite
// Implements D1Database, atomic db.batch(), WAL high-concurrency tuning, and LRU prepared-statement caching.

import { createRequire } from 'node:module';
import {
  type AppDatabase,
  type AppPreparedStatement,
  type D1Result,
  type D1ExecResult,
  normalizeSqlParams,
} from './app_database';

export type { AppDatabase, AppPreparedStatement, D1Result, D1ExecResult };

const require = createRequire(import.meta.url);
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => any;
};

export type RawDatabaseSync = any;

export interface StatementCacheStats {
  size: number;
  hits: number;
  misses: number;
}

const MAX_PREPARED_STATEMENTS = 256;
const DDL_PATTERN = /\b(?:CREATE|ALTER|DROP|ATTACH|DETACH)\b/i;

export class D1PreparedStatement {
  private sql: string;
  private params: unknown[];
  private getCompiled: (sql: string) => any;

  constructor(getCompiled: (sql: string) => any, sql: string, params: unknown[] = []) {
    this.getCompiled = getCompiled;
    this.sql = sql;
    this.params = params;
  }

  bind(...params: unknown[]): D1PreparedStatement {
    return new D1PreparedStatement(this.getCompiled, this.sql, normalizeSqlParams(params));
  }

  getSQL(): string {
    return this.sql;
  }

  getParams(): unknown[] {
    return this.params;
  }

  all<T = unknown>(): D1Result<T> {
    const start = performance.now();
    const stmt = this.getCompiled(this.sql);
    const rows = stmt.all(...(this.params as (string | number | bigint | null | Buffer)[])) as T[];
    return {
      results: rows,
      success: true,
      meta: {
        changes: 0,
        last_row_id: 0,
        duration: performance.now() - start,
      },
    };
  }

  first<T = unknown>(colNameOrBind?: string | unknown, ...extraBinds: unknown[]): T | null {
    let colName: string | undefined;
    let effectiveParams = this.params;

    if (typeof colNameOrBind === 'string' && extraBinds.length === 0 && this.params.length > 0) {
      colName = colNameOrBind;
    } else if (colNameOrBind !== undefined) {
      effectiveParams = [colNameOrBind, ...extraBinds];
    }

    const stmt = this.getCompiled(this.sql);
    const row = stmt.get(...(effectiveParams as (string | number | bigint | null | Buffer)[])) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    if (colName) return (row[colName] as T) ?? null;
    return row as T;
  }

  run(): D1Result<unknown> {
    const start = performance.now();
    const stmt = this.getCompiled(this.sql);
    const result = stmt.run(...(this.params as (string | number | bigint | null | Buffer)[]));
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(result.changes),
        last_row_id: Number(result.lastInsertRowid),
        duration: performance.now() - start,
      },
    };
  }
}

import {
  persistLocalTombstoneFile,
  createLocalVacuumSnapshotManifest,
  withTempLocalSqliteDb,
  type LocalTombstoneRecord,
} from '../services/local_node_hooks';

export class D1DatabaseLocal implements AppDatabase {
  public readonly isRemoteD1 = false;
  private db: RawDatabaseSync;
  public readonly dbPath: string;
  private stmtCache = new Map<string, any>();
  private cacheHits = 0;
  private cacheMisses = 0;

  constructor(dbPathOrMemory = ':memory:') {
    this.dbPath = dbPathOrMemory;
    this.db = new DatabaseSync(dbPathOrMemory);
    this.configureEnginePragmas();
  }

  /**
   * Configures SQLite for high-concurrency low-latency OLTP & analytical reads:
   * WAL mode + NORMAL sync + 5s busy timeout + 16MB RAM page cache + in-memory temp B-trees + 128MB mmap.
   */
  private configureEnginePragmas(): void {
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA temp_store = MEMORY;');
    this.db.exec('PRAGMA cache_size = -16000;'); // 16 MB page cache
    if (this.dbPath !== ':memory:') {
      try {
        this.db.exec('PRAGMA busy_timeout = 5000;');
        this.db.exec('PRAGMA journal_mode = WAL;');
        this.db.exec('PRAGMA synchronous = NORMAL;');
        this.db.exec('PRAGMA mmap_size = 134217728;'); // 128 MB mmap I/O
      } catch {
        // Fallback gracefully on read-only or restricted filesystems
      }
    }
  }

  /**
   * LRU compiled prepared-statement cache — eliminates repeated SQL parsing/planning overhead.
   */
  private getOrCompileStatement(sql: string): any {
    const cached = this.stmtCache.get(sql);
    if (cached) {
      this.cacheHits += 1;
      // Refresh LRU recency
      this.stmtCache.delete(sql);
      this.stmtCache.set(sql, cached);
      return cached;
    }

    this.cacheMisses += 1;
    const compiled = this.db.prepare(sql);
    if (this.stmtCache.size >= MAX_PREPARED_STATEMENTS) {
      const oldestKey = this.stmtCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.stmtCache.delete(oldestKey);
      }
    }
    this.stmtCache.set(sql, compiled);
    return compiled;
  }

  clearStatementCache(): void {
    this.stmtCache.clear();
  }

  getStatementCacheStats(): StatementCacheStats {
    return {
      size: this.stmtCache.size,
      hits: this.cacheHits,
      misses: this.cacheMisses,
    };
  }

  getRawDb(): RawDatabaseSync {
    return this.db;
  }

  prepare(query: string): D1PreparedStatement {
    return new D1PreparedStatement((sql) => this.getOrCompileStatement(sql), query);
  }

  async exec(query: string): Promise<D1ExecResult> {
    const start = performance.now();
    this.db.exec(query);
    if (DDL_PATTERN.test(query)) {
      this.stmtCache.clear();
    }
    return {
      count: 1,
      duration: performance.now() - start,
    };
  }

  /**
   * Cloudflare D1 batch: executes statements within an atomic SQLite transaction.
   * If any statement throws, the entire batch is rolled back and the error re-thrown.
   */
  async batch<T = unknown>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
    this.db.exec('BEGIN IMMEDIATE');
    const results: D1Result<T>[] = [];

    try {
      for (const stmt of statements) {
        const sql = stmt.getSQL();
        const params = stmt.getParams() as (string | number | bigint | null | Buffer)[];
        const isRowReturning = /^\s*SELECT\b/i.test(sql) || /\bRETURNING\b/i.test(sql);
        const compiled = this.getOrCompileStatement(sql);

        if (isRowReturning) {
          const rows = compiled.all(...params) as T[];
          results.push({
            results: rows,
            success: true,
            meta: { changes: 0, last_row_id: 0, duration: 0 },
          });
        } else {
          const r = compiled.run(...params);
          results.push({
            results: [] as T[],
            success: true,
            meta: {
              changes: Number(r.changes),
              last_row_id: Number(r.lastInsertRowid),
              duration: 0,
            },
          });
        }
      }

      this.db.exec('COMMIT');
      return results;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  persistLocalTombstone(record: LocalTombstoneRecord): void {
    persistLocalTombstoneFile(this.dbPath, record);
  }

  async createLocalVacuumSnapshot<T>(reader: (snapDb: D1DatabaseLocal) => Promise<T>): Promise<T | null> {
    return (await createLocalVacuumSnapshotManifest(this, reader as any, D1DatabaseLocal)) as T | null;
  }

  async withTempLocalSqliteDb<T>(fn: (targetDb: D1DatabaseLocal) => Promise<T>): Promise<T> {
    return withTempLocalSqliteDb(D1DatabaseLocal, fn);
  }

  close(): void {
    this.stmtCache.clear();
    if (this.dbPath !== ':memory:') {
      try {
        this.db.exec('PRAGMA optimize;');
      } catch {
        // Ignore optimize failure on read-only handles
      }
    }
    this.db.close();
  }
}
