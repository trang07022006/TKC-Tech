import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTestDb } from '../helpers/test_db';
import { createApp } from '../../src/server/app';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { resetRateLimits } from '../../src/server/routes/public_routes';
import { PreferencesProvider } from '../../src/client/i18n/preferences';
import { PaginationBar } from '../../src/client/components/PaginationBar';
import { DashboardPage } from '../../src/client/pages/DashboardPage';
import { SalesPage } from '../../src/client/pages/SalesPage';
import { RepairsPage } from '../../src/client/pages/RepairsPage';
import { InventoryPage } from '../../src/client/pages/InventoryPage';
import { PartnersPage } from '../../src/client/pages/PartnersPage';
import { WarrantiesPage } from '../../src/client/pages/WarrantiesPage';
import { FinanceReportsPage } from '../../src/client/pages/FinanceReportsPage';
import { BackupRecoveryPage } from '../../src/client/pages/BackupRecoveryPage';
import { SettingsPage } from '../../src/client/pages/SettingsPage';
import { PublicWarrantyTrackPage } from '../../src/client/pages/PublicWarrantyTrackPage';
import { PublicRepairTrackPage } from '../../src/client/pages/PublicRepairTrackPage';

describe('Backend & Public 10-Per-Page Pagination Suite', () => {
  let db: D1DatabaseLocal;
  let app: any;
  let token: string;

  beforeEach(async () => {
    db = createTestDb();
    const created = createApp(db);
    app = created.app;

    await created.authService.initializeDefaultAdmins({
      admin1: 'PaginateAdmin1#2026',
      admin2: 'PaginateAdmin2#2026',
      admin3: 'PaginateAdmin3#2026',
    });

    db.getRawDb().exec(`
      INSERT INTO store_settings (id, store_name, phone, address)
      VALUES (1, 'TKC Tech', '0900000000', '123 Test St');

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES
        (1, 'CASH', 'Quỹ tiền mặt', 'CASH', 50000000),
        (2, 'BANK', 'Ngân hàng MB', 'BANK', 80000000);
    `);

    const raw = db.getRawDb();
    // Seed 16 partners (14 customers, 2 suppliers)
    const insertPartner = raw.prepare(
      `INSERT INTO partners (id, partner_code, name, phone, is_customer, is_supplier, is_contractor)
       VALUES (?, ?, ?, ?, ?, ?, 0)`
    );
    for (let i = 1; i <= 16; i++) {
      const phone = `09010000${String(i).padStart(2, '0')}`;
      insertPartner.run(i, `KH-${i}`, `Đối tác ${i}`, phone, i <= 14 ? 1 : 0, i > 14 ? 1 : 0);
    }

    // Seed 24 spare parts + ledger balances
    raw
      .prepare(
        `INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, voucher_date, created_by)
         VALUES (1, 'NK-OPEN', 'IN_OPENING', '2026-11-01', 1)`
      )
      .run();
    const insertItem = raw.prepare(
      `INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
       VALUES (?, ?, ?, 1, 'Cái', 300000)`
    );
    const insertLedger = raw.prepare(
      `INSERT INTO inventory_ledger (voucher_id, record_date, item_id, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership, quality_grade)
       VALUES (1, '2026-11-01', ?, ?, 'MAIN_STORE', ?, ?, ?, 'STORE', 'NEW')`
    );
    for (let i = 1; i <= 24; i++) {
      insertItem.run(i, `LK-${String(i).padStart(3, '0')}`, `Pin iPhone Seed ${i}`, );
      insertLedger.run(i, null, 5, 1000000, 5);
    }

    // Seed 25 devices (20 IN_STOCK STORE, 5 CUSTOMER custody)
    const insertDevice = raw.prepare(
      `INSERT INTO devices (id, device_code, brand, model_name, imei1, ownership, status, unit_cost, current_location)
       VALUES (?, ?, 'Apple', ?, ?, ?, ?, ?, 'MAIN_STORE')`
    );
    for (let i = 1; i <= 25; i++) {
      const isStore = i <= 20;
      insertDevice.run(
        i,
        `DEV-${String(i).padStart(3, '0')}`,
        i % 2 === 0 ? 'iPhone Duo' : 'iPhone 16 Pro Max',
        `3599990000000${String(i).padStart(2, '0')}`,
        isStore ? 'STORE' : 'CUSTOMER',
        isStore ? 'IN_STOCK' : 'UNDER_REPAIR',
        isStore ? 15000000 : 0
      );
      if (isStore) {
        insertLedger.run(null, i, 1, 15000000, 1);
      }
    }

    // Seed 14 orders, entitlements, claims, transactions, and audit logs for customer 1
    const insertOrder = raw.prepare(
      `INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, remaining_debt, created_by)
       VALUES (?, ?, 1, 'SALE', 'DELIVERED', '2026-11-10', 18000000, 18000000, 0, 1)`
    );
    const insertEnt = raw.prepare(
      `INSERT INTO warranty_entitlements (id, entitlement_code, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
       VALUES (?, ?, ?, ?, 'Thân máy', '2026-11-10', '2027-05-10', '2027-05-10', 'ACTIVE', ?)`
    );
    const insertClaim = raw.prepare(
      `INSERT INTO warranty_claims (id, claim_code, entitlement_id, device_id, reported_fault, claim_date, received_date, status, created_by)
       VALUES (?, ?, ?, ?, 'Kiểm tra pin', '2026-11-15', '2026-11-15', 'PROCESSING', 1)`
    );
    const insertTx = raw.prepare(
      `INSERT INTO cash_transactions (tx_code, tx_type, account_id, partner_id, amount, direction, tx_date, status, created_by)
       VALUES (?, 'IN_SALE', 1, 1, 18000000, 'IN', '2026-11-10', 'RECONCILED', 1)`
    );
    const insertAudit = raw.prepare(
      `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
       VALUES (1, 'TEST_ACTION', 'orders', ?, 'ok')`
    );

    for (let i = 1; i <= 14; i++) {
      insertOrder.run(i, `DH-PAG-${i}`);
      insertEnt.run(i, `BH-PAG-${i}`, i, i, `hash_pag_${i}`);
      insertClaim.run(i, `CL-PAG-${i}`, i, i);
      insertTx.run(`TX-PAG-${i}`);
      insertAudit.run(String(i));
    }

    const loginRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'PaginateAdmin1#2026' }),
    });
    const loginJson = await loginRes.json();
    token = loginJson.token;
  });

  afterEach(() => {
    resetRateLimits();
    db.close();
  });

  const authGet = async (url: string) => {
    const res = await app.request(url, { headers: { Authorization: `Bearer ${token}` } });
    expect(res.status).toBe(200);
    return res.json();
  };

  it('enforces default 10 items per page and distinct pages on devices (25 rows -> 10, 10, 5)', async () => {
    const p1 = await authGet('/api/v1/admin/inventory/devices');
    expect(p1.limit).toBe(10);
    expect(p1.page).toBe(1);
    expect(p1.total).toBe(25);
    expect(p1.totalPages).toBe(3);
    expect(p1.devices).toHaveLength(10);
    expect(p1.hasNextPage).toBe(true);
    expect(p1.hasPrevPage).toBe(false);
    expect(p1.summary).toMatchObject({ totalDevices: 25, inStockStore: 20, customerCustody: 5 });

    const p2 = await authGet('/api/v1/admin/inventory/devices?page=2');
    expect(p2.page).toBe(2);
    expect(p2.devices).toHaveLength(10);
    expect(p2.hasNextPage).toBe(true);
    expect(p2.hasPrevPage).toBe(true);

    const p3 = await authGet('/api/v1/admin/inventory/devices?page=3');
    expect(p3.page).toBe(3);
    expect(p3.devices).toHaveLength(5);
    expect(p3.hasNextPage).toBe(false);

    const allIds = new Set([...p1.devices, ...p2.devices, ...p3.devices].map((d: any) => d.id));
    expect(allIds.size).toBe(25);
  });

  it('paginates spare parts (24 -> 10, 10, 4) and partners (16 -> 10, 6) with server-side search', async () => {
    const itemsP1 = await authGet('/api/v1/admin/inventory/items');
    expect(itemsP1.items).toHaveLength(10);
    expect(itemsP1.total).toBe(24);
    expect(itemsP1.totalPages).toBe(3);

    const itemsP3 = await authGet('/api/v1/admin/inventory/items?page=3');
    expect(itemsP3.items).toHaveLength(4);

    const partnersP1 = await authGet('/api/v1/admin/partners');
    expect(partnersP1.partners).toHaveLength(10);
    expect(partnersP1.total).toBe(16);
    expect(partnersP1.totalPages).toBe(2);
    expect(partnersP1.summary).toMatchObject({ totalPartners: 16, customers: 14, suppliers: 2 });

    const partnersP2 = await authGet('/api/v1/admin/partners?page=2');
    expect(partnersP2.partners).toHaveLength(6);

    const filteredDevices = await authGet('/api/v1/admin/inventory/devices?search=Duo');
    expect(filteredDevices.total).toBe(12);
    expect(filteredDevices.devices).toHaveLength(10);
  });

  it('paginates orders, warranties, cash transactions, NXT report, audit logs, and public phone lookup at 10 per page', async () => {
    const ordersP1 = await authGet('/api/v1/admin/orders');
    expect(ordersP1.orders).toHaveLength(10);
    expect(ordersP1.total).toBe(14);
    expect(ordersP1.totalPages).toBe(2);
    expect(ordersP1.summary.totalOrders).toBe(14);
    expect(ordersP1.summary.recognizedRevenue).toBe(14 * 18000000);

    const ordersP2 = await authGet('/api/v1/admin/orders?page=2');
    expect(ordersP2.orders).toHaveLength(4);

    const claimsP1 = await authGet('/api/v1/admin/warranties/claims');
    expect(claimsP1.claims).toHaveLength(10);
    expect(claimsP1.total).toBe(14);

    const entP1 = await authGet('/api/v1/admin/warranties/entitlements');
    expect(entP1.entitlements).toHaveLength(10);
    expect(entP1.total).toBe(14);

    const txP1 = await authGet('/api/v1/admin/finance/transactions');
    expect(txP1.transactions).toHaveLength(10);
    expect(txP1.total).toBe(14);

    const nxtRes = await authGet('/api/v1/admin/finance/nxt?startDate=2026-11-01&endDate=2026-11-30&itemsPage=1&devicesPage=2');
    expect(nxtRes.nxt.items).toHaveLength(10);
    expect(nxtRes.nxt.itemsPagination.total).toBe(24);
    expect(nxtRes.nxt.devices).toHaveLength(10);
    expect(nxtRes.nxt.devicesPagination).toMatchObject({ page: 2, total: 20, totalPages: 2 });

    const auditP1 = await authGet('/api/v1/admin/settings/audit-logs');
    expect(auditP1.logs).toHaveLength(10);
    expect(auditP1.total).toBeGreaterThanOrEqual(14);

    const pubWarrRes = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0901000001', page: 1 }),
    });
    const pubWarr = await pubWarrRes.json();
    expect(pubWarr.warranties).toHaveLength(10);
    expect(pubWarr.total).toBe(14);
    expect(pubWarr.totalPages).toBe(2);
  });

  it('renders PaginationBar and all 11 paginated pages across VI, EN, and zh-TW without runtime errors', () => {
    vi.stubGlobal('window', {
      location: { pathname: '/', search: '', origin: 'http://localhost:5173', href: 'http://localhost:5173/' },
      localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    });

    try {
      const pages = [
        DashboardPage,
        SalesPage,
        RepairsPage,
        InventoryPage,
        PartnersPage,
        WarrantiesPage,
        FinanceReportsPage,
        BackupRecoveryPage,
        SettingsPage,
        PublicWarrantyTrackPage,
        PublicRepairTrackPage,
      ];

      for (const lang of ['vi', 'en', 'zh-TW'] as const) {
        const barHtml = renderToStaticMarkup(
          createElement(PreferencesProvider, {
            initialLang: lang,
            children: createElement(PaginationBar, {
              page: 2,
              totalPages: 3,
              total: 25,
              pageSize: 10,
              currentCount: 10,
              onPageChange: () => {},
            }),
          })
        );
        expect(barHtml).toContain('11');
        expect(barHtml).toContain('20');
        expect(barHtml).toContain('25');

        for (const PageComp of pages) {
          const html = renderToStaticMarkup(
            createElement(PreferencesProvider, {
              initialLang: lang,
              children: createElement(PageComp as any),
            })
          );
          expect(html.length).toBeGreaterThan(100);
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps newly created pagination files strictly under 500 lines', () => {
    const files = [
      'src/server/utils/pagination.ts',
      'src/client/components/PaginationBar.tsx',
      'tests/integration/backend_pagination.test.ts',
    ];
    for (const rel of files) {
      const lines = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8').split(/\r?\n/).length;
      expect(lines).toBeLessThan(500);
    }
  });
});
