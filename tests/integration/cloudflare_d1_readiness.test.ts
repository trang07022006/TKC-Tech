import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

function createCleanD1TestDb(): D1DatabaseLocal {
  const db = new D1DatabaseLocal(':memory:');
  const m1 = fs.readFileSync(path.resolve(__dirname, '../../migrations_d1/0001_tkc_clean.sql'), 'utf-8');
  const m2 = fs.readFileSync(path.resolve(__dirname, '../../migrations_d1/0002_worker_d1_runtime.sql'), 'utf-8');
  db.getRawDb().exec(m1);
  db.getRawDb().exec(m2);
  return db;
}
import {
  wrapCloudflareD1,
  type CloudflareD1DatabaseLike,
} from '../../src/server/db/app_database';
import { handleWorkerFetch, type WorkerEnv } from '../../src/worker/index';
import { createApp } from '../../src/server/app';
import { hashPassword } from '../../src/server/auth/crypto';
import { SalesService } from '../../src/server/services/sales_service';
import { BackupService } from '../../src/server/services/backup_service';
import { decryptBackupDataAsync } from '../../src/server/utils/backup_crypto';
import { buildMissingAdminsSql } from '../../scripts/d1_init_admins';
import { getVietnamTodayStr, parseVietnamDate } from '../../src/domain/dates';

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const base = parseVietnamDate(isoDate);
  const shifted = new Date(base.getTime() + deltaDays * 24 * 60 * 60 * 1000);
  return getVietnamTodayStr(shifted);
}

/**
 * Simulates a real Cloudflare Workers D1Database binding on top of in-memory SQLite:
 * - Always async (microtask yield on every query/batch)
 * - Rejects JavaScript `undefined` bind params (just like real D1 D1_TYPE_ERROR)
 * - Exposes ZERO `getRawDb()` handle (forcing 100% D1 batch + async path)
 */
function createSimulatedCloudflareD1(localDb: D1DatabaseLocal): CloudflareD1DatabaseLike {
  const wrapStmt = (stmt: ReturnType<D1DatabaseLocal['prepare']>) => ({
    __inner: stmt,
    bind(...params: unknown[]) {
      for (const p of params) {
        if (p === undefined) {
          throw new Error('D1_TYPE_ERROR: Type undefined not supported for value');
        }
      }
      return wrapStmt(stmt.bind(...params));
    },
    async first(colName?: string) {
      await Promise.resolve();
      return colName !== undefined ? stmt.first(colName) : stmt.first();
    },
    async all() {
      await Promise.resolve();
      return stmt.all();
    },
    async run() {
      await Promise.resolve();
      return stmt.run();
    },
  });

  return {
    prepare(query: string) {
      return wrapStmt(localDb.prepare(query));
    },
    async batch(statements: any[]) {
      await Promise.resolve();
      return localDb.batch(statements.map((s) => s.__inner ?? s));
    },
    async exec(query: string) {
      await Promise.resolve();
      return localDb.exec(query);
    },
  };
}

function createMockAssets(): WorkerEnv['ASSETS'] {
  return {
    async fetch(input: Request | string | URL) {
      const u = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      return new Response(`<!doctype html><html><body>TKC SPA (${new URL(u).pathname})</body></html>`, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    },
  };
}

describe('Cloudflare Workers + D1 Staging Readiness Suite', () => {
  let localDb: D1DatabaseLocal;
  let d1Binding: CloudflareD1DatabaseLike;
  let workerEnv: WorkerEnv;

  beforeEach(async () => {
    localDb = createCleanD1TestDb();
    const s1 = 'salt_cf_admin1_0001';
    const h1 = await hashPassword('CfAdminOne#2026', s1);
    const s2 = 'salt_cf_admin2_0002';
    const h2 = await hashPassword('CfAdminTwo#2026', s2);

    localDb.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES
        (1, 'admin1', '${s1}', '${h1}', 'Quản trị viên 1', 'ACTIVE'),
        (2, 'admin2', '${s2}', '${h2}', 'Quản trị viên 2', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, address, is_customer, is_supplier)
      VALUES
        (1, 'KH-CF-01', 'Khách Thử D1', '0909888777', 'TP.HCM', 1, 0),
        (2, 'NCC-CF-01', 'NCC Thử D1', '0909111222', 'TP.HCM', 0, 1);

      INSERT OR IGNORE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 0);

      INSERT INTO devices (id, device_code, brand, model_name, imei1, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES
        (10, 'DEV-CF-10', 'Apple', 'iPhone 15 Pro 256GB', '359999000011111', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 20000000),
        (11, 'DEV-CF-11', 'Apple', 'iPhone 14 Pro 128GB', '359999000022222', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 15000000);
    `);

    d1Binding = createSimulatedCloudflareD1(localDb);
    workerEnv = {
      DB: d1Binding,
      ASSETS: createMockAssets(),
      APP_ENV: 'staging',
      TIMEZONE: 'Asia/Ho_Chi_Minh',
      TRUST_PROXY: 'true',
      APP_ENCRYPTION_KEY: 'TKC_CF_Staging_Test_Key_32Bytes!',
    };
  });

  afterEach(() => {
    localDb.close();
  });

  async function loginViaWorker(username: string, password: string): Promise<{ token: string; cookie: string; csrf: string }> {
    const res = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      }),
      workerEnv
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as any;
    const setCookie = res.headers.get('set-cookie') || '';
    expect(setCookie).toContain('tkc_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    return { token: body.token, cookie: setCookie.split(';')[0], csrf: body.csrfToken };
  }

  it('1. Single-origin Worker routing: ALL /api/* return JSON (never index.html) & SPA routes return HTML', async () => {
    // Health endpoint
    const health = await handleWorkerFetch(new Request('https://tkc-tech-staging.workers.dev/api/health'), workerEnv);
    expect(health.status).toBe(200);
    expect(health.headers.get('content-type')).toContain('application/json');
    const healthJson = (await health.json()) as any;
    expect(healthJson.runtime).toBe('cloudflare-workers-d1');

    // Unknown /api/* path MUST return 404 JSON (eliminates "Unexpected token '<'")
    const missingApi = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/v1/does-not-exist'),
      workerEnv
    );
    expect(missingApi.status).toBe(404);
    expect(missingApi.headers.get('content-type')).toContain('application/json');
    const missingJson = (await missingApi.json()) as any;
    expect(missingJson.status).toBe(404);

    // Unauthenticated admin API MUST return 401 JSON (never HTML)
    const unauth = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/v1/admin/orders'),
      workerEnv
    );
    expect(unauth.status).toBe(401);
    expect(unauth.headers.get('content-type')).toContain('application/json');
    const unauthJson = (await unauth.json()) as any;
    expect(unauthJson.error).toContain('UNAUTHORIZED');

    // Wrong login password returns 401 JSON (never HTML)
    const badLogin = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin1', password: 'WrongPassword!' }),
      }),
      workerEnv
    );
    expect(badLogin.status).toBe(401);
    expect(badLogin.headers.get('content-type')).toContain('application/json');

    // Direct load / reload of SPA customer routes serves HTML with security headers
    for (const spaPath of ['/chinh-sach', '/bao-hanh', '/track/warranty', '/track/repair']) {
      const spaRes = await handleWorkerFetch(
        new Request(`https://tkc-tech-staging.workers.dev${spaPath}`),
        workerEnv
      );
      expect(spaRes.status).toBe(200);
      expect(spaRes.headers.get('content-type')).toContain('text/html');
      expect(spaRes.headers.get('x-frame-options')).toBe('DENY');
      expect(spaRes.headers.get('x-content-type-options')).toBe('nosniff');
      expect(await spaRes.text()).toContain(spaPath);
    }
  });

  it('2. Two staff concurrently selling the SAME IMEI on D1: exactly 1 succeeds, 0 partial vouchers; double-click Save replays cleanly', async () => {
    const staff1 = await loginViaWorker('admin1', 'CfAdminOne#2026');
    const staff2 = await loginViaWorker('admin2', 'CfAdminTwo#2026');

    const [res1, res2] = await Promise.all([
      handleWorkerFetch(
        new Request('https://tkc-tech-staging.workers.dev/api/v1/admin/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staff1.token}`,
            'Idempotency-Key': 'race-staff-1',
          },
          body: JSON.stringify({
            customer_id: 1,
            order_date: getVietnamTodayStr(),
            deliver_immediately: true,
            device_id: 10,
            sale_price: 24000000,
            warranty_months: 6,
            cash_amount: 24000000,
            cash_account_id: 1,
          }),
        }),
        workerEnv
      ),
      handleWorkerFetch(
        new Request('https://tkc-tech-staging.workers.dev/api/v1/admin/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${staff2.token}`,
            'Idempotency-Key': 'race-staff-2',
          },
          body: JSON.stringify({
            customer_id: 1,
            order_date: getVietnamTodayStr(),
            deliver_immediately: true,
            device_id: 10,
            sale_price: 24000000,
            warranty_months: 6,
            cash_amount: 24000000,
            cash_account_id: 1,
          }),
        }),
        workerEnv
      ),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses[0]).toBe(201);
    expect(statuses[1]).toBeGreaterThanOrEqual(400);

    // Zero partial or duplicate records
    expect(localDb.prepare('SELECT COUNT(*) as c FROM orders').first<any>()!.c).toBe(1);
    expect(localDb.prepare("SELECT COUNT(*) as c FROM inventory_vouchers WHERE voucher_type = 'OUT_SALE'").first<any>()!.c).toBe(1);
    expect(localDb.prepare('SELECT COUNT(*) as c FROM cash_transactions').first<any>()!.c).toBe(1);
    expect(localDb.prepare('SELECT COUNT(*) as c FROM warranty_entitlements').first<any>()!.c).toBe(1);

    // Double-click Save with same Idempotency-Key replays cached 201 without creating a 2nd order
    const savePayload = JSON.stringify({
      customer_id: 1,
      order_date: getVietnamTodayStr(),
      deliver_immediately: true,
      device_id: 11,
      sale_price: 18500000,
      warranty_months: 3,
      cash_amount: 18500000,
      cash_account_id: 1,
    });

    const firstClick = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/v1/admin/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staff1.token}`,
          'Idempotency-Key': 'double-click-save-dev11',
        },
        body: savePayload,
      }),
      workerEnv
    );
    expect(firstClick.status).toBe(201);
    const firstBody = await firstClick.json();

    const secondClick = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/v1/admin/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${staff1.token}`,
          'Idempotency-Key': 'double-click-save-dev11',
        },
        body: savePayload,
      }),
      workerEnv
    );
    expect(secondClick.status).toBe(201);
    expect(secondClick.headers.get('x-idempotent-replayed')).toBe('true');
    expect(await secondClick.json()).toEqual(firstBody);
    expect(localDb.prepare('SELECT COUNT(*) as c FROM orders').first<any>()!.c).toBe(2);
  });

  it('3. Mid-flight batch error during sale leaves ZERO partial vouchers, orders, cash, or warranty', async () => {
    const remoteDb = wrapCloudflareD1(d1Binding);
    const sales = new SalesService(remoteDb);

    // account_id = 999999 fails FK check INSIDE the atomic db.batch()
    await expect(
      sales.createSalesOrder({
        order_code: 'DH-ROLLBACK-01',
        partner_id: 1,
        userId: 1,
        order_date: getVietnamTodayStr(),
        deviceId: 10,
        sale_price: 24000000,
        warranty_months: 6,
        deliverImmediately: true,
        cashPayment: { account_id: 999999, amount: 24000000 },
      })
    ).rejects.toThrow();

    expect(localDb.prepare('SELECT COUNT(*) as c FROM orders').first<any>()!.c).toBe(0);
    expect(localDb.prepare('SELECT COUNT(*) as c FROM inventory_vouchers').first<any>()!.c).toBe(0);
    expect(localDb.prepare('SELECT COUNT(*) as c FROM cash_transactions').first<any>()!.c).toBe(0);
    expect(localDb.prepare('SELECT COUNT(*) as c FROM warranty_entitlements').first<any>()!.c).toBe(0);
    expect(localDb.prepare('SELECT status FROM devices WHERE id = 10').first<any>()!.status).toBe('IN_STOCK');
  });

  it('4. Multi-Worker distributed rate limiter shares state in D1 across separate Worker app instances', async () => {
    const dbA = wrapCloudflareD1(d1Binding);
    const dbB = wrapCloudflareD1(d1Binding);
    const appA = createApp(dbA, { CF_WORKER: 'true', TRUST_PROXY: 'true' }).app;
    const appB = createApp(dbB, { CF_WORKER: 'true', TRUST_PROXY: 'true' }).app;

    const clientHeaders = {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.55',
    };

    // 5 requests hit Worker isolate A, 5 requests hit Worker isolate B -> all 10 allowed
    for (let i = 0; i < 5; i++) {
      const rA = await appA.request('/api/public/warranty/phone', {
        method: 'POST',
        headers: clientHeaders,
        body: JSON.stringify({ phone: '0909888777' }),
      });
      expect(rA.status).toBe(200);
    }
    for (let i = 0; i < 5; i++) {
      const rB = await appB.request('/api/public/warranty/phone', {
        method: 'POST',
        headers: clientHeaders,
        body: JSON.stringify({ phone: '0909888777' }),
      });
      expect(rB.status).toBe(200);
    }

    // 11th request on Worker isolate A MUST be rate-limited (429 JSON) because state is shared in D1!
    const blocked = await appA.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: clientHeaders,
      body: JSON.stringify({ phone: '0909888777' }),
    });
    expect(blocked.status).toBe(429);
    const blockedJson = await blocked.json();
    expect(blockedJson.error).toContain('RATE_LIMIT_EXCEEDED');
  });

  it('5. Vietnam timezone warranty dates: purchase start date, last valid day (0 days remaining = valid), and first expired day', async () => {
    const todayVn = getVietnamTodayStr();
    const yesterdayVn = addDaysToIsoDate(todayVn, -1);
    const tomorrowVn = addDaysToIsoDate(todayVn, 1);
    const threeMonthsAgoVn = addDaysToIsoDate(todayVn, -90);

    // Insert 3 entitlements on customer 1 (phone 0909888777):
    // 1) Active with remaining days (expires tomorrow)
    // 2) Last valid day (expires TODAY in Asia/Ho_Chi_Minh -> STILL VALID, days_remaining = 0)
    // 3) First expired day (expired YESTERDAY in Asia/Ho_Chi_Minh -> EXPIRED)
    localDb.getRawDb().exec(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, customer_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES
        ('BH-VN-ACTIVE', 10, 1, 'Toàn bộ máy (còn hạn)', '${todayVn}', '${tomorrowVn}', '${tomorrowVn}', 'ACTIVE', 'hash_vn_active'),
        ('BH-VN-LASTDAY', 10, 1, 'Toàn bộ máy (ngày cuối)', '${threeMonthsAgoVn}', '${todayVn}', '${todayVn}', 'ACTIVE', 'hash_vn_lastday'),
        ('BH-VN-EXPIRED1', 11, 1, 'Toàn bộ máy (hết hạn ngày 1)', '${threeMonthsAgoVn}', '${yesterdayVn}', '${yesterdayVn}', 'ACTIVE', 'hash_vn_expired1');
    `);

    const lookupRes = await handleWorkerFetch(
      new Request('https://tkc-tech-staging.workers.dev/api/public/warranty/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '198.51.100.12' },
        body: JSON.stringify({ phone: '0909888777' }),
      }),
      workerEnv
    );
    expect(lookupRes.status).toBe(200);
    const data = (await lookupRes.json()) as any;
    expect(data.success).toBe(true);

    const activeRow = data.warranties.find((w: any) => w.entitlement_code === 'BH-VN-ACTIVE');
    expect(activeRow.start_date).toBe(todayVn);
    expect(activeRow.end_date).toBe(tomorrowVn);
    expect(activeRow.days_remaining).toBe(1);
    expect(activeRow.is_valid).toBe(true);

    const lastValidDayRow = data.warranties.find((w: any) => w.entitlement_code === 'BH-VN-LASTDAY');
    expect(lastValidDayRow.start_date).toBe(threeMonthsAgoVn);
    expect(lastValidDayRow.end_date).toBe(todayVn);
    expect(lastValidDayRow.days_remaining).toBe(0);
    expect(lastValidDayRow.is_valid).toBe(true);
    expect(lastValidDayRow.status_label).toBe('Còn hiệu lực');

    const firstExpiredDayRow = data.warranties.find((w: any) => w.entitlement_code === 'BH-VN-EXPIRED1');
    expect(firstExpiredDayRow.end_date).toBe(yesterdayVn);
    expect(firstExpiredDayRow.days_remaining).toBe(0);
    expect(firstExpiredDayRow.is_valid).toBe(false);
    expect(firstExpiredDayRow.status_label).toBe('Hết hạn bảo hành');
  });

  it('6. Safe 3-admin D1 initializer never overwrites existing admins & Worker-safe PBKDF2 backup restores cleanly across D1 DBs', async () => {
    // Idempotent 3-admin SQL generation: admin1 & admin2 already exist -> ONLY admin3 gets INSERT OR IGNORE
    const initPlan = await buildMissingAdminsSql(new Set(['admin1', 'admin2']), {
      admin3: 'StagingAdmin3#2026',
    });
    expect(initPlan.plan).toEqual([
      { username: 'admin1', status: 'PRESERVED' },
      { username: 'admin2', status: 'PRESERVED' },
      { username: 'admin3', status: 'CREATED' },
    ]);
    expect(initPlan.sql).toContain('INSERT OR IGNORE INTO admin_users');
    expect(initPlan.sql).toContain("'admin3'");
    expect(initPlan.sql).not.toContain("'admin1'");
    expect(initPlan.sql).not.toContain('StagingAdmin3#2026'); // Raw password never in SQL!

    // Worker-safe PBKDF2-SHA256 AES-256-GCM backup export -> decrypt -> restore into separate D1 DB -> 14/14 parity
    const srcD1 = wrapCloudflareD1(d1Binding);
    const sales = new SalesService(srcD1);
    await sales.createSalesOrder({
      order_code: 'DH-CF-BK-01',
      partner_id: 1,
      userId: 1,
      order_date: getVietnamTodayStr(),
      deviceId: 10,
      sale_price: 23500000,
      warranty_months: 6,
      deliverImmediately: true,
      cashPayment: { account_id: 1, amount: 23500000 },
    });

    const backupSvc = new BackupService(srcD1);
    const encPkg = await backupSvc.exportEncryptedBackup('WorkerBackupKey#2026');
    expect(encPkg.kdf).toBe('pbkdf2-sha256');
    expect(encPkg.cipher).toBe('aes-256-gcm');
    expect(JSON.stringify(encPkg)).not.toContain('0909888777');

    const decryptedManifest = JSON.parse(await decryptBackupDataAsync(encPkg, 'WorkerBackupKey#2026'));

    const targetLocalDb = createCleanD1TestDb();
    try {
      const targetD1 = wrapCloudflareD1(createSimulatedCloudflareD1(targetLocalDb));
      await backupSvc.restoreToTargetDatabase(decryptedManifest, targetD1);

      const fkErrors = targetLocalDb.getRawDb().prepare('PRAGMA foreign_key_check').all();
      expect(fkErrors.length).toBe(0);

      const parity = await backupSvc.verifyParity(targetD1);
      expect(parity.isMatch).toBe(true);
      expect(parity.details['orders'].dst).toBe(1);
      expect(parity.details['orders_total_rev'].dst).toBe(23500000);
      expect(parity.details['cash_balance'].dst).toBe(23500000);
      expect(parity.details['warranty_entitlements'].dst).toBe(1);
    } finally {
      targetLocalDb.close();
    }
  });
});
