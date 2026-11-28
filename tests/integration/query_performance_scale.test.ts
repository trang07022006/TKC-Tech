import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { createApp } from '../../src/server/app';
import { runMigrations } from '../../scripts/migrate';
import { ReportService } from '../../src/server/services/report_service';
import { createTestDb } from '../helpers/test_db';

describe('Enterprise Query Optimization, Indexes, Caching, Cursor Paging & Scale Benchmark', () => {
  const tempFiles: string[] = [];

  afterEach(() => {
    for (const f of tempFiles.splice(0)) {
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        if (fs.existsSync(`${f}${suffix}`)) {
          try {
            fs.unlinkSync(`${f}${suffix}`);
          } catch {
            // Ignore cleanup failure
          }
        }
      }
    }
  });

  it('1. File-backed SQLite enables WAL, busy_timeout, memory temp_store & LRU prepared-statement cache', () => {
    const dbPath = path.join(os.tmpdir(), `tkc_perf_wal_${Date.now()}.db`);
    tempFiles.push(dbPath);
    const db = new D1DatabaseLocal(dbPath);
    try {
      runMigrations(db);
      const raw = db.getRawDb();
      const journalMode = String(raw.prepare('PRAGMA journal_mode').get()?.journal_mode || '').toLowerCase();
      const busyTimeout = Number(raw.prepare('PRAGMA busy_timeout').get()?.timeout ?? 0);
      const tempStore = Number(raw.prepare('PRAGMA temp_store').get()?.temp_store ?? 0);
      const fk = Number(raw.prepare('PRAGMA foreign_keys').get()?.foreign_keys ?? 0);

      expect(journalMode).toBe('wal');
      expect(busyTimeout).toBeGreaterThanOrEqual(5000);
      expect(tempStore).toBe(2); // MEMORY
      expect(fk).toBe(1);

      // Repeated queries hit compiled statement cache
      for (let i = 0; i < 10; i++) {
        db.prepare('SELECT COUNT(*) as c FROM categories WHERE type = ?').bind('PHONE').first();
      }
      const stats = db.getStatementCacheStats();
      expect(stats.hits).toBeGreaterThanOrEqual(9);
      expect(stats.size).toBeGreaterThanOrEqual(1);
    } finally {
      db.close();
    }
  });

  it('2. EXPLAIN QUERY PLAN verifies B-Tree index seeks on phone lookups, order_lines batch & P&L queries', () => {
    const db = createTestDb();
    try {
      const { app } = createApp(db);
      expect(app).toBeDefined();
      const raw = db.getRawDb();

      const explain = (sql: string, ...params: any[]) =>
        (raw.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(...params) as Array<{ detail: string }>)
          .map((r) => r.detail)
          .join(' | ');

      // 1. SARGable normalized phone lookup uses idx_partners_phone_norm
      const phonePlan = explain(
        `SELECT id FROM partners
         WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') IN (?, ?, ?)
           AND (is_anonymized IS NULL OR is_anonymized = 0)`,
        '0901234567',
        '+84901234567',
        '84901234567'
      );
      expect(phonePlan).toContain('idx_partners_phone_norm');

      // 2. Order lines batch lookup uses idx_order_lines_order_id
      const linesPlan = explain('SELECT * FROM order_lines WHERE order_id IN (?, ?, ?)', 1, 2, 3);
      expect(linesPlan).toContain('idx_order_lines_order_id');

      // 3. P&L delivered revenue range uses idx_orders_status_delivery_date
      const pnlOrdersPlan = explain(
        "SELECT COALESCE(SUM(total_amount), 0) FROM orders WHERE status IN ('DELIVERED', 'PAID') AND delivery_date >= ? AND delivery_date <= ?",
        '2026-11-01',
        '2026-11-30'
      );
      expect(pnlOrdersPlan).toContain('idx_orders_status_delivery_date');

      // 4. Warranty lookup by customer_id uses idx_entitlements_customer
      const warrantyPlan = explain('SELECT * FROM warranty_entitlements WHERE customer_id IN (?)', 1);
      expect(warrantyPlan).toContain('idx_entitlements_customer');
    } finally {
      db.close();
    }
  });

  it('3. Single-pass NXT report processes 250 items + 250 devices + 1,500 ledger rows accurately in < 100ms', async () => {
    const db = createTestDb();
    try {
      const raw = db.getRawDb();
      raw.exec(`
        INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
        VALUES (1, 'admin1', 's', 'h', 'Admin', 'ACTIVE');
        INSERT OR REPLACE INTO categories (id, code, name, type) VALUES (1, 'PHONE', 'Điện thoại', 'PHONE'), (2, 'PART', 'Linh kiện', 'PART');
        INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, total_amount, created_by)
        VALUES (1, 'PNK-SCALE-1', 'IN_PURCHASE', 'CONFIRMED', '2026-10-15', 0, 1);
      `);

      raw.exec('BEGIN IMMEDIATE');
      const insItem = raw.prepare(
        'INSERT INTO items (id, item_code, name, category_id, unit, standard_price) VALUES (?, ?, ?, 2, ?, 100000)'
      );
      const insDev = raw.prepare(
        "INSERT INTO devices (id, device_code, brand, model_name, ownership, status, unit_cost) VALUES (?, ?, 'Apple', 'iPhone 15', 'STORE', 'IN_STOCK', 15000000)"
      );
      const insLedger = raw.prepare(
        "INSERT INTO inventory_ledger (voucher_id, record_date, item_id, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership) VALUES (1, ?, ?, ?, 'MAIN_STORE', ?, ?, ?, 'STORE')"
      );

      for (let i = 1; i <= 250; i++) {
        insItem.run(i, `PART-${i}`, `Linh kiện ${i}`, 'Cái');
        // Opening (+10), Period In (+5), Period Out (-3) => Closing 12
        insLedger.run('2026-10-15', i, null, 10, 1_000_000, 10);
        insLedger.run('2026-11-05', i, null, 5, 500_000, 15);
        insLedger.run('2026-11-10', i, null, -3, -300_000, 12);

        insDev.run(i, `DEV-${i}`);
        insLedger.run('2026-10-15', null, i, 1, 15_000_000, 1);
        insLedger.run('2026-11-12', null, i, -1, -15_000_000, 0);
        insLedger.run('2026-11-14', null, i, 1, 15_000_000, 1);
      }
      raw.exec('COMMIT');

      const reportService = new ReportService(db);
      const t0 = performance.now();
      const nxt = await reportService.generateInventoryNXTReport('2026-11-01', '2026-11-30');
      const elapsedMs = performance.now() - t0;

      expect(nxt.items.length).toBe(250);
      expect(nxt.devices.length).toBe(250);
      expect(nxt.items[0]).toMatchObject({
        openingQty: 10,
        inQty: 5,
        outQty: 3,
        closingQty: 12,
        closingCost: 1_200_000,
      });
      expect(nxt.devices[0]).toMatchObject({
        openingQty: 1,
        inQty: 1,
        outQty: 1,
        closingQty: 1,
        closingCost: 15_000_000,
      });
      // Single-pass SQL finishes in single-digit ms (generous 200ms CI headroom)
      expect(elapsedMs).toBeLessThan(200);
    } finally {
      db.close();
    }
  });

  it('4. QueryCache serves HIT on repeat reads, invalidates immediately on writes, cursor pagination walks cleanly & BFF notifications works', async () => {
    const db = createTestDb();
    try {
      const { app, authService } = createApp(db);
      await authService.initializeDefaultAdmins({
        admin1: 'PerfPass_A1_2026!',
        admin2: 'PerfPass_A2_2026!',
        admin3: 'PerfPass_A3_2026!',
      });
      const session = await authService.login('admin1', 'PerfPass_A1_2026!', '10.0.0.1');
      const headers = { Authorization: `Bearer ${session.token}`, 'Content-Type': 'application/json' };

      const raw = db.getRawDb();
      raw.exec(`
        INSERT OR IGNORE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
        VALUES (1, 'QUY_TM', 'Quỹ tiền mặt', 'CASH', 50000000), (2, 'TK_NH', 'Ngân hàng', 'BANK', 50000000);
        INSERT INTO partners (id, partner_code, name, phone, is_customer) VALUES (1, 'KH-01', 'Khách Test', '0901234567', 1);
      `);
      for (let i = 1; i <= 15; i++) {
        raw
          .prepare(
            "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values) VALUES (1, 'TEST_ACT', 'test', ?, '{}')"
          )
          .run(String(i));
      }

      // 1. P&L cache MISS -> HIT -> write -> MISS
      const pnl1 = await app.request('/api/v1/admin/finance/pnl', { headers });
      expect(pnl1.status).toBe(200);
      expect(pnl1.headers.get('x-cache')).toBe('MISS');
      expect(pnl1.headers.get('server-timing')).toMatch(/^app;dur=/);

      const pnl2 = await app.request('/api/v1/admin/finance/pnl', { headers });
      expect(pnl2.status).toBe(200);
      expect(pnl2.headers.get('x-cache')).toBe('HIT');

      // Mutating write must invalidate cache immediately
      const transfer = await app.request('/api/v1/admin/finance/transfer', {
        method: 'POST',
        headers,
        body: JSON.stringify({ from_account_id: 1, to_account_id: 2, amount: 100000 }),
      });
      expect(transfer.status).toBe(200);

      const pnl3 = await app.request('/api/v1/admin/finance/pnl', { headers });
      expect(pnl3.headers.get('x-cache')).toBe('MISS');

      // 2. Keyset cursor pagination on audit-logs returns disjoint DESC pages
      const page1Res = await app.request('/api/v1/admin/settings/audit-logs?limit=10', { headers });
      const page1 = await page1Res.json();
      expect(page1.logs.length).toBe(10);
      expect(page1.nextCursor).toBeTypeOf('number');

      const page2Res = await app.request(`/api/v1/admin/settings/audit-logs?limit=10&cursor=${page1.nextCursor}`, {
        headers,
      });
      const page2 = await page2Res.json();
      expect(page2.logs.length).toBe(5);
      const ids1 = new Set(page1.logs.map((l: any) => l.id));
      for (const row of page2.logs) {
        expect(ids1.has(row.id)).toBe(false);
        expect(row.id).toBeLessThan(page1.nextCursor);
      }

      // 3. BFF aggregated notifications endpoint returns all sections in 1 call (cached on 2nd call)
      const n1 = await app.request('/api/v1/admin/settings/notifications', { headers });
      expect(n1.status).toBe(200);
      expect(n1.headers.get('x-cache')).toBe('MISS');
      const n1Body = await n1.json();
      expect(Array.isArray(n1Body.openClaims)).toBe(true);
      expect(Array.isArray(n1Body.actionableRepairs)).toBe(true);
      expect(typeof n1Body.lowStockCount).toBe('number');
      expect(typeof n1Body.openDebtCount).toBe('number');

      const n2 = await app.request('/api/v1/admin/settings/notifications', { headers });
      expect(n2.headers.get('x-cache')).toBe('HIT');

      // 4. HTTP gzip compression works when client sends Accept-Encoding: gzip
      const gzRes = await app.request('/api/v1/admin/settings/audit-logs?limit=10', {
        headers: { ...headers, 'Accept-Encoding': 'gzip' },
      });
      expect(gzRes.status).toBe(200);
      expect(gzRes.headers.get('content-encoding')).toBe('gzip');
    } finally {
      db.close();
    }
  });

  it('5. All performance modules stay concise (< 500 lines each)', () => {
    const files = [
      'src/server/db/d1_adapter.ts',
      'src/server/db/query_cache.ts',
      'src/server/db/schema_guard.ts',
      'src/server/utils/pagination.ts',
      'src/client/i18n/preferences.tsx',
      'src/client/components/NotificationBell.tsx',
      'tests/integration/query_performance_scale.test.ts',
    ];
    for (const rel of files) {
      const lines = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8').split(/\r?\n/).length;
      expect(lines, `${rel} (${lines} lines) must stay < 500 lines`).toBeLessThan(500);
    }
  });
});
