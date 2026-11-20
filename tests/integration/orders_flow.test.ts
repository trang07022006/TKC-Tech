import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { SalesService } from '../../src/server/services/sales_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 3: Sales Orders, Deposits & Combined Payments (KT08, NT04, NT05)', () => {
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
      VALUES (1, 'KH-001', 'Nguyễn Thị Hoa', '0944444444', 1);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES 
        (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 5000000),
        (2, 'NH_VIETCOMBANK', 'Tài khoản Vietcombank', 'BANK', 20000000);
    `);
  });

  it('NT04 & NT05 & KT08: Deposit reservation, combined cash + bank delivery, warranty generation', async () => {
    // 1. Create phone in stock
    const dev = await invService.createDevice({
      device_code: 'DEV-IP13-DEP-01',
      brand: 'Apple',
      model_name: 'iPhone 13 128GB',
      unit_cost: 11000000,
      status: 'IN_STOCK',
    });

    // 2. Customer puts deposit of 2.000.000 VND to reserve phone (sale price 14.000.000 VND)
    const orderRes = await salesService.createSalesOrder({
      order_code: 'DH-2026-001',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-10',
      deviceId: dev.id,
      sale_price: 14000000,
      deposit_amount: 2000000,
      deposit_account_id: 1, // Cash
      warranty_months: 6,
    });

    expect(orderRes.orderId).toBeDefined();

    // Verify device status is RESERVED, not SOLD yet
    const devAfterDep = db.prepare('SELECT status FROM devices WHERE id = ?').bind(dev.id).first<{ status: string }>();
    expect(devAfterDep?.status).toBe('RESERVED');

    // Verify deposit cash transaction recorded
    const depTx = db.prepare("SELECT amount FROM cash_transactions WHERE tx_type = 'IN_DEPOSIT' AND voucher_ref_id = ?")
      .bind(orderRes.orderId)
      .first<{ amount: number }>();
    expect(depTx?.amount).toBe(2000000);

    // 3. Handover and Delivery: Customer pays remaining 12.000.000 VND split:
    // 5.000.000 VND cash + 7.000.000 VND bank transfer (NT05)
    const deliverRes = await salesService.deliverOrder({
      orderId: orderRes.orderId,
      deliveryDate: '2026-11-14',
      userId: 1,
      cashPayment: { account_id: 1, amount: 5000000 },
      bankPayment: { account_id: 2, amount: 7000000 },
    });

    expect(deliverRes.entitlementCode).toBeDefined();
    expect(deliverRes.trackingToken).toBeDefined();

    // Verify device status is now SOLD
    const devFinal = db.prepare('SELECT status, current_location FROM devices WHERE id = ?').bind(dev.id).first<{ status: string; current_location: string }>();
    expect(devFinal?.status).toBe('SOLD');
    expect(devFinal?.current_location).toBe('RETURNED_CUSTOMER');

    // Verify total paid on order is exactly 14.000.000 VND, debt = 0
    const orderFinal = db.prepare('SELECT status, paid_amount, remaining_debt FROM orders WHERE id = ?').bind(orderRes.orderId).first<{ status: string; paid_amount: number; remaining_debt: number }>();
    expect(orderFinal?.status).toBe('DELIVERED');
    expect(orderFinal?.paid_amount).toBe(14000000);
    expect(orderFinal?.remaining_debt).toBe(0);

    // Verify cash transactions: 1 deposit (2M) + 1 sale cash (5M) + 1 sale bank (7M) = 14M total
    const txs = db.prepare('SELECT tx_type, amount FROM cash_transactions WHERE voucher_ref_id = ?').bind(orderRes.orderId).all<{ tx_type: string; amount: number }>();
    expect(txs.results).toHaveLength(3);
    const sumTxs = txs.results.reduce((acc, t) => acc + t.amount, 0);
    expect(sumTxs).toBe(14000000);

    // Verify warranty entitlement created for 6 months
    const warranty = db.prepare('SELECT start_date, current_end_date, status FROM warranty_entitlements WHERE entitlement_code = ?')
      .bind(deliverRes.entitlementCode)
      .first<{ start_date: string; current_end_date: string; status: string }>();
    expect(warranty?.status).toBe('ACTIVE');
    expect(warranty?.start_date).toBe('2026-11-14');
    expect(warranty?.current_end_date).toBe('2027-05-14');
  });

  it('TH07 & KT08: Customer cancels deposit -> frees device back to IN_STOCK, records refund', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-IP12-DEP-02',
      brand: 'Apple',
      model_name: 'iPhone 12',
      unit_cost: 8000000,
      status: 'IN_STOCK',
    });

    const orderRes = await salesService.createSalesOrder({
      order_code: 'DH-CANCEL-001',
      partner_id: 1,
      userId: 1,
      order_date: '2026-11-10',
      deviceId: dev.id,
      sale_price: 10000000,
      deposit_amount: 1000000,
      deposit_account_id: 1,
    });

    // Device is RESERVED
    expect(db.prepare('SELECT status FROM devices WHERE id = ?').bind(dev.id).first<{ status: string }>()?.status).toBe('RESERVED');

    // Customer cancels deposit, store refunds 1.000.000 VND
    await salesService.cancelDeposit(orderRes.orderId, 1, 1000000, 1);

    // Device is back to IN_STOCK
    expect(db.prepare('SELECT status FROM devices WHERE id = ?').bind(dev.id).first<{ status: string }>()?.status).toBe('IN_STOCK');

    // Order status is CANCELLED
    expect(db.prepare('SELECT status FROM orders WHERE id = ?').bind(orderRes.orderId).first<{ status: string }>()?.status).toBe('CANCELLED');

    // Refund transaction recorded
    const refTx = db.prepare("SELECT amount FROM cash_transactions WHERE tx_type = 'OUT_REFUND' AND voucher_ref_id = ?")
      .bind(orderRes.orderId)
      .first<{ amount: number }>();
    expect(refTx?.amount).toBe(1000000);
  });
});

