import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { resolveDatabasePath } from '../src/server/db/db_config';

/**
 * Safely strips SQL comments (both block and single-line comments)
 * and splits clean SQL statements by semicolon.
 */
export function splitSqlStatements(sql: string): string[] {
  const noBlock = sql.replace(/\/\*[\s\S]*?\*\//g, '');
  const lines = noBlock.split('\n');
  const cleanLines = lines.map((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('--')) return '';
    const idx = line.indexOf('--');
    return idx >= 0 ? line.slice(0, idx) : line;
  });

  return cleanLines
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Verifies that all expected critical columns exist across store tables.
 */
export function verifySchemaColumns(db: D1DatabaseLocal): { valid: boolean; missing: string[]; details: Record<string, string[]> } {
  const raw = db.getRawDb();
  const checks: Record<string, string[]> = {
    admin_users: ['credential_version'],
    admin_sessions: ['credential_version'],
    store_settings: ['bank_name', 'bank_account_no', 'bank_account_name', 'vat_policy_notes', 'public_lookup_quarantined'],
    repair_tickets: ['contact_phone', 'contact_name'],
    repair_parts_used: ['returned_qty'],
    warranty_entitlements: ['customer_id', 'source_entitlement_id'],
    warranty_claims: ['contact_phone', 'tracking_code_hash'],
    cash_transactions: ['direction'],
  };

  const missing: string[] = [];
  const details: Record<string, string[]> = {};

  for (const [table, expectedCols] of Object.entries(checks)) {
    try {
      const rows = raw.prepare(`PRAGMA table_info(${table})`).all() as any[];
      const existingCols = (rows || []).map((r: any) => r.name);
      details[table] = existingCols;

      for (const col of expectedCols) {
        if (!existingCols.includes(col)) {
          missing.push(`${table}.${col}`);
        }
      }
    } catch (err: any) {
      missing.push(`${table} (error: ${err.message})`);
    }
  }

  return {
    valid: missing.length === 0,
    missing,
    details,
  };
}

export function runMigrations(db: D1DatabaseLocal, migrationsDir = path.resolve(process.cwd(), 'migrations')): string[] {
  const raw = db.getRawDb();
  raw.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  if (!fs.existsSync(migrationsDir)) {
    return [];
  }

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const applied: string[] = [];

  for (const file of files) {
    const already = db
      .prepare('SELECT filename FROM schema_migrations WHERE filename = ?')
      .bind(file)
      .first<{ filename: string }>();

    if (already) continue;

    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    const statements = splitSqlStatements(sql);

    for (const stmt of statements) {
      try {
        raw.exec(`${stmt};`);
      } catch (err: any) {
        const msg = String(err?.message || '').toLowerCase();
        // Allow idempotent ALTER TABLE when column already exists
        if (msg.includes('duplicate column') || msg.includes('already exists')) {
          continue;
        }
        throw err;
      }
    }

    raw.prepare('INSERT INTO schema_migrations (filename) VALUES (?)').run(file);
    applied.push(file);
  }

  return applied;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let dbArg: string | undefined;
  let verifyOnly = false;

  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === '--db' && process.argv[i + 1]) {
      dbArg = process.argv[i + 1];
      i++;
    } else if (process.argv[i].startsWith('--db=')) {
      dbArg = process.argv[i].slice(5);
    } else if (process.argv[i] === '--verify') {
      verifyOnly = true;
    }
  }

  const dbPath = resolveDatabasePath(dbArg);
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const db = new D1DatabaseLocal(dbPath);
  try {
    if (!verifyOnly) {
      const applied = runMigrations(db);
      console.log(
        applied.length > 0
          ? `✓ Applied migrations to ${dbPath}: ${applied.join(', ')}`
          : `✓ Database ${dbPath} is already up to date.`
      );
    }

    const check = verifySchemaColumns(db);
    if (check.valid) {
      console.log(`✓ Schema verification passed: all required columns exist in ${dbPath}`);
    } else {
      console.error(`✗ Schema verification warning: missing columns: ${check.missing.join(', ')}`);
      process.exitCode = 1;
    }
  } finally {
    db.close();
  }
}
