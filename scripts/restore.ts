import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService, DatabaseBackupManifest } from '../src/server/services/backup_service';
import { runMigrations } from './migrate';
import { isEncryptedPackage, decryptBackupData, EncryptedBackupPackage } from '../src/server/utils/backup_crypto';

export interface RestoreOptions {
  decryptionKey?: string;
  forceOverwrite?: boolean;
  tombstonePath?: string;
  requireTombstones?: boolean;
  allowQuarantine?: boolean;
}

function cleanupSqliteSidecars(dbFilePath: string): void {
  for (const suffix of ['-wal', '-shm', '-journal']) {
    const p = `${dbFilePath}${suffix}`;
    if (fs.existsSync(p)) {
      try {
        fs.unlinkSync(p);
      } catch {
        // Ignore locked/missing sidecar
      }
    }
  }
}

export async function restoreBackupFromFile(
  backupFilePath: string,
  targetDbPath: string,
  sourceDbPath?: string,
  options: RestoreOptions = {}
) {
  if (!fs.existsSync(backupFilePath)) {
    throw new Error(`LỖI PHỤC HỒI: Tệp sao lưu không tồn tại tại: ${backupFilePath}`);
  }

  const resolvedTarget = path.resolve(targetDbPath);
  const targetExisted = fs.existsSync(resolvedTarget) && fs.statSync(resolvedTarget).size > 0;

  // 1. Overwrite guard check BEFORE touching target database
  if (targetExisted && !options.forceOverwrite) {
    const stat = fs.statSync(resolvedTarget);
    throw new Error(
      `LỖI BẢO VỆ: Cơ sở dữ liệu đích '${resolvedTarget}' đã tồn tại và không rỗng (${stat.size} bytes). ` +
        `Để tránh ghi đè dữ liệu đang chạy, hãy chỉ định đường dẫn mới hoặc thêm cờ --force.`
    );
  }

  // 2. Parse & decrypt backup in memory BEFORE modifying or deleting targetDbPath
  const rawContent = fs.readFileSync(backupFilePath, 'utf-8');
  let parsedJson: any;
  try {
    parsedJson = JSON.parse(rawContent);
  } catch {
    throw new Error(`LỖI ĐỊNH DẠNG: Tệp sao lưu '${backupFilePath}' không phải là JSON hợp lệ.`);
  }

  let manifest: DatabaseBackupManifest;
  if (isEncryptedPackage(parsedJson)) {
    const key = (options.decryptionKey || process.env.BACKUP_KEY || process.env.BACKUP_ENCRYPTION_KEY || '').trim();
    if (!key) {
      throw new Error(
        `LỖI GIẢI MÃ: Tệp sao lưu được mã hóa bằng AES-256-GCM. ` +
          `Vui lòng cung cấp khóa giải mã qua tham số --key hoặc biến môi trường BACKUP_KEY.`
      );
    }
    const decryptedJson = decryptBackupData(parsedJson as EncryptedBackupPackage, key);
    try {
      manifest = JSON.parse(decryptedJson) as DatabaseBackupManifest;
    } catch {
      throw new Error('LỖI ĐỊNH DẠNG: Nội dung sau giải mã không phải là JSON manifest hợp lệ.');
    }
  } else {
    manifest = parsedJson as DatabaseBackupManifest;
  }

  if (!manifest || typeof manifest !== 'object' || !manifest.tables || typeof manifest.tables !== 'object') {
    throw new Error(`LỖI ĐỊNH DẠNG: Tệp sao lưu '${backupFilePath}' thiếu cấu trúc bảng hợp lệ.`);
  }

  // 3. Validate privacy tombstones strictly (never silently ignore corrupt tombstone files!)
  if (options.tombstonePath && !fs.existsSync(path.resolve(options.tombstonePath))) {
    throw new Error(`LỖI TOMBSTONE: Không tìm thấy tệp tombstone được chỉ định tại: ${options.tombstonePath}`);
  }

  const candidatePaths = Array.from(
    new Set(
      [
        options.tombstonePath ? path.resolve(options.tombstonePath) : '',
        process.env.TKC_TOMBSTONES_PATH ? path.resolve(process.env.TKC_TOMBSTONES_PATH) : '',
        sourceDbPath ? `${path.resolve(sourceDbPath)}.tombstones.json` : '',
        `${resolvedTarget}.tombstones.json`,
      ].filter(Boolean)
    )
  );

  const externalTombstones: any[] = [];
  let foundTombstoneFile = false;
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      foundTombstoneFile = true;
      let parsed: any;
      try {
        parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
      } catch {
        throw new Error(
          `LỖI TOMBSTONE: Tệp nhật ký ẩn danh '${p}' bị hỏng hoặc sai định dạng JSON. Đã hủy phục hồi để bảo vệ dữ liệu cá nhân đã xóa.`
        );
      }
      if (!Array.isArray(parsed)) {
        throw new Error(`LỖI TOMBSTONE: Tệp nhật ký ẩn danh '${p}' phải là mảng JSON hợp lệ.`);
      }
      externalTombstones.push(...parsed);
    }
  }

  const hasValidSourceDb = Boolean(
    sourceDbPath && fs.existsSync(sourceDbPath) && fs.statSync(sourceDbPath).size > 0
  );

  let quarantinePublicLookup = false;
  if (!hasValidSourceDb && !foundTombstoneFile) {
    if (options.requireTombstones) {
      throw new Error(
        'LỖI AN TOÀN DỮ LIỆU CÁ NHÂN: Không tìm thấy tệp .tombstones.json hoặc cơ sở dữ liệu nguồn để đối chiếu danh sách khách hàng đã yêu cầu ẩn danh.'
      );
    }
    if (process.env.NODE_ENV === 'production' && !options.allowQuarantine) {
      throw new Error(
        'LỖI AN TOÀN DỮ LIỆU CÁ NHÂN (PRODUCTION): Khi khôi phục trên máy mới, vui lòng cung cấp --tombstones <tệp.tombstones.json>, --source <live.db> hoặc --allow-quarantine (tạm khóa tra cứu công khai cho đến khi xác minh).'
      );
    }
    if (options.allowQuarantine) {
      quarantinePublicLookup = true;
    }
  }

  // 4. Restore into an isolated staging file first so targetDbPath is NEVER lost on failure
  const targetDir = path.dirname(resolvedTarget);
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const stagingDbPath = `${resolvedTarget}.staging_${process.pid}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.db`;
  const stagingDb = new D1DatabaseLocal(stagingDbPath);
  const sourceDb = hasValidSourceDb
    ? new D1DatabaseLocal(path.resolve(sourceDbPath!))
    : new D1DatabaseLocal(':memory:');

  let partnerCount = 0;
  let anonCount = 0;
  let orderCount = 0;
  let deviceCount = 0;
  let persistedTombstones: any[] = [];

  try {
    runMigrations(stagingDb);
    if (!hasValidSourceDb) {
      runMigrations(sourceDb);
    }

    const backupService = new BackupService(sourceDb);
    await backupService.restoreToTargetDatabase(manifest, stagingDb, externalTombstones);

    if (quarantinePublicLookup) {
      stagingDb
        .getRawDb()
        .prepare('UPDATE store_settings SET public_lookup_quarantined = 1 WHERE id = 1')
        .run();
    }

    const fkErrors = (stagingDb.getRawDb().prepare('PRAGMA foreign_key_check').all() as any[]) || [];
    if (fkErrors.length > 0) {
      throw new Error(`LỖI TOÀN VẸN KHÓA NGOẠI: Phát hiện ${fkErrors.length} vi phạm khóa ngoại trong bản sao lưu.`);
    }

    partnerCount = stagingDb.prepare('SELECT COUNT(*) as cnt FROM partners').first<{ cnt: number }>()?.cnt || 0;
    anonCount =
      stagingDb.prepare('SELECT COUNT(*) as cnt FROM partners WHERE is_anonymized = 1').first<{ cnt: number }>()
        ?.cnt || 0;
    orderCount = stagingDb.prepare('SELECT COUNT(*) as cnt FROM orders').first<{ cnt: number }>()?.cnt || 0;
    deviceCount = stagingDb.prepare('SELECT COUNT(*) as cnt FROM devices').first<{ cnt: number }>()?.cnt || 0;

    persistedTombstones =
      stagingDb
        .prepare(
          `SELECT l.partner_id, p.partner_code, l.anonymized_at, l.anonymized_by, l.reason
           FROM privacy_audit_log l
           LEFT JOIN partners p ON p.id = l.partner_id`
        )
        .all<any>().results || [];
  } catch (err) {
    stagingDb.close();
    sourceDb.close();
    try {
      if (fs.existsSync(stagingDbPath)) fs.unlinkSync(stagingDbPath);
      cleanupSqliteSidecars(stagingDbPath);
    } catch {
      // Ignore staging cleanup error
    }
    throw err;
  }

  stagingDb.close();
  sourceDb.close();

  // 5. Atomic swap of validated staging DB into targetDbPath (preserving backup rollback on swap error)
  const backupExistingPath = `${resolvedTarget}.bak_${Date.now()}`;
  try {
    if (fs.existsSync(resolvedTarget)) {
      fs.renameSync(resolvedTarget, backupExistingPath);
      cleanupSqliteSidecars(resolvedTarget);
    }
    fs.renameSync(stagingDbPath, resolvedTarget);
    cleanupSqliteSidecars(stagingDbPath);
    if (fs.existsSync(backupExistingPath)) {
      fs.unlinkSync(backupExistingPath);
    }
  } catch (swapErr) {
    if (!fs.existsSync(resolvedTarget) && fs.existsSync(backupExistingPath)) {
      try {
        fs.renameSync(backupExistingPath, resolvedTarget);
      } catch {
        // Keep .bak file for manual recovery
      }
    }
    throw swapErr;
  }

  // Persist authoritative tombstones alongside restored database
  if (persistedTombstones.length > 0) {
    const targetTombstoneFile = `${resolvedTarget}.tombstones.json`;
    const tmpTombstoneFile = `${targetTombstoneFile}.tmp_${crypto.randomBytes(4).toString('hex')}`;
    fs.writeFileSync(tmpTombstoneFile, JSON.stringify(persistedTombstones, null, 2), 'utf-8');
    fs.renameSync(tmpTombstoneFile, targetTombstoneFile);
  }

  return {
    targetDbPath: resolvedTarget,
    partnerCount,
    anonCount,
    orderCount,
    deviceCount,
    quarantined: quarantinePublicLookup,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let backupPath: string | undefined;
  let targetPath: string | undefined;
  let sourcePath: string | undefined;
  let tombstonePath: string | undefined;
  let keyArg: string | undefined;
  let forceOverwrite = false;
  let allowQuarantine = false;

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
    } else if (arg === '--tombstones' && process.argv[i + 1]) {
      tombstonePath = process.argv[++i];
    } else if (arg.startsWith('--tombstones=')) {
      tombstonePath = arg.slice(13);
    } else if (arg === '--key' && process.argv[i + 1]) {
      keyArg = process.argv[++i];
    } else if (arg.startsWith('--key=')) {
      keyArg = arg.slice(6);
    } else if (arg === '--force') {
      forceOverwrite = true;
    } else if (arg === '--allow-quarantine') {
      allowQuarantine = true;
    } else if (!backupPath && !arg.startsWith('--')) {
      backupPath = arg;
    } else if (!targetPath && !arg.startsWith('--')) {
      targetPath = arg;
    }
  }

  if (!backupPath || !targetPath) {
    console.error(
      'Cú pháp: npm run restore -- --in <backup.enc.json> --target <target.db> [--key <secret>] [--tombstones <file.tombstones.json>] [--source <live.db>] [--force] [--allow-quarantine]'
    );
    process.exit(1);
  }

  (async () => {
    try {
      const res = await restoreBackupFromFile(
        path.resolve(backupPath),
        path.resolve(targetPath),
        sourcePath ? path.resolve(sourcePath) : undefined,
        {
          decryptionKey: keyArg,
          forceOverwrite,
          tombstonePath: tombstonePath ? path.resolve(tombstonePath) : undefined,
          allowQuarantine,
        }
      );
      console.log(
        `✓ Phục hồi thành công vào '${res.targetDbPath}': ` +
          `Đơn hàng: ${res.orderCount}, Thiết bị: ${res.deviceCount}, Đối tác: ${res.partnerCount} (ẩn danh: ${res.anonCount})` +
          (res.quarantined ? ' [CẢNH BÁO: Đã tạm khóa tra cứu công khai do thiếu tệp tombstone]' : '')
      );
    } catch (err: any) {
      console.error(`✗ ${err.message}`);
      process.exit(1);
    }
  })();
}
