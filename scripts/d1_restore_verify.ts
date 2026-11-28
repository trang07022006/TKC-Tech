import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { BACKED_UP_TABLES, type DatabaseBackupManifest } from '../src/server/services/backup_service';
import {
  isEncryptedPackage,
  decryptBackupDataAsync,
  type EncryptedBackupPackage,
} from '../src/server/utils/backup_crypto';

const PARITY_METRIC_KEYS = [
  'admin_users',
  'partners',
  'items',
  'devices',
  'inventory_vouchers',
  'inventory_ledger_qty',
  'orders',
  'orders_total_rev',
  'repair_tickets',
  'warranty_entitlements',
  'warranty_claims',
  'debt_records',
  'accounting_periods',
  'cash_balance',
] as const;

const PARITY_SUMMARY_SQL = `SELECT
  (SELECT COUNT(*) FROM admin_users) AS admin_users,
  (SELECT COUNT(*) FROM partners) AS partners,
  (SELECT COUNT(*) FROM items) AS items,
  (SELECT COUNT(*) FROM devices) AS devices,
  (SELECT COUNT(*) FROM inventory_vouchers) AS inventory_vouchers,
  (SELECT COALESCE(SUM(change_qty), 0) FROM inventory_ledger) AS inventory_ledger_qty,
  (SELECT COUNT(*) FROM orders) AS orders,
  (SELECT COALESCE(SUM(total_amount), 0) FROM orders) AS orders_total_rev,
  (SELECT COUNT(*) FROM repair_tickets) AS repair_tickets,
  (SELECT COUNT(*) FROM warranty_entitlements) AS warranty_entitlements,
  (SELECT COUNT(*) FROM warranty_claims) AS warranty_claims,
  (SELECT COUNT(*) FROM debt_records) AS debt_records,
  (SELECT COUNT(*) FROM accounting_periods) AS accounting_periods,
  (SELECT COALESCE(SUM(
    CASE
      WHEN direction = 'OUT' THEN -amount
      WHEN direction = 'IN' THEN amount
      WHEN tx_type LIKE 'OUT_%' THEN -amount
      WHEN tx_type = 'TRANSFER_INTERNAL' AND tx_code LIKE '%-OUT' THEN -amount
      ELSE amount
    END
  ), 0) FROM cash_transactions) AS cash_balance;
`;

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : 'NULL';
  if (typeof val === 'boolean') return val ? '1' : '0';
  return `'${String(val).replace(/'/g, "''")}'`;
}

function runWranglerD1(args: string[]): string {
  const isWin = process.platform === 'win32';
  const cmd = isWin ? 'cmd.exe' : 'npx';
  const fullArgs = isWin ? ['/c', 'npx.cmd', 'wrangler', 'd1', ...args] : ['wrangler', 'd1', ...args];
  return execFileSync(cmd, fullArgs, {
    encoding: 'utf-8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function parseWranglerJson(stdout: string): any[] {
  const trimmed = stdout.trim();
  const idx = trimmed.indexOf('[');
  if (idx < 0) return [];
  const parsed = JSON.parse(trimmed.slice(idx));
  return Array.isArray(parsed) ? parsed : [];
}

function queryD1ParityMetrics(dbName: string, flags: string[]): Record<string, number> {
  const tmpQuery = path.join(
    os.tmpdir(),
    `tkc_d1_parity_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.sql`
  );
  fs.writeFileSync(tmpQuery, PARITY_SUMMARY_SQL, { encoding: 'utf-8', mode: 0o600 });
  try {
    const out = runWranglerD1(['execute', dbName, ...flags, '--json', '--yes', '--file', tmpQuery]);
    const arr = parseWranglerJson(out);
    const row = (arr[0]?.results?.[0] || {}) as Record<string, unknown>;
    const metrics: Record<string, number> = {};
    for (const k of PARITY_METRIC_KEYS) {
      metrics[k] = Number(row[k] ?? 0);
    }
    return metrics;
  } finally {
    try {
      if (fs.existsSync(tmpQuery)) fs.unlinkSync(tmpQuery);
    } catch {
      // Ignore cleanup error
    }
  }
}

export function buildD1RestoreSql(manifest: DatabaseBackupManifest): string {
  const statements: string[] = [
    'DELETE FROM admin_sessions;',
    'DELETE FROM idempotency_records;',
    'DELETE FROM rate_limit_buckets;',
  ];

  for (const tbl of [...BACKED_UP_TABLES].reverse()) {
    if (manifest.tables[tbl]) {
      statements.push(`DELETE FROM ${tbl};`);
    }
  }

  for (const tbl of BACKED_UP_TABLES) {
    const rows = manifest.tables[tbl];
    if (!Array.isArray(rows) || rows.length === 0) continue;

    const orderedRows =
      tbl === 'warranty_entitlements'
        ? [...rows].sort((a, b) => Number(a.id || 0) - Number(b.id || 0))
        : rows;

    for (const row of orderedRows) {
      const cols = Object.keys(row);
      if (cols.length === 0) continue;
      const vals = cols.map((c) => sqlLiteral(row[c])).join(', ');
      statements.push(`INSERT OR REPLACE INTO ${tbl} (${cols.join(', ')}) VALUES (${vals});`);
    }
  }

  // Re-apply privacy tombstones so anonymized PII never resurrects on D1 restore
  const tombstones = new Map<number, any>();
  for (const pl of manifest.tables['privacy_audit_log'] || []) {
    if (pl?.partner_id) tombstones.set(Number(pl.partner_id), pl);
  }
  for (const pl of manifest.privacyTombstones || []) {
    if (pl?.partner_id) tombstones.set(Number(pl.partner_id), pl);
  }

  for (const [partnerId, pl] of tombstones.entries()) {
    const nowIso = sqlLiteral(pl.anonymized_at || new Date().toISOString());
    statements.push(
      `UPDATE partners SET name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG #' || id, phone = NULL, address = NULL, notes = 'Đã khử nhận dạng dữ liệu cá nhân theo yêu cầu', is_anonymized = 1, anonymized_at = COALESCE(anonymized_at, ${nowIso}) WHERE id = ${partnerId};`,
      `UPDATE repair_tickets SET contact_phone = NULL, contact_name = 'KHÁCH ĐÃ KHỬ NHẬN DẠNG' WHERE customer_id = ${partnerId};`,
      `UPDATE warranty_claims SET contact_phone = NULL WHERE entitlement_id IN (SELECT e.id FROM warranty_entitlements e LEFT JOIN orders o ON e.order_id = o.id LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id WHERE e.customer_id = ${partnerId} OR o.partner_id = ${partnerId} OR t.customer_id = ${partnerId});`,
      `UPDATE customer_access_tokens SET is_revoked = 1 WHERE (scope_type = 'REPAIR' AND scope_id IN (SELECT id FROM repair_tickets WHERE customer_id = ${partnerId})) OR (scope_type = 'WARRANTY' AND scope_id IN (SELECT e.id FROM warranty_entitlements e LEFT JOIN orders o ON e.order_id = o.id LEFT JOIN repair_tickets t ON e.repair_ticket_id = t.id WHERE e.customer_id = ${partnerId} OR o.partner_id = ${partnerId} OR t.customer_id = ${partnerId}));`
    );
  }

  return statements.join('\n') + '\n';
}

function computeManifestExpectedParity(manifest: DatabaseBackupManifest): Record<string, number> {
  const rows = (tbl: string) => (Array.isArray(manifest.tables[tbl]) ? manifest.tables[tbl] : []);
  const cashSum = rows('cash_transactions').reduce((acc: number, r: any) => {
    const amt = Number(r.amount || 0);
    if (r.direction === 'OUT') return acc - amt;
    if (r.direction === 'IN') return acc + amt;
    if (String(r.tx_type || '').startsWith('OUT_')) return acc - amt;
    if (r.tx_type === 'TRANSFER_INTERNAL' && String(r.tx_code || '').endsWith('-OUT')) return acc - amt;
    return acc + amt;
  }, 0);

  return {
    admin_users: rows('admin_users').length,
    partners: rows('partners').length,
    items: rows('items').length,
    devices: rows('devices').length,
    inventory_vouchers: rows('inventory_vouchers').length,
    inventory_ledger_qty: rows('inventory_ledger').reduce((s: number, r: any) => s + Number(r.change_qty || 0), 0),
    orders: rows('orders').length,
    orders_total_rev: rows('orders').reduce((s: number, r: any) => s + Number(r.total_amount || 0), 0),
    repair_tickets: rows('repair_tickets').length,
    warranty_entitlements: rows('warranty_entitlements').length,
    warranty_claims: rows('warranty_claims').length,
    debt_records: rows('debt_records').length,
    accounting_periods: rows('accounting_periods').length,
    cash_balance: cashSum,
  };
}

async function main() {
  let backupFile: string | undefined;
  let keyArg = process.env.BACKUP_KEY || process.env.BACKUP_ENCRYPTION_KEY;
  let targetDb = 'tkc-tech-staging-db';
  let isRemote = false;
  let sourceDb: string | undefined;

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if ((arg === '--in' || arg === '--file') && process.argv[i + 1]) {
      backupFile = process.argv[++i];
    } else if (arg === '--key' && process.argv[i + 1]) {
      keyArg = process.argv[++i];
    } else if (arg === '--target-db' && process.argv[i + 1]) {
      targetDb = process.argv[++i];
    } else if (arg === '--source-db' && process.argv[i + 1]) {
      sourceDb = process.argv[++i];
    } else if (arg === '--remote') {
      isRemote = true;
    } else if (arg === '--local') {
      isRemote = false;
    }
  }

  if (!backupFile || !fs.existsSync(backupFile)) {
    throw new Error(
      'Cú pháp: tsx scripts/d1_restore_verify.ts --in <backup.enc.json> --key <secret> [--local|--remote] [--target-db <db_name>] [--source-db <src_db_name>]'
    );
  }

  const parsed = JSON.parse(fs.readFileSync(backupFile, 'utf-8'));
  let manifest: DatabaseBackupManifest;
  if (isEncryptedPackage(parsed)) {
    if (!keyArg || keyArg.trim().length < 8) {
      throw new Error('Thiếu khóa giải mã (--key hoặc BACKUP_KEY) cho tệp sao lưu AES-256-GCM.');
    }
    const plainJson = await decryptBackupDataAsync(parsed as EncryptedBackupPackage, keyArg.trim());
    manifest = JSON.parse(plainJson) as DatabaseBackupManifest;
  } else {
    manifest = parsed as DatabaseBackupManifest;
  }

  const isolatedStateDir = !isRemote
    ? fs.mkdtempSync(path.join(os.tmpdir(), 'tkc-d1-restore-verify-'))
    : undefined;
  const tmpSqlPath = path.join(
    os.tmpdir(),
    `tkc_d1_restore_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.sql`
  );

  try {
    const targetFlags = isRemote ? ['--remote'] : ['--local', '--persist-to', isolatedStateDir!];

    if (!isRemote) {
      console.log(`[1/4] Áp dụng migrations_d1 vào D1 thử nghiệm độc lập (${isolatedStateDir})...`);
      runWranglerD1(['migrations', 'apply', targetDb, ...targetFlags]);
    } else {
      console.log(`[1/4] Sử dụng D1 remote thử nghiệm: ${targetDb}...`);
    }

    console.log('[2/4] Tạo SQL khôi phục theo thứ tự khóa ngoại (parent-before-child) và thực thi lên D1...');
    fs.writeFileSync(tmpSqlPath, buildD1RestoreSql(manifest), { encoding: 'utf-8', mode: 0o600 });
    runWranglerD1(['execute', targetDb, ...targetFlags, '--yes', '--file', tmpSqlPath]);

    console.log('[3/4] Kiểm tra toàn vẹn khóa ngoại (PRAGMA foreign_key_check)...');
    const fkOut = runWranglerD1([
      'execute',
      targetDb,
      ...targetFlags,
      '--yes',
      '--json',
      '--command',
      'PRAGMA foreign_key_check;',
    ]);
    const fkViolations = parseWranglerJson(fkOut)[0]?.results?.length || 0;

    console.log('[4/4] Đối chiếu 14 chỉ số bảng & dòng tiền giữa nguồn và D1 thử nghiệm...');
    const expected = sourceDb
      ? queryD1ParityMetrics(sourceDb, [isRemote ? '--remote' : '--local'])
      : computeManifestExpectedParity(manifest);
    const actual = queryD1ParityMetrics(targetDb, targetFlags);
    let allMatch = fkViolations === 0;

    console.log('\nChỉ mục kiểm tra              | Nguồn     | D1 Đích   | Kết quả');
    console.log('-----------------------------------------------------------------');
    for (const metricName of PARITY_METRIC_KEYS) {
      const srcVal = expected[metricName];
      const dstVal = actual[metricName];
      const ok = srcVal === dstVal;
      if (!ok) allMatch = false;
      console.log(
        `${metricName.padEnd(30)} | ${String(srcVal).padStart(9)} | ${String(dstVal).padStart(9)} | ${ok ? '✓ KHỚP' : '✗ LỆCH'}`
      );
    }
    console.log('-----------------------------------------------------------------');
    console.log(`Vi phạm khóa ngoại (FK): ${fkViolations}`);
    console.log(`Kết luận: ${allMatch ? '✓ ĐẠT 100% — D1 KHÔI PHỤC KHỚP TOÀN BỘ' : '✗ KHÔNG ĐẠT'}\n`);

    if (!allMatch) {
      process.exit(1);
    }
  } finally {
    try {
      if (fs.existsSync(tmpSqlPath)) fs.unlinkSync(tmpSqlPath);
      if (isolatedStateDir && fs.existsSync(isolatedStateDir)) {
        fs.rmSync(isolatedStateDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  main().catch((err: any) => {
    console.error(`✗ Lỗi khôi phục/đối chiếu D1: ${err?.message || err}`);
    process.exit(1);
  });
}
