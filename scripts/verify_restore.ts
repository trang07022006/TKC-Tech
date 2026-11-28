import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { BackupService } from '../src/server/services/backup_service';
import { resolveDatabasePath } from '../src/server/db/db_config';

export async function verifyRestoredDatabase(sourceDbPath: string, targetDbPath: string) {
  if (!fs.existsSync(sourceDbPath)) {
    throw new Error(`Cơ sở dữ liệu nguồn không tồn tại: ${sourceDbPath}`);
  }
  if (!fs.existsSync(targetDbPath)) {
    throw new Error(`Cơ sở dữ liệu đích không tồn tại: ${targetDbPath}`);
  }

  const srcDb = new D1DatabaseLocal(sourceDbPath);
  const dstDb = new D1DatabaseLocal(targetDbPath);

  try {
    // 1. Verify foreign key integrity on target database
    const fkErrors = dstDb.getRawDb().prepare('PRAGMA foreign_key_check;').all();
    if (fkErrors.length > 0) {
      throw new Error(`LỖI KHÓA NGOẠI: Phát hiện ${fkErrors.length} vi phạm khóa ngoại trên database đích.`);
    }

    // 2. Run parity checks across tables and financial sums
    const service = new BackupService(srcDb);
    const parity = await service.verifyParity(dstDb);

    return {
      isMatch: parity.isMatch,
      fkErrorsCount: fkErrors.length,
      details: parity.details,
    };
  } finally {
    srcDb.close();
    dstDb.close();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let srcArg: string | undefined;
  let targetArg: string | undefined;

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--source' && process.argv[i + 1]) {
      srcArg = process.argv[++i];
    } else if (arg.startsWith('--source=')) {
      srcArg = arg.slice(9);
    } else if (arg === '--target' && process.argv[i + 1]) {
      targetArg = process.argv[++i];
    } else if (arg.startsWith('--target=')) {
      targetArg = arg.slice(9);
    }
  }

  const srcPath = resolveDatabasePath(srcArg);
  if (!targetArg) {
    console.error('Cú pháp: tsx scripts/verify_restore.ts --source <src.db> --target <target.db>');
    process.exit(1);
  }

  (async () => {
    try {
      const result = await verifyRestoredDatabase(srcPath, path.resolve(targetArg));
      console.log(`\n=== BẢNG ĐỐI SOÁT PHỤC HỒI DỮ LIỆU ===`);
      console.log(`Nguồn: ${srcPath}`);
      console.log(`Đích:  ${path.resolve(targetArg)}`);
      console.log(`-----------------------------------------------------`);
      console.log(`Chỉ mục kiểm tra              | Nguồn     | Đích      | Kết quả`);
      console.log(`-----------------------------------------------------`);

      for (const [key, val] of Object.entries(result.details)) {
        const match = val.src === val.dst;
        const status = match ? '✓ Khớp' : '✗ LỆCH';
        console.log(
          `${key.padEnd(30)} | ${String(val.src).padStart(9)} | ${String(val.dst).padStart(9)} | ${status}`
        );
      }

      console.log(`-----------------------------------------------------`);
      console.log(`Kiểm tra khóa ngoại: 0 vi phạm`);
      console.log(`Kết luận: ${result.isMatch ? '✓ ĐẠT - Khớp 100% dữ liệu và dòng tiền' : '✗ KHÔNG ĐẠT'}\n`);

      if (!result.isMatch) {
        process.exit(1);
      }
    } catch (err: any) {
      console.error(`✗ Lỗi đối soát: ${err.message}`);
      process.exit(1);
    }
  })();
}
