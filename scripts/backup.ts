import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService } from '../src/server/services/backup_service';
import { resolveDatabasePath, checkDatabaseStatus } from '../src/server/db/db_config';
import { encryptBackupData } from '../src/server/utils/backup_crypto';

export interface ExportBackupOptions {
  encryptionKey?: string;
  unencrypted?: boolean;
}

export function exportBackupToFile(
  dbPath: string,
  outPath: string,
  options: ExportBackupOptions = {}
) {
  const status = checkDatabaseStatus(dbPath);
  if (!status.exists || !status.isInitialized) {
    throw new Error(
      `LỖI SAO LƯU: Cơ sở dữ liệu nguồn không tồn tại hoặc chưa khởi tạo tại: ${dbPath}. ` +
        `Vui lòng kiểm tra biến môi trường DB_PATH hoặc chạy 'npm run migrate'.`
    );
  }

  // 1. Create consistent point-in-time snapshot using SQLite VACUUM INTO
  const tempDir = path.resolve(process.cwd(), 'data/temp');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
  const tempSnapshotPath = path.resolve(tempDir, `snapshot_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.db`);

  const liveDb = new D1DatabaseLocal(dbPath);
  try {
    const raw = liveDb.getRawDb();
    // Normalize path with forward slashes for SQLite string literal
    const normalizedSnapshotPath = tempSnapshotPath.replace(/\\/g, '/');
    raw.exec(`VACUUM INTO '${normalizedSnapshotPath}';`);
  } finally {
    liveDb.close();
  }

  // 2. Read snapshot safely and extract full manifest
  let manifest: any;
  const snapshotDb = new D1DatabaseLocal(tempSnapshotPath);
  try {
    const service = new BackupService(snapshotDb);
    manifest = service.createBackup();
  } finally {
    snapshotDb.close();
    try {
      if (fs.existsSync(tempSnapshotPath)) fs.unlinkSync(tempSnapshotPath);
    } catch {
      // Ignore temp file cleanup error
    }
  }

  const outDir = path.dirname(outPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  const rawJson = JSON.stringify(manifest, null, 2);
  let isEncrypted = false;
  let keyUsed: string | undefined;

  if (options.unencrypted) {
    fs.writeFileSync(outPath, rawJson, 'utf-8');
  } else {
    isEncrypted = true;
    keyUsed = options.encryptionKey || process.env.BACKUP_KEY || process.env.BACKUP_ENCRYPTION_KEY;
    if (!keyUsed) {
      keyUsed = crypto.randomBytes(16).toString('hex');
      console.warn(`[CHÚ Ý BẢO MẬT] Đã tạo khóa mã hóa ngẫu nhiên: ${keyUsed}`);
      console.warn(`Vui lòng ghi nhớ khóa này ngoài máy chủ để phục hồi khi cần thiết.`);
    }
    const encryptedPkg = encryptBackupData(rawJson, keyUsed);
    fs.writeFileSync(outPath, JSON.stringify(encryptedPkg, null, 2), 'utf-8');
  }

  return {
    outPath,
    tableCount: Object.keys(manifest.tables).length,
    totalRows: Object.values(manifest.tables).reduce((sum: number, rows: any) => sum + rows.length, 0),
    isEncrypted,
    keyUsed,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let dbArg: string | undefined;
  let outArg: string | undefined;
  let keyArg: string | undefined;
  let unencrypted = false;

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--db' && process.argv[i + 1]) {
      dbArg = process.argv[++i];
    } else if (arg.startsWith('--db=')) {
      dbArg = arg.slice(5);
    } else if (arg === '--out' && process.argv[i + 1]) {
      outArg = process.argv[++i];
    } else if (arg.startsWith('--out=')) {
      outArg = arg.slice(6);
    } else if (arg === '--key' && process.argv[i + 1]) {
      keyArg = process.argv[++i];
    } else if (arg.startsWith('--key=')) {
      keyArg = arg.slice(6);
    } else if (arg === '--unencrypted') {
      unencrypted = true;
    }
  }

  const dbPath = resolveDatabasePath(dbArg);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const defaultExt = unencrypted ? 'json' : 'enc.json';
  const outPath = outArg
    ? path.resolve(outArg)
    : path.resolve(process.cwd(), `backups/tkc_tech_backup_${timestamp}.${defaultExt}`);

  try {
    const summary = exportBackupToFile(dbPath, outPath, {
      encryptionKey: keyArg,
      unencrypted,
    });
    console.log(
      `✓ Đã sao lưu thành công ${summary.tableCount} bảng (${summary.totalRows} dòng) từ '${dbPath}' ra '${summary.outPath}'` +
        (summary.isEncrypted ? ` [ĐÃ MÃ HÓA AES-256-GCM]` : ' [KHÔNG MÃ HÓA]')
    );
  } catch (err: any) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  }
}
