import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService, DatabaseBackupManifest } from '../src/server/services/backup_service';
import { runMigrations } from './migrate';
import { isEncryptedPackage, decryptBackupData, EncryptedBackupPackage } from '../src/server/utils/backup_crypto';

export interface RestoreOptions {
  decryptionKey?: string;
  forceOverwrite?: boolean;
}

export function restoreBackupFromFile(
  backupFilePath: string,
  targetDbPath: string,
  sourceDbPath?: string,
  options: RestoreOptions = {}
) {
  if (!fs.existsSync(backupFilePath)) {
    throw new Error(`LỖI PHỤC HỒI: Tệp sao lưu không tồn tại tại: ${backupFilePath}`);
  }

  // Target database overwrite guard: prevent accidental destruction of production db
  if (fs.existsSync(targetDbPath)) {
    const stat = fs.statSync(targetDbPath);
    if (stat.size > 0) {
      if (!options.forceOverwrite) {
        throw new Error(
          `LỖI BẢO VỆ: Cơ sở dữ liệu đích '${targetDbPath}' đã tồn tại và không rỗng (${stat.size} bytes). ` +
            `Để tránh ghi đè dữ liệu đang chạy, hãy chỉ định đường dẫn mới hoặc thêm cờ --force.`
        );
      }
      // Explicit force overwrite: remove existing file cleanly before restoration
      fs.unlinkSync(targetDbPath);
    }
  }

  const rawContent = fs.readFileSync(backupFilePath, 'utf-8');
  let parsedJson: any;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    throw new Error(`LỖI ĐỊNH DẠNG: Tệp sao lưu '${backupFilePath}' không phải là JSON hợp lệ.`);
  }

  let manifest: DatabaseBackupManifest;
  if (isEncryptedPackage(parsedJson)) {
    const key = options.decryptionKey || process.env.BACKUP_KEY || process.env.BACKUP_ENCRYPTION_KEY;
    if (!key) {
      throw new Error(
        `LỖI GIẢI MÃ: Tệp sao lưu được mã hóa bằng AES-256-GCM. ` +
          `Vui lòng cung cấp khóa giải mã qua tham số --key hoặc biến môi trường BACKUP_KEY.`
      );
    }
    const decryptedJson = decryptBackupData(parsedJson as EncryptedBackupPackage, key);
    manifest = JSON.parse(decryptedJson) as DatabaseBackupManifest;
  } else {
    manifest = parsedJson as DatabaseBackupManifest;
  }

  const targetDir = path.dirname(targetDbPath);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const targetDb = new D1DatabaseLocal(targetDbPath);
  const sourceDb =
    sourceDbPath && fs.existsSync(sourceDbPath)
      ? new D1DatabaseLocal(sourceDbPath)
      : new D1DatabaseLocal(':memory:');

  try {
    // 1. Prepare target schema
    runMigrations(targetDb);
    if (!sourceDbPath || !fs.existsSync(sourceDbPath)) {
      runMigrations(sourceDb);
    }

    // 2. Perform restoration with privacy preservation
    const backupService = new BackupService(sourceDb);
    let externalTombstones: any[] = [];
    try {
      const tombstonePath = path.resolve(process.cwd(), 'data/privacy_tombstones.json');
      if (fs.existsSync(tombstonePath)) {
        externalTombstones = JSON.parse(fs.readFileSync(tombstonePath, 'utf-8'));
      }
    } catch {
      // Non-fatal
    }

    backupService.restoreToTargetDatabase(manifest, targetDb, externalTombstones);

    const partnerCount =
      targetDb.prepare('SELECT COUNT(*) as cnt FROM partners').first<{ cnt: number }>()?.cnt || 0;
    const anonCount =
      targetDb
        .prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1')
        .first<{ cnt: number }>()?.cnt || 0;
    const orderCount =
      targetDb.prepare('SELECT COUNT(*) as cnt FROM orders').first<{ cnt: number }>()?.cnt || 0;
    const deviceCount =
      targetDb.prepare('SELECT COUNT(*) as cnt FROM devices').first<{ cnt: number }>()?.cnt || 0;

    return {
      targetDbPath,
      partnerCount,
      anonCount,
      orderCount,
      deviceCount,
    };
  } finally {
    targetDb.close();
    sourceDb.close();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let backupPath: string | undefined;
  let targetPath: string | undefined;
  let sourcePath: string | undefined;
  let keyArg: string | undefined;
  let forceOverwrite = false;

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if ((arg === '--in' || arg === '--file') && process.argv[i + 1]) {
      backupPath = process.argv[++i];
    } else if (arg.startsWith('--in=') || arg.startsWith('--file=')) {
      backupPath = arg.slice(arg.indexOf('=') + 1);
    } else if (arg === '--target' && process.argv[i + 1]) {
      targetPath = process.argv[++i];
    } else if (arg.startsWith('--target=')) {
      targetPath = arg.slice(9);
    } else if (arg === '--source' && process.argv[i + 1]) {
      sourcePath = process.argv[++i];
    } else if (arg.startsWith('--source=')) {
      sourcePath = arg.slice(9);
    } else if (arg === '--key' && process.argv[i + 1]) {
      keyArg = process.argv[++i];
    } else if (arg.startsWith('--key=')) {
      keyArg = arg.slice(6);
    } else if (arg === '--force') {
      forceOverwrite = true;
    } else if (!backupPath && !arg.startsWith('--')) {
      backupPath = arg;
    } else if (!targetPath && !arg.startsWith('--')) {
      targetPath = arg;
    }
  }

  if (!backupPath || !targetPath) {
    console.error('Cú pháp: npm run restore -- --in <backup.json|enc.json> --target <target.db> [--key <secret>] [--force]');
    process.exit(1);
  }

  try {
    const res = restoreBackupFromFile(
      path.resolve(backupPath),
      path.resolve(targetPath),
      sourcePath ? path.resolve(sourcePath) : undefined,
      { decryptionKey: keyArg, forceOverwrite }
    );
    console.log(
      `✓ Phục hồi thành công vào '${res.targetDbPath}': ` +
        `Đơn hàng: ${res.orderCount}, Thiết bị: ${res.deviceCount}, Đối tác: ${res.partnerCount} (ẩn danh: ${res.anonCount})`
    );
  } catch (err: any) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  }
}
