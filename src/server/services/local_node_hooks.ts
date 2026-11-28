// Node-only local filesystem capabilities attached exclusively by `d1_adapter.ts`.
// NEVER imported by the Cloudflare Workers bundle (zero node:fs / node:os / node:sqlite leakage).

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { D1DatabaseLocal } from '../db/d1_adapter';
import { resolveTempSnapshotDir } from '../db/db_config';
import type { DatabaseBackupManifest } from './backup_service';

export interface LocalTombstoneRecord {
  partner_id: number;
  partner_code: string;
  request_date: string;
  anonymized_at: string;
  anonymized_by: number;
  reason: string;
}

export function persistLocalTombstoneFile(
  dbPath: string | undefined,
  record: LocalTombstoneRecord
): void {
  const customTombstonePath = process.env.TKC_TOMBSTONES_PATH;
  const tombstonePath = customTombstonePath
    ? path.resolve(customTombstonePath)
    : dbPath && dbPath !== ':memory:'
      ? `${path.resolve(dbPath)}.tombstones.json`
      : null;

  if (!tombstonePath) return;

  const tombstoneDir = path.dirname(tombstonePath);
  if (!fs.existsSync(tombstoneDir)) fs.mkdirSync(tombstoneDir, { recursive: true });

  let tombstones: any[] = [];
  if (fs.existsSync(tombstonePath)) {
    const existingRaw = fs.readFileSync(tombstonePath, 'utf-8');
    const parsed = JSON.parse(existingRaw);
    if (!Array.isArray(parsed)) {
      throw new Error(`TOMBSTONE_CORRUPT: Tệp nhật ký ẩn danh tại '${tombstonePath}' bị hỏng định dạng.`);
    }
    tombstones = parsed;
  }

  const deduped = tombstones.filter((t) => Number(t?.partner_id) !== record.partner_id);
  deduped.push(record);
  const tempPath = `${tombstonePath}.tmp_${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(tempPath, JSON.stringify(deduped, null, 2), 'utf-8');
  fs.renameSync(tempPath, tombstonePath);
}

export async function createLocalVacuumSnapshotManifest(
  sourceDb: D1DatabaseLocal,
  readManifest: (snapDb: D1DatabaseLocal) => Promise<DatabaseBackupManifest>,
  DbCtor: new (dbPath: string) => D1DatabaseLocal
): Promise<DatabaseBackupManifest | null> {
  if (!sourceDb.dbPath || sourceDb.dbPath === ':memory:' || !fs.existsSync(sourceDb.dbPath)) {
    return null;
  }

  const tempDir = resolveTempSnapshotDir();
  const tempSnapshotPath = path.join(
    tempDir,
    `ui_snapshot_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.db`
  );
  try {
    const normalizedPath = tempSnapshotPath.replace(/\\/g, '/').replace(/'/g, "''");
    sourceDb.getRawDb().exec(`VACUUM INTO '${normalizedPath}';`);
    const snapDb = new DbCtor(tempSnapshotPath);
    try {
      return await readManifest(snapDb);
    } finally {
      snapDb.close();
    }
  } finally {
    try {
      if (fs.existsSync(tempSnapshotPath)) fs.unlinkSync(tempSnapshotPath);
    } catch {
      // Ignore temp cleanup error
    }
  }
}

export async function withTempLocalSqliteDb<T>(
  DbCtor: new (dbPath: string) => D1DatabaseLocal,
  fn: (targetDb: D1DatabaseLocal) => Promise<T>
): Promise<T> {
  const { runMigrations } = await import('../../../scripts/migrate');
  const tempDir = resolveTempSnapshotDir();
  const drillDbPath = path.join(
    tempDir,
    `drill_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.db`
  );
  const targetDb = new DbCtor(drillDbPath);
  try {
    runMigrations(targetDb);
    return await fn(targetDb);
  } finally {
    targetDb.close();
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const f = `${drillDbPath}${suffix}`;
      if (fs.existsSync(f)) {
        try {
          fs.unlinkSync(f);
        } catch {
          // Ignore cleanup error
        }
      }
    }
  }
}
