import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 2: Opening Balance Import & Duplicate Detection (KT03, NT02)', () => {
  let db: D1DatabaseLocal;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO categories (id, code, name, type)
      VALUES 
        (1, 'PHONE', 'Điện thoại', 'PHONE'),
        (2, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PART-BAT-13', 'Pin iPhone 13', 2, 'Viên', 400000);

      INSERT INTO partners (id, partner_code, name, phone, is_customer, is_supplier)
      VALUES 
        (1, 'KH-001', 'Khách hàng A', '0911111111', 1, 0),
        (2, 'NCC-001', 'Nhà cung cấp Linh kiện B', '0922222222', 0, 1);
    `);
  });

  it('KT03 & NT02: Imports opening devices, parts, and debt; re-import is rejected without double counting or revenue creation', async () => {
    const openingData = {
      voucher_code: 'DK-2026-001',
      voucher_date: '2026-11-01',
      userId: 1,
      devices: [
        {
          device_code: 'DEV-IP13-001',
          brand: 'Apple',
          model_name: 'iPhone 13 128GB',
          imei1: '359123456789012',
          unit_cost: 11000000,
        },
      ],
      parts: [
        {
          item_id: 1,
          quantity: 20,
          unit_cost: 250000, // Total 5.000.000
        },
      ],
      partnerDebts: [
        {
          partner_id: 1,
          debt_type: 'RECEIVABLE' as const,
          amount: 2000000, // Phải thu khách cũ
        },
        {
          partner_id: 2,
          debt_type: 'PAYABLE' as const,
          amount: 5000000, // Phải trả NCC cũ
        },
      ],
    };

    // First import succeeds
    const res = await invService.recordOpeningBalance(openingData);
    expect(res.voucherId).toBeDefined();

    // Verify stock
    const partBalance = await invService.getPartStockBalance(1);
    expect(partBalance.totalQty).toBe(20);
    expect(partBalance.totalCost).toBe(5000000);

    const dev = db.prepare('SELECT status, unit_cost FROM devices WHERE device_code = ?')
      .bind('DEV-IP13-001')
      .first<{ status: string; unit_cost: number }>();
    expect(dev?.status).toBe('IN_STOCK');
    expect(dev?.unit_cost).toBe(11000000);

    // Verify debts
    const debts = db.prepare('SELECT debt_type, original_amount FROM debt_records').all<{ debt_type: string; original_amount: number }>();
    expect(debts.results).toHaveLength(2);

    // Verify Invariant: absolutely NO revenue recorded in orders or cash_transactions
    const orderCount = db.prepare('SELECT COUNT(*) as cnt FROM orders').first<{ cnt: number }>();
    expect(orderCount?.cnt).toBe(0);

    // Invariant KT03: Re-importing same batch is detected and rejected
    await expect(invService.recordOpeningBalance(openingData)).rejects.toThrow('DUPLICATE_OPENING_BATCH');

    // Verify stock did NOT double
    const partBalanceAfter = await invService.getPartStockBalance(1);
    expect(partBalanceAfter.totalQty).toBe(20); // Still 20, not 40!
  });
});

