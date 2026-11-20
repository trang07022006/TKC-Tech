import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService, DatabaseBackupManifest } from '../src/server/services/backup_service';
import { runMigrations } from './migrate';

export function restoreBackupFromFile(backupFilePath: string, targetDbPath: string, sourceDbPath?: string) {
  const rawJson = fs.readFileSync(backupFilePath, 'utf-8');
  const manifest = JSON.parse(rawJson) as DatabaseBackupManifest;

  const targetDir = path.dirname(targetDbPath);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const targetDb = new D1DatabaseLocal(targetDbPath);
  const sourceDb = sourceDbPath && fs.existsSync(sourceDbPath)
    ? new D1DatabaseLocal(sourceDbPath)
    : new D1DatabaseLocal(':memory:');

  try {
    runMigrations(targetDb);
    if (!sourceDbPath || !fs.existsSync(sourceDbPath)) {
      runMigrations(sourceDb);
    }

    const backupService = new BackupService(sourceDb);
    backupService.restoreToTargetDatabase(manifest, targetDb);

    const partnerCount = targetDb.prepare('SELECT COUNT(*) as cnt FROM partners').first<{ cnt: number }>()?.cnt || 0;
    const anonCount = targetDb.prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1').first<{ cnt: number }>()?.cnt || 0;

    return { targetDbPath, partnerCount, anonCount };
  } finally {
    targetDb.close();
    sourceDb.close();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const backupArgIdx = process.argv.indexOf('--in');
  const targetArgIdx = process.argv.indexOf('--target');
  const sourceArgIdx = process.argv.indexOf('--source');

  const backupPath = backupArgIdx !== -1 ? process.argv[backupArgIdx + 1] : process.argv[2];
  const targetPath = targetArgIdx !== -1 ? process.argv[targetArgIdx + 1] : process.argv[3];
  const sourcePath = sourceArgIdx !== -1 ? process.argv[sourceArgIdx + 1] : process.env.DB_PATH;

  if (!backupPath || !targetPath) {
    console.error('Usage: npm run restore -- --in <backup.json> --target <restored.db> [--source <live.db>]');
    process.exit(1);
  }

  const res = restoreBackupFromFile(path.resolve(backupPath), path.resolve(targetPath), sourcePath ? path.resolve(sourcePath) : undefined);
  console.log(`✓ Restored backup to ${res.targetDbPath} (partners: ${res.partnerCount}, anonymized preserved: ${res.anonCount})`);
}