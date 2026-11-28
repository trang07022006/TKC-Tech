import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { createApp } from '../../src/server/app';

describe('Frontend-to-Backend Full Integration Test Suite', () => {
  let db: D1DatabaseLocal;
  let app: any;
  let adminToken: string;

  beforeEach(async () => {
    db = createTestDb();
    const appInstance = createApp(db);
    app = appInstance.app;

    // Initialize 3 admins
    await appInstance.authService.initializeDefaultAdmins({
      admin1: 'TkcTech@Admin1_2026',
      admin2: 'TkcTech@Admin2_2026',
      admin3: 'TkcTech@Admin3_2026',
    });

    // Seed master data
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
        (1, 'PIN-IP13', 'Pin iPhone 13', 2, 'Cái', 450000);

      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, voucher_date, created_by)
      VALUES (1, 'NK-001', 'IN_OPENING', '2026-11-01', 1);

      INSERT INTO inventory_ledger (id, voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty, ownership, quality_grade)
      VALUES (1, 1, '2026-11-01', 1, 'MAIN_STORE', 10, 2000000, 10, 'STORE', 'NEW');

      INSERT INTO devices (id, device_code, brand, model_name, imei1, ownership, status, unit_cost, current_location)
      VALUES 
        (1, 'DEV-TEST-01', 'Apple', 'iPhone 13', '359000000000001', 'STORE', 'IN_STOCK', 12000000, 'MAIN_STORE');

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES 
        (1, 'QUY_TIEN_MAT', 'Quỹ tiền mặt', 'CASH', 20000000),
        (2, 'NH_VIETCOMBANK', 'Vietcombank', 'BANK', 50000000);

      INSERT INTO accounting_periods (id, period_name, start_date, end_date, status)
      VALUES (3, '2026-11', '2026-11-01', '2026-11-30', 'OPEN');
    `);

    // Login as admin1
    const loginRes = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'admin1',
        password: 'TkcTech@Admin1_2026',
      }),
    });
    expect(loginRes.status).toBe(200);
    const loginData = await loginRes.json();
    adminToken = loginData.token;
  });

  it('Wires Sales: List orders, create deposit order, and deliver order', async () => {
    // 1. Get orders
    const getRes = await app.request('/api/v1/admin/orders', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(getRes.status).toBe(200);
    const getData = await getRes.json();
    expect(getData.success).toBe(true);

    // 2. Create deposit order
    const createRes = await app.request('/api/v1/admin/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        partner_id: 1,
        device_id: 1,
        sale_price: 15000000,
        order_type: 'DEPOSIT',
        deposit_amount: 3000000,
        payment_method: 'CASH',
        warranty_months: 12,
      }),
    });
    expect([200, 201]).toContain(createRes.status);
    const createData = await createRes.json();
    expect(createData.success).toBe(true);
    const orderId = createData.orderId || createData.order_id;
    expect(orderId).toBeDefined();

    // 3. Deliver order
    const deliverRes = await app.request(`/api/v1/admin/orders/${orderId}/deliver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        payment_method: 'CASH',
        cash_amount: 12000000,
      }),
    });
    expect(deliverRes.status).toBe(200);
    const deliverData = await deliverRes.json();
    expect(deliverData.success).toBe(true);
  });

  it('Wires Repairs: Create ticket, approve quote, issue parts, and deliver repair', async () => {
    // 1. Create ticket
    const ticketRes = await app.request('/api/v1/admin/repairs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        customer_id: 1,
        brand: 'Apple',
        model_name: 'iPhone 13',
        customer_reported_fault: 'Vỡ kính lưng',
        contact_phone: '0901234567',
      }),
    });
    expect([200, 201]).toContain(ticketRes.status);
    const ticketData = await ticketRes.json();
    expect(ticketData.success).toBe(true);
    const ticketId = ticketData.ticketId || ticketData.ticket_id;

    // 2. Create Quote
    const quoteRes = await app.request(`/api/v1/admin/repairs/${ticketId}/quotes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        estimated_fee: 800000,
        items_detail: [
          {
            service_name: 'Thay nắp lưng',
            quantity: 1,
            unit_price: 800000,
            warranty_months: 3,
          },
        ],
      }),
    });
    expect([200, 201]).toContain(quoteRes.status);

    // 3. Approve quote
    const approveRes = await app.request(`/api/v1/admin/repairs/${ticketId}/quotes/1/approve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        ticket_id: ticketId,
        channel: 'ZALO',
        note: 'Khách xác nhận qua Zalo',
      }),
    });
    expect(approveRes.status).toBe(200);

    // 4. Deliver repair
    const deliverRes = await app.request(`/api/v1/admin/repairs/${ticketId}/deliver`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        collected_fee: 800000,
        account_id: 1,
        warranty_months: 3,
      }),
    });
    expect(deliverRes.status).toBe(200);
  });

  it('Wires Warranties: Create intake claim and query claims list', async () => {
    // Seed an entitlement
    db.getRawDb().exec(`
      INSERT INTO warranty_entitlements (id, entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (1, 'BH-TEST-01', 1, 'Màn hình', '2026-11-01', '2027-11-01', '2027-11-01', 'ACTIVE', 'hash_warr_test');
    `);

    // 1. Create intake claim
    const claimRes = await app.request('/api/v1/admin/warranties/claims', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        entitlement_id: 1,
        received_date: '2026-11-16',
        reported_fault: 'Lỗi loa ngoài không phát âm thanh',
        contact_phone: '0909999888',
      }),
    });
    expect([200, 201]).toContain(claimRes.status);
    const claimData = await claimRes.json();
    expect(claimData.success).toBe(true);

    // 2. Query claims list
    const listRes = await app.request('/api/v1/admin/warranties/claims', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listRes.status).toBe(200);
    const listData = await listRes.json();
    expect(listData.claims.length).toBeGreaterThanOrEqual(1);
  });

  it('Wires Inventory: Query devices & items, and execute stock audit adjustment', async () => {
    // 1. Get devices
    const devRes = await app.request('/api/v1/admin/inventory/devices', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(devRes.status).toBe(200);

    // 2. Audit adjust item 1
    const adjustRes = await app.request('/api/v1/admin/inventory/audit-adjust', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        audit_date: '2026-11-16',
        item_id: 1,
        system_qty: 10,
        actual_qty: 8,
        reason: 'Hao hụt kiểm kê cuối tuần',
      }),
    });
    expect(adjustRes.status).toBe(200);
  });

  it('Wires Finance & Period Lock: Query PnL, NXT, lock and reopen period', async () => {
    // 1. Get PnL
    const pnlRes = await app.request('/api/v1/admin/finance/pnl', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(pnlRes.status).toBe(200);

    // 2. Get NXT
    const nxtRes = await app.request('/api/v1/admin/finance/nxt', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(nxtRes.status).toBe(200);

    // 3. Lock period
    const lockRes = await app.request('/api/v1/admin/finance/periods/lock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        period_name: '2026-11',
        start_date: '2026-11-01',
        end_date: '2026-11-30',
      }),
    });
    expect(lockRes.status).toBe(200);

    // 4. Reopen period
    const reopenRes = await app.request('/api/v1/admin/finance/periods/reopen', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        period_id: 3,
        reason: 'Điều chỉnh hóa đơn phát sinh trễ',
      }),
    });
    expect(reopenRes.status).toBe(200);
  });

  it('Wires Settings: Store settings, backup export, recovery drill and privacy evaluation', async () => {
    // 1. Store settings
    const storeRes = await app.request('/api/v1/admin/settings/store', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(storeRes.status).toBe(200);

    // 2. Backup export: GET plaintext is blocked (405); POST with passphrase returns encrypted package
    const blockedGet = await app.request('/api/v1/admin/settings/backup/export', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(blockedGet.status).toBe(405);

    const backupRes = await app.request('/api/v1/admin/settings/backup/export', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ passphrase: 'WiringTestBackupKey#2026' }),
    });
    expect(backupRes.status).toBe(200);
    const backupData = await backupRes.json();
    expect(backupData.format).toBe('TKC_ENCRYPTED_BACKUP_V1');
    expect(backupData.cipher).toBe('aes-256-gcm');
    expect(backupData.ciphertext).toBeDefined();
    expect(backupData.tables).toBeUndefined();

    // 3. Recovery drill
    const drillRes = await app.request('/api/v1/admin/settings/backup/drill', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(drillRes.status).toBe(200);
    const drillData = await drillRes.json();
    expect(drillData.isMatch).toBe(true);

    // 4. Privacy evaluation
    const privacyRes = await app.request('/api/v1/admin/settings/privacy/check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        partner_id: 1,
      }),
    });
    expect(privacyRes.status).toBe(200);
  });
});
