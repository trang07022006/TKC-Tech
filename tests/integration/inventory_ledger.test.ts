import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 2: Inventory Ledger, Pin Stock Audit & Location Transfer (KT05, KT25, NT18, TH24, TH25)', () => {
  let db: D1DatabaseLocal;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PIN-IP11', 'Pin iPhone 11', 1, 'Viên', 350000);
    `);
  });

  it('KT05: Pin inventory balance: Đầu 20 + Nhập 30 - Bán 5 - Sửa 12 - Bảo hành 3 = Cuối 30', async () => {
    // 1. Đầu kỳ: 20 viên, vốn 200.000 đ/viên = 4.000.000 đ
    await invService.recordOpeningBalance({
      voucher_code: 'DK-PIN-01',
      voucher_date: '2026-11-01',
      userId: 1,
      parts: [{ item_id: 1, quantity: 20, unit_cost: 200000 }],
    });

    let balance = await invService.getPartStockBalance(1);
    expect(balance.totalQty).toBe(20);

    // 2. Nhập mua: 30 viên, giá 220.000 đ/viên = 6.600.000 đ
    // Tổng cộng: 50 viên, vốn 10.600.000 đ (bình quân 212.000 đ/viên)
    db.getRawDb().exec(`
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (10, 'PNK-PIN-02', 'IN_PURCHASE', 'CONFIRMED', '2026-11-05', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (10, '2026-11-05', 1, 'MAIN_STORE', 30, 6600000, 50);
    `);

    balance = await invService.getPartStockBalance(1);
    expect(balance.totalQty).toBe(50);
    expect(balance.totalCost).toBe(10600000);

    // 3. Xuất bán lẻ: 5 viên
    db.getRawDb().exec(`
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (11, 'PXK-BAN-01', 'OUT_SALE', 'CONFIRMED', '2026-11-08', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (11, '2026-11-08', 1, 'MAIN_STORE', -5, -1060000, 45);
    `);

    // 4. Xuất sửa chữa có phí: 12 viên
    db.getRawDb().exec(`
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (12, 'PXK-SUA-01', 'OUT_REPAIR', 'CONFIRMED', '2026-11-10', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (12, '2026-11-10', 1, 'MAIN_STORE', -12, -2544000, 33);
    `);

    // 5. Xuất bảo hành miễn phí: 3 viên
    db.getRawDb().exec(`
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (13, 'PXK-BH-01', 'OUT_WARRANTY', 'CONFIRMED', '2026-11-12', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (13, '2026-11-12', 1, 'MAIN_STORE', -3, -636000, 30);
    `);

    // Cuối kỳ tính theo sổ sách = 30 viên
    balance = await invService.getPartStockBalance(1);
    expect(balance.totalQty).toBe(30);

    // Bảng chi tiết từng loại xuất đối chiếu riêng
    const ledgerOutSummary = db.prepare(`
      SELECT v.voucher_type, SUM(ABS(l.change_qty)) as total_out
      FROM inventory_ledger l
      JOIN inventory_vouchers v ON l.voucher_id = v.id
      WHERE l.item_id = 1 AND l.change_qty < 0
      GROUP BY v.voucher_type
    `).all<{ voucher_type: string; total_out: number }>();

    const outMap = Object.fromEntries(ledgerOutSummary.results.map((r) => [r.voucher_type, r.total_out]));
    expect(outMap['OUT_SALE']).toBe(5);
    expect(outMap['OUT_REPAIR']).toBe(12);
    expect(outMap['OUT_WARRANTY']).toBe(3);
  });

  it('KT25 & NT18: Stock count audit with variance of 1 item generates adjustment voucher', async () => {
    // Current book stock is 30 pin
    db.getRawDb().exec(`
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (20, 'V-INIT', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (20, '2026-11-01', 1, 'MAIN_STORE', 30, 6000000, 30);
    `);

    expect((await invService.getPartStockBalance(1)).totalQty).toBe(30);

    // Physical count is 29 (missing 1 pin, diff = -1)
    const auditRes = await invService.recordStockAuditAdjustment({
      voucher_code: 'KK-2026-11-01',
      voucher_date: '2026-11-14',
      userId: 1,
      itemId: 1,
      bookQty: 30,
      actualCountQty: 29,
      unitCost: 200000,
      reason: 'Hụt 1 viên pin qua kiểm kê thực tế',
    });

    expect(auditRes.diffQty).toBe(-1);

    // Stock after audit adjustment is 29
    expect((await invService.getPartStockBalance(1)).totalQty).toBe(29);
  });

  it('KT25 & TH25: Location transfer between MAIN_STORE and COUNTER cancels out in store-wide total', async () => {
    // Device in MAIN_STORE
    const dev = await invService.createDevice({
      device_code: 'DEV-IP12-001',
      brand: 'Apple',
      model_name: 'iPhone 12',
      current_location: 'MAIN_STORE',
      status: 'IN_STOCK',
      unit_cost: 8000000,
    });

    // Transfer device to COUNTER
    const transfer = await invService.transferLocation({
      voucher_code: 'CK-2026-001',
      voucher_date: '2026-11-14',
      from_location: 'MAIN_STORE',
      to_location: 'COUNTER',
      userId: 1,
      deviceId: dev.id,
    });

    expect(transfer.voucherId).toBeDefined();

    // Device location is now COUNTER
    const updatedDev = db.prepare('SELECT current_location FROM devices WHERE id = ?')
      .bind(dev.id)
      .first<{ current_location: string }>();
    expect(updatedDev?.current_location).toBe('COUNTER');

    // Store-wide device stock change sum for this voucher is EXACTLY 0 (-1 + 1 = 0)
    const storeWideSum = db.prepare(`
      SELECT SUM(change_qty) as net_change FROM inventory_ledger WHERE voucher_id = ?
    `).bind(transfer.voucherId).first<{ net_change: number }>();

    expect(storeWideSum?.net_change).toBe(0);
  });
});

