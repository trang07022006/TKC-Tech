import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { createApp } from '../../src/server/app';
import { ReportService } from '../../src/server/services/report_service';

describe('Giai đoạn 4: Sales Return (NT06), Reversible Money & Inventory, Multi-line Guard & Idempotency', () => {
  let db: D1DatabaseLocal;
  let app: any;
  let reportService: ReportService;
  let adminToken: string;

  beforeEach(async () => {
    db = new D1DatabaseLocal(':memory:');
    runMigrations(db);

    const created = createApp(db);
    app = created.app;
    reportService = new ReportService(db);

    // Seed 1 admin user
    await created.authService.initializeDefaultAdmins({
      admin1: 'TkcTech@Admin1_2026',
    });

    const loginRes = await created.authService.login('admin1', 'TkcTech@Admin1_2026');
    adminToken = loginRes.token;

    // Seed Store settings
    db.getRawDb().exec(`
      INSERT OR REPLACE INTO store_settings (id, store_name, phone, address)
      VALUES (1, 'TKC Tech', '0901234567', '123 Đường Số 1, TP.HCM');
    `);

    // Seed Cash and Bank accounts: Cash 25M, Bank 85M
    db.getRawDb().exec(`
      INSERT OR REPLACE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES 
        (1, 'TIEN_MAT', 'Quỹ Tiền Mặt Tại Quầy', 'CASH', 25000000),
        (2, 'NGAN_HANG_VCB', 'Tài Khoản Ngân Hàng Vietcombank', 'BANK', 85000000);
    `);

    // Seed 1 Customer
    db.getRawDb().exec(`
      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-0001', 'Hoàng Văn Nam', '0901000001', 1);
    `);
  });

  afterEach(() => {
    db.close();
  });

  it('1. Primary Case: Phone Cost 16M sold for 20M paid in full -> Complete return reverses funds, stock, COGS & warranty', async () => {
    // 1. Setup in-stock device: Cost 16,000,000
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, appearance_grade, ownership, current_location, status, unit_cost, version)
      VALUES (10, 'DEV-IP14-01', 'Apple', 'iPhone 14 Pro 128GB', '356789012345678', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 16000000, 1);
    `);

    // Initial check
    const cashBefore = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<{ current_balance: number }>()?.current_balance;
    expect(cashBefore).toBe(25000000);

    // 2. Direct Sale: Sell for 20M cash
    const saleRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        customer_id: 1,
        device_id: 10,
        sale_price: 20000000,
        order_type: 'SALE',
        deliver_immediately: true,
        payment_method: 'CASH',
        cash_amount: 20000000,
        warranty_months: 12,
        order_date: '2026-11-20',
      }),
    });

    expect(saleRes.status).toBe(201);
    const saleData = await saleRes.json();
    const orderId = saleData.order_id;

    // After Sale Invariants:
    // Device: SOLD, RETURNED_CUSTOMER
    const devAfterSale = db.prepare('SELECT status, current_location FROM devices WHERE id = 10').first<any>();
    expect(devAfterSale.status).toBe('SOLD');
    expect(devAfterSale.current_location).toBe('RETURNED_CUSTOMER');

    // Fund: 25M + 20M = 45M
    const cashAfterSale = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>();
    expect(cashAfterSale.current_balance).toBe(45000000);

    // P&L: Revenue 20M, Gross profit 4M
    const pnlAfterSale = await reportService.generateFinancialPnLReport('2026-11-01', '2026-11-30');
    expect(pnlAfterSale.netRevenue).toBe(20000000);
    expect(pnlAfterSale.grossProfit).toBe(4000000);

    // Warranty: ACTIVE
    const wAfterSale = db.prepare('SELECT status FROM warranty_entitlements WHERE order_id = ?').bind(orderId).first<any>();
    expect(wAfterSale.status).toBe('ACTIVE');

    // 3. Process Sales Return (NT06): Refund customer 20M cash
    const returnRes = await app.request(`/api/v1/admin/orders/${orderId}/return`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        return_date: '2026-11-20',
        reason: 'Khách hàng trả lại máy trong hạn 7 ngày quy định',
        refund_account_id: 1,
      }),
    });

    expect(returnRes.status).toBe(200);
    const returnData = await returnRes.json();
    expect(returnData.success).toBe(true);
    expect(returnData.refundAmount).toBe(20000000);

    // After Return Invariants:
    // Order: RETURNED
    const ordAfterReturn = db.prepare('SELECT status FROM orders WHERE id = ?').bind(orderId).first<any>();
    expect(ordAfterReturn.status).toBe('RETURNED');

    // Device: back in stock (IN_STOCK, MAIN_STORE)
    const devAfterReturn = db.prepare('SELECT status, current_location FROM devices WHERE id = 10').first<any>();
    expect(devAfterReturn.status).toBe('IN_STOCK');
    expect(devAfterReturn.current_location).toBe('MAIN_STORE');

    // Fund: exactly 45M - 20M = 25M restored!
    const cashAfterReturn = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>();
    expect(cashAfterReturn.current_balance).toBe(25000000);

    // P&L: Fully reversed (0 revenue, 0 gross profit)
    const pnlAfterReturn = await reportService.generateFinancialPnLReport('2026-11-01', '2026-11-30');
    expect(pnlAfterReturn.netRevenue).toBe(0);
    expect(pnlAfterReturn.grossProfit).toBe(0);

    // Warranty: REVOKED
    const wAfterReturn = db.prepare('SELECT status FROM warranty_entitlements WHERE order_id = ?').bind(orderId).first<any>();
    expect(wAfterReturn.status).toBe('REVOKED');
  });

  it('2. Double return guard: Attempting to return the same order twice fails', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, status, current_location, unit_cost)
      VALUES (20, 'DEV-IP13-02', 'Apple', 'iPhone 13', '111222333444555', 'IN_STOCK', 'MAIN_STORE', 12000000);
    `);

    // Sell
    const saleRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        customer_id: 1,
        device_id: 20,
        sale_price: 15000000,
        order_type: 'SALE',
        deliver_immediately: true,
        payment_method: 'CASH',
        cash_amount: 15000000,
        order_date: '2026-11-20',
      }),
    });
    const { order_id } = await saleRes.json();

    // 1st return -> 200 OK
    const ret1 = await app.request(`/api/v1/admin/orders/${order_id}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ refund_account_id: 1, return_date: '2026-11-20' }),
    });
    expect(ret1.status).toBe(200);

    // 2nd return -> 400 Bad Request
    const ret2 = await app.request(`/api/v1/admin/orders/${order_id}/return`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ refund_account_id: 1, return_date: '2026-11-20' }),
    });
    expect(ret2.status).toBe(400);
    const err = await ret2.json();
    expect(err.error).toContain('ORDER_ALREADY_RETURNED');
  });

  it('3. Rejects multi-line requests or quantity != 1 to protect phone inventory parity', async () => {
    const multiLineRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        customer_id: 1,
        sale_price: 30000000,
        lines: [
          { device_id: 1, quantity: 1, unit_price: 15000000 },
          { device_id: 2, quantity: 1, unit_price: 15000000 },
        ],
        payment_method: 'CASH',
      }),
    });

    expect(multiLineRes.status).toBe(400);
    const body = await multiLineRes.json();
    expect(body.error).toContain('UNSUPPORTED_MULTI_LINE_SALE');
  });

  it('4. Idempotency Key: Retrying request with same key returns cached response without duplicate operations', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, imei1, status, current_location, unit_cost)
      VALUES (30, 'DEV-IP12-03', 'Apple', 'iPhone 12', '999888777666555', 'IN_STOCK', 'MAIN_STORE', 10000000);
    `);

    const idempotencyKey = 'idem_sale_unique_test_123';
    const payload = JSON.stringify({
      customer_id: 1,
      device_id: 30,
      sale_price: 12000000,
      order_type: 'SALE',
      deliver_immediately: true,
      payment_method: 'CASH',
      cash_amount: 12000000,
      order_date: '2026-11-20',
    });

    // Request 1
    const res1 = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: payload,
    });
    expect(res1.status).toBe(201);
    const data1 = await res1.json();

    // Request 2 (Retry with exact same key and payload)
    const res2 = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        'Idempotency-Key': idempotencyKey,
      },
      body: payload,
    });
    expect(res2.status).toBe(201);
    expect(res2.headers.get('X-Idempotent-Replayed')).toBe('true');
    const data2 = await res2.json();
    expect(data2.order_id).toBe(data1.order_id);

    // Verify fund was only credited ONCE (+12M, not +24M!)
    const cash = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>();
    expect(cash.current_balance).toBe(25000000 + 12000000);
  });
});
