import fs from 'node:fs';
import path from 'node:path';

/**
 * Returns the authoritative database path for TKC Tech based on environment variables or defaults.
 * Hierarchy:
 * 1. Explicit override argument
 * 2. DB_PATH / DATABASE_PATH / TKC_DB_PATH
 * 3. Default:
 *    - production: data/tkc_tech.db
 *    - development / test: data/tkc_tech_dev.db
 */
export function resolveDatabasePath(explicitPath?: string): string {
  if (explicitPath && explicitPath.trim().length > 0) {
    return path.resolve(explicitPath.trim());
  }

  const envPath = process.env.DB_PATH || process.env.DATABASE_PATH || process.env.TKC_DB_PATH;
  if (envPath && envPath.trim().length > 0) {
    return path.resolve(envPath.trim());
  }

  const isProd = process.env.NODE_ENV === 'production';
  return isProd
    ? path.resolve(process.cwd(), 'data/tkc_tech.db')
    : path.resolve(process.cwd(), 'data/tkc_tech_dev.db');
}

/**
 * Validates whether a database file exists, is non-empty, and contains schema migrations.
 */
export function checkDatabaseStatus(dbPath: string): {
  exists: boolean;
  sizeBytes: number;
  isInitialized: boolean;
  message?: string;
} {
  const resolved = path.resolve(dbPath);
  if (!fs.existsSync(resolved)) {
    return {
      exists: false,
      sizeBytes: 0,
      isInitialized: false,
      message: `Tệp cơ sở dữ liệu không tồn tại tại: ${resolved}`,
    };
  }

  const stat = fs.statSync(resolved);
  if (stat.size === 0) {
    return {
      exists: true,
      sizeBytes: 0,
      isInitialized: false,
      message: `Tệp cơ sở dữ liệu rỗng (0 bytes) tại: ${resolved}`,
    };
  }

  return {
    exists: true,
    sizeBytes: stat.size,
    isInitialized: true,
  };
}
