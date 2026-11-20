import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 0 Prototype: Concurrent Inventory Part Issue (KT10)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();
    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'CAT-PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PART-BAT-IP13', 'Pin iPhone 13 Deji', 1, 'Viên', 450000);

      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'PNK-001', 'IN_PURCHASE', 'CONFIRMED', '2026-11-01', 1);

      -- Stock is exactly 1 item in ledger
      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (1, '2026-11-01', 1, 'MAIN_STORE', 1, 300000, 1);
    `);
  });

  function getAvailableStock(itemId: number): number {
    const row = db.prepare(`
      SELECT SUM(change_qty) as total_qty FROM inventory_ledger WHERE item_id = ?
    `).bind(itemId).first<{ total_qty: number }>();
    return row?.total_qty ?? 0;
  }

  function issuePartAtomic(itemId: number, qty: number, voucherCode: string) {
    // In D1, an atomic inventory issue validates stock inside transaction
    db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      const currentStock = getAvailableStock(itemId);
      if (currentStock < qty) {
        throw new Error(`INSUFFICIENT_STOCK: available=${currentStock}, requested=${qty}`);
      }

      // Record voucher
      const vResult = db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (voucher_code, voucher_type, status, voucher_date, created_by)
        VALUES (?, 'OUT_REPAIR', 'CONFIRMED', '2026-11-14', 1)
      `).run(voucherCode);

      const voucherId = Number(vResult.lastInsertRowid);

      // Record ledger
      db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
        VALUES (?, '2026-11-14', ?, 'MAIN_STORE', ?, ?, ?)
      `).run(voucherId, itemId, -qty, -300000 * qty, currentStock - qty);

      db.getRawDb().exec('COMMIT');
      return { success: true };
    } catch (err) {
      db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  it('KT10: Two workers taking the last part - total issued never exceeds available stock, no negative inventory', () => {
    expect(getAvailableStock(1)).toBe(1);

    // Request 1 takes 1 part
    const res1 = issuePartAtomic(1, 1, 'PXK-REQ-001');
    expect(res1.success).toBe(true);

    // Request 2 attempts to take 1 part, but stock is now 0
    expect(() => issuePartAtomic(1, 1, 'PXK-REQ-002')).toThrow('INSUFFICIENT_STOCK');

    // Final stock is 0, never negative
    expect(getAvailableStock(1)).toBe(0);

    // Exactly 1 out-voucher recorded
    const count = db.prepare("SELECT COUNT(*) as cnt FROM inventory_vouchers WHERE voucher_type = 'OUT_REPAIR'").first<{ cnt: number }>();
    expect(count?.cnt).toBe(1);
  });
});
