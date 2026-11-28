import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

/**
 * Operational / transactional tables cleared in strict child-before-parent FK order.
 * Structural tables (`admin_users`, `store_settings`, `cash_accounts`, `categories`,
 * `warranty_policies`, `d1_migrations`) are preserved.
 */
export const WIPE_TABLES_IN_FK_ORDER = [
  'warranty_claims',
  'warranty_entitlements',
  'repair_parts_used',
  'repair_quotes',
  'repair_contractor_dispatches',
  'contact_logs',
  'repair_tickets',
  'order_lines',
  'orders',
  'inventory_ledger',
  'inventory_voucher_lines',
  'inventory_vouchers',
  'debt_records',
  'cash_transactions',
  'customer_access_tokens',
  'devices',
  'items',
  'models',
  'partners',
  'accounting_periods',
  'privacy_audit_log',
  'audit_logs',
  'idempotency_records',
  'rate_limit_buckets',
  'admin_password_resets',
  'admin_sessions',
] as const;

const SUMMARY_TABLES = [
  'partners',
  'devices',
  'items',
  'orders',
  'repair_tickets',
  'warranty_entitlements',
  'warranty_claims',
  'cash_transactions',
  'debt_records',
  'inventory_vouchers',
  'inventory_ledger',
] as const;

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
    throw new Error(details ? `${err?.message || 'Wrangler D1 failed'}\n${details}` : err?.message || String(err));
  }
}

function parseWranglerJson(stdout: string): any[] {
  const trimmed = stdout.trim();
  const startIdx = trimmed.indexOf('[');
  if (startIdx < 0) return [];
  return JSON.parse(trimmed.slice(startIdx));
}

function execSqlFile(dbName: string, modeFlag: string, extraFlags: string[], sql: string, json = true): any[] {
  const tmpFile = path.join(os.tmpdir(), `tkc_d1_clean_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.sql`);
  fs.writeFileSync(tmpFile, `${sql}\n`, { encoding: 'utf-8', mode: 0o600 });
  try {
    const flags = ['execute', dbName, modeFlag, ...extraFlags, '--yes'];
    if (json) flags.push('--json');
    flags.push('--file', tmpFile);
    const out = runWranglerD1(flags);
    return json ? parseWranglerJson(out) : [];
  } finally {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // Ignore temp file cleanup errors
    }
  }
}

export function buildCleanTestDataSql(
  existingTables: Set<string>,
  options: { removeDemoAdmins?: boolean; canRemoveDemoAdmins?: boolean } = {}
): string {
  const lines: string[] = [];

  // Break self-referencing warranty_entitlements.source_entitlement_id before deleting
  if (existingTables.has('warranty_entitlements')) {
    lines.push('UPDATE warranty_entitlements SET source_entitlement_id = NULL;');
  }

  const wipedTables: string[] = [];
  for (const table of WIPE_TABLES_IN_FK_ORDER) {
    if (existingTables.has(table)) {
      lines.push(`DELETE FROM ${table};`);
      wipedTables.push(table);
    }
  }

  // Reset cash account balances back to 0 VND while keeping Cash & Bank accounts intact
  if (existingTables.has('cash_accounts')) {
    lines.push('UPDATE cash_accounts SET current_balance = 0;');
  }

  // Scrub residual test placeholder text in store_settings without touching real owner edits
  if (existingTables.has('store_settings')) {
    lines.push(
      `UPDATE store_settings SET ` +
        `phone = CASE WHEN phone = '0900000000' THEN '' ELSE phone END, ` +
        `address = CASE WHEN address = '123 Đường Kiểm Thử, TP. Hồ Chí Minh' THEN '' ELSE address END, ` +
        `website = CASE WHEN website = 'http://localhost:5173' THEN '' ELSE website END, ` +
        `public_lookup_quarantined = 0 ` +
        `WHERE id = 1;`
    );
  }

  // Optionally remove default demo accounts (admin1/2/3) ONLY if at least 1 other ACTIVE admin remains
  if (options.removeDemoAdmins && options.canRemoveDemoAdmins && existingTables.has('admin_users')) {
    lines.push(`DELETE FROM admin_users WHERE username IN ('admin1', 'admin2', 'admin3');`);
  }

  // Reset AUTOINCREMENT counters for wiped tables if sqlite_sequence exists
  if (existingTables.has('sqlite_sequence') && wipedTables.length > 0) {
    const quoted = wipedTables.map((t) => `'${t}'`).join(', ');
    lines.push(`DELETE FROM sqlite_sequence WHERE name IN (${quoted});`);
  }

  return lines.join('\n');
}

function queryRowCounts(dbName: string, modeFlag: string, extraFlags: string[], existingTables: Set<string>) {
  const present = SUMMARY_TABLES.filter((t) => existingTables.has(t));
  if (present.length === 0) return {};
  // Separate SELECT statements avoid Cloudflare D1's compound SELECT (UNION ALL) term limit
  const sql = present.map((t) => `SELECT '${t}' AS tbl, COUNT(*) AS cnt FROM ${t};`).join('\n');
  const parsed = execSqlFile(dbName, modeFlag, extraFlags, sql, true);
  const counts: Record<string, number> = {};
  for (const stmt of parsed) {
    for (const r of stmt?.results || []) {
      counts[String(r.tbl)] = Number(r.cnt || 0);
    }
  }
  return counts;
}

async function main() {
  let dbName = 'tkc-tech-staging-db';
  let isRemote = false;
  let confirmWipe = false;
  let removeDemoAdmins = false;
  let persistTo: string | undefined;

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg === '--remote') isRemote = true;
    else if (arg === '--local') isRemote = false;
    else if (arg === '--confirm-wipe') confirmWipe = true;
    else if (arg === '--remove-demo-admins') removeDemoAdmins = true;
    else if (arg === '--db' && process.argv[i + 1]) dbName = process.argv[++i];
    else if (arg.startsWith('--db=')) dbName = arg.slice(5);
    else if (arg === '--persist-to' && process.argv[i + 1]) persistTo = process.argv[++i];
  }

  const modeFlag = isRemote ? '--remote' : '--local';
  const extraFlags = !isRemote && persistTo ? ['--persist-to', persistTo] : [];

  const metaParsed = execSqlFile(
    dbName,
    modeFlag,
    extraFlags,
    "SELECT name FROM sqlite_master WHERE type = 'table';",
    true
  );
  const existingTables = new Set<string>((metaParsed[0]?.results || []).map((r: any) => String(r.name)));

  if (!existingTables.has('admin_users')) {
    throw new Error('Không tìm thấy bảng admin_users trên D1. Hãy chạy migration trước.');
  }

  const adminsParsed = execSqlFile(
    dbName,
    modeFlag,
    extraFlags,
    'SELECT username, status FROM admin_users ORDER BY id ASC;',
    true
  );
  const admins: Array<{ username: string; status: string }> = adminsParsed[0]?.results || [];
  const nonDemoActiveAdmins = admins.filter(
    (a) => a.status === 'ACTIVE' && !['admin1', 'admin2', 'admin3'].includes(a.username)
  );
  const canRemoveDemoAdmins = nonDemoActiveAdmins.length > 0;

  const beforeCounts = queryRowCounts(dbName, modeFlag, extraFlags, existingTables);
  const totalBefore = Object.values(beforeCounts).reduce((a, b) => a + b, 0);

  console.log(`\n=== KIỂM TRA DỮ LIỆU D1 (${dbName} | ${isRemote ? 'REMOTE' : 'LOCAL'}) ===`);
  console.log(
    `Tài khoản quản trị hiện có (${admins.length}): ${admins.map((a) => `${a.username}(${a.status})`).join(', ') || '(trống)'}`
  );
  console.log('Số dòng nghiệp vụ hiện tại:');
  for (const [k, v] of Object.entries(beforeCounts)) {
    console.log(`  - ${k}: ${v}`);
  }

  if (!confirmWipe) {
    console.log('\n[CHẾ ĐỘ XEM TRƯỚC — CHƯA XÓA GÌ]');
    console.log(`Tổng số dòng nghiệp vụ phát hiện: ${totalBefore}.`);
    console.log(
      `Để thực sự xóa sạch dữ liệu kiểm thử (giữ nguyên tài khoản quản trị & danh mục nền), hãy thêm cờ: --confirm-wipe`
    );
    if (canRemoveDemoAdmins) {
      console.log(`Có thể thêm --remove-demo-admins để xóa luôn tài khoản mẫu admin1/admin2/admin3 nếu còn.`);
    }
    return;
  }

  if (removeDemoAdmins && !canRemoveDemoAdmins) {
    console.log(
      '⚠ Bỏ qua --remove-demo-admins vì chưa có tài khoản quản trị riêng nào khác đang hoạt động (tránh khóa quyền truy cập).'
    );
  }

  const cleanSql = buildCleanTestDataSql(existingTables, { removeDemoAdmins, canRemoveDemoAdmins });
  execSqlFile(dbName, modeFlag, extraFlags, cleanSql, false);

  const fkParsed = execSqlFile(dbName, modeFlag, extraFlags, 'PRAGMA foreign_key_check;', true);
  const fkViolations = fkParsed[0]?.results || [];
  if (fkViolations.length > 0) {
    throw new Error(`Phát hiện ${fkViolations.length} lỗi khóa ngoại sau khi dọn dữ liệu!`);
  }

  const afterCounts = queryRowCounts(dbName, modeFlag, extraFlags, existingTables);
  const afterAdminsParsed = execSqlFile(
    dbName,
    modeFlag,
    extraFlags,
    'SELECT username, status FROM admin_users ORDER BY id ASC;',
    true
  );
  const afterAdmins: Array<{ username: string; status: string }> = afterAdminsParsed[0]?.results || [];

  console.log('\n✓ ĐÃ DỌN SẠCH DỮ LIỆU KIỂM THỬ THÀNH CÔNG (PRAGMA foreign_key_check = 0 lỗi)');
  console.log(
    `✓ Tài khoản quản trị được bảo toàn (${afterAdmins.length}): ${afterAdmins.map((a) => `${a.username}(${a.status})`).join(', ')}`
  );
  console.log('✓ Số dòng nghiệp vụ còn lại:');
  for (const [k, v] of Object.entries(afterCounts)) {
    console.log(`  - ${k}: ${v}`);
  }
  console.log('');
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err: any) => {
    console.error(`✗ Lỗi dọn dữ liệu kiểm thử D1: ${err?.message || err}`);
    process.exit(1);
  });
}
