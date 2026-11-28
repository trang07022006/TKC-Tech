import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { createApp } from '../../src/server/app';
import { exportBackupToFile } from '../../scripts/backup';
import { restoreBackupFromFile } from '../../scripts/restore';
import { decryptBackupData } from '../../src/server/utils/backup_crypto';
import { resolveDatabasePath, resolveBackupDir } from '../../src/server/db/db_config';
import { isBlockedDevRequestPath } from '../../vite.config';
import { WarrantyService } from '../../src/server/services/warranty_service';
import { PrivacyService } from '../../src/server/services/privacy_service';
import { SalesService } from '../../src/server/services/sales_service';
import { ExchangeRateService, validateGoogleSheetsCsvUrl } from '../../src/server/services/exchange_rate_service';
import { resetRateLimits } from '../../src/server/routes/public_routes';

describe('Security & Privacy Hardening Suite (Audit Findings #1-#12)', () => {
  const tmpDir = path.join(os.tmpdir(), `tkc_sec_suite_${process.pid}`);
  let dbPath: string;
  let db: D1DatabaseLocal;
  let app: ReturnType<typeof createApp>['app'];
  let authService: ReturnType<typeof createApp>['authService'];
  let adminToken: string;

  beforeEach(async () => {
    resetRateLimits();
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    dbPath = path.join(tmpDir, 'store.db');
    db = new D1DatabaseLocal(dbPath);
    runMigrations(db);
    const created = createApp(db);
    app = created.app;
    authService = created.authService;
    await authService.initializeDefaultAdmins({
      admin1: 'AdminOneSecret#2026',
      admin2: 'AdminTwoSecret#2026',
      admin3: 'AdminThreeSecret#2026',
    });
    const login = await authService.login('admin1', 'AdminOneSecret#2026');
    adminToken = login.token;

    db.getRawDb().exec(`
      INSERT OR REPLACE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'CASH_01', 'Quỹ Tiền Mặt', 'CASH', 50000000),
             (2, 'BANK_01', 'Ngân Hàng', 'BANK', 50000000);
      INSERT INTO partners (id, partner_code, name, phone, address, is_customer, is_supplier, is_contractor)
      VALUES (1, 'KH-001', 'Khách Hàng Thật', '0911222333', '12 Lê Lợi', 1, 0, 0),
             (2, 'DT-002', 'Đối Tác Hai Vai Trò', '0922333444', '34 Hai Bà Trưng', 1, 1, 0);
    `);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetRateLimits();
    try {
      db.close();
    } catch {
      // ignore
    }
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('#1 Dev server blocks DB/backup/env paths and defaults live DB & backups outside project root', () => {
    expect(isBlockedDevRequestPath('/data/tkc_tech_dev.db')).toBe(true);
    expect(isBlockedDevRequestPath('/backups/pre_clean.enc.json')).toBe(true);
    expect(isBlockedDevRequestPath('/.env')).toBe(true);
    expect(isBlockedDevRequestPath('/@fs/C:/repo/data/tkc_tech.db')).toBe(true);
    expect(isBlockedDevRequestPath('/data/live.db.tombstones.json')).toBe(true);
    expect(isBlockedDevRequestPath('/api/health')).toBe(false);
    expect(isBlockedDevRequestPath('/src/client/App.tsx')).toBe(false);

    const prevVitest = process.env.VITEST;
    const prevNodeEnv = process.env.NODE_ENV;
    const prevDbPath = process.env.DB_PATH;
    try {
      delete process.env.VITEST;
      delete process.env.DB_PATH;
      process.env.NODE_ENV = 'production';
      expect(resolveDatabasePath().startsWith(process.cwd())).toBe(false);
      expect(resolveBackupDir().startsWith(process.cwd())).toBe(false);
    } finally {
      process.env.VITEST = prevVitest;
      process.env.NODE_ENV = prevNodeEnv;
      if (prevDbPath !== undefined) process.env.DB_PATH = prevDbPath;
    }
  });

  it('#2 & #3 UI backup encrypts with entered passphrase (blocks GET plaintext); CLI never auto-generates/logs key', async () => {
    const getRes = await app.request('/api/v1/admin/settings/backup/export', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(getRes.status).toBe(405);

    const shortKeyRes = await app.request('/api/v1/admin/settings/backup/export', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase: '123' }),
    });
    expect(shortKeyRes.status).toBe(400);

    const passphrase = 'StoreOwnerBackupKey#2026';
    const postRes = await app.request('/api/v1/admin/settings/backup/export', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ passphrase }),
    });
    expect(postRes.status).toBe(200);
    expect(postRes.headers.get('cache-control')).toContain('no-store');
    const pkg = await postRes.json();
    expect(pkg.format).toBe('TKC_ENCRYPTED_BACKUP_V1');
    expect(pkg.cipher).toBe('aes-256-gcm');
    expect(JSON.stringify(pkg)).not.toContain('0911222333');
    expect(JSON.stringify(pkg)).not.toContain('password_hash');

    expect(() => decryptBackupData(pkg, 'WrongPassphrase#999')).toThrow(/LỖI GIẢI MÃ/);
    const decrypted = JSON.parse(decryptBackupData(pkg, passphrase));
    expect(decrypted.tables.partners.length).toBeGreaterThanOrEqual(2);

    const warnSpy = vi.spyOn(console, 'warn');
    const prevKey = process.env.BACKUP_KEY;
    delete process.env.BACKUP_KEY;
    try {
      await expect(exportBackupToFile(dbPath, path.join(tmpDir, 'cli.enc.json'))).rejects.toThrow(/LỖI KHÓA MÃ HÓA/);
      expect(warnSpy).not.toHaveBeenCalled();
    } finally {
      if (prevKey !== undefined) process.env.BACKUP_KEY = prevKey;
    }
  });

  it('#4, #5 & #6 Non-destructive restore on wrong key, zero post-anonymization PII, and tombstone quarantine', async () => {
    const sales = new SalesService(db);
    const warranty = new WarrantyService(db);
    const privacy = new PrivacyService(db);

    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost)
      VALUES (10, 'DEV-ANON-10', 'Apple', 'iPhone 13', 'IN_STOCK', 10000000);
    `);
    await sales.createSalesOrder({
      order_code: 'DH-ANON-1',
      partner_id: 1,
      userId: 1,
      order_date: '2025-01-01',
      deviceId: 10,
      sale_price: 12000000,
      warranty_months: 1,
      deliverImmediately: true,
      cashPayment: { account_id: 1, amount: 12000000 },
    });
    const ent = db.prepare('SELECT id FROM warranty_entitlements WHERE device_id = 10').first<{ id: number }>()!;

    await warranty.createClaim({
      claim_code: 'CL-ANON-1',
      entitlement_id: ent.id,
      claim_date: '2025-01-10',
      received_date: '2025-01-10',
      reported_fault: 'Loa nhỏ',
      contact_phone: '0911222333',
      userId: 1,
    });
    const claimAudit = db
      .prepare("SELECT new_values FROM audit_logs WHERE action = 'CREATE_WARRANTY_CLAIM' ORDER BY id DESC LIMIT 1")
      .first<{ new_values: string }>();
    expect(claimAudit?.new_values).not.toContain('0911222333');

    db.getRawDb().prepare("UPDATE warranty_claims SET status = 'COMPLETED' WHERE claim_code = 'CL-ANON-1'").run();
    db.getRawDb()
      .prepare(
        `INSERT INTO idempotency_records (idempotency_key, scope, user_id, request_hash, response_status, response_body)
         VALUES ('k_pii_1', 'POST:/api/v1/admin/partners', 1, 'h1', 200, '{"phone":"0911222333","name":"Khách Hàng Thật"}')`
      )
      .run();

    const backupFile = path.join(tmpDir, 'before_anon.enc.json');
    await exportBackupToFile(dbPath, backupFile, { encryptionKey: 'RestoreSecretKey#2026' });

    await privacy.anonymizeCustomer(1, 1, 'Khách yêu cầu xóa PII');
    expect(fs.existsSync(`${dbPath}.tombstones.json`)).toBe(true);
    expect(
      db.prepare("SELECT COUNT(*) as c FROM idempotency_records WHERE response_body LIKE '%0911222333%'").first<any>()!.c
    ).toBe(0);
    expect(db.prepare('SELECT COUNT(*) as c FROM warranty_claims WHERE contact_phone IS NOT NULL').first<any>()!.c).toBe(
      0
    );

    const existingTarget = path.join(tmpDir, 'live_target.db');
    fs.writeFileSync(existingTarget, 'IMPORTANT_LIVE_DB_BYTES', 'utf-8');
    await expect(
      restoreBackupFromFile(backupFile, existingTarget, dbPath, {
        decryptionKey: 'WRONG_KEY_999',
        forceOverwrite: true,
      })
    ).rejects.toThrow(/LỖI GIẢI MÃ/);
    expect(fs.readFileSync(existingTarget, 'utf-8')).toBe('IMPORTANT_LIVE_DB_BYTES');

    const corruptTomb = path.join(tmpDir, 'corrupt.tombstones.json');
    fs.writeFileSync(corruptTomb, '{not valid json', 'utf-8');
    await expect(
      restoreBackupFromFile(backupFile, path.join(tmpDir, 't_corrupt.db'), undefined, {
        decryptionKey: 'RestoreSecretKey#2026',
        tombstonePath: corruptTomb,
      })
    ).rejects.toThrow(/LỖI TOMBSTONE/);

    const qDbPath = path.join(tmpDir, 'quarantined.db');
    const qRes = await restoreBackupFromFile(backupFile, qDbPath, undefined, {
      decryptionKey: 'RestoreSecretKey#2026',
      allowQuarantine: true,
    });
    expect(qRes.quarantined).toBe(true);
    const qDb = new D1DatabaseLocal(qDbPath);
    try {
      const qApp = createApp(qDb).app;
      const blocked = await qApp.request('/api/public/warranty/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: '0911222333' }),
      });
      expect(blocked.status).toBe(503);
    } finally {
      qDb.close();
    }

    const cleanRestoredPath = path.join(tmpDir, 'restored_with_tomb.db');
    await restoreBackupFromFile(backupFile, cleanRestoredPath, undefined, {
      decryptionKey: 'RestoreSecretKey#2026',
      tombstonePath: `${dbPath}.tombstones.json`,
    });
    const rDb = new D1DatabaseLocal(cleanRestoredPath);
    try {
      const p1 = rDb.prepare('SELECT is_anonymized, phone FROM partners WHERE id = 1').first<any>();
      expect(p1.is_anonymized).toBe(1);
      expect(p1.phone).toBeNull();
    } finally {
      rDb.close();
    }
  });

  it('#7 Swapped warranty device retains customer link for phone lookup AND blocks anonymization', async () => {
    const sales = new SalesService(db);
    const warranty = new WarrantyService(db);
    const privacy = new PrivacyService(db);

    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost)
      VALUES (20, 'DEV-ORIG-20', 'Apple', 'iPhone 15 Pro', 'IN_STOCK', 20000000),
             (21, 'DEV-SWAP-21', 'Apple', 'iPhone 15 Pro Swap', 'IN_STOCK', 20000000);
    `);

    await sales.createSalesOrder({
      order_code: 'DH-SWAP-1',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-20',
      deviceId: 20,
      sale_price: 24000000,
      warranty_months: 6,
      deliverImmediately: true,
      cashPayment: { account_id: 1, amount: 24000000 },
    });
    const origEnt = db.prepare('SELECT id FROM warranty_entitlements WHERE device_id = 20').first<{ id: number }>()!;
    const claim = await warranty.createClaim({
      claim_code: 'CL-SWAP-1',
      entitlement_id: origEnt.id,
      claim_date: '2026-11-22',
      received_date: '2026-11-22',
      reported_fault: 'Lỗi main',
      userId: 1,
    });

    const swapRes = await warranty.resolveWithDeviceReplacement({
      claimId: claim.claimId,
      newDeviceId: 21,
      userId: 1,
      date: '2026-11-23',
    });

    const lookupRes = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0911222333' }),
    });
    expect(lookupRes.status).toBe(200);
    const lookupData = await lookupRes.json();
    const swappedRow = lookupData.warranties.find((w: any) => w.entitlement_code === swapRes.newEntitlementCode);
    expect(swappedRow).toBeDefined();
    expect(swappedRow.status).toBe('ACTIVE');
    expect(swappedRow.is_valid).toBe(true);

    expect((await privacy.evaluatePartner(1)).isEligible).toBe(false);
  });

  it('#8, #9, #10 HttpOnly 8h cookie + CSRF guard, CORS restriction, credential_version invalidation', async () => {
    const loginRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin2', password: 'AdminTwoSecret#2026' }),
    });
    expect(loginRes.status).toBe(200);
    const setCookie = loginRes.headers.get('set-cookie') || '';
    expect(setCookie).toContain('tkc_session=');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Max-Age=28800');
    const loginBody = await loginRes.json();
    const cookieHeader = setCookie.split(';')[0];

    const noCsrf = await app.request('/api/v1/admin/partners', {
      method: 'POST',
      headers: { Cookie: cookieHeader, 'Content-Type': 'application/json' },
      body: JSON.stringify({ partner_name: 'CSRF Blocked', is_customer: true }),
    });
    expect(noCsrf.status).toBe(403);

    const withCsrf = await app.request('/api/v1/admin/partners', {
      method: 'POST',
      headers: {
        Cookie: cookieHeader,
        'X-CSRF-Token': loginBody.csrfToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ partner_name: 'CSRF Allowed', is_customer: true }),
    });
    expect(withCsrf.status).toBe(201);

    const badCors = await app.request('/api/health', { headers: { Origin: 'https://evil.example' } });
    expect(badCors.headers.get('access-control-allow-origin')).toBeFalsy();

    await authService.changePassword(2, 'AdminTwoSecret#2026', 'AdminTwoRotated#2026');
    expect(await authService.validateSession(loginBody.token)).toBeNull();
  });

  it('#11 SSRF & 64KB cap in ExchangeRateService and #12 real recovery drill metrics', async () => {
    expect(() => validateGoogleSheetsCsvUrl('http://docs.google.com/spreadsheets/d/x/export')).toThrow(/INVALID_CSV_URL/);
    expect(() => validateGoogleSheetsCsvUrl('https://169.254.169.254/latest/meta-data')).toThrow(/INVALID_CSV_URL/);
    expect(() => validateGoogleSheetsCsvUrl('https://localhost/secret')).toThrow(/INVALID_CSV_URL/);
    expect(() => validateGoogleSheetsCsvUrl('https://evil.example/rates.csv')).toThrow(/INVALID_CSV_URL/);

    const mockRedirectFetch = vi.fn(
      async () => new Response('', { status: 302, headers: { Location: 'https://evil.example/steal' } })
    );
    const fxSvc = new ExchangeRateService(db, mockRedirectFetch as any);
    await fxSvc.updateConfig({ csvUrl: 'https://docs.google.com/spreadsheets/d/123456789/export?format=csv' });
    await expect(fxSvc.syncRates({ force: true, strictGoogle: true })).rejects.toThrow(/INVALID_CSV_URL/);

    const hugeBody = 'A'.repeat(70 * 1024);
    const mockHugeFetch = vi.fn(async () => new Response(hugeBody, { status: 200 }));
    const fxSvc2 = new ExchangeRateService(db, mockHugeFetch as any);
    await expect(fxSvc2.syncRates({ force: true, strictGoogle: true })).rejects.toThrow(/CSV_RESPONSE_TOO_LARGE/);

    const drillRes = await app.request('/api/v1/admin/settings/backup/drill', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(drillRes.status).toBe(200);
    const drill = await drillRes.json();
    expect(drill.status).toBe('PASSED');
    expect(drill.fk_violations).toBe(0);
    expect(drill.cipher).toBe('aes-256-gcm');
    expect(drill.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(drill.restored_tables).toBe(drill.exported_tables);
  });
});
