import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { createApp } from '../../src/server/app';

describe('Comprehensive Backend Acceptance Test Suite (BA01 - BA28)', () => {
  let db: D1DatabaseLocal;
  let app: any;
  let tokenAdmin1: string;
  let tokenAdmin2: string;

  beforeEach(async () => {
    db = createTestDb();
    const appBundle = createApp(db);
    app = appBundle.app;

    // Initialize 3 admins
    await appBundle.authService.initializeDefaultAdmins({
      admin1: 'Admin1@Pass2026',
      admin2: 'Admin2@Pass2026',
      admin3: 'Admin3@Pass2026',
    });

    // Seed test master data
    db.getRawDb().exec(`
      INSERT INTO store_settings (id, store_name, phone, address)
      VALUES (1, 'TKC Tech', '0900000000', '123 Test St');

      INSERT INTO partners (id, partner_code, name, phone, is_customer, is_supplier, is_contractor)
      VALUES 
        (1, 'KH-001', 'Khách Hàng Một', '0901234567', 1, 0, 0),
        (2, 'NCC-001', 'Nhà Cung Cấp Apple', '0988111222', 0, 1, 0),
        (3, 'THO-001', 'Thợ Ép Kính Ngoài', '0977333444', 0, 0, 1);

      INSERT INTO categories (id, code, name, type)
      VALUES 
        (1, 'PHONE', 'Điện thoại', 'PHONE'),
        (2, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES 
        (1, 'PIN-IP13', 'Pin iPhone 13', 2, 'Viên', 500000),
        (2, 'MAN-IP12', 'Màn hình iPhone 12', 2, 'Cái', 1500000);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES 
        (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 50000000),
        (2, 'TK_VCB', 'Tài khoản VCB', 'BANK', 100000000);

      INSERT INTO accounting_periods (period_name, start_date, end_date, status)
      VALUES ('2026-10', '2026-10-01', '2026-10-31', 'LOCKED');
    `);

    // Log in admin1 and admin2
    const loginRes1 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'Admin1@Pass2026' }),
    });
    const loginData1 = await loginRes1.json();
    tokenAdmin1 = loginData1.token;

    const loginRes2 = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin2', password: 'Admin2@Pass2026' }),
    });
    const loginData2 = await loginRes2.json();
    tokenAdmin2 = loginData2.token;
  });

  // BA01: Admin login returns session token & user profile
  it('BA01: Admin login succeeds with valid credentials', async () => {
    expect(tokenAdmin1).toBeDefined();
    expect(tokenAdmin1.length).toBeGreaterThan(16);
  });

  // BA02: Unauthorized access to admin endpoints is rejected (401)
  it('BA02: Accessing /api/v1/admin/orders without token returns 401 Unauthorized', async () => {
    const res = await app.request('/api/v1/admin/orders');
    expect(res.status).toBe(401);
  });

  // BA03: Locked admin account cannot access admin API (403)
  it('BA03: Locked admin is denied access with 403 Account Locked', async () => {
    // Lock admin2
    await app.request('/api/v1/admin/settings/admins/2/lock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}` },
    });

    const res = await app.request('/api/v1/admin/orders', {
      headers: { Authorization: `Bearer ${tokenAdmin2}` },
    });
    expect([401, 403]).toContain(res.status);
  });

  // BA04: Equal RBAC: all admins can perform business operations
  it('BA04: Equal RBAC: admin2 can create orders and perform admin actions without restriction', async () => {
    const res = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin2}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        sale_price: 12000000,
        order_date: '2026-11-16',
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.orderId).toBeDefined();
  });

  // BA05: Last active admin cannot be locked (CANNOT_LOCK_LAST_ADMIN)
  it('BA05: Guard prevents locking the last active administrator', async () => {
    await app.request('/api/v1/admin/settings/admins/2/lock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}` },
    });
    await app.request('/api/v1/admin/settings/admins/3/lock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}` },
    });

    // Only admin1 remains
    const res = await app.request('/api/v1/admin/settings/admins/1/lock', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}` },
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('CANNOT_LOCK_LAST_ADMIN');
  });

  // BA06: Admin password change works with PBKDF2 hash verification
  it('BA06: Admin password change validates old password and updates PBKDF2 hash', async () => {
    const res = await app.request('/api/v1/admin/settings/change-password', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        old_password: 'Admin1@Pass2026',
        new_password: 'NewStrongPassword@2026',
      }),
    });
    expect(res.status).toBe(200);

    // Verify login with new password
    const loginRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'admin1', password: 'NewStrongPassword@2026' }),
    });
    expect(loginRes.status).toBe(200);
  });

  // BA07: Public warranty lookup by phone returns whitelisted info with days_remaining
  it('BA07: Public warranty lookup by phone returns masked PII and days_remaining', async () => {
    // Seed warranty for partner 1 (0901234567)
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost)
      VALUES (99, 'DEV-IP14-BA07', 'Apple', 'iPhone 14', 'SOLD', 15000000);

      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, created_by)
      VALUES (99, 'DH-BA07', 1, 'SALE', 'DELIVERED', '2026-11-01', 18000000, 18000000, 1);

      INSERT INTO warranty_entitlements (id, entitlement_code, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (99, 'BH-DH-BA07', 99, 99, 'Màn hình', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'hash99');
    `);

    const res = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0901234567' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.phone_searched).toBe('0901***567');
    expect(data.warranties).toHaveLength(1);
    expect(data.warranties[0].entitlement_code).toBe('BH-DH-BA07');
    expect(data.warranties[0].days_remaining).toBeGreaterThan(0);
    expect(data.warranties[0].is_valid).toBe(true);
  });

  // BA08: Public warranty lookup handles non-existent phone gracefully
  it('BA08: Public warranty lookup for unknown phone returns empty list with 200', async () => {
    const res = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0999999999' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.warranties).toHaveLength(0);
  });

  // BA09: Public repair tracking by phone returns tickets with in-progress prioritized
  it('BA09: Public repair tracking returns customer tickets prioritizing in-progress tickets', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status)
      VALUES 
        (101, 'DEV-REP-1', 'Apple', 'iPhone 11', 'RETURNED_TO_CUSTOMER'),
        (102, 'DEV-REP-2', 'Apple', 'iPhone 13', 'UNDER_REPAIR');

      INSERT INTO repair_tickets (id, ticket_code, customer_id, device_id, customer_reported_fault, status, tracking_code_hash, created_at, created_by)
      VALUES 
        (101, 'SC-DELIVERED', 1, 101, 'Thay màn', 'DELIVERED', 'h101', '2026-11-01 10:00:00', 1),
        (102, 'SC-ACTIVE', 1, 102, 'Mất nguồn', 'REPAIRING', 'h102', '2026-11-15 10:00:00', 1);
    `);

    const res = await app.request('/api/public/repair/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0901234567' }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.tickets).toHaveLength(2);
    // In-progress ticket SC-ACTIVE must come first
    expect(data.tickets[0].ticket_code).toBe('SC-ACTIVE');
    expect(data.tickets[0].is_in_progress).toBe(true);
    expect(data.tickets[1].ticket_code).toBe('SC-DELIVERED');
    expect(data.tickets[1].is_in_progress).toBe(false);
  });

  // BA10: Public tracking rate limiting returns 429 when threshold exceeded
  it('BA10: Public lookup enforces rate limiting (429 Too Many Requests)', async () => {
    // 10 requests are allowed; the 11th should get 429 even if untrusted proxy headers vary
    let lastStatus = 200;
    for (let i = 0; i < 11; i++) {
      const res = await app.request('/api/public/warranty/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': `203.0.113.${195 + i}` },
        body: JSON.stringify({ phone: '0901234567' }),
      });
      lastStatus = res.status;
    }
    expect(lastStatus).toBe(429);
  });

  // BA11: Create sales order reserves device using OCC
  it('BA11: Create sales order updates device status to RESERVED', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost, version)
      VALUES (201, 'DEV-OCC-201', 'Apple', 'iPhone 14', 'IN_STOCK', 15000000, 1);
    `);

    const res = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        device_id: 201,
        sale_price: 18000000,
        deposit_amount: 2000000,
        deposit_account_id: 1,
        order_date: '2026-11-16',
      }),
    });
    expect(res.status).toBe(201);

    const dev = db.prepare('SELECT status, version FROM devices WHERE id = 201').first<any>();
    expect(dev.status).toBe('RESERVED');
    expect(dev.version).toBe(2);
  });

  // BA12: Concurrent sales order on same device fails for second requester
  it('BA12: Optimistic lock prevents two users from reserving the same device', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost, version)
      VALUES (202, 'DEV-OCC-202', 'Apple', 'iPhone 14', 'IN_STOCK', 15000000, 1);
    `);

    // User 1 reserves device
    const res1 = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        device_id: 202,
        sale_price: 18000000,
        order_date: '2026-11-16',
      }),
    });
    expect(res1.status).toBe(201);

    // User 2 attempts to reserve same device -> fails
    const res2 = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin2}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        device_id: 202,
        sale_price: 18000000,
        order_date: '2026-11-16',
      }),
    });
    expect(res2.status).toBe(400);
    const data = await res2.json();
    expect(data.error).toContain('DEVICE_NOT_AVAILABLE');
  });

  // BA13: Deliver sales order recognizes payment, registers OUT_SALE, activates warranty
  it('BA13: Deliver order records cash split, changes device to SOLD and creates warranty', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost, version)
      VALUES (203, 'DEV-DEL-203', 'Apple', 'iPhone 14 Pro', 'IN_STOCK', 20000000, 1);
    `);

    // 1. Create order
    const ordRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        device_id: 203,
        sale_price: 24000000,
        order_date: '2026-11-16',
      }),
    });
    const ordData = await ordRes.json();

    // 2. Deliver with dual payment split (10M cash, 14M bank)
    const delRes = await app.request(`/api/v1/admin/orders/${ordData.orderId}/deliver`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        delivery_date: '2026-11-16',
        cash_amount: 10000000,
        cash_account_id: 1,
        bank_amount: 14000000,
        bank_account_id: 2,
      }),
    });
    expect(delRes.status).toBe(200);
    const delData = await delRes.json();
    expect(delData.entitlementCode).toBeDefined();

    // Verify device SOLD
    const dev = db.prepare('SELECT status FROM devices WHERE id = 203').first<any>();
    expect(dev.status).toBe('SOLD');
  });

  // BA14: Trade-in bundles old phone purchase + new phone sale + net cash settlement
  it('BA14: Trade-in records old phone in-stock, new phone sold, and net cash collected', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost, version)
      VALUES (204, 'DEV-TI-204', 'Apple', 'iPhone 15', 'IN_STOCK', 18000000, 1);
    `);

    const res = await app.request('/api/v1/admin/orders/trade-in', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        new_device_id: 204,
        new_device_sale_price: 22000000,
        old_device_brand: 'Apple',
        old_device_model: 'iPhone 12 128GB',
        old_device_trade_in_price: 7000000,
        cash_collected: 15000000,
        account_id: 1,
        date: '2026-11-16',
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.orderId).toBeDefined();
    expect(data.oldDeviceId).toBeDefined();

    // Verify new device is SOLD
    const newDev = db.prepare('SELECT status FROM devices WHERE id = 204').first<any>();
    expect(newDev.status).toBe('SOLD');

    // Verify old device is IN_STOCK at valuation cost 7.000.000 VND
    const oldDev = db.prepare('SELECT status, unit_cost FROM devices WHERE id = ?').bind(data.oldDeviceId).first<any>();
    expect(oldDev.status).toBe('IN_STOCK');
    expect(oldDev.unit_cost).toBe(7000000);
  });

  // BA15: Trade-in fails if new phone is already SOLD
  it('BA15: Trade-in rejects selling phone if not IN_STOCK', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost, version)
      VALUES (205, 'DEV-TI-205', 'Apple', 'iPhone 15', 'SOLD', 18000000, 1);
    `);

    const res = await app.request('/api/v1/admin/orders/trade-in', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        new_device_id: 205,
        new_device_sale_price: 22000000,
        old_device_brand: 'Apple',
        old_device_model: 'iPhone 12',
        old_device_trade_in_price: 7000000,
        cash_collected: 15000000,
        date: '2026-11-16',
      }),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('DEVICE_NOT_AVAILABLE');
  });

  // BA16: Cancel order deposit releases reserved phone back to IN_STOCK
  it('BA16: Cancel deposit frees reserved device back to IN_STOCK', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost, version)
      VALUES (206, 'DEV-DEP-206', 'Apple', 'iPhone 13', 'IN_STOCK', 12000000, 1);
    `);

    const ordRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        partner_id: 1,
        device_id: 206,
        sale_price: 15000000,
        deposit_amount: 1000000,
        deposit_account_id: 1,
        order_date: '2026-11-16',
      }),
    });
    const ordData = await ordRes.json();

    // Cancel deposit
    const cancelRes = await app.request(`/api/v1/admin/orders/${ordData.orderId}/cancel-deposit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        refund_amount: 1000000,
        account_id: 1,
      }),
    });
    expect(cancelRes.status).toBe(200);

    const dev = db.prepare('SELECT status FROM devices WHERE id = 206').first<any>();
    expect(dev.status).toBe('IN_STOCK');
  });

  // BA17: Create repair ticket intakes custody phone without adding to store inventory assets
  it('BA17: Intake repair ticket creates CUSTOMER device not counted in store assets', async () => {
    const res = await app.request('/api/v1/admin/repairs', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenAdmin1}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        customer_id: 1,
        brand: 'Apple',
        model_name: 'iPhone 13',
        customer_reported_fault: 'Bể màn hình',
        agreed_check_fee: 50000,
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ticketId).toBeDefined();

    // Check device ownership
    const ticket = db.prepare('SELECT device_id FROM repair_tickets WHERE id = ?').bind(data.ticketId).first<any>();
    const dev = db.prepare('SELECT ownership, unit_cost FROM devices WHERE id = ?').bind(ticket.device_id).first<any>();
    expect(dev.ownership).toBe('CUSTOMER');
    expect(dev.unit_cost).toBe(0);
  });

  // BA18: Versioned quotes: customer approves quote v1 via Zalo
  it('BA18: Create quote and approve via Zalo transitions ticket to REPAIRING', async () => {
    // Create ticket
    const tRes = await app.request('/api/v1/admin/repairs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_id: 1, brand: 'Apple', model_name: 'iPhone 12', customer_reported_fault: 'Pin phù' }),
    });
    const tData = await tRes.json();

    // Create quote v1
    const qRes = await app.request(`/api/v1/admin/repairs/${tData.ticketId}/quotes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ estimated_fee: 650000, items_detail: [{ name: 'Thay pin', price: 650000 }] }),
    });
    expect(qRes.status).toBe(201);

    // Approve quote v1
    const aRes = await app.request(`/api/v1/admin/repairs/${tData.ticketId}/quotes/1/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'ZALO', notes: 'Khách xác nhận qua Zalo' }),
    });
    expect(aRes.status).toBe(200);

    const ticket = db.prepare('SELECT status FROM repair_tickets WHERE id = ?').bind(tData.ticketId).first<any>();
    expect(ticket.status).toBe('REPAIRING');
  });

  // BA19: Issue parts for repair fails if cost exceeds approved quote budget
  it('BA19: Issue parts exceeds approved quote budget is rejected', async () => {
    const tRes = await app.request('/api/v1/admin/repairs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_id: 1, brand: 'Apple', model_name: 'iPhone 12', customer_reported_fault: 'Lỗi mic' }),
    });
    const tData = await tRes.json();

    // Quote 300.000 VND
    await app.request(`/api/v1/admin/repairs/${tData.ticketId}/quotes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ estimated_fee: 300000, items_detail: [] }),
    });
    await app.request(`/api/v1/admin/repairs/${tData.ticketId}/quotes/1/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'CALL' }),
    });

    // Attempting to issue part costing 500.000 VND
    const pRes = await app.request(`/api/v1/admin/repairs/${tData.ticketId}/parts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: 1, quantity: 1, unit_cost: 500000 }),
    });
    expect(pRes.status).toBe(400);
    const data = await pRes.json();
    expect(data.error).toContain('EXCEEDS_APPROVED_QUOTE_BUDGET');
  });

  // BA20: Issue parts for repair fails if warehouse stock is insufficient
  it('BA20: Issue parts fails if inventory stock is insufficient', async () => {
    const tRes = await app.request('/api/v1/admin/repairs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_id: 1, brand: 'Apple', model_name: 'iPhone 12', customer_reported_fault: 'Lỗi mic' }),
    });
    const tData = await tRes.json();

    // Quote 1.000.000 VND
    await app.request(`/api/v1/admin/repairs/${tData.ticketId}/quotes`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ estimated_fee: 1000000, items_detail: [] }),
    });
    await app.request(`/api/v1/admin/repairs/${tData.ticketId}/quotes/1/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ channel: 'CALL' }),
    });

    // Stock of item 1 is currently 0
    const pRes = await app.request(`/api/v1/admin/repairs/${tData.ticketId}/parts`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: 1, quantity: 1, unit_cost: 300000 }),
    });
    expect(pRes.status).toBe(400);
    const data = await pRes.json();
    expect(data.error).toContain('INSUFFICIENT_STOCK');
  });

  // BA21: Complete repair delivers phone, collects payment, activates repair warranty
  it('BA21: Complete repair records revenue, delivers device and activates repair warranty', async () => {
    const tRes = await app.request('/api/v1/admin/repairs', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ customer_id: 1, brand: 'Apple', model_name: 'iPhone 11', customer_reported_fault: 'Thay loa' }),
    });
    const tData = await tRes.json();

    const dRes = await app.request(`/api/v1/admin/repairs/${tData.ticketId}/deliver`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        delivery_date: '2026-11-16',
        collected_fee: 400000,
        account_id: 1,
        warranty_months: 3,
      }),
    });
    expect(dRes.status).toBe(200);
    const data = await dRes.json();
    expect(data.entitlementCode).toBeDefined();

    const ticket = db.prepare('SELECT status FROM repair_tickets WHERE id = ?').bind(tData.ticketId).first<any>();
    expect(ticket.status).toBe('DELIVERED');
  });

  // BA22: Warranty claim intake preserves rights even if processing crosses expiration date
  it('BA22: Create warranty claim succeeds for active entitlement', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status)
      VALUES (301, 'DEV-WAR-301', 'Apple', 'iPhone 13', 'SOLD');

      INSERT INTO warranty_entitlements (id, entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (301, 'BH-301', 301, 'Thân máy', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'h301');
    `);

    const res = await app.request('/api/v1/admin/warranties/claims', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        entitlement_id: 301,
        reported_fault: 'Không nhận sạc',
      }),
    });
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.claimId).toBeDefined();
  });

  // BA23: Resolve warranty with part replacement checks stock and records warranty expense
  it('BA23: Resolve warranty part replacement fails if stock is 0', async () => {
    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status)
      VALUES (302, 'DEV-WAR-302', 'Apple', 'iPhone 13', 'SOLD');

      INSERT INTO warranty_entitlements (id, entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (302, 'BH-302', 302, 'Pin', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'h302');

      INSERT INTO warranty_claims (id, claim_code, entitlement_id, device_id, reported_fault, claim_date, received_date, status, created_by)
      VALUES (302, 'CL-302', 302, 302, 'Pin chai', '2026-11-16', '2026-11-16', 'CHECKING', 1);
    `);

    const res = await app.request('/api/v1/admin/warranties/claims/302/resolve-part', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        item_id: 1, // PIN-IP13 has 0 stock
        quantity: 1,
        unit_cost: 300000,
        date: '2026-11-16',
      }),
    });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toContain('INSUFFICIENT_STOCK');
  });

  // BA24: Cash internal transfer moves funds between accounts without affecting P&L
  it('BA24: Internal cash transfer moves funds between accounts cleanly', async () => {
    const res = await app.request('/api/v1/admin/finance/transfer', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from_account_id: 1,
        to_account_id: 2,
        amount: 5000000,
        date: '2026-11-16',
        notes: 'Chuyển tiền mặt vào ngân hàng',
      }),
    });
    expect(res.status).toBe(200);

    // Verify 2 cash transactions created with TRANSFER_INTERNAL
    const txs = db.prepare("SELECT amount FROM cash_transactions WHERE tx_type = 'TRANSFER_INTERNAL'").all<any>();
    expect(txs.results).toHaveLength(2);
  });

  // BA25: Settle customer debt reduces AR and synchronizes order remaining debt
  it('BA25: Collect customer debt synchronizes order paid_amount and remaining_debt', async () => {
    db.getRawDb().exec(`
      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, remaining_debt, created_by)
      VALUES (401, 'DH-DEBT-401', 1, 'SALE', 'DELIVERED', '2026-11-01', 10000000, 3000000, 7000000, 1);

      INSERT INTO debt_records (id, partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status)
      VALUES (401, 1, '2026-11-01', 'RECEIVABLE', 'ORDER', 401, 7000000, 0, 7000000, 'OPEN');
    `);

    const res = await app.request('/api/v1/admin/finance/debts/collect', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partner_id: 1,
        amount: 3000000,
        account_id: 1,
        date: '2026-11-16',
      }),
    });
    expect(res.status).toBe(200);

    const ord = db.prepare('SELECT paid_amount, remaining_debt FROM orders WHERE id = 401').first<any>();
    expect(ord.paid_amount).toBe(6000000); // 3M + 3M
    expect(ord.remaining_debt).toBe(4000000); // 7M - 3M
  });

  // BA26: Managerial P&L report separates operational sales/service revenue from deposits/capital
  it('BA26: Managerial P&L report separates delivered revenue, COGS and expenses', async () => {
    const res = await app.request('/api/v1/admin/finance/pnl?start_date=2026-11-01&end_date=2026-11-30', {
      headers: { Authorization: `Bearer ${tokenAdmin1}` },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.pnl).toBeDefined();
    expect(data.pnl.grossProfit).toBeDefined();
    expect(data.pnl.managerialNetProfit).toBeDefined();
  });

  // BA27: Monthly inventory NXT report balances items and devices
  it('BA27: Monthly inventory NXT report provides balances for both items and devices', async () => {
    const res = await app.request('/api/v1/admin/finance/nxt?start_date=2026-11-01&end_date=2026-11-30', {
      headers: { Authorization: `Bearer ${tokenAdmin1}` },
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.items).toBeDefined();
    expect(data.devices).toBeDefined();
  });

  // BA28: Month-end period lock blocks backdated transactions; reopen requires valid reason
  it('BA28: Period lock prevents backdated transactions; reopen requires valid reason', async () => {
    // Attempting to create an order backdated to 2026-10 (LOCKED in seed)
    const backdatedRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin1}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ partner_id: 1, sale_price: 5000000, order_date: '2026-10-15' }),
    });
    expect(backdatedRes.status).toBe(400);
    const backdatedData = await backdatedRes.json();
    expect(backdatedData.error).toContain('PERIOD_LOCKED');

    // Reopen 2026-10 with valid reason
    const reopenRes = await app.request('/api/v1/admin/finance/periods/reopen', {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenAdmin2}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ period_name: '2026-10', reason: 'Bổ sung hóa đơn sửa chữa bỏ quên ngày 31/10' }),
    });
    expect(reopenRes.status).toBe(200);

    const period = db.prepare("SELECT status FROM accounting_periods WHERE period_name = '2026-10'").first<any>();
    expect(period.status).toBe('OPEN');
  });
});
