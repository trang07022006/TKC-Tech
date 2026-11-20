import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService } from '../src/server/services/backup_service';

export function exportBackupToFile(dbPath: string, outPath: string) {
  const db = new D1DatabaseLocal(dbPath);
  try {
    const service = new BackupService(db);
    const manifest = service.createBackup();
    const outDir = path.dirname(outPath);
    if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2), 'utf-8');
    return {
      outPath,
      tableCount: Object.keys(manifest.tables).length,
      totalRows: Object.values(manifest.tables).reduce((sum, rows) => sum + rows.length, 0),
    };
  } finally {
    db.close();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const dbPath = process.env.DB_PATH || path.resolve(process.cwd(), 'data/tkc_tech_dev.db');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outArgIdx = process.argv.indexOf('--out');
  const outPath =
    outArgIdx !== -1 && process.argv[outArgIdx + 1]
      ? path.resolve(process.argv[outArgIdx + 1])
      : path.resolve(process.cwd(), `backups/tkc_tech_backup_${timestamp}.json`);

  const summary = exportBackupToFile(dbPath, outPath);
  console.log(`✓ Exported ${summary.tableCount} tables (${summary.totalRows} rows) to ${summary.outPath}`);
}