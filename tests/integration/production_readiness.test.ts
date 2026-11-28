import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { initializeProductionAdmins } from '../../scripts/init_admins';
import { createProductionServer } from '../../src/server/server';

describe('Production Readiness: Clean Store Bootstrap, Explicit Admin Secrets & JSON API Safety', () => {
  const tempDir = path.resolve(process.cwd(), 'data/temp/test_prod_readiness');
  const cleanDbPath = path.join(tempDir, 'clean_store_test.db');

  beforeEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
    fs.mkdirSync(tempDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('1. Clean database bootstrap (migrations 0001..0005) starts with 0 transactions/stock and valid zero-balance funds', () => {
    const db = new D1DatabaseLocal(cleanDbPath);
    try {
      runMigrations(db);

      const zeroTables = [
        'admin_users',
        'devices',
        'items',
        'partners',
        'orders',
        'repair_tickets',
        'warranty_entitlements',
        'warranty_claims',
        'cash_transactions',
        'debt_records',
      ];
      for (const tbl of zeroTables) {
        const cnt = db.prepare(`SELECT COUNT(*) as cnt FROM ${tbl}`).first<{ cnt: number }>()?.cnt ?? -1;
        expect(cnt, `Table ${tbl} should start at 0`).toBe(0);
      }

      const accounts = db
        .prepare('SELECT id, account_type, current_balance FROM cash_accounts ORDER BY id ASC')
        .all<{ id: number; account_type: string; current_balance: number }>().results;
      expect(accounts.length).toBe(2);
      expect(accounts[0]).toMatchObject({ id: 1, account_type: 'CASH', current_balance: 0 });
      expect(accounts[1]).toMatchObject({ id: 2, account_type: 'BANK', current_balance: 0 });

      const catCount = db.prepare('SELECT COUNT(*) as cnt FROM categories').first<{ cnt: number }>()?.cnt;
      expect(catCount).toBe(4);

      const store = db.prepare('SELECT store_name, phone, bank_account_no FROM store_settings WHERE id = 1').first<any>();
      expect(store?.store_name).toBe('TKC Tech');
      expect(store?.phone).toBe('');
      expect(store?.bank_account_no).toBe('');
    } finally {
      db.close();
    }
  });

  it('2. init-admins enforces separate explicit passwords before creating new admins and preserves existing passwords on re-run', async () => {
    const db = new D1DatabaseLocal(cleanDbPath);
    try {
      runMigrations(db);

      // Missing password for admin2 & admin3 -> fails BEFORE creating admin1
      await expect(
        initializeProductionAdmins(db, { admin1: 'UniquePass_One_99!' }, { requireExplicitPasswords: true })
      ).rejects.toThrow(/THIẾU MẬT KHẨU QUẢN TRỊ MỚI/);

      const countAfterMissing = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').first<{ cnt: number }>()?.cnt;
      expect(countAfterMissing).toBe(0);

      // Duplicate password between admin1 & admin2 -> fails BEFORE creating any row
      await expect(
        initializeProductionAdmins(
          db,
          {
            admin1: 'DuplicatePass_99!',
            admin2: 'DuplicatePass_99!',
            admin3: 'DistinctPass_99!',
          },
          { requireExplicitPasswords: true }
        )
      ).rejects.toThrow(/TRÙNG MẬT KHẨU/);

      const countAfterDup = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').first<{ cnt: number }>()?.cnt;
      expect(countAfterDup).toBe(0);

      // Three distinct strong passwords -> creates all 3 equal admins
      const created = await initializeProductionAdmins(
        db,
        {
          admin1: 'OwnerPass_A1_2026!',
          admin2: 'OwnerPass_A2_2026!',
          admin3: 'OwnerPass_A3_2026!',
        },
        { requireExplicitPasswords: true }
      );
      expect(created.map((r) => r.status)).toEqual(['CREATED', 'CREATED', 'CREATED']);

      // Re-run without env passwords -> preserves all 3 without error
      const rerun = await initializeProductionAdmins(db, {}, { requireExplicitPasswords: true });
      expect(rerun.map((r) => r.status)).toEqual(['PRESERVED', 'PRESERVED', 'PRESERVED']);
    } finally {
      db.close();
    }
  });

  it('3. Production server returns JSON on /api/* 401/404/login errors (never HTML) and reports 0 across clean store endpoints', async () => {
    const { app, db, authService } = createProductionServer(cleanDbPath);
    try {
      await initializeProductionAdmins(
        db,
        {
          admin1: 'TempCheck_A1_2026!',
          admin2: 'TempCheck_A2_2026!',
          admin3: 'TempCheck_A3_2026!',
        },
        { requireExplicitPasswords: true }
      );

      // Unauthenticated admin request must be rejected with 401 JSON
      const unauthRes = await app.request('/api/v1/admin/orders');
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.headers.get('content-type')).toContain('application/json');

      // Unknown GET & POST /api/* must return 404 JSON (never <!DOCTYPE html>)
      for (const method of ['GET', 'POST']) {
        const notFoundRes = await app.request('/api/unknown-endpoint', { method });
        expect(notFoundRes.status).toBe(404);
        expect(notFoundRes.headers.get('content-type')).toContain('application/json');
        const bodyText = await notFoundRes.text();
        expect(bodyText.trim().startsWith('<')).toBe(false);
        expect(JSON.parse(bodyText).status).toBe(404);
      }

      // Invalid login returns JSON error (no "Unexpected token '<'")
      const badLogin = await app.request('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin1', password: 'wrong' }),
      });
      expect(badLogin.status).toBe(401);
      expect(badLogin.headers.get('content-type')).toContain('application/json');

      // Valid login & verify all clean store metrics start at 0
      const session = await authService.login('admin1', 'TempCheck_A1_2026!', '10.10.10.1');
      const authHeaders = { Authorization: `Bearer ${session.token}` };

      const [ordersR, devsR, itemsR, repR, claimsR, pnlR] = await Promise.all([
        app.request('/api/v1/admin/orders', { headers: authHeaders }),
        app.request('/api/v1/admin/inventory/devices', { headers: authHeaders }),
        app.request('/api/v1/admin/inventory/items', { headers: authHeaders }),
        app.request('/api/v1/admin/repairs', { headers: authHeaders }),
        app.request('/api/v1/admin/warranties/claims', { headers: authHeaders }),
        app.request('/api/v1/admin/finance/pnl', { headers: authHeaders }),
      ]);

      expect((await ordersR.json()).total).toBe(0);
      expect((await devsR.json()).total).toBe(0);
      expect((await itemsR.json()).total).toBe(0);
      expect((await repR.json()).total).toBe(0);
      expect((await claimsR.json()).total).toBe(0);
      const pnlData = await pnlR.json();
      expect(pnlData.pnl.netRevenue).toBe(0);
      expect(pnlData.pnl.grossProfit).toBe(0);
    } finally {
      db.close();
    }
  });

  it('4. Frontend pages contain no hardcoded demo credentials, BH-0086, sample transactions, or fake 0900.000.000 hotline', () => {
    const readSrc = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');

    const loginSrc = readSrc('src/client/pages/LoginPage.tsx');
    expect(loginSrc).not.toContain('TkcTech@Admin1_2026');
    expect(loginSrc).not.toContain("useState('admin1')");

    const warrantySrc = readSrc('src/client/pages/WarrantiesPage.tsx');
    expect(warrantySrc).not.toContain('BH-0086');
    expect(warrantySrc).not.toContain('Dữ liệu minh họa');
    expect(warrantySrc).toContain('Thử lại');

    const dashSrc = readSrc('src/client/pages/DashboardPage.tsx');
    expect(dashSrc).not.toContain('sample_1');
    expect(dashSrc).not.toContain('20000000');
    expect(dashSrc).toContain('Chưa có dữ liệu giao dịch');
    expect(dashSrc).toContain('Thử lại');

    for (const f of [
      'src/client/components/PrintInvoice.tsx',
      'src/client/pages/PublicWarrantyTrackPage.tsx',
      'src/client/pages/PublicRepairTrackPage.tsx',
      'src/client/pages/SettingsPage.tsx',
    ]) {
      expect(readSrc(f), `${f} must not hardcode 0900.000.000`).not.toContain('0900.000.000');
    }
  });
});
