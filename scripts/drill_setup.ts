import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { resolveTempSnapshotDir } from '../src/server/db/db_config';
import { runMigrations } from './migrate';
import { runSeed } from './seed';
import { exportBackupToFile } from './backup';
import { restoreBackupFromFile } from './restore';
import { verifyRestoredDatabase } from './verify_restore';

function safeRemove(filePath: string) {
  for (const suffix of ['', '-wal', '-shm', '-journal', '.tombstones.json']) {
    const candidate = `${filePath}${suffix}`;
    if (fs.existsSync(candidate)) {
      try {
        fs.unlinkSync(candidate);
      } catch {
        // Ignore cleanup failure
      }
    }
  }
}

async function main() {
  console.log('=== BẮT ĐẦU DIỄN TẬP SAO LƯU & PHỤC HỒI THỰC TẾ (DISASTER RECOVERY DRILL) ===');
  const drillDir = path.join(resolveTempSnapshotDir(), `drill_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`);
  fs.mkdirSync(drillDir, { recursive: true, mode: 0o700 });

  const sourceDbPath = path.join(drillDir, 'drill_demo_source.db');
  const backupFilePath = path.join(drillDir, 'drill_demo_backup.enc.json');
  const restoredDbPath = path.join(drillDir, 'drill_demo_restored.db');
  const encryptionKey = `drill_${crypto.randomBytes(16).toString('hex')}`;

  try {
    console.log('\n[BƯỚC 1] Khởi tạo cơ sở dữ liệu mẫu cô lập ngoài thư mục web...');
    const srcDb = new D1DatabaseLocal(sourceDbPath);
    try {
      runMigrations(srcDb);
      await runSeed(srcDb);
    } finally {
      srcDb.close();
    }
    console.log('-> Đã tạo và nạp dữ liệu mẫu thành công.');

    console.log('\n[BƯỚC 2] Tạo bản sao lưu mã hóa AES-256-GCM...');
    const backupRes = await exportBackupToFile(sourceDbPath, backupFilePath, { encryptionKey });
    console.log('-> Đã mã hóa AES-256-GCM:', backupRes.isEncrypted);
    console.log('-> Tổng số bảng đã snapshot:', backupRes.tableCount);
    console.log('-> Tổng số dòng dữ liệu:', backupRes.totalRows);

    console.log('\n[BƯỚC 3] Phục hồi bản sao lưu vào cơ sở dữ liệu độc lập...');
    await restoreBackupFromFile(backupFilePath, restoredDbPath, sourceDbPath, {
      decryptionKey: encryptionKey,
      forceOverwrite: true,
    });

    console.log('\n[BƯỚC 4] Chạy đối soát độc lập (KT35/NT25) giữa nguồn và đích...');
    const verifyRes = await verifyRestoredDatabase(sourceDbPath, restoredDbPath);
    console.log('-> Khóa ngoại (FK Check):', verifyRes.fkErrorsCount === 0 ? 'ĐẠT (0 vi phạm)' : 'THẤT BẠI');
    console.log('-> Trạng thái toàn vẹn (Full Parity):', verifyRes.isMatch ? '100% TRÙNG KHỚP' : 'CÓ SAI LỆCH');

    for (const [metric, vals] of Object.entries(verifyRes.details)) {
      const isOk = vals.src === vals.dst;
      console.log(`  - ${metric}: Nguồn = ${vals.src}, Đích = ${vals.dst} -> ${isOk ? 'KHỚP (PASS)' : 'LỆCH (FAIL)'}`);
    }

    if (!verifyRes.isMatch || verifyRes.fkErrorsCount > 0) {
      throw new Error('DIỄN TẬP THẤT BẠI: Phát hiện sai lệch dữ liệu hoặc lỗi khóa ngoại sau khi khôi phục.');
    }
    console.log('\n=== KẾT THÚC DIỄN TẬP THÀNH CÔNG ===\n');
  } finally {
    safeRemove(sourceDbPath);
    safeRemove(backupFilePath);
    safeRemove(restoredDbPath);
    try {
      fs.rmSync(drillDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup error
    }
  }
}

main().catch((err) => {
  console.error('Lỗi trong quá trình diễn tập:', err);
  process.exit(1);
});
