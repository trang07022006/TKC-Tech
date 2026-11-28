import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { runMigrations } from '../../scripts/migrate';
import { createApp } from '../../src/server/app';
import { WarrantyService } from '../../src/server/services/warranty_service';
import { SalesService } from '../../src/server/services/sales_service';
import { SalesReturnService } from '../../src/server/services/sales_return_service';
import { RepairService } from '../../src/server/services/repair_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { ReportService } from '../../src/server/services/report_service';

describe('Financial, Inventory, Concurrency & Extra Bug Integrity Suite (#13-#28)', () => {
  const tmpDir = path.join(os.tmpdir(), `tkc_integrity_suite_${process.pid}`);
  let db: D1DatabaseLocal;
  let app: ReturnType<typeof createApp>['app'];
  let adminToken: string;

  beforeEach(async () => {
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    fs.mkdirSync(tmpDir, { recursive: true });
    db = new D1DatabaseLocal(path.join(tmpDir, 'integrity.db'));
    runMigrations(db);
    const created = createApp(db);
    app = created.app;
    await created.authService.initializeDefaultAdmins({
      admin1: 'AdminOneSecret#2026',
      admin2: 'AdminTwoSecret#2026',
      admin3: 'AdminThreeSecret#2026',
    });
    adminToken = (await created.authService.login('admin1', 'AdminOneSecret#2026')).token;

    db.getRawDb().exec(`
      INSERT OR REPLACE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'CASH_01', 'Quỹ Tiền Mặt', 'CASH', 50000000),
             (2, 'BANK_01', 'Ngân Hàng', 'BANK', 50000000);
      INSERT INTO partners (id, partner_code, name, phone, address, is_customer, is_supplier, is_contractor)
      VALUES (1, 'KH-001', 'Khách Hàng Thật', '0911222333', '12 Lê Lợi', 1, 0, 0),
             (2, 'DT-002', 'Đối Tác Hai Vai Trò', '0922333444', '34 Hai Bà Trưng', 1, 1, 0);
      INSERT OR REPLACE INTO categories (id, code, name, type) VALUES (1, 'PART', 'Linh kiện', 'PART');
      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PIN-IP15', 'Pin iPhone 15', 1, 'Cái', 500000);
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by)
      VALUES (1, 'PNK-INIT', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1, 1);
      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (1, '2026-11-01', 1, 'MAIN_STORE', 5, 2500000, 5);
    `);
  });

  afterEach(() => {
    try {
      db.close();
    } catch {
      // ignore
    }
    if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('#13 Dual-role partner PAYABLE reduces cash balance (never adds cash) and blocks overpayment', async () => {
    db.getRawDb().exec(`
      INSERT INTO debt_records (id, partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status)
      VALUES (501, 2, '2026-11-20', 'RECEIVABLE', 'ORDER', 1, 3000000, 0, 3000000, 'OPEN'),
             (502, 2, '2026-11-20', 'PAYABLE', 'PURCHASE_VOUCHER', 1, 5000000, 0, 5000000, 'OPEN');
    `);

    const cashBefore = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>()!.current_balance;
    const payRes = await app.request('/api/v1/admin/finance/debts/collect', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        debt_id: 502,
        partner_id: 2,
        debt_type: 'PAYABLE',
        account_id: 1,
        amount: 2000000,
        date: '2026-11-21',
      }),
    });
    expect(payRes.status).toBe(200);

    const cashAfter = db.prepare('SELECT current_balance FROM cash_accounts WHERE id = 1').first<any>()!.current_balance;
    expect(cashAfter).toBe(cashBefore - 2000000);
    expect(db.prepare('SELECT remaining_amount FROM debt_records WHERE id = 502').first<any>()!.remaining_amount).toBe(
      3000000
    );
    expect(db.prepare('SELECT remaining_amount FROM debt_records WHERE id = 501').first<any>()!.remaining_amount).toBe(
      3000000
    );

    const overRes = await app.request('/api/v1/admin/finance/debts/collect', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ debt_id: 502, partner_id: 2, debt_type: 'PAYABLE', account_id: 1, amount: 9000000 }),
    });
    expect(overRes.status).toBe(400);
  });

  it('#14, #15, #16 Warranty negative/duplicate part guard, locked-period guards & concurrent multi-admin transactions', async () => {
    const warranty = new WarrantyService(db);
    const sales = new SalesService(db);
    const repairs = new RepairService(db);
    const reports = new ReportService(db);

    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost)
      VALUES (30, 'DEV-W-30', 'Apple', 'iPhone 14', 'SOLD', 15000000),
             (31, 'DEV-TI-31', 'Apple', 'iPhone 16', 'IN_STOCK', 22000000),
             (32, 'DEV-SW-32', 'Apple', 'iPhone 14 Swap', 'IN_STOCK', 15000000);
      INSERT INTO warranty_entitlements (id, entitlement_code, customer_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (30, 'BH-30', 1, 30, 'Pin', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'hash30');
      INSERT INTO warranty_claims (id, claim_code, entitlement_id, device_id, claim_date, received_date, reported_fault, status, created_by)
      VALUES (30, 'CL-30', 30, 30, '2026-11-20', '2026-11-20', 'Pin tụt nhanh', 'CHECKING', 1);
    `);

    for (const badQty of [-2, 0, 1.5]) {
      const badRes = await app.request('/api/v1/admin/warranties/claims/30/resolve-part', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ item_id: 1, quantity: badQty, date: '2026-11-21' }),
      });
      expect(badRes.status).toBe(400);
    }

    const okRes = await app.request('/api/v1/admin/warranties/claims/30/resolve-part', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: 1, quantity: 1, date: '2026-11-21' }),
    });
    expect(okRes.status).toBe(200);
    const dupRes = await app.request('/api/v1/admin/warranties/claims/30/resolve-part', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: 1, quantity: 1, date: '2026-11-21' }),
    });
    expect(dupRes.status).toBe(400);

    await reports.lockAccountingPeriod('2026-10', 1);
    const tLocked = await repairs.createRepairTicket({
      ticket_code: 'SC-LOCK-1',
      customer_id: 1,
      userId: 1,
      brand: 'Apple',
      model_name: 'iPhone 12',
      customer_reported_fault: 'Lỗi nguồn',
    });
    await expect(
      repairs.cancelRepair({
        ticketId: tLocked.ticketId,
        userId: 1,
        reason: 'Không sửa được',
        collectedCheckFee: 50000,
        accountId: 1,
        date: '2026-10-15',
      })
    ).rejects.toThrow(/PERIOD_LOCKED/);
    await expect(
      warranty.updateSupplierReimbursement({
        claimId: 30,
        status: 'RECEIVED',
        amount: 300000,
        accountId: 1,
        date: '2026-10-15',
        userId: 1,
      })
    ).rejects.toThrow(/PERIOD_LOCKED/);

    const tConc = await repairs.createRepairTicket({
      ticket_code: 'SC-CONC-1',
      customer_id: 1,
      userId: 2,
      brand: 'Apple',
      model_name: 'iPhone 13',
      customer_reported_fault: 'Thay loa',
    });
    db.getRawDb().exec(`
      INSERT INTO warranty_entitlements (id, entitlement_code, customer_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (31, 'BH-31', 1, 30, 'Main', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'hash31');
      INSERT INTO warranty_claims (id, claim_code, entitlement_id, device_id, claim_date, received_date, reported_fault, status, created_by)
      VALUES (31, 'CL-31', 31, 30, '2026-11-20', '2026-11-20', 'Mất sóng', 'CHECKING', 3);
    `);

    const [tradeRes, deliverRes, swapRes] = await Promise.all([
      sales.recordTradeIn({
        order_code: 'DH-TI-CONC',
        partner_id: 1,
        userId: 1,
        date: '2026-11-22',
        newDeviceId: 31,
        newDeviceSalePrice: 25000000,
        oldDeviceBrand: 'Apple',
        oldDeviceModel: 'iPhone 12',
        oldDeviceTradeInPrice: 8000000,
        cashCollected: 17000000,
        account_id: 1,
      }),
      repairs.deliverRepair({
        ticketId: tConc.ticketId,
        deliveryDate: '2026-11-22',
        collectedFee: 300000,
        accountId: 1,
        userId: 2,
      }),
      warranty.resolveWithDeviceReplacement({
        claimId: 31,
        newDeviceId: 32,
        userId: 3,
        date: '2026-11-22',
      }),
    ]);
    expect(tradeRes.orderId).toBeGreaterThan(0);
    expect(deliverRes.entitlementCode).toBeDefined();
    expect(swapRes.newEntitlementCode).toBeDefined();
  });

  it('#17-#28 Extra bugs: cancelDeposit bounds, part transferLocation, real-ledger auditAdjust, sales summary & return debt zeroing', async () => {
    const inv = new InventoryService(db);
    const sales = new SalesService(db);
    const ret = new SalesReturnService(db);

    await inv.transferLocation({
      voucher_code: 'PCV-PART-1',
      voucher_date: '2026-11-22',
      from_location: 'MAIN_STORE',
      to_location: 'COUNTER',
      itemId: 1,
      quantity: 2,
      userId: 1,
    });
    expect(
      db.prepare("SELECT COALESCE(SUM(change_qty), 0) as q FROM inventory_ledger WHERE item_id = 1 AND location = 'MAIN_STORE'").first<any>()!.q
    ).toBe(3);
    expect(
      db.prepare("SELECT COALESCE(SUM(change_qty), 0) as q FROM inventory_ledger WHERE item_id = 1 AND location = 'COUNTER'").first<any>()!.q
    ).toBe(2);

    const adj = await inv.recordStockAuditAdjustment({
      voucher_code: 'PKK-REAL-1',
      voucher_date: '2026-11-22',
      userId: 1,
      itemId: 1,
      bookQty: 999,
      actualCountQty: 4,
      unitCost: 500000,
      reason: 'Hao hụt kiểm kê thật',
    });
    expect(adj.diffQty).toBe(-1);
    expect((await inv.getPartStockBalance(1)).totalQty).toBe(4);

    db.getRawDb().exec(`
      INSERT INTO devices (id, device_code, brand, model_name, status, unit_cost)
      VALUES (40, 'DEV-DEP-40', 'Apple', 'iPhone 15', 'IN_STOCK', 15000000),
             (41, 'DEV-RET-41', 'Apple', 'iPhone 15 Plus', 'IN_STOCK', 17000000);
    `);
    const depOrd = await sales.createSalesOrder({
      order_code: 'DH-DEP-40',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-22',
      deviceId: 40,
      sale_price: 20000000,
      deposit_amount: 2000000,
      deposit_account_id: 1,
    });
    await expect(sales.cancelDeposit(depOrd.orderId, 1, -500000, 1)).rejects.toThrow(/INVALID_REFUND_AMOUNT/);
    await expect(sales.cancelDeposit(depOrd.orderId, 1, 5000000, 1)).rejects.toThrow(/REFUND_EXCEEDS_DEPOSIT/);

    const ordersListRes = await app.request('/api/v1/admin/orders', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect((await ordersListRes.json()).summary.recognizedRevenue).toBe(0);

    const soldOrd = await sales.createSalesOrder({
      order_code: 'DH-RET-41',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-22',
      deviceId: 41,
      sale_price: 21000000,
      deliverImmediately: true,
      cashPayment: { account_id: 1, amount: 15000000 },
    });
    await ret.returnOrder({
      orderId: soldOrd.orderId,
      returnDate: '2026-11-23',
      reason: 'Khách đổi trả',
      refundAccountId: 1,
      userId: 1,
    });
    const returnedOrd = db.prepare('SELECT status, remaining_debt FROM orders WHERE id = ?').bind(soldOrd.orderId).first<any>();
    expect(returnedOrd.status).toBe('RETURNED');
    expect(returnedOrd.remaining_debt).toBe(0);

    for (const rel of [
      'src/server/db/schema_guard.ts',
      'src/server/utils/request_ip.ts',
      'src/server/utils/safe_google_sheets_fetch.ts',
      'tests/integration/security_audit_16_plus_fixes.test.ts',
      'tests/integration/integrity_financial_extra_fixes.test.ts',
    ]) {
      const lines = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8').split(/\r?\n/).length;
      expect(lines).toBeLessThan(500);
    }
  });
});
