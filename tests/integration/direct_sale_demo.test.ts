import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { createApp } from '../../src/server/app';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { ReportService } from '../../src/server/services/report_service';
import { runMigrations, verifySchemaColumns, splitSqlStatements } from '../../scripts/migrate';
import { runSeed } from '../../scripts/seed';

describe('Demo Local Acceptance: Direct Sale, Reconciled Seed, Migration & Zalo Logs', () => {
  let db: D1DatabaseLocal;
  let app: any;
  let tokenAdmin1: string;
  let tokenAdmin2: string;

  beforeEach(async () => {
    db = createTestDb();
    runMigrations(db);
    await runSeed(db);

    const created = createApp(db);
    app = created.app;

    // Login Admin 1
    const l1 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'TkcTech@Admin1_2026' }),
    });
    const d1 = await l1.json();
    tokenAdmin1 = d1.token;

    // Login Admin 2
    const l2 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin2', password: 'TkcTech@Admin2_2026' }),
    });
    const d2 = await l2.json();
    tokenAdmin2 = d2.token;
  });

  it('1. Bán ngay (Giao máy): 16M cost, 20M price -> Gross profit 4M, stock -1, fund +20M, debt 0, warranty visible by phone', async () => {
    // Insert a new phone in stock with cost 16,000,000 VND
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, status, ownership, current_location, unit_cost, version)
      VALUES (888, 'DEV-IP14P-DEMO', 'Apple', 'iPhone 14 Pro Demo', '359999888877771', 'IN_STOCK', 'STORE', 'MAIN_STORE', 16000000, 1);
    `);

    // Record initial cash account balance
    const cashBefore = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>()!.current_balance;

    // Customer: Phan Hoang Nam (phone: 0901000001, id: 4)
    const saleRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer_id: 4,
        order_type: 'SALE',
        deliver_immediately: true,
        order_date: '2026-11-20',
        payment_method: 'CASH',
        cash_amount: 20000000,
        bank_amount: 0,
        sale_price: 20000000,
        lines: [
          {
            device_id: 888,
            quantity: 1,
            unit_price: 20000000,
            warranty_months: 12,
          },
        ],
      }),
    });

    expect(saleRes.status).toBe(201);
    const saleData = await saleRes.json();
    expect(saleData.success).toBe(true);
    expect(saleData.status).toBe('DELIVERED');
    expect(saleData.entitlementCode).toBeDefined();

    // 1. Order checks
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').bind(saleData.order_id).first<any>()!;
    expect(order.status).toBe('DELIVERED');
    expect(order.total_amount).toBe(20000000);
    expect(order.paid_amount).toBe(20000000);
    expect(order.remaining_debt).toBe(0);
    expect(order.delivery_date).toBe('2026-11-20');

    // 2. Device checks
    const dev = db.prepare('SELECT status, current_location FROM devices WHERE id = 888').first<any>()!;
    expect(dev.status).toBe('SOLD');
    expect(dev.current_location).toBe('RETURNED_CUSTOMER');

    // 3. Stock Ledger checks
    const ledger = db.prepare(`
      SELECT l.*, v.voucher_type 
      FROM inventory_ledger l
      JOIN inventory_vouchers v ON l.voucher_id = v.id
      WHERE l.device_id = 888 AND v.voucher_type = 'OUT_SALE'
    `).first<any>()!;
    expect(ledger.change_qty).toBe(-1);
    expect(ledger.change_cost_amount).toBe(-16000000);
    expect(ledger.resulting_qty).toBe(0);

    // 4. Cash account checks (+20M cash)
    const cashAfter = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>()!.current_balance;
    expect(cashAfter - cashBefore).toBe(20000000);

    // 5. Managerial P&L check: 20M revenue - 16M COGS = 4M Gross Profit
    const reportService = new ReportService(db);
    const pnl = await reportService.generateFinancialPnLReport('2026-11-01', '2026-11-30');
    expect(pnl.netRevenue).toBeGreaterThanOrEqual(20000000);
    expect(pnl.grossProfit).toBeGreaterThanOrEqual(4000000);

    // 6. Public warranty lookup by customer phone (0901000001) via POST JSON
    const pubRes = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0901000001' }),
    });
    expect(pubRes.status).toBe(200);
    const pubData = await pubRes.json();
    expect(pubData.success).toBe(true);
    expect(pubData.warranties.length).toBeGreaterThanOrEqual(2);

    const found = pubData.warranties.find((w: any) => w.entitlement_code === saleData.entitlementCode || w.device.includes('iPhone 14 Pro Demo'));
    expect(found).toBeDefined();
    expect(found.device).toContain('iPhone 14 Pro Demo');
    expect(found.start_date).toBe('2026-11-20');
    expect(found.status).toBe('ACTIVE');

    // 7. Secret QR code tracking token lookup
    if (saleData.trackingToken) {
      const trackRes = await app.request(`/api/public/track/${saleData.trackingToken}`);
      expect(trackRes.status).toBe(200);
      const trackData = await trackRes.json();
      expect(trackData.type).toBe('WARRANTY');
      expect(trackData.warranty.device).toContain('iPhone 14 Pro Demo');
      expect(trackData.warranty.status).toBe('ACTIVE');
      // Must not leak internal store cost or financial records
      expect(trackData.warranty.cost_price).toBeUndefined();
      expect(trackData.warranty.unit_cost).toBeUndefined();
    }
  });

  it('2. Giao máy từ đơn DRAFT: cho phép hoàn tất giao máy cho đơn chưa cọc', async () => {
    // Create DRAFT order (no deposit)
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, status, ownership, current_location, unit_cost, version)
      VALUES (889, 'DEV-IP13-DRAFT', 'Apple', 'iPhone 13 Draft', '359999888877772', 'IN_STOCK', 'STORE', 'MAIN_STORE', 12000000, 1);
    `);

    const createRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer_id: 5,
        sale_price: 15000000,
        device_id: 889,
        order_date: '2026-11-20',
      }),
    });
    const createData = await createRes.json();
    expect(createData.status).toBe('DRAFT');

    // Now deliver the DRAFT order by paying full cash
    const deliverRes = await app.request(`/api/v1/admin/orders/${createData.order_id}/deliver`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin2}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        delivery_date: '2026-11-20',
        cash_amount: 15000000,
        cash_account_id: 1,
      }),
    });
    expect(deliverRes.status).toBe(200);
    const deliverData = await deliverRes.json();
    expect(deliverData.success).toBe(true);

    const dev = db.prepare('SELECT status FROM devices WHERE id = 889').first<any>()!;
    expect(dev.status).toBe('SOLD');
  });

  it('3. Database Migrations & Robust Reader: Strips comments safely and verifies schema columns', () => {
    const rawSql = `
      -- TKC Tech Database Schema - Migration 0002
      -- Hardening columns for existing databases created prior to 18/11/2026

      ALTER TABLE store_settings ADD COLUMN bank_name TEXT NOT NULL DEFAULT '';
      /* Block comment */
      ALTER TABLE store_settings ADD COLUMN bank_account_no TEXT NOT NULL DEFAULT '';
    `;

    const stmts = splitSqlStatements(rawSql);
    expect(stmts.length).toBe(2);
    expect(stmts[0]).toBe("ALTER TABLE store_settings ADD COLUMN bank_name TEXT NOT NULL DEFAULT ''");
    expect(stmts[1]).toBe("ALTER TABLE store_settings ADD COLUMN bank_account_no TEXT NOT NULL DEFAULT ''");

    // Verify schema columns
    const verification = verifySchemaColumns(db);
    expect(verification.valid).toBe(true);
    expect(verification.missing.length).toBe(0);
  });

  it('4. Reconciled Seed Data: cash accounts equal transactions and in-stock devices have opening vouchers', () => {
    // 1. Check cash accounts reconciliation
    const cashAcc = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>()!;
    const cashTxSum = db.prepare(`
      SELECT SUM(CASE WHEN direction = 'IN' THEN amount ELSE -amount END) as total 
      FROM cash_transactions WHERE account_id = 1
    `).first<any>()!.total;
    expect(cashAcc.current_balance).toBe(cashTxSum);

    const bankAcc = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 2').first<any>()!;
    const bankTxSum = db.prepare(`
      SELECT SUM(CASE WHEN direction = 'IN' THEN amount ELSE -amount END) as total 
      FROM cash_transactions WHERE account_id = 2
    `).first<any>()!.total;
    expect(bankAcc.current_balance).toBe(bankTxSum);

    // 2. Check store devices have opening ledger vouchers
    const openingLedgerCount = db.prepare(`
      SELECT COUNT(*) as cnt 
      FROM inventory_ledger l
      JOIN inventory_vouchers v ON l.voucher_id = v.id
      WHERE v.voucher_type = 'IN_OPENING' AND l.device_id IS NOT NULL
    `).first<any>()!.cnt;
    expect(openingLedgerCount).toBeGreaterThanOrEqual(15);

    // 3. Custody repair devices must NOT be in store inventory ledger
    const custodyLedgerCount = db.prepare(`
      SELECT COUNT(*) as cnt
      FROM inventory_ledger l
      JOIN devices d ON l.device_id = d.id
      WHERE d.ownership = 'CUSTOMER'
    `).first<any>()!.cnt;
    expect(custodyLedgerCount).toBe(0);
  });

  it('5. Lưu cấu hình cửa hàng: Upsert creates row 1 if missing and re-reads persisted settings', async () => {
    // Empty store_settings table
    db.getRawDb().exec('DELETE FROM store_settings');

    const putRes = await app.request('/api/v1/admin/settings/store', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        store_name: 'TKC Tech Chi Nhánh 1',
        phone: '0988776655',
        address: '999 Nguyễn Trãi, Quận 5',
        bank_name: 'Vietcombank Demo',
        bank_account_no: '0071000999999',
        bank_account_name: 'TKC TECH DEMO',
      }),
    });

    expect(putRes.status).toBe(200);
    const putData = await putRes.json();
    expect(putData.success).toBe(true);
    expect(putData.store.store_name).toBe('TKC Tech Chi Nhánh 1');

    // GET /store reads back row 1
    const getRes = await app.request('/api/v1/admin/settings/store', {
      headers: { Authorization: `Bearer ${tokenAdmin2}` },
    });
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.store.store_name).toBe('TKC Tech Chi Nhánh 1');
    expect(getData.store.phone).toBe('0988776655');
  });

  it('6. Zalo Contact Logs: Admin1 records contact and Admin2 views contact history', async () => {
    // Ticket 1: SC-2026-0001
    const postRes = await app.request('/api/v1/admin/repairs/1/contact-log', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        channel: 'ZALO',
        contact_type: 'QUOTE',
        contact_result: 'CONNECTED',
        notes: 'Đã gửi báo giá qua Zalo và khách đã đồng ý',
      }),
    });

    expect(postRes.status).toBe(200);
    const postData = await postRes.json();
    expect(postData.success).toBe(true);

    // Admin 2 checks contact logs
    const getRes = await app.request('/api/v1/admin/repairs/1/contact-logs', {
      headers: { Authorization: `Bearer ${tokenAdmin2}` },
    });
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.success).toBe(true);
    expect(getData.count).toBeGreaterThanOrEqual(1);
    expect(getData.logs[0].contacted_by_username).toBe('admin1');
    expect(getData.logs[0].channel).toBe('ZALO');
  });
});
