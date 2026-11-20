import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { SalesService } from '../../src/server/services/sales_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 3: Trade-in / Thu Cũ Đổi Mới (TH09, KT15, NT07)', () => {
  let db: D1DatabaseLocal;
  let salesService: SalesService;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    salesService = new SalesService(db);
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-TRADEIN', 'Trần Văn Đổi Máy', '0955555555', 1);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 10000000);
    `);
  });

  it('TH09 & KT15 & NT07: Trade-in: purchases old phone, sells new phone, collects net difference cleanly', async () => {
    // 1. New phone in stock (iPhone 14 Pro, cost 16M, sale price 20M)
    const newDev = await invService.createDevice({
      device_code: 'DEV-IP14P-NEW-01',
      brand: 'Apple',
      model_name: 'iPhone 14 Pro 128GB',
      unit_cost: 16000000,
      status: 'IN_STOCK',
    });

    // 2. Customer trades in old iPhone 11 valued at 6.000.000 VND
    // Net difference = 20M - 6M = 14M. Customer pays 14M cash.
    const tradeInResult = await salesService.recordTradeIn({
      order_code: 'DH-TRADEIN-001',
      partner_id: 1,
      userId: 1,
      date: '2026-11-14',
      newDeviceId: newDev.id,
      newDeviceSalePrice: 20000000,
      oldDeviceBrand: 'Apple',
      oldDeviceModel: 'iPhone 11 64GB Cũ',
      oldDeviceImei: '358888888888888',
      oldDeviceTradeInPrice: 6000000,
      cashCollected: 14000000,
      account_id: 1,
    });

    expect(tradeInResult.orderId).toBeDefined();
    expect(tradeInResult.oldDeviceId).toBeDefined();

    // Verify old phone is now in stock at valuation cost 6.000.000 VND
    const oldDev = db.prepare('SELECT status, unit_cost, current_location FROM devices WHERE id = ?')
      .bind(tradeInResult.oldDeviceId)
      .first<{ status: string; unit_cost: number; current_location: string }>();

    expect(oldDev?.status).toBe('IN_STOCK');
    expect(oldDev?.unit_cost).toBe(6000000);
    expect(oldDev?.current_location).toBe('MAIN_STORE');

    // Verify new phone is SOLD
    const newDevAfter = db.prepare('SELECT status, current_location FROM devices WHERE id = ?')
      .bind(newDev.id)
      .first<{ status: string; current_location: string }>();

    expect(newDevAfter?.status).toBe('SOLD');
    expect(newDevAfter?.current_location).toBe('RETURNED_CUSTOMER');

    // Verify cash collected = exactly 14.000.000 VND
    const tx = db.prepare("SELECT amount FROM cash_transactions WHERE voucher_ref_type = 'TRADE_IN' AND voucher_ref_id = ?")
      .bind(tradeInResult.orderId)
      .first<{ amount: number }>();

    expect(tx?.amount).toBe(14000000);

    // Verify order total = 20M, paid = 20M (6M trade-in + 14M cash), debt = 0
    const order = db.prepare('SELECT total_amount, paid_amount, remaining_debt FROM orders WHERE id = ?')
      .bind(tradeInResult.orderId)
      .first<{ total_amount: number; paid_amount: number; remaining_debt: number }>();

    expect(order?.total_amount).toBe(20000000);
    expect(order?.paid_amount).toBe(20000000);
    expect(order?.remaining_debt).toBe(0);
  });
});

