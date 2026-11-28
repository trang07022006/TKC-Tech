import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { InventoryService } from '../../src/server/services/inventory_service';
import { SalesService } from '../../src/server/services/sales_service';
import { RepairService } from '../../src/server/services/repair_service';
import { ReportService } from '../../src/server/services/report_service';
import { PrivacyService } from '../../src/server/services/privacy_service';
import { BackupService } from '../../src/server/services/backup_service';
import { createApp } from '../../src/server/app';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Original Review Regressions (R01 - R14 Exact Meanings)', () => {
  let db: D1DatabaseLocal;
  let inventory: InventoryService;
  let sales: SalesService;
  let repairs: RepairService;
  let reports: ReportService;

  beforeEach(() => {
    db = createTestDb();
    db.getRawDb().exec(`
      INSERT INTO admin_users(id, username, password_salt, password_hash, full_name, status)
        VALUES(1, 'review', 'salt', 'hash', 'Review Admin', 'ACTIVE');
      INSERT INTO partners(id, partner_code, name, phone, is_customer)
        VALUES(1, 'REVIEW-CUSTOMER', 'Review Customer', '0900000001', 1);
      INSERT INTO categories(id, code, name, type) VALUES(1, 'REVIEW-PART', 'Part', 'PART');
      INSERT INTO items(id, item_code, name, category_id, unit, standard_price)
        VALUES(1, 'REVIEW-PART-1', 'Review Part', 1, 'piece', 100000);
      INSERT INTO cash_accounts(id, account_code, account_name, account_type, current_balance)
        VALUES(1, 'REVIEW-CASH', 'Cash', 'CASH', 0);
    `);
    inventory = new InventoryService(db);
    sales = new SalesService(db);
    repairs = new RepairService(db);
    reports = new ReportService(db);
  });

  afterEach(() => db.close());

  async function stockPhone() {
    await inventory.recordOpeningBalance({
      voucher_code: 'OPEN-PHONE',
      voucher_date: '2026-10-01',
      userId: 1,
      devices: [{ device_code: 'PHONE-1', brand: 'Apple', model_name: 'Review Phone', unit_cost: 16000000 }],
    });
    return db.prepare("SELECT id FROM devices WHERE device_code='PHONE-1'").first<{ id: number }>()!.id;
  }

  async function repairTicket() {
    const t = await repairs.createRepairTicket({
      ticket_code: 'REVIEW-REPAIR',
      customer_id: 1,
      userId: 1,
      brand: 'Apple',
      model_name: 'Customer Phone',
      customer_reported_fault: 'Test fault',
    });
    await repairs.createQuote({
      ticketId: t.ticketId,
      quoteDate: '2026-11-15',
      itemsDetailJson: '[]',
      estimatedFee: 1000000,
    });
    await repairs.approveQuote({
      ticketId: t.ticketId,
      version: 1,
      userId: 1,
      channel: 'COUNTER',
    });
    return t.ticketId;
  }

  async function tradeIn(deviceId: number, code = 'TRADE-1') {
    return sales.recordTradeIn({
      order_code: code,
      partner_id: 1,
      userId: 1,
      date: '2026-11-15',
      newDeviceId: deviceId,
      newDeviceSalePrice: 20000000,
      oldDeviceBrand: 'Apple',
      oldDeviceModel: 'Old Phone',
      oldDeviceTradeInPrice: 6000000,
      cashCollected: 14000000,
      account_id: 1,
    });
  }

  it('R01: authenticated business API exists and creates sales order', async () => {
    const { app, authService } = createApp(db);
    await authService.initializeDefaultAdmins({
      admin1: 'ReviewPassword123!',
      admin2: 'ReviewPassword456!',
      admin3: 'ReviewPassword789!',
    });
    const { token } = await authService.login('admin1', 'ReviewPassword123!');
    const response = await app.request('/api/admin/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        partner_id: 1,
        device_id: await stockPhone(),
        sale_price: 20000000,
        order_code: 'REVIEW-API-ORDER',
        order_date: '2026-11-15',
      }),
    });
    expect(response.status).toBe(201);
  });

  it('R02: issuing parts from empty stock is rejected', async () => {
    const ticketId = await repairTicket();
    await expect(
      repairs.issuePartsForRepair({
        ticketId,
        itemId: 1,
        quantity: 2,
        unitCost: 100000,
        userId: 1,
        date: '2026-11-15',
      })
    ).rejects.toThrow('INSUFFICIENT_STOCK');
    expect((await inventory.getPartStockBalance(1)).totalQty).toBe(0);
  });

  it('R03: trade-in records phone outflow, cost, sold phone line and warranty', async () => {
    const deviceId = await stockPhone();
    const result = await tradeIn(deviceId);
    const row = db.prepare('SELECT SUM(change_qty) qty FROM inventory_ledger WHERE device_id=?').bind(deviceId).first<any>();
    const lines = db
      .prepare("SELECT COUNT(*) n FROM order_lines WHERE order_id=? AND line_type='DEVICE' AND device_id=?")
      .bind(result.orderId, deviceId)
      .first<any>();
    const warranty = db.prepare('SELECT COUNT(*) n FROM warranty_entitlements WHERE device_id=?').bind(deviceId).first<any>();
    expect({
      newPhoneStock: row.qty,
      profit: (await reports.generateFinancialPnLReport('2026-11-01', '2026-11-30')).grossProfit,
      lines: lines.n,
      warranty: warranty.n,
    }).toEqual({ newPhoneStock: 0, profit: 4000000, lines: 1, warranty: 1 });
  });

  it('R04: trade-in rejects a phone already sold', async () => {
    const deviceId = await stockPhone();
    await tradeIn(deviceId);
    await expect(tradeIn(deviceId, 'TRADE-2')).rejects.toThrow('DEVICE_NOT_AVAILABLE');
    expect(db.prepare('SELECT COUNT(*) n FROM orders').first<any>().n).toBe(1);
  });

  it('R05: a locked month rejects a backdated deposit', async () => {
    const deviceId = await stockPhone();
    await reports.lockAccountingPeriod('2026-10', 1);
    await expect(
      sales.createSalesOrder({
        order_code: 'LOCKED-ORDER',
        partner_id: 1,
        userId: 1,
        order_date: '2026-10-20',
        deviceId,
        sale_price: 20000000,
        deposit_amount: 1000000,
        deposit_account_id: 1,
      })
    ).rejects.toThrow('PERIOD_LOCKED');
    expect(db.prepare('SELECT COUNT(*) n FROM orders').first<any>().n).toBe(0);
  });

  it('R06: collecting full debt reconciles order, debt ledger, and cash account balance', async () => {
    const deviceId = await stockPhone();
    const order = await sales.createSalesOrder({
      order_code: 'DEBT-ORDER',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-15',
      deviceId,
      sale_price: 20000000,
    });
    await sales.deliverOrder({ orderId: order.orderId, deliveryDate: '2026-11-15', userId: 1 });
    await reports.collectCustomerDebt({ partnerId: 1, accountId: 1, amount: 20000000, date: '2026-11-15', userId: 1 });
    expect({
      orderDebt: db.prepare('SELECT remaining_debt n FROM orders').first<any>().n,
      debtLedger: db.prepare('SELECT remaining_amount n FROM debt_records').first<any>().n,
      balance: db.prepare('SELECT current_balance n FROM cash_accounts').first<any>().n,
    }).toEqual({ orderDebt: 0, debtLedger: 0, balance: 20000000 });
  });

  it('R07: an unsettled deposit blocks anonymization', async () => {
    const deviceId = await stockPhone();
    await sales.createSalesOrder({
      order_code: 'DEPOSIT',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-15',
      deviceId,
      sale_price: 20000000,
      deposit_amount: 1000000,
      deposit_account_id: 1,
    });
    expect((await new PrivacyService(db).evaluatePartner(1)).isEligible).toBe(false);
  });

  it('R08: active repair warranty blocks anonymization', async () => {
    const ticketId = await repairTicket();
    await repairs.deliverRepair({
      ticketId,
      deliveryDate: '2026-11-15',
      collectedFee: 1000000,
      accountId: 1,
      userId: 1,
      warrantyMonths: 3,
    });
    expect((await new PrivacyService(db).evaluatePartner(1)).isEligible).toBe(false);
  });

  it('R09: partial unused-part return preserves remaining returnable quantity across multiple calls', async () => {
    await inventory.recordOpeningBalance({
      voucher_code: 'PART-OPEN',
      voucher_date: '2026-11-01',
      userId: 1,
      parts: [{ item_id: 1, quantity: 2, unit_cost: 100000 }],
    });
    const ticketId = await repairTicket();
    await repairs.issuePartsForRepair({
      ticketId,
      itemId: 1,
      quantity: 2,
      unitCost: 100000,
      userId: 1,
      date: '2026-11-15',
    });
    const usedPartId = db.prepare('SELECT id FROM repair_parts_used').first<any>().id;
    await repairs.returnUnusedParts({ usedPartId, returnQty: 1, condition: 'NEW', userId: 1, date: '2026-11-15' });
    await repairs.returnUnusedParts({ usedPartId, returnQty: 1, condition: 'NEW', userId: 1, date: '2026-11-15' });
    expect((await inventory.getPartStockBalance(1)).totalQty).toBe(2);

    // Returning more than originally issued is rejected
    await expect(
      repairs.returnUnusedParts({ usedPartId, returnQty: 1, condition: 'NEW', userId: 1, date: '2026-11-15' })
    ).rejects.toThrow('PART_ALREADY_RETURNED');
  });

  it('R10: unused-part returns reduce repair cost in profit report', async () => {
    await inventory.recordOpeningBalance({
      voucher_code: 'PART-OPEN',
      voucher_date: '2026-11-01',
      userId: 1,
      parts: [{ item_id: 1, quantity: 2, unit_cost: 100000 }],
    });
    const ticketId = await repairTicket();
    await repairs.issuePartsForRepair({
      ticketId,
      itemId: 1,
      quantity: 2,
      unitCost: 100000,
      userId: 1,
      date: '2026-11-15',
    });
    const usedPartId = db.prepare('SELECT id FROM repair_parts_used').first<any>().id;
    await repairs.returnUnusedParts({ usedPartId, returnQty: 1, condition: 'NEW', userId: 1, date: '2026-11-15' });
    await repairs.deliverRepair({
      ticketId,
      deliveryDate: '2026-11-15',
      collectedFee: 1000000,
      accountId: 1,
      userId: 1,
      warrantyMonths: 0,
    });
    expect((await reports.generateFinancialPnLReport('2026-11-01', '2026-11-30')).grossProfit).toBe(900000);
  });

  it('R11: restoring an older snapshot does not resurrect subsequently removed PII', async () => {
    const backupService = new BackupService(db);
    const olderBackup = await backupService.createBackup();
    await new PrivacyService(db).anonymizeCustomer(1, 1, 'Review deletion request');
    const target = createTestDb();
    try {
      await backupService.restoreToTargetDatabase(olderBackup, target);
      expect(target.prepare('SELECT phone, is_anonymized FROM partners WHERE id=1').first<any>()).toEqual({
        phone: null,
        is_anonymized: 1,
      });
    } finally {
      target.close();
    }
  });

  it('R12: a new repair warranty returns a usable raw tracking token', async () => {
    const ticketId = await repairTicket();
    const result = await repairs.deliverRepair({
      ticketId,
      deliveryDate: '2026-11-15',
      collectedFee: 1000000,
      accountId: 1,
      userId: 1,
      warrantyMonths: 3,
    });
    expect(typeof result.trackingToken).toBe('string');
    expect(Object.keys(result)).toEqual(['entitlementCode', 'trackingToken']);
  });

  it('R13: monthly inventory report includes phones', async () => {
    await stockPhone();
    const report = await reports.generateInventoryNXTReport('2026-11-01', '2026-11-30');
    expect(report.devices.some((i) => i.deviceCode === 'PHONE-1')).toBe(true);
  });

  it('R14: duplicate IMEI in the second slot is rejected', async () => {
    await inventory.createDevice({ device_code: 'IMEI-1', brand: 'Apple', model_name: 'A', imei1: '358888888888888' });
    await expect(
      inventory.createDevice({ device_code: 'IMEI-2', brand: 'Apple', model_name: 'B', imei2: '358888888888888' })
    ).rejects.toThrow('DUPLICATE_IMEI');
  });
});

