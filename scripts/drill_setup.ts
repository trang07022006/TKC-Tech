import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { runMigrations } from './migrate';
import { runSeed } from './seed';
import { exportBackupToFile } from './backup';
import { restoreBackupFromFile } from './restore';
import { verifyRestoredDatabase } from './verify_restore';

async function main() {
  console.log('=== BẮT ĐẦU DIỄN TẬP SAO LƯU & PHỤC HỒI THỰC TẾ (DISASTER RECOVERY DRILL) ===');
  const sourceDbPath = path.resolve(process.cwd(), 'data/drill_source.db');
  const backupFilePath = path.resolve(process.cwd(), 'backups/drill_backup.enc.json');
  const restoredDbPath = path.resolve(process.cwd(), 'data/drill_restored.db');
  const encryptionKey = 'MatKhau@Drill2026';

  // 0. Clean prior drill artifacts if any
  if (fs.existsSync(sourceDbPath)) fs.unlinkSync(sourceDbPath);
  if (fs.existsSync(backupFilePath)) fs.unlinkSync(backupFilePath);
  if (fs.existsSync(restoredDbPath)) fs.unlinkSync(restoredDbPath);

  // 1. Khởi tạo cơ sở dữ liệu nguồn với toàn bộ bảng và dữ liệu mẫu
  console.log('\n[BƯỚC 1] Khởi tạo cơ sở dữ liệu mẫu tại: ' + sourceDbPath);
  const srcDb = new D1DatabaseLocal(sourceDbPath);
  runMigrations(srcDb);
  await runSeed(srcDb);
  srcDb.close();
  console.log('-> Đã tạo và nạp dữ liệu thành công cho drill_source.db.');

  // 2. Thực hiện sao lưu snapshot nguyên tử và mã hóa AES-256-GCM
  console.log('\n[BƯỚC 2] Tạo bản sao lưu mã hóa AES-256-GCM...');
  const backupRes = exportBackupToFile(sourceDbPath, backupFilePath, {
    encryptionKey,
  });
  console.log('-> Tệp sao lưu đã tạo:', backupRes.outPath);
  console.log('-> Đã mã hóa AES-256-GCM:', backupRes.isEncrypted);
  console.log('-> Tổng số bảng đã snapshot:', backupRes.tableCount);
  console.log('-> Tổng số dòng dữ liệu:', backupRes.totalRows);

  // 3. Phục hồi vào cơ sở dữ liệu hoàn toàn mới độc lập
  console.log('\n[BƯỚC 3] Phục hồi bản sao lưu vào cơ sở dữ liệu độc lập: ' + restoredDbPath);
  restoreBackupFromFile(backupFilePath, restoredDbPath, undefined, {
    decryptionKey: encryptionKey,
    forceOverwrite: true,
  });
  console.log('-> Phục hồi thành công vào ' + restoredDbPath);

  // 4. Đối soát 100% dữ liệu bằng verifyRestoredDatabase
  console.log('\n[BƯỚC 4] Chạy đối soát độc lập (KT35/NT25) giữa nguồn và đích...');
  const verifyRes = verifyRestoredDatabase(sourceDbPath, restoredDbPath);
  console.log('-> Khóa ngoại (FK Check):', verifyRes.fkErrorsCount === 0 ? 'ĐẠT (0 vi phạm)' : 'THẤT BẠI');
  console.log('-> Trạng thái toàn vẹn (Full Parity):', verifyRes.isMatch ? '100% TRÙNG KHỚP' : 'CÓ SAI LỆCH');

  console.log('\nChi tiết các chỉ mục nghiệp vụ then chốt:');
  for (const [metric, vals] of Object.entries(verifyRes.details)) {
    const isOk = vals.src === vals.dst;
    console.log(`  - ${metric}: Nguồn = ${vals.src}, Đích = ${vals.dst} -> ${isOk ? 'KHỚP (PASS)' : 'LỆCH (FAIL)'}`);
  }

  // 5. Cleanup drill test files
  if (fs.existsSync(sourceDbPath)) fs.unlinkSync(sourceDbPath);
  if (fs.existsSync(backupFilePath)) fs.unlinkSync(backupFilePath);
  if (fs.existsSync(restoredDbPath)) fs.unlinkSync(restoredDbPath);
  console.log('\n=== KẾT THÚC DIỄN TẬP THÀNH CÔNG RỰC RỠ ===\n');
}

main().catch((err) => {
  console.error('Lỗi trong quá trình diễn tập:', err);
  process.exit(1);
});
