import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 0 Prototype: D1 Atomic Transactions & Mid-Batch Rollback (KT12)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();
    // Seed initial admin, store, and cash account
    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 'salt', 'hash', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_TIEN_MAT', 'Quỹ tiền mặt tại cửa hàng', 'CASH', 10000000);

      INSERT INTO partners (id, partner_code, name, phone)
      VALUES (1, 'KH-001', 'Khách hàng A', '0912345678');

      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES (1, 'DEV-IP13-001', 'Apple', 'iPhone 13 128GB', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 10000000);
    `);
  });

  it('KT12: Mid-batch error rolls back everything; no partial order or cash record is created', async () => {
    // Attempt to create an order, record payment, and reserve device, BUT statement 3 intentionally fails foreign key or check constraint
    const stmt1 = db.prepare(`
      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, created_by)
      VALUES (100, 'ORD-FAIL-01', 1, 'SALE', 'PAID', '2026-11-14', 12000000, 12000000, 1)
    `);

    const stmt2 = db.prepare(`
      INSERT INTO cash_transactions (tx_code, tx_type, account_id, partner_id, amount, tx_date, status, created_by)
      VALUES ('TX-FAIL-01', 'IN_SALE', 1, 1, 12000000, '2026-11-14', 'RECONCILED', 1)
    `);

    // Statement 3 deliberately violates FOREIGN KEY or CHECK constraint (e.g. invalid partner_id 999999)
    const stmt3 = db.prepare(`
      INSERT INTO order_lines (order_id, line_type, device_id, quantity, unit_price, line_total)
      VALUES (100, 'INVALID_TYPE', 1, 1, 12000000, 12000000)
    `);

    // Execution should throw
    await expect(db.batch([stmt1, stmt2, stmt3])).rejects.toThrow();

    // Verify Invariant: absolutely nothing was written to orders or cash_transactions
    const orderCheck = db.prepare('SELECT COUNT(*) as cnt FROM orders WHERE id = 100').first<{ cnt: number }>();
    expect(orderCheck?.cnt).toBe(0);

    const cashCheck = db.prepare("SELECT COUNT(*) as cnt FROM cash_transactions WHERE tx_code = 'TX-FAIL-01'").first<{ cnt: number }>();
    expect(cashCheck?.cnt).toBe(0);

    // Device status remains IN_STOCK
    const devCheck = db.prepare('SELECT status FROM devices WHERE id = 1').first<{ status: string }>();
    expect(devCheck?.status).toBe('IN_STOCK');
  });
});

