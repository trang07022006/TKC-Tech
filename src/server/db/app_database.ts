// Runtime-agnostic Database Interface shared by Cloudflare D1 (env.DB) and Local node:sqlite adapter.
// ZERO Node-only imports so this module bundles cleanly into Cloudflare Workers.

export type MaybePromise<T> = T | Promise<T>;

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

export interface AppPreparedStatement {
  bind(...params: unknown[]): AppPreparedStatement;
  first<T = unknown>(colName?: string): MaybePromise<T | null>;
  all<T = unknown>(): MaybePromise<D1Result<T>>;
  run(): MaybePromise<D1Result<unknown>>;
}

export interface AppDatabase {
  prepare(query: string): AppPreparedStatement;
  batch<T = unknown>(statements: AppPreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<D1ExecResult>;
  readonly isRemoteD1?: boolean;
  readonly dbPath?: string;
  getRawDb?: () => any;
  clearStatementCache?: () => void;
}

/**
 * Normalizes bind parameters for Cloudflare D1 compatibility.
 * Cloudflare D1 rejects JavaScript `undefined` with D1_TYPE_ERROR; convert `undefined` to SQL `NULL`.
 */
export function normalizeSqlParams(params: unknown[]): unknown[] {
  return params.map((p) => (p === undefined ? null : p));
}

/**
 * Convenience helper to prepare & bind a statement cleanly across both D1 and Local SQLite.
 */
export function sqlStmt(db: AppDatabase, sql: string, ...params: unknown[]): AppPreparedStatement {
  const prepared = db.prepare(sql);
  if (params.length === 0) return prepared;
  return prepared.bind(...normalizeSqlParams(params));
}

/**
 * Extracts `changes` from either Cloudflare D1 (`meta.changes`) or node:sqlite result shapes.
 */
export function getResultChanges(res: any): number {
  return Number(res?.meta?.changes ?? res?.changes ?? 0);
}

/**
 * Extracts `last_row_id` from either Cloudflare D1 (`meta.last_row_id`) or node:sqlite result shapes.
 */
export function getResultLastRowId(res: any): number {
  return Number(res?.meta?.last_row_id ?? res?.lastInsertRowid ?? 0);
}

export interface CloudflareD1DatabaseLike {
  prepare(query: string): any;
  batch(statements: any[]): Promise<any[]>;
  exec(query: string): Promise<any>;
}

/**
 * Wraps a real Cloudflare Workers `D1Database` binding (`env.DB`) into `AppDatabase`,
 * ensuring `undefined` params are safely normalized to `null` and marking `isRemoteD1 = true`.
 */
export function wrapCloudflareD1(d1: CloudflareD1DatabaseLike): AppDatabase {
  const wrapStatement = (rawStmt: any): AppPreparedStatement => ({
    bind(...params: unknown[]): AppPreparedStatement {
      return wrapStatement(rawStmt.bind(...normalizeSqlParams(params)));
    },
    async first<T = unknown>(colName?: string): Promise<T | null> {
      const row = colName !== undefined ? await rawStmt.first(colName) : await rawStmt.first();
      return (row ?? null) as T | null;
    },
    async all<T = unknown>(): Promise<D1Result<T>> {
      const res = await rawStmt.all();
      return {
        results: (res?.results ?? []) as T[],
        success: res?.success !== false,
        meta: {
          changes: Number(res?.meta?.changes ?? 0),
          last_row_id: Number(res?.meta?.last_row_id ?? 0),
          duration: Number(res?.meta?.duration ?? 0),
        },
      };
    },
    async run(): Promise<D1Result<unknown>> {
      const res = await rawStmt.run();
      return {
        results: [],
        success: res?.success !== false,
        meta: {
          changes: Number(res?.meta?.changes ?? 0),
          last_row_id: Number(res?.meta?.last_row_id ?? 0),
          duration: Number(res?.meta?.duration ?? 0),
        },
      };
    },
    // Expose underlying Cloudflare D1PreparedStatement for native d1.batch()
    __raw: rawStmt,
  } as AppPreparedStatement & { __raw: any });

  return {
    isRemoteD1: true,
    prepare(query: string): AppPreparedStatement {
      return wrapStatement(d1.prepare(query));
    },
    async batch<T = unknown>(statements: AppPreparedStatement[]): Promise<D1Result<T>[]> {
      if (statements.length === 0) return [];
      const rawStmts = statements.map((s: any) => s.__raw ?? s);
      const results = await d1.batch(rawStmts);
      return (results || []).map((res: any) => ({
        results: (res?.results ?? []) as T[],
        success: res?.success !== false,
        meta: {
          changes: Number(res?.meta?.changes ?? 0),
          last_row_id: Number(res?.meta?.last_row_id ?? 0),
          duration: Number(res?.meta?.duration ?? 0),
        },
      }));
    },
    async exec(query: string): Promise<D1ExecResult> {
      const res = await d1.exec(query);
      return {
        count: Number(res?.count ?? 0),
        duration: Number(res?.duration ?? 0),
      };
    },
  };
}
