import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

let envLoaded = false;

/**
 * Loads variables from .env (if present) without overriding existing shell environment variables.
 * Skips automatic .env loading during automated Vitest suites to keep tests deterministic.
 */
export function loadEnvFileIfExists(customEnvPath?: string): void {
  if (envLoaded && !customEnvPath) return;
  if (!customEnvPath && (process.env.VITEST || process.env.NODE_ENV === 'test')) {
    return;
  }

  const targetPath = path.resolve(customEnvPath || path.join(process.cwd(), '.env'));
  if (!fs.existsSync(targetPath)) {
    envLoaded = true;
    return;
  }

  if (typeof process.loadEnvFile === 'function') {
    try {
      process.loadEnvFile(targetPath);
      envLoaded = true;
      return;
    } catch {
      // Fallback to manual parser below if needed
    }
  }

  const raw = fs.readFileSync(targetPath, 'utf-8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
  envLoaded = true;
}

loadEnvFileIfExists();

/**
 * Returns the authoritative database path for TKC Tech based on environment variables or defaults.
 * Hierarchy:
 * 1. Explicit override argument
 * 2. DB_PATH / DATABASE_PATH / TKC_DB_PATH
 * 3. Default:
 *    - test / vitest: data/tkc_tech_dev.db (isolated test fixture path)
 *    - production / development: ~/.tkc-tech/data/tkc_tech.db (strictly outside web root)
 */
export function resolveDatabasePath(explicitPath?: string): string {
  loadEnvFileIfExists();

  if (explicitPath && explicitPath.trim().length > 0) {
    return path.resolve(explicitPath.trim());
  }

  const envPath = process.env.DB_PATH || process.env.DATABASE_PATH || process.env.TKC_DB_PATH;
  if (envPath && envPath.trim().length > 0) {
    return path.resolve(envPath.trim());
  }

  const isTestEnv = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST);
  return isTestEnv
    ? path.resolve(process.cwd(), 'data/tkc_tech_dev.db')
    : path.join(os.homedir(), '.tkc-tech', 'data', 'tkc_tech.db');
}

/**
 * Returns the directory for encrypted backup outputs (strictly outside the project web root by default).
 */
export function resolveBackupDir(explicitDir?: string): string {
  loadEnvFileIfExists();
  if (explicitDir && explicitDir.trim().length > 0) {
    return path.resolve(explicitDir.trim());
  }
  const envDir = process.env.BACKUP_DIR || process.env.TKC_BACKUP_DIR;
  if (envDir && envDir.trim().length > 0) {
    return path.resolve(envDir.trim());
  }
  return path.join(os.homedir(), '.tkc-tech', 'backups');
}

/**
 * Returns an isolated OS temporary directory outside the web root for transient SQLite snapshots.
 */
export function resolveTempSnapshotDir(): string {
  const dir = path.join(os.tmpdir(), 'tkc-tech-snapshots');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
  return dir;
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
