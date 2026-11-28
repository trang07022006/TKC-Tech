import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { createApp } from '../../src/server/app';
import { InventoryService } from '../../src/server/services/inventory_service';
import { SalesService } from '../../src/server/services/sales_service';
import { RepairService } from '../../src/server/services/repair_service';
import { ReportService } from '../../src/server/services/report_service';
import { resetRateLimits } from '../../src/server/routes/public_routes';
import {
  authApi,
  salesApi,
  inventoryApi,
  repairApi,
  warrantyApi,
  financeApi,
  settingsApi,
  apiFetch,
} from '../../src/client/api';

describe('Real Client API Contracts, Money Invariants & Warranty Edge Cases (N01-N13, F01-F11)', () => {
  let db: ReturnType<typeof createTestDb>;
  let app: any;
  let inv: InventoryService;
  let sales: SalesService;
  let repairs: RepairService;
  let reports: ReportService;
  let storage: Map<string, string>;

  beforeEach(async () => {
    db = createTestDb();
    const created = createApp(db);
    app = created.app;
    await created.authService.initializeDefaultAdmins({
      admin1: 'TestAdmin1Pass#2026',
      admin2: 'TestAdmin2Pass#2026',
      admin3: 'TestAdmin3Pass#2026',
    });
    db.getRawDb().exec(`
      INSERT INTO partners(id,partner_code,name,phone,is_customer,is_supplier)
        VALUES(1,'REVIEW-C','Review Customer','0900000001',1,0),(2,'REVIEW-S','Review Supplier','0900000002',0,1);
      INSERT INTO categories(id,code,name,type) VALUES(1,'REVIEW-PART','Part','PART');
      INSERT INTO items(id,item_code,name,category_id,unit,standard_price)
        VALUES(1,'REVIEW-PART-1','Review Part',1,'piece',100000);
      INSERT INTO cash_accounts(id,account_code,account_name,account_type,current_balance)
        VALUES(1,'REVIEW-CASH','Cash','CASH',0),(2,'REVIEW-BANK','Bank','BANK',0);
      INSERT INTO store_settings(id,store_name,phone,address) VALUES(1,'Review shop','0900000000','Review address');
    `);
    inv = new InventoryService(db);
    sales = new SalesService(db);
    repairs = new RepairService(db);
    reports = new ReportService(db);

    storage = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    vi.stubGlobal('fetch', (url: string, init?: RequestInit) => app.request(url, init));

    const login = await created.authService.login('admin1', 'TestAdmin1Pass#2026');
    storage.set('tkc_token', login.token);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    resetRateLimits();
    db.close();
  });

  async function phone() {
    await inv.recordOpeningBalance({
      voucher_code: 'REVIEW-OPEN',
      voucher_date: '2026-11-01',
      userId: 1,
      devices: [{ device_code: 'REVIEW-PHONE', brand: 'Apple', model_name: 'Review Phone', unit_cost: 16000000 }],
    });
    return db.prepare("SELECT id FROM devices WHERE device_code='REVIEW-PHONE'").first<any>()!.id;
  }

  async function deliveredOrder() {
    const deviceId = await phone();
    const order = await sales.createSalesOrder({
      order_code: 'REVIEW-ORDER',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-15',
      deviceId,
      sale_price: 20000000,
      warranty_months: 12,
    });
    const delivered = await sales.deliverOrder({ orderId: order.orderId, userId: 1, deliveryDate: '2026-11-15' });
    return { ...order, ...delivered };
  }

  async function ticket() {
    const t = await repairs.createRepairTicket({
      ticket_code: 'REVIEW-TICKET',
      customer_id: 1,
      userId: 1,
      brand: 'Apple',
      model_name: 'Customer Phone',
      customer_reported_fault: 'Review fault',
    });
    await repairs.createQuote({
      ticketId: t.ticketId,
      quoteDate: '2026-11-15',
      itemsDetailJson: '[]',
      estimatedFee: 1000000,
    });
    await repairs.approveQuote({ ticketId: t.ticketId, version: 1, userId: 1, channel: 'COUNTER' });
    return t.ticketId;
  }

  it('N01 + F01: unauthenticated client does NOT silently auto-login; server logout revokes token', async () => {
    const oldToken = storage.get('tkc_token')!;
    // Logout revokes token on server
    await authApi.logout();
    // Using the revoked token must fail with 401
    storage.set('tkc_token', oldToken);
    await expect(salesApi.getOrders()).rejects.toThrow();

    // Clearing storage must NOT auto-login
    storage.clear();
    await expect(salesApi.getOrders()).rejects.toThrow();
    expect(storage.has('tkc_token')).toBe(false);
  });

  it('N02: exact sales form payload creates the requested order', async () => {
    const deviceId = await phone();
    const res = await salesApi.createOrder({
      customer_id: 1,
      order_type: 'SALE',
      lines: [{ device_id: deviceId, quantity: 1, unit_price: 20000000, warranty_months: 6 }],
      payment_method: 'CASH',
      cash_amount: 20000000,
      bank_amount: 0,
    });
    expect(res.success).toBe(true);
    expect(res.order_id).toBeGreaterThan(0);
    expect(db.prepare('SELECT COUNT(*) n FROM orders').first<any>()!.n).toBe(1);
  });

  it('N03: purchase via real client helper increases stock', async () => {
    const res = await inventoryApi.recordPurchase({
      supplier_id: 2,
      receipt_date: '2026-11-15',
      total_amount: 500000,
      paid_amount: 0,
      payment_method: 'DEBT',
      items: [{ item_id: 1, quantity: 5, unit_cost: 100000 }],
    });
    expect(res.success).toBe(true);
    expect((await inv.getPartStockBalance(1)).totalQty).toBe(5);
  });

  it('N04: repair intake preserves submitted device, fault, condition, promise date, and contact_phone', async () => {
    const result = await repairApi.createTicket({
      customer_id: 1,
      contact_phone: '0987654321',
      brand: 'Apple',
      model_name: 'Review Intake',
      imei: '358888888888881',
      physical_condition: 'Vỡ kính',
      reported_fault: 'Không lên nguồn',
      estimated_completion_date: '2026-11-20',
    });

    const raw = db
      .prepare('SELECT t.customer_reported_fault, t.received_condition, t.promise_date, d.imei1 FROM repair_tickets t JOIN devices d ON d.id=t.device_id')
      .first<any>();
    const listed = await repairApi.getTickets();

    expect(raw).toEqual({
      customer_reported_fault: 'Không lên nguồn',
      received_condition: 'Vỡ kính',
      promise_date: '2026-11-20',
      imei1: '358888888888881',
    });
    expect(listed.tickets[0].contact_phone).toBe('0987654321');
    // Original customer partner phone must NOT be overwritten!
    expect(listed.tickets[0].customer_phone).toBe('0900000001');
    expect(result.ticket_id).toBeGreaterThan(0);
    expect(typeof result.ticket_code).toBe('string');
    expect(typeof result.tracking_token).toBe('string');
  });

  it('N05 + F11: warranty claim retains callback phone, returns UI fields, and persists note updates with audit log', async () => {
    await deliveredOrder();
    const entitlement = db.prepare('SELECT id FROM warranty_entitlements').first<any>()!.id;
    const result = await warrantyApi.createClaim({
      entitlement_id: entitlement,
      received_date: '2026-11-18',
      reported_fault: 'Pin lỗi',
      contact_phone: '0987654321',
    });
    expect(typeof result.claim_code).toBe('string');
    expect(typeof result.tracking_token).toBe('string');

    const rows = await warrantyApi.getClaims();
    expect(rows.claims[0].contact_phone).toBe('0987654321');
    expect(rows.claims[0].customer_phone).toBe('0900000001');

    // F11: update claim resolution notes and verify persisted in DB + audit log
    const updated = await warrantyApi.updateClaim(result.claim_id, {
      notes: 'Đã kiểm tra IC nguồn và chờ thay cell pin',
      status: 'PROCESSING',
    });
    expect(updated.success).toBe(true);
    const persisted = db.prepare('SELECT notes, status FROM warranty_claims WHERE id = ?').bind(result.claim_id).first<any>();
    expect(persisted).toEqual({
      notes: 'Đã kiểm tra IC nguồn và chờ thay cell pin',
      status: 'PROCESSING',
    });
    const audit = db
      .prepare("SELECT action FROM audit_logs WHERE entity_type='warranty_claims' AND action='UPDATE_WARRANTY_CLAIM'")
      .first<any>();
    expect(audit?.action).toBe('UPDATE_WARRANTY_CLAIM');
  });

  it('N06: repair parts client calls existing /repairs/:id/parts endpoint', async () => {
    const ticketId = await ticket();
    await inv.recordOpeningBalance({
      voucher_code: 'REVIEW-PART-OPEN',
      voucher_date: '2026-11-01',
      userId: 1,
      parts: [{ item_id: 1, quantity: 2, unit_cost: 100000 }],
    });
    const res = await repairApi.issueParts({ ticket_id: ticketId, item_id: 1, quantity: 1 });
    expect(res.success).toBe(true);
    expect((await inv.getPartStockBalance(1)).totalQty).toBe(1);
  });

  it('N07: internal transfer decreases source cash and preserves total funds', async () => {
    db.getRawDb().exec(
      "INSERT INTO cash_transactions(tx_code,tx_type,account_id,amount,direction,tx_date,status,created_by) VALUES('REVIEW-FUND','IN_CAPITAL',1,500000,'IN','2026-11-01','RECONCILED',1)"
    );
    await financeApi.transferFunds({ from_account_id: 1, to_account_id: 2, amount: 200000 });
    const { accounts } = await financeApi.getAccounts();
    expect(accounts.map((a) => ({ id: a.id, calculated_balance: a.calculated_balance }))).toEqual([
      { id: 1, calculated_balance: 300000 },
      { id: 2, calculated_balance: 200000 },
    ]);
  });

  it('N08: collecting full debt preserves recognized sales revenue and gross profit', async () => {
    await deliveredOrder();
    const before = await reports.generateFinancialPnLReport('2026-11-01', '2026-11-30');
    await reports.collectCustomerDebt({ partnerId: 1, accountId: 1, amount: 20000000, date: '2026-11-15', userId: 1 });
    const after = await reports.generateFinancialPnLReport('2026-11-01', '2026-11-30');
    expect({
      beforeGrossProfit: before.grossProfit,
      afterGrossProfit: after.grossProfit,
      orderStatus: db.prepare('SELECT status FROM orders').first<any>()!.status,
    }).toEqual({
      beforeGrossProfit: 4000000,
      afterGrossProfit: 4000000,
      orderStatus: 'PAID',
    });
  });

  it('N09: monthly inventory contract returns nested report and requested date range', async () => {
    await phone();
    const result: any = await financeApi.getNXT('2026-11-01', '2026-11-30');
    expect({
      hasNxt: !!result.nxt,
      startDate: result.startDate,
      endDate: result.endDate,
    }).toEqual({
      hasNxt: true,
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    });
  });

  it('N10: retrying transfer with same Idempotency-Key does not duplicate money movement; mismatched payload returns 409', async () => {
    const time = vi.spyOn(Date, 'now');
    const options = {
      method: 'POST',
      headers: { 'Idempotency-Key': 'review-same-key' },
      body: JSON.stringify({ from_account_id: 1, to_account_id: 2, amount: 200000, date: '2026-11-15' }),
    };
    time.mockReturnValue(1794740000001);
    await apiFetch('/api/v1/admin/finance/transfer', options);
    time.mockReturnValue(1794740000002);
    await apiFetch('/api/v1/admin/finance/transfer', options);

    expect(db.prepare("SELECT COUNT(*) n FROM cash_transactions WHERE tx_type='TRANSFER_INTERNAL'").first<any>()!.n).toBe(2);

    // Same key with different payload -> 409 Conflict
    await expect(
      apiFetch('/api/v1/admin/finance/transfer', {
        method: 'POST',
        headers: { 'Idempotency-Key': 'review-same-key' },
        body: JSON.stringify({ from_account_id: 1, to_account_id: 2, amount: 300000, date: '2026-11-15' }),
      })
    ).rejects.toMatchObject({ status: 409 });
  });

  it('N11: privacy check endpoint calls evaluatePartner cleanly', async () => {
    const result = await apiFetch('/api/v1/admin/settings/privacy/check', {
      method: 'POST',
      body: JSON.stringify({ partner_id: 1 }),
    });
    expect(result.success).toBe(true);
    expect(typeof result.isEligible).toBe('boolean');
  });

  it('N12: repair bank payment posts to bank account (id=2), not default cash (id=1)', async () => {
    const ticketId = await ticket();
    await repairApi.deliverRepair(ticketId, {
      final_amount: 1000000,
      payment_method: 'BANK_TRANSFER',
      cash_amount: 0,
      bank_amount: 1000000,
      warranty_months: 3,
    });
    expect(db.prepare("SELECT account_id, amount FROM cash_transactions WHERE tx_type='IN_REPAIR'").first<any>()).toEqual({
      account_id: 2,
      amount: 1000000,
    });
  });

  it('N13: settings client persists and reads back store settings', async () => {
    const res = await settingsApi.updateStore({
      name: 'Review Updated',
      tagline: 'Review Tagline',
      phone: '0900000000',
      address: 'Review address',
      bank_name: 'Review Bank',
      bank_account_no: '0000',
      bank_account_name: 'Review Holder',
    });
    expect(res.success).toBe(true);
    expect(db.prepare('SELECT store_name FROM store_settings WHERE id=1').first<any>()!.store_name).toBe('Review Updated');

    const fetched = await settingsApi.getStore();
    expect(fetched.store.name).toBe('Review Updated');
    expect(fetched.store.bank_name).toBe('Review Bank');
  });

  it('F10: warranty clock checks future start_date, SUSPENDED distinction, and expired QR token consistency', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-16T12:00:00+07:00'));

    const delivered = await deliveredOrder(); // 12 months from 2026-11-15 -> ends 2027-11-15

    // 1. Future start date must NOT be reported as active ("Còn hiệu lực")
    db.getRawDb().prepare("UPDATE warranty_entitlements SET start_date='2026-12-01'").run();
    resetRateLimits();
    const futureRes = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0900000001' }),
    });
    const futureJson = await futureRes.json();
    expect(futureJson.warranties[0].is_valid).toBe(false);
    expect(futureJson.warranties[0].status_label).toBe('Chưa đến ngày hiệu lực');

    // 2. SUSPENDED must NOT set is_valid = true; marks is_claim_protected = true
    db.getRawDb().prepare("UPDATE warranty_entitlements SET status='SUSPENDED', start_date='2026-11-15'").run();
    resetRateLimits();
    const suspRes = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0900000001' }),
    });
    const suspJson = await suspRes.json();
    expect(suspJson.warranties[0].is_valid).toBe(false);
    expect(suspJson.warranties[0].is_claim_protected).toBe(true);
    expect(suspJson.warranties[0].status_label).toContain('tạm dừng');

    // 3. Expired warranty via BOTH phone AND QR token returns 200 with "Hết hạn bảo hành" (NOT 410)
    db.getRawDb().prepare("UPDATE warranty_entitlements SET status='ACTIVE'").run();
    vi.setSystemTime(new Date('2027-11-16T00:30:00+07:00'));
    resetRateLimits();
    const expiredPhoneRes = await app.request('/api/public/warranty/phone', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0900000001' }),
    });
    const expiredPhoneJson = await expiredPhoneRes.json();
    expect(expiredPhoneRes.status).toBe(200);
    expect(expiredPhoneJson.warranties[0].is_valid).toBe(false);
    expect(expiredPhoneJson.warranties[0].status_label).toBe('Hết hạn bảo hành');

    const expiredTokenRes = await app.request(`/api/public/track/${delivered.trackingToken}`);
    const expiredTokenJson = await expiredTokenRes.json();
    expect(expiredTokenRes.status).toBe(200);
    expect(expiredTokenJson.warranty.is_valid).toBe(false);
    expect(expiredTokenJson.warranty.status_label).toBe('Hết hạn bảo hành');
  });
});

