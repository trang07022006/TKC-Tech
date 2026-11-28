import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { hashPassword } from '../src/server/auth/crypto';

export interface D1AdminSpec {
  slot: 'admin1' | 'admin2' | 'admin3';
  username: string;
  envVar: 'ADMIN1_PASSWORD' | 'ADMIN2_PASSWORD' | 'ADMIN3_PASSWORD';
  fullName: string;
  password?: string;
}

const DEFAULT_ADMINS: Array<Omit<D1AdminSpec, 'password'>> = [
  { slot: 'admin1', username: 'admin1', envVar: 'ADMIN1_PASSWORD', fullName: 'Quản trị viên 1' },
  { slot: 'admin2', username: 'admin2', envVar: 'ADMIN2_PASSWORD', fullName: 'Quản trị viên 2' },
  { slot: 'admin3', username: 'admin3', envVar: 'ADMIN3_PASSWORD', fullName: 'Quản trị viên 3' },
];

function validateUsername(raw: string): string {
  const clean = raw.trim();
  if (!/^[a-zA-Z0-9._@+-]{3,64}$/.test(clean)) {
    throw new Error(
      `Tên đăng nhập '${clean}' không hợp lệ (chỉ gồm 3-64 ký tự chữ không dấu, số, @, dấu chấm, +, -, _).`
    );
  }
  return clean;
}

function sqlQuote(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function runWranglerD1(args: string[]): string {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd.exe' : 'npx';
  const fullArgs = isWin ? ['/c', 'npx.cmd', 'wrangler', 'd1', ...args] : ['wrangler', 'd1', ...args];
  try {
    return execFileSync(cmd, fullArgs, {
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err: any) {
    const details = [err?.stderr, err?.stdout].filter(Boolean).join('\n').trim();
    if (/no such table:\s*admin_users/i.test(details)) {
      throw new Error(
        'CHƯA CHẠY MIGRATION D1: Chưa thấy bảng admin_users trên database. Hãy chạy `npm.cmd run d1:migrate:remote` (hoặc `:local`) trước rồi chạy lại lệnh này.'
      );
    }
    throw new Error(details ? `${err?.message || 'Wrangler D1 failed'}\n${details}` : err?.message || String(err));
  }
}

function parseWranglerJsonRows(stdout: string): any[] {
  const trimmed = stdout.trim();
  const startIdx = trimmed.indexOf('[');
  if (startIdx < 0) return [];
  const parsed = JSON.parse(trimmed.slice(startIdx));
  if (Array.isArray(parsed) && parsed[0] && Array.isArray(parsed[0].results)) {
    return parsed[0].results;
  }
  return [];
}

/**
 * Generates idempotent SQL (`INSERT OR IGNORE`) for missing equal-privilege admin accounts.
 * Existing accounts are NEVER overwritten or modified.
 */
export async function buildMissingAdminsSql(
  existingUsernames: Set<string>,
  passwords: { admin1?: string; admin2?: string; admin3?: string },
  usernames: { admin1?: string; admin2?: string; admin3?: string } = {},
  options: { onlyFirst?: boolean } = {}
): Promise<{
  sql: string;
  plan: Array<{ username: string; status: 'CREATED' | 'PRESERVED' }>;
}> {
  const activeDefaults = options.onlyFirst ? DEFAULT_ADMINS.slice(0, 1) : DEFAULT_ADMINS;
  const specs: D1AdminSpec[] = activeDefaults.map((a) => ({
    ...a,
    username: validateUsername(usernames[a.slot] || a.username),
    password: passwords[a.slot]?.trim(),
  }));

  const uniqueNames = new Set(specs.map((s) => s.username.toLowerCase()));
  if (uniqueNames.size < specs.length) {
    throw new Error('TRÙNG TÊN ĐĂNG NHẬP: Các tài khoản quản trị phải có tên đăng nhập khác nhau.');
  }

  const missing = specs.filter((s) => !existingUsernames.has(s.username));
  if (missing.length > 0) {
    const emptyList = missing.filter((m) => !m.password).map((m) => `${m.username} (${m.envVar})`);
    if (emptyList.length > 0) {
      throw new Error(
        `THIẾU MẬT KHẨU QUẢN TRỊ D1: Chưa cung cấp mật khẩu riêng cho: ${emptyList.join(', ')}. ` +
          `Hãy truyền qua biến môi trường ADMIN1_PASSWORD, ADMIN2_PASSWORD, ADMIN3_PASSWORD (tối thiểu 8 ký tự, không trùng nhau).`
      );
    }

    const uniquePasswords = new Set<string>();
    for (const m of missing) {
      if ((m.password || '').length < 8) {
        throw new Error(`Mật khẩu cho ${m.username} phải có tối thiểu 8 ký tự.`);
      }
      if (uniquePasswords.has(m.password!)) {
        throw new Error(
          `TRÙNG MẬT KHẨU: Cả 3 tài khoản quản trị phải dùng mật khẩu riêng biệt.`
        );
      }
      uniquePasswords.add(m.password!);
    }
  }

  const lines: string[] = [];
  const plan: Array<{ username: string; status: 'CREATED' | 'PRESERVED' }> = [];

  for (const spec of specs) {
    if (existingUsernames.has(spec.username)) {
      plan.push({ username: spec.username, status: 'PRESERVED' });
      continue;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = await hashPassword(spec.password!, salt);
    lines.push(
      `INSERT OR IGNORE INTO admin_users (username, password_salt, password_hash, full_name, status) ` +
        `VALUES (${sqlQuote(spec.username)}, ${sqlQuote(salt)}, ${sqlQuote(hash)}, ${sqlQuote(spec.fullName)}, 'ACTIVE');`
    );
    plan.push({ username: spec.username, status: 'CREATED' });
  }

  return { sql: lines.join('\n'), plan };
}

async function main() {
  let dbName = 'tkc-tech-staging-db';
  let isRemote = false;
  let onlyFirst = false;
  let persistTo: string | undefined;
  let pass1 = process.env.ADMIN1_PASSWORD;
  let pass2 = process.env.ADMIN2_PASSWORD;
  let pass3 = process.env.ADMIN3_PASSWORD;
  let user1 = process.env.ADMIN1_USERNAME || 'admin1';
  let user2 = process.env.ADMIN2_USERNAME || 'admin2';
  let user3 = process.env.ADMIN3_USERNAME || 'admin3';

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--remote') {
      isRemote = true;
    } else if (arg === '--local') {
      isRemote = false;
    } else if (arg === '--only1' || arg === '--single') {
      onlyFirst = true;
    } else if (arg === '--db' && process.argv[i + 1]) {
      dbName = process.argv[++i];
    } else if (arg.startsWith('--db=')) {
      dbName = arg.slice(5);
    } else if (arg === '--persist-to' && process.argv[i + 1]) {
      persistTo = process.argv[++i];
    } else if (arg === '--pass1' && process.argv[i + 1]) {
      pass1 = process.argv[++i];
    } else if (arg === '--pass2' && process.argv[i + 1]) {
      pass2 = process.argv[++i];
    } else if (arg === '--pass3' && process.argv[i + 1]) {
      pass3 = process.argv[++i];
    } else if (arg === '--user1' && process.argv[i + 1]) {
      user1 = process.argv[++i];
    } else if (arg === '--user2' && process.argv[i + 1]) {
      user2 = process.argv[++i];
    } else if (arg === '--user3' && process.argv[i + 1]) {
      user3 = process.argv[++i];
    }
  }

  const targetNames = onlyFirst
    ? [validateUsername(user1)]
    : [validateUsername(user1), validateUsername(user2), validateUsername(user3)];
  const modeFlag = isRemote ? '--remote' : '--local';
  const extraFlags = !isRemote && persistTo ? ['--persist-to', persistTo] : [];

  const checkSqlPath = path.join(
    os.tmpdir(),
    `tkc_d1_check_admins_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.sql`
  );
  fs.writeFileSync(
    checkSqlPath,
    `SELECT username FROM admin_users WHERE username IN (${targetNames.map(sqlQuote).join(', ')});\n`,
    { encoding: 'utf-8', mode: 0o600 }
  );
  let checkStdout = '';
  try {
    checkStdout = runWranglerD1(['execute', dbName, modeFlag, ...extraFlags, '--yes', '--json', '--file', checkSqlPath]);
  } finally {
    try {
      if (fs.existsSync(checkSqlPath)) fs.unlinkSync(checkSqlPath);
    } catch {
      // Ignore cleanup failure
    }
  }
  const existingRows = parseWranglerJsonRows(checkStdout);
  const existingSet = new Set<string>(existingRows.map((r: any) => String(r.username)));

  const { sql, plan } = await buildMissingAdminsSql(
    existingSet,
    { admin1: pass1, admin2: pass2, admin3: pass3 },
    { admin1: user1, admin2: user2, admin3: user3 },
    { onlyFirst }
  );

  if (sql.trim().length > 0) {
    const tmpFile = path.join(os.tmpdir(), `tkc_d1_init_admins_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.sql`);
    fs.writeFileSync(tmpFile, `${sql}\n`, { encoding: 'utf-8', mode: 0o600 });
    try {
      runWranglerD1(['execute', dbName, modeFlag, ...extraFlags, '--yes', '--file', tmpFile]);
    } finally {
      try {
        if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
      } catch {
        // Ignore cleanup failure
      }
    }
  }

  console.log(`\n=== KHỞI TẠO 3 QUẢN TRỊ VIÊN TRÊN D1 (${dbName} | ${isRemote ? 'REMOTE' : 'LOCAL'}) ===`);
  for (const item of plan) {
    if (item.status === 'PRESERVED') {
      console.log(`✓ [${item.username}] Đã tồn tại -> Giữ nguyên tài khoản và mật khẩu (không ghi đè).`);
    } else {
      console.log(`✓ [${item.username}] Đã tạo mới thành công (quyền quản trị ngang nhau).`);
    }
  }
  console.log('');
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err: any) => {
    console.error(`✗ Lỗi khởi tạo quản trị D1: ${err?.message || err}`);
    process.exit(1);
  });
}
