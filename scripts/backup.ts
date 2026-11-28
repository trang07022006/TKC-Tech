import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService } from '../src/server/services/backup_service';
import {
  resolveDatabasePath,
  resolveBackupDir,
  resolveTempSnapshotDir,
  checkDatabaseStatus,
} from '../src/server/db/db_config';
import { encryptBackupData } from '../src/server/utils/backup_crypto';

export interface ExportBackupOptions {
  encryptionKey?: string;
  unencrypted?: boolean;
}

export async function exportBackupToFile(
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

  const allowPlaintext =
    process.env.NODE_ENV !== 'production' &&
    (Boolean(process.env.VITEST) || process.env.TKC_ALLOW_DEV_PLAINTEXT_BACKUP === 'true');

  let keyToUse = '';
  if (options.unencrypted) {
    if (!allowPlaintext) {
      throw new Error(
        'LỖI BẢO MẬT SAO LƯU: Không cho phép xuất bản sao lưu không mã hóa (--unencrypted bị khóa). ' +
          'Vui lòng cung cấp khóa mã hóa AES-256-GCM qua --key hoặc biến môi trường BACKUP_KEY.'
      );
    }
  } else {
    keyToUse = (
      options.encryptionKey ||
      process.env.BACKUP_KEY ||
      process.env.BACKUP_ENCRYPTION_KEY ||
      ''
    ).trim();
    if (keyToUse.length < 8) {
      throw new Error(
        'LỖI KHÓA MÃ HÓA: Bắt buộc cung cấp khóa mã hóa sao lưu tối thiểu 8 ký tự qua --key hoặc biến môi trường BACKUP_KEY (hệ thống không tự sinh hay in khóa ra nhật ký).'
      );
    }
  }

  // 1. Create consistent point-in-time snapshot using SQLite VACUUM INTO outside web root
  const tempDir = resolveTempSnapshotDir();
  const tempSnapshotPath = path.resolve(
    tempDir,
    `snapshot_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.db`
  );

  const liveDb = new D1DatabaseLocal(dbPath);
  try {
    const raw = liveDb.getRawDb();
    const normalizedSnapshotPath = tempSnapshotPath.replace(/\\/g, '/').replace(/'/g, "''");
    raw.exec(`VACUUM INTO '${normalizedSnapshotPath}';`);
  } finally {
    liveDb.close();
  }

  // 2. Read snapshot safely and extract full manifest (+ live tombstones if present)
  let manifest: any;
  const snapshotDb = new D1DatabaseLocal(tempSnapshotPath);
  try {
    const service = new BackupService(snapshotDb);
    manifest = await service.createBackup();

    const tombstoneSidecar = `${path.resolve(dbPath)}.tombstones.json`;
    if (fs.existsSync(tombstoneSidecar)) {
      const parsedTombstones = JSON.parse(fs.readFileSync(tombstoneSidecar, 'utf-8'));
      if (Array.isArray(parsedTombstones)) {
        manifest.privacyTombstones = parsedTombstones;
      }
    }
  } finally {
    snapshotDb.close();
    try {
      if (fs.existsSync(tempSnapshotPath)) fs.unlinkSync(tempSnapshotPath);
    } catch {
      // Ignore temp file cleanup error
    }
  }

  const outDir = path.dirname(outPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true, mode: 0o700 });

  const rawJson = JSON.stringify(manifest, null, 2);
  let isEncrypted = false;

  if (options.unencrypted) {
    fs.writeFileSync(outPath, rawJson, { encoding: 'utf-8', mode: 0o600 });
  } else {
    isEncrypted = true;
    const encryptedPkg = encryptBackupData(rawJson, keyToUse);
    fs.writeFileSync(outPath, JSON.stringify(encryptedPkg, null, 2), { encoding: 'utf-8', mode: 0o600 });
  }

  return {
    outPath,
    tableCount: Object.keys(manifest.tables).length,
    totalRows: Object.values(manifest.tables).reduce((sum: number, rows: any) => sum + rows.length, 0),
    isEncrypted,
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
    : path.join(resolveBackupDir(), `tkc_tech_backup_${timestamp}.${defaultExt}`);

  (async () => {
    try {
      const summary = await exportBackupToFile(dbPath, outPath, {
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
  })();
}
