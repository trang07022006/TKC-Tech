import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { ReportService } from '../../src/server/services/report_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 6: Monthly Inventory Nhập Xuất Tồn Report (NT19)', () => {
  let db: D1DatabaseLocal;
  let reportService: ReportService;

  beforeEach(() => {
    db = createTestDb();
    reportService = new ReportService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES 
        (1, 'MAN-IP11', 'Màn hình iPhone 11', 1, 'Cái', 1200000),
        (2, 'PIN-IP11', 'Pin iPhone 11', 1, 'Viên', 300000);

      -- 1. Opening balance before 2026-11-01
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'DK-01', 'IN_OPENING', 'CONFIRMED', '2026-10-31', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES 
        (1, '2026-10-31', 1, 'MAIN_STORE', 5, 4000000, 5),
        (1, '2026-10-31', 2, 'MAIN_STORE', 10, 1500000, 10);

      -- 2. In-period purchases in Nov 2026
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (2, 'PNK-01', 'IN_PURCHASE', 'CONFIRMED', '2026-11-05', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES 
        (2, '2026-11-05', 1, 'MAIN_STORE', 10, 8000000, 15),
        (2, '2026-11-05', 2, 'MAIN_STORE', 20, 3000000, 30);

      -- 3. In-period issues in Nov 2026
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (3, 'PXK-01', 'OUT_SALE', 'CONFIRMED', '2026-11-10', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES 
        (3, '2026-11-10', 1, 'MAIN_STORE', -3, -2400000, 12),
        (3, '2026-11-10', 2, 'MAIN_STORE', -8, -1200000, 22);
    `);
  });

  it('NT19: NXT Report balances for every item: Opening + In - Out = Closing', async () => {
    const report = await reportService.generateInventoryNXTReport('2026-11-01', '2026-11-30');
    expect(report.items).toHaveLength(2);

    const manItem = report.items.find((i) => i.itemCode === 'MAN-IP11')!;
    expect(manItem.openingQty).toBe(5);
    expect(manItem.inQty).toBe(10);
    expect(manItem.outQty).toBe(3);
    expect(manItem.closingQty).toBe(12); // 5 + 10 - 3 = 12
    expect(manItem.openingCost + manItem.inCost - manItem.outCost).toBe(manItem.closingCost);

    const pinItem = report.items.find((i) => i.itemCode === 'PIN-IP11')!;
    expect(pinItem.openingQty).toBe(10);
    expect(pinItem.inQty).toBe(20);
    expect(pinItem.outQty).toBe(8);
    expect(pinItem.closingQty).toBe(22); // 10 + 20 - 8 = 22
    expect(pinItem.openingCost + pinItem.inCost - pinItem.outCost).toBe(pinItem.closingCost);
  });
});

