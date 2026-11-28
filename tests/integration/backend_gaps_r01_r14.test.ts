import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';
import { AuthService } from '../../src/server/auth/auth_service';
import { SalesService } from '../../src/server/services/sales_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { RepairService } from '../../src/server/services/repair_service';
import { WarrantyService } from '../../src/server/services/warranty_service';
import { ReportService } from '../../src/server/services/report_service';
import { getWarrantyStatusInfo } from '../../src/server/routes/public_routes';
import { getVietnamTodayStr } from '../../src/domain/dates';
import { generateRandomHex, hashPassword } from '../../src/server/auth/crypto';

describe('Extended Backend Invariants Suite (Supplementary)', () => {
  let db: D1DatabaseLocal;
  let authService: AuthService;
  let salesService: SalesService;
  let invService: InventoryService;
  let repairService: RepairService;
  let warrantyService: WarrantyService;
  let reportService: ReportService;

  beforeEach(() => {
    db = createTestDb();
    authService = new AuthService(db);
    salesService = new SalesService(db);
    invService = new InventoryService(db);
    repairService = new RepairService(db);
    warrantyService = new WarrantyService(db);
    reportService = new ReportService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES 
        (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE'),
        (2, 'admin2', 's2', 'h2', 'Quản trị viên 2', 'ACTIVE'),
        (3, 'admin3', 's3', 'h3', 'Quản trị viên 3', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer, is_supplier)
      VALUES 
        (1, 'KH-001', 'Nguyễn Văn Test', '0901234567', 1, 0),
        (2, 'NCC-001', 'Nhà cung cấp Apple', '0988000111', 0, 1);

      INSERT INTO categories (id, code, name, type)
      VALUES 
        (1, 'PHONE', 'Điện thoại', 'PHONE'),
        (2, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PIN-IP13', 'Pin iPhone 13', 2, 'Viên', 500000);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES 
        (1, 'QUY_TIEN_MAT', 'Quỹ tiền mặt', 'CASH', 50000000),
        (2, 'TK_NGAN_HANG', 'Ngân hàng VCB', 'BANK', 100000000);

      INSERT INTO accounting_periods (period_name, start_date, end_date, status)
      VALUES ('2026-10', '2026-10-01', '2026-10-31', 'LOCKED');
    `);
  });

  // R01: Public warranty lookup timezone calculation uses Asia/Ho_Chi_Minh and returns correct days_remaining
  it('R01: getWarrantyStatusInfo calculates days_remaining using Asia/Ho_Chi_Minh calendar boundaries', () => {
    const today = getVietnamTodayStr();
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Active warranty ending 10 days from today
    const [y, m, d] = today.split('-').map(Number);
    const targetDate = new Date(Date.UTC(y, m - 1, d + 10)).toISOString().slice(0, 10);

    const info = getWarrantyStatusInfo('ACTIVE', targetDate, today);
    expect(info.isValid).toBe(true);
    expect(info.statusLabel).toBe('Còn hiệu lực');
    expect(info.daysRemaining).toBe(10);
  });

  // R02: Public warranty lookup preserves EXTENDED and SUSPENDED status correctly without calling them expired
  it('R02: getWarrantyStatusInfo handles EXTENDED and SUSPENDED without falsely calling them expired', () => {
    const today = '2026-11-16';

    // SUSPENDED (e.g. device currently checked in for warranty repair — protected for claim, not active coverage)
    const suspendedInfo = getWarrantyStatusInfo('SUSPENDED', '2026-11-20', today);
    expect(suspendedInfo.isValid).toBe(false);
    expect(suspendedInfo.isSuspended).toBe(true);
    expect(suspendedInfo.isClaimProtected).toBe(true);
    expect(suspendedInfo.statusLabel).toBe('Đang tạm dừng (Đang xử lý bảo hành)');

    // EXTENDED
    const extendedInfo = getWarrantyStatusInfo('EXTENDED', '2026-12-01', today);
    expect(extendedInfo.isValid).toBe(true);
    expect(extendedInfo.statusLabel).toBe('Đã gia hạn (Còn hiệu lực)');

    // EXPIRED
    const expiredInfo = getWarrantyStatusInfo('EXPIRED', '2026-10-01', today);
    expect(expiredInfo.isValid).toBe(false);
    expect(expiredInfo.statusLabel).toBe('Hết hạn bảo hành');
  });

  // Negative stock prevention in repair service (issuePartsForRepair)
  it('R03: RepairService.issuePartsForRepair throws INSUFFICIENT_STOCK if warehouse stock is less than required', async () => {
    // Receive repair ticket
    await invService.createDevice({
      device_code: 'DEV-CUST-01',
      brand: 'Apple',
      model_name: 'iPhone 13',
      ownership: 'CUSTOMER',
      status: 'UNDER_REPAIR',
    });

    const ticketRes = await repairService.createRepairTicket({
      ticket_code: 'SC-R03-01',
      customer_id: 1,
      brand: 'Apple',
      model_name: 'iPhone 13',
      customer_reported_fault: 'Hỏng pin',
      received_condition: 'Máy trầy nhẹ',
      agreed_check_fee: 0,
      userId: 1,
    });

    // Create & approve quote
    const quoteRes = await repairService.createQuote({
      ticketId: ticketRes.ticketId,
      quoteDate: '2026-11-16',
      itemsDetailJson: JSON.stringify([{ item: 'Pin iPhone 13', price: 600000 }]),
      estimatedFee: 600000,
    });
    await repairService.approveQuote({
      ticketId: ticketRes.ticketId,
      version: quoteRes.version,
      userId: 1,
      channel: 'ZALO',
    });

    // Currently stock of item 1 (PIN-IP13) is 0! Attempting to issue must throw INSUFFICIENT_STOCK
    await expect(
      repairService.issuePartsForRepair({
        ticketId: ticketRes.ticketId,
        itemId: 1,
        quantity: 1,
        unitCost: 350000,
        userId: 1,
        date: '2026-11-16',
      })
    ).rejects.toThrow('INSUFFICIENT_STOCK');
  });

  // R04: Negative stock prevention in warranty service (resolveWithPartReplacement)
  it('R04: WarrantyService.resolveWithPartReplacement throws INSUFFICIENT_STOCK if warehouse stock is zero', async () => {
    // Create entitlement
    const dev = await invService.createDevice({
      device_code: 'DEV-WAR-01',
      brand: 'Apple',
      model_name: 'iPhone 13',
      unit_cost: 12000000,
      status: 'SOLD',
    });

    db.getRawDb().exec(`
      INSERT INTO warranty_entitlements (id, entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (10, 'BH-TEST-R04', ${dev.id}, 'Pin', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'hash123');
    `);

    const claimRes = await warrantyService.createClaim({
      claim_code: 'CL-R04-01',
      entitlement_id: 10,
      claim_date: '2026-11-16',
      received_date: '2026-11-16',
      reported_fault: 'Pin chai',
      userId: 1,
    });

    // Item 1 has 0 stock. Attempting to replace part must throw INSUFFICIENT_STOCK
    await expect(
      warrantyService.resolveWithPartReplacement({
        claimId: claimRes.claimId,
        itemId: 1,
        quantity: 1,
        unitCost: 350000,
        userId: 1,
        date: '2026-11-16',
      })
    ).rejects.toThrow('INSUFFICIENT_STOCK');
  });

  // R05: Trade-in records OUT_SALE voucher and cost price in ledger for new device
  it('R05: Trade-in records OUT_SALE voucher, resulting_qty = 0 and negative cost in inventory_ledger', async () => {
    const newDev = await invService.createDevice({
      device_code: 'DEV-IP14-R05',
      brand: 'Apple',
      model_name: 'iPhone 14',
      unit_cost: 15000000,
      status: 'IN_STOCK',
    });

    const res = await salesService.recordTradeIn({
      order_code: 'DH-R05-01',
      partner_id: 1,
      userId: 1,
      date: '2026-11-16',
      newDeviceId: newDev.id,
      newDeviceSalePrice: 18000000,
      oldDeviceBrand: 'Apple',
      oldDeviceModel: 'iPhone 11',
      oldDeviceTradeInPrice: 5000000,
      cashCollected: 13000000,
      account_id: 1,
    });

    expect(res.orderId).toBeDefined();

    // Verify OUT_SALE voucher created for tradein
    const outVoucher = db.prepare("SELECT id, voucher_type FROM inventory_vouchers WHERE voucher_code = ?")
      .bind(`PXK-TRADEIN-DH-R05-01`)
      .first<{ id: number; voucher_type: string }>();

    expect(outVoucher?.voucher_type).toBe('OUT_SALE');

    // Verify ledger entry for new device
    const ledger = db.prepare('SELECT change_qty, change_cost_amount FROM inventory_ledger WHERE voucher_id = ? AND device_id = ?')
      .bind(outVoucher!.id, newDev.id)
      .first<{ change_qty: number; change_cost_amount: number }>();

    expect(ledger?.change_qty).toBe(-1);
    expect(ledger?.change_cost_amount).toBe(-15000000);
  });

  // R06: Trade-in rejects selling non-IN_STOCK or already SOLD phone
  it('R06: Trade-in rejects selling phone if status is not IN_STOCK (e.g. already SOLD)', async () => {
    const soldDev = await invService.createDevice({
      device_code: 'DEV-SOLD-R06',
      brand: 'Apple',
      model_name: 'iPhone 14',
      unit_cost: 15000000,
      status: 'SOLD',
    });

    await expect(
      salesService.recordTradeIn({
        order_code: 'DH-R06-FAIL',
        partner_id: 1,
        userId: 1,
        date: '2026-11-16',
        newDeviceId: soldDev.id,
        newDeviceSalePrice: 18000000,
        oldDeviceBrand: 'Apple',
        oldDeviceModel: 'iPhone 11',
        oldDeviceTradeInPrice: 5000000,
        cashCollected: 13000000,
        account_id: 1,
      })
    ).rejects.toThrow('DEVICE_NOT_AVAILABLE');
  });

  // R07: Trade-in records order_lines with device_id, unit_price, cost_price and trade-in deduction
  it('R07: Trade-in records order_lines for both new device and old device valuation', async () => {
    const newDev = await invService.createDevice({
      device_code: 'DEV-R07-01',
      brand: 'Apple',
      model_name: 'iPhone 14 Pro',
      unit_cost: 19000000,
      status: 'IN_STOCK',
    });

    const res = await salesService.recordTradeIn({
      order_code: 'DH-R07-01',
      partner_id: 1,
      userId: 1,
      date: '2026-11-16',
      newDeviceId: newDev.id,
      newDeviceSalePrice: 24000000,
      oldDeviceBrand: 'Apple',
      oldDeviceModel: 'iPhone 12 Pro',
      oldDeviceTradeInPrice: 8000000,
      cashCollected: 16000000,
      account_id: 1,
    });

    const lines = db.prepare('SELECT line_type, device_id, unit_price, cost_price FROM order_lines WHERE order_id = ?')
      .bind(res.orderId)
      .all<{ line_type: string; device_id: number; unit_price: number; cost_price: number }>();

    expect(lines.results).toHaveLength(2);

    const devLine = lines.results.find((l) => l.line_type === 'DEVICE');
    expect(devLine?.device_id).toBe(newDev.id);
    expect(devLine?.unit_price).toBe(24000000);
    expect(devLine?.cost_price).toBe(19000000);

    const tradeInLine = lines.results.find((l) => l.line_type === 'TRADE_IN_PURCHASE');
    expect(tradeInLine?.device_id).toBe(res.oldDeviceId);
    expect(tradeInLine?.unit_price).toBe(-8000000);
    expect(tradeInLine?.cost_price).toBe(8000000);
  });

  // R08: Period lock guard blocks creating order with backdated date in locked period
  it('R08: SalesService.createSalesOrder blocks creating order with backdated date in LOCKED period', async () => {
    // 2026-10 is LOCKED in seed
    await expect(
      salesService.createSalesOrder({
        order_code: 'DH-BACKDATED-OCT',
        partner_id: 1,
        userId: 1,
        order_date: '2026-10-15',
        sale_price: 10000000,
      })
    ).rejects.toThrow('PERIOD_LOCKED');
  });

  // R09: Period lock guard blocks creating cash transaction with backdated date in locked period
  it('R09: ReportService.transferInternalFunds blocks cash transfer with backdated date in LOCKED period', async () => {
    await expect(
      reportService.transferInternalFunds({
        fromAccountId: 1,
        toAccountId: 2,
        amount: 5000000,
        date: '2026-10-20',
        userId: 1,
      })
    ).rejects.toThrow('PERIOD_LOCKED');
  });

  // R10: Period lock guard blocks creating inventory voucher with backdated date in locked period
  it('R10: InventoryService.recordPurchaseReceipt blocks purchase voucher in LOCKED period', async () => {
    await expect(
      invService.recordPurchaseReceipt({
        voucher_code: 'PNK-OCT-LOCKED',
        voucher_date: '2026-10-25',
        supplier_id: 2,
        userId: 1,
        devices: [
          {
            device_code: 'DEV-OCT-01',
            brand: 'Apple',
            model_name: 'iPhone 11',
            purchase_price: 8000000,
          },
        ],
      })
    ).rejects.toThrow('PERIOD_LOCKED');
  });

  // R11: Debt collection synchronizes order paid_amount and remaining_debt
  it('R11: ReportService.collectCustomerDebt synchronizes order paid_amount and remaining_debt', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-R11-01',
      brand: 'Apple',
      model_name: 'iPhone 13',
      unit_cost: 10000000,
      status: 'IN_STOCK',
    });

    // Create order with 15M total, 5M deposit, 10M remaining debt
    const ordRes = await salesService.createSalesOrder({
      order_code: 'DH-R11-01',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-15',
      deviceId: dev.id,
      sale_price: 15000000,
      deposit_amount: 5000000,
      deposit_account_id: 1,
    });

    // Deliver order without additional payment -> remaining debt = 10.000.000 VND
    await salesService.deliverOrder({
      orderId: ordRes.orderId,
      deliveryDate: '2026-11-16',
      userId: 1,
    });

    // Check debt record created
    const debtBefore = db.prepare("SELECT remaining_amount FROM debt_records WHERE ref_id = ? AND ref_type = 'ORDER'")
      .bind(ordRes.orderId)
      .first<{ remaining_amount: number }>();
    expect(debtBefore?.remaining_amount).toBe(10000000);

    // Customer pays 4.000.000 VND debt
    await reportService.collectCustomerDebt({
      partnerId: 1,
      accountId: 1,
      amount: 4000000,
      date: '2026-11-16',
      userId: 1,
    });

    // Check order synchronized: paid_amount = 5M + 4M = 9M, remaining_debt = 6M
    const orderAfter = db.prepare('SELECT paid_amount, remaining_debt, status FROM orders WHERE id = ?')
      .bind(ordRes.orderId)
      .first<{ paid_amount: number; remaining_debt: number; status: string }>();

    expect(orderAfter?.paid_amount).toBe(9000000);
    expect(orderAfter?.remaining_debt).toBe(6000000);

    // Customer pays remaining 6.000.000 VND -> order status becomes PAID
    await reportService.collectCustomerDebt({
      partnerId: 1,
      accountId: 1,
      amount: 6000000,
      date: '2026-11-16',
      userId: 1,
    });

    const orderFinal = db.prepare('SELECT paid_amount, remaining_debt, status FROM orders WHERE id = ?')
      .bind(ordRes.orderId)
      .first<{ paid_amount: number; remaining_debt: number; status: string }>();

    expect(orderFinal?.paid_amount).toBe(15000000);
    expect(orderFinal?.remaining_debt).toBe(0);
    expect(orderFinal?.status).toBe('PAID');
  });

  // R12: Monthly inventory NXT report includes both spare parts (items) and phone devices (devices)
  it('R12: ReportService.generateInventoryNXTReport includes both items and devices', async () => {
    // 1. Create a device and opening balance
    const dev = await invService.createDevice({
      device_code: 'DEV-R12-IP13',
      brand: 'Apple',
      model_name: 'iPhone 13 128GB',
      unit_cost: 11000000,
      status: 'IN_STOCK',
    });

    db.getRawDb().exec(`
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (50, 'PNK-R12-INIT', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (50, '2026-11-01', ${dev.id}, 'MAIN_STORE', 1, 11000000, 1);
    `);

    const report = await reportService.generateInventoryNXTReport('2026-11-01', '2026-11-30');

    expect(report.items).toBeDefined();
    expect(report.devices).toBeDefined();

    const devEntry = report.devices.find((d) => d.deviceId === dev.id);
    expect(devEntry).toBeDefined();
    expect(devEntry?.deviceName).toBe('Apple iPhone 13 128GB');
    expect(devEntry?.inQty).toBe(1);
    expect(devEntry?.closingQty).toBe(1);
    expect(devEntry?.closingCost).toBe(11000000);
  });

  // R13: Admin settings real password change verifies PBKDF2 salt/hash, rejects wrong old password, and updates hash
  it('R13: AuthService.changePassword verifies old password and updates PBKDF2 salt/hash', async () => {
    const salt = generateRandomHex(16);
    const hash = await hashPassword('OldPassword@2026', salt);
    db.getRawDb().prepare("UPDATE admin_users SET password_salt = ?, password_hash = ? WHERE username = 'admin1'")
      .run(salt, hash);

    const user = db.prepare("SELECT id FROM admin_users WHERE username = 'admin1'").first<{ id: number }>()!;

    // Wrong old password fails
    await expect(
      authService.changePassword(user.id, 'WrongOldPass', 'NewValidPass@2026')
    ).rejects.toThrow('INCORRECT_OLD_PASSWORD');

    // Too short password fails
    await expect(
      authService.changePassword(user.id, 'OldPassword@2026', 'short')
    ).rejects.toThrow('PASSWORD_TOO_SHORT');

    // Valid change succeeds
    await authService.changePassword(user.id, 'OldPassword@2026', 'NewValidPass@2026');

    // Login with new password succeeds
    const loginRes = await authService.login('admin1', 'NewValidPass@2026');
    expect(loginRes.token).toBeDefined();
  });

  // R14: Admin settings user locking enforces CANNOT_LOCK_LAST_ADMIN when only 1 active admin remains
  it('R14: AuthService.lockAdminUser blocks locking the last active admin', async () => {
    // Initially 3 active admins (admin1, admin2, admin3)
    await authService.lockAdminUser(2, 1); // admin2 locked
    await authService.lockAdminUser(3, 1); // admin3 locked

    // Only admin1 remains ACTIVE. Locking admin1 must throw CANNOT_LOCK_LAST_ADMIN
    await expect(authService.lockAdminUser(1, 1)).rejects.toThrow('CANNOT_LOCK_LAST_ADMIN');
  });
});
