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

export async function initializeProductionAdmins(
  db: D1DatabaseLocal,
  passwords: AdminInitPasswords = {}
): Promise<Array<{ username: string; status: 'CREATED' | 'PRESERVED' }>> {
  const admins = [
    { username: 'admin1', fullName: 'Quản trị viên 1', defaultPass: passwords.admin1 },
    { username: 'admin2', fullName: 'Quản trị viên 2', defaultPass: passwords.admin2 },
    { username: 'admin3', fullName: 'Quản trị viên 3', defaultPass: passwords.admin3 },
  ];

  const results: Array<{ username: string; status: 'CREATED' | 'PRESERVED' }> = [];

  for (const a of admins) {
    const existing = db
      .prepare('SELECT id, username FROM admin_users WHERE username = ?')
      .bind(a.username)
      .first<{ id: number; username: string }>();

    if (existing) {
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
      const res = await initializeProductionAdmins(db, {
        admin1: pass1,
        admin2: pass2,
        admin3: pass3,
      });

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
