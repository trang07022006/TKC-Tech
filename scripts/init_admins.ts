import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { D1DatabaseLocal } from '../src/server/db/d1_adapter';
import { resolveDatabasePath } from '../src/server/db/db_config';
import { runMigrations } from './migrate';
import { hashPassword } from '../src/server/auth/crypto';

export interface AdminInitPasswords {
  admin1?: string;
  admin2?: string;
  admin3?: string;
}

export interface AdminInitOptions {
  requireExplicitPasswords?: boolean;
}

export async function initializeProductionAdmins(
  db: D1DatabaseLocal,
  passwords: AdminInitPasswords = {},
  options: AdminInitOptions = {}
): Promise<Array<{ username: string; status: 'CREATED' | 'PRESERVED' }>> {
  const admins = [
    { username: 'admin1', envVar: 'ADMIN1_PASSWORD', fullName: 'Quản trị viên 1', defaultPass: passwords.admin1 },
    { username: 'admin2', envVar: 'ADMIN2_PASSWORD', fullName: 'Quản trị viên 2', defaultPass: passwords.admin2 },
    { username: 'admin3', envVar: 'ADMIN3_PASSWORD', fullName: 'Quản trị viên 3', defaultPass: passwords.admin3 },
  ];

  const existingSet = new Set<string>();
  for (const a of admins) {
    const existing = db
      .prepare('SELECT id, username FROM admin_users WHERE username = ?')
      .bind(a.username)
      .first<{ id: number; username: string }>();
    if (existing) {
      existingSet.add(a.username);
    }
  }

  // Pre-flight validation BEFORE creating any account when explicit owner secrets are required
  const missingAccounts = admins.filter((a) => !existingSet.has(a.username));
  if (options.requireExplicitPasswords && missingAccounts.length > 0) {
    const missingEnvList = missingAccounts
      .filter((a) => !a.defaultPass || a.defaultPass.trim().length === 0)
      .map((a) => `${a.username} (biến ${a.envVar})`);

    if (missingEnvList.length > 0) {
      throw new Error(
        `THIẾU MẬT KHẨU QUẢN TRỊ MỚI: Chưa cung cấp mật khẩu riêng cho: ${missingEnvList.join(', ')}. ` +
          `Hệ thống dừng trước khi tạo để chủ cửa hàng cung cấp mật khẩu qua biến môi trường hoặc nơi lưu bí mật.`
      );
    }

    for (const a of missingAccounts) {
      if ((a.defaultPass || '').length < 8) {
        throw new Error(`Mật khẩu cho ${a.username} phải có tối thiểu 8 ký tự.`);
      }
    }

    const usedPasses = new Set<string>();
    for (const a of missingAccounts) {
      const p = a.defaultPass!;
      if (usedPasses.has(p)) {
        throw new Error(
          `TRÙNG MẬT KHẨU: Mỗi tài khoản quản trị mới (admin1, admin2, admin3) phải dùng mật khẩu riêng biệt, không trùng nhau.`
        );
      }
      usedPasses.add(p);
    }
  }

  const results: Array<{ username: string; status: 'CREATED' | 'PRESERVED' }> = [];

  for (const a of admins) {
    if (existingSet.has(a.username)) {
      results.push({ username: a.username, status: 'PRESERVED' });
      continue;
    }

    const pass = a.defaultPass || crypto.randomBytes(12).toString('base64url');
    if (pass.length < 8) {
      throw new Error(`Mật khẩu cho ${a.username} phải có tối thiểu 8 ký tự.`);
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await hashPassword(pass, salt);

    db.getRawDb().prepare(`
      INSERT INTO admin_users (username, password_salt, password_hash, full_name, status)
      VALUES (?, ?, ?, ?, 'ACTIVE')
    `).run(a.username, salt, hash, a.fullName);

    results.push({ username: a.username, status: 'CREATED' });
  }

  return results;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  let dbArg: string | undefined;
  let pass1 = process.env.ADMIN1_PASSWORD;
  let pass2 = process.env.ADMIN2_PASSWORD;
  let pass3 = process.env.ADMIN3_PASSWORD;

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--db' && process.argv[i + 1]) {
      dbArg = process.argv[++i];
    } else if (arg.startsWith('--db=')) {
      dbArg = arg.slice(5);
    } else if (arg === '--pass1' && process.argv[i + 1]) {
      pass1 = process.argv[++i];
    } else if (arg === '--pass2' && process.argv[i + 1]) {
      pass2 = process.argv[++i];
    } else if (arg === '--pass3' && process.argv[i + 1]) {
      pass3 = process.argv[++i];
    }
  }

  const dbPath = resolveDatabasePath(dbArg);
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const db = new D1DatabaseLocal(dbPath);

  (async () => {
    try {
      runMigrations(db);
      const res = await initializeProductionAdmins(
        db,
        {
          admin1: pass1,
          admin2: pass2,
          admin3: pass3,
        },
        { requireExplicitPasswords: true }
      );

      console.log(`\n=== KHỞI TẠO TÀI KHOẢN QUẢN TRỊ VIÊN (Database: ${dbPath}) ===`);
      for (const item of res) {
        if (item.status === 'PRESERVED') {
          console.log(`✓ [${item.username}] Đã tồn tại sẵn -> Giữ nguyên tài khoản và mật khẩu hiện có.`);
        } else {
          console.log(`✓ [${item.username}] Đã khởi tạo thành công tài khoản mới.`);
        }
      }
      console.log(`\nHệ thống có đúng 3 quản trị viên độc lập với quyền nghiệp vụ ngang nhau.\n`);
    } catch (err: any) {
      console.error(`✗ Lỗi khởi tạo quản trị viên: ${err.message}`);
      process.exit(1);
    } finally {
      db.close();
    }
  })();
}
