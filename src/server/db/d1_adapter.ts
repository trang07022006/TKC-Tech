// Cloudflare D1 Adapter for Local Node / Test Environment using native node:sqlite
// Implements exact D1Database and db.batch() semantics with atomic SQLite transactions.

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// Load Node 24 native SQLite synchronously
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => any;
};

export type RawDatabaseSync = any;

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: {
    changes: number;
    last_row_id: number;
    duration: number;
  };
}

export interface D1ExecResult {
  count: number;
  duration: number;
}

export class D1PreparedStatement {
  private sql: string;
  private params: unknown[];
  private db: RawDatabaseSync;

  constructor(db: RawDatabaseSync, sql: string, params: unknown[] = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }

  bind(...params: unknown[]): D1PreparedStatement {
    return new D1PreparedStatement(this.db, this.sql, params);
  }

  getSQL(): string {
    return this.sql;
  }

  getParams(): unknown[] {
    return this.params;
  }

  all<T = unknown>(): D1Result<T> {
    const start = performance.now();
    const stmt = this.db.prepare(this.sql);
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
      // Used as first("column_name")
      colName = colNameOrBind;
    } else if (colNameOrBind !== undefined) {
      // Used as first(bind1, bind2...)
      effectiveParams = [colNameOrBind, ...extraBinds];
    }

    const stmt = this.db.prepare(this.sql);
    const row = stmt.get(...(effectiveParams as (string | number | bigint | null | Buffer)[])) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (colName) return (row[colName] as T) ?? null;
    return row as T;
  }

  run(): D1Result<unknown> {
    const start = performance.now();
    const stmt = this.db.prepare(this.sql);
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

export class D1DatabaseLocal {
  private db: RawDatabaseSync;

  constructor(dbPathOrMemory = ':memory:') {
    this.db = new DatabaseSync(dbPathOrMemory);
    this.db.exec('PRAGMA foreign_keys = ON;');
  }

  getRawDb(): RawDatabaseSync {
    return this.db;
  }

  prepare(query: string): D1PreparedStatement {
    return new D1PreparedStatement(this.db, query);
  }

  async exec(query: string): Promise<D1ExecResult> {
    const start = performance.now();
    this.db.exec(query);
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
        const isSelect = /^\s*SELECT/i.test(sql);

        if (isSelect) {
          const s = this.db.prepare(sql);
          const rows = s.all(...params) as T[];
          results.push({
            results: rows,
            success: true,
            meta: { changes: 0, last_row_id: 0, duration: 0 },
          });
        } else {
          const s = this.db.prepare(sql);
          const r = s.run(...params);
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

  close(): void {
    this.db.close();
  }
}
