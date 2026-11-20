import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 2: Purchases, Cost Allocation & Supplier Returns (KT04, NT03, TH03, TH04, TH05)', () => {
  let db: D1DatabaseLocal;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_supplier)
      VALUES (1, 'NCC-APPLE', 'Đại lý phân phối Apple', '0933333333', 1);
    `);
  });

  it('NT03: Freight cost allocation to purchased devices unit cost', async () => {
    // Nhập 2 chiếc iPhone 14, giá mua 10.000.000 đ/chiếc, chi phí vận chuyển phân bổ 200.000 đ (tức 100.000 đ/chiếc)
    // Giá vốn từng máy ghi nhận = 10.100.000 đ
    const receipt = await invService.recordPurchaseReceipt({
      voucher_code: 'PNK-2026-001',
      voucher_date: '2026-11-05',
      supplier_id: 1,
      userId: 1,
      freight_cost: 200000,
      devices: [
        {
          device_code: 'DEV-IP14-001',
          brand: 'Apple',
          model_name: 'iPhone 14 128GB',
          imei1: '351111111111111',
          purchase_price: 10000000,
        },
        {
          device_code: 'DEV-IP14-002',
          brand: 'Apple',
          model_name: 'iPhone 14 128GB',
          imei1: '352222222222222',
          purchase_price: 10000000,
        },
      ],
    });

    expect(receipt.voucherId).toBeDefined();

    // Verify each device has unit_cost = 10.100.000 đ
    const dev1 = db.prepare('SELECT unit_cost, current_location, status FROM devices WHERE device_code = ?')
      .bind('DEV-IP14-001')
      .first<{ unit_cost: number; current_location: string; status: string }>();

    expect(dev1?.unit_cost).toBe(10100000);
    expect(dev1?.current_location).toBe('MAIN_STORE');
    expect(dev1?.status).toBe('IN_STOCK');

    const dev2 = db.prepare('SELECT unit_cost FROM devices WHERE device_code = ?')
      .bind('DEV-IP14-002')
      .first<{ unit_cost: number }>();
    expect(dev2?.unit_cost).toBe(10100000);

    // Verify payable debt: 20.000.000 + 200.000 = 20.200.000 đ
    const debt = db.prepare('SELECT original_amount FROM debt_records WHERE ref_id = ?')
      .bind(receipt.voucherId)
      .first<{ original_amount: number }>();
    expect(debt?.original_amount).toBe(20200000);
  });

  it('TH04 & KT04: Return faulty device to supplier decreases stock and creates receivable debt', async () => {
    // Create an in-stock device
    const dev = await invService.createDevice({
      device_code: 'DEV-FAULTY-01',
      brand: 'Apple',
      model_name: 'iPhone 13 Lỗi Camera',
      unit_cost: 8000000,
      status: 'IN_STOCK',
    });

    // Return to supplier
    const ret = await invService.returnGoodsToSupplier({
      voucher_code: 'PTT-2026-001',
      voucher_date: '2026-11-06',
      supplier_id: 1,
      userId: 1,
      deviceId: dev.id,
      refund_amount: 8000000,
      reason: 'Lỗi camera từ nhà sản xuất',
    });
    expect(ret.voucherId).toBeDefined();

    // Device status is no longer IN_STOCK
    const updatedDev = db.prepare('SELECT status, current_location FROM devices WHERE id = ?')
      .bind(dev.id)
      .first<{ status: string; current_location: string }>();
    expect(updatedDev?.status).toBe('RETURNED_TO_CUSTOMER');
    expect(updatedDev?.current_location).toBe('SUPPLIER');

    // Receivable debt created from supplier
    const recDebt = db.prepare("SELECT original_amount FROM debt_records WHERE debt_type = 'RECEIVABLE' AND ref_id = ?")
      .bind(ret.voucherId)
      .first<{ original_amount: number }>();
    expect(recDebt?.original_amount).toBe(8000000);
  });

  it('TH05 & KT04: Inbound warranty dispatch changes location to SUPPLIER; ownership remains STORE', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-WARRANTY-01',
      brand: 'Samsung',
      model_name: 'Galaxy S23',
      unit_cost: 12000000,
      ownership: 'STORE',
      status: 'IN_STOCK',
    });

    await invService.dispatchSupplierWarranty(dev.id, 1, 1);

    const devAfter = db.prepare('SELECT ownership, current_location, status, unit_cost FROM devices WHERE id = ?')
      .bind(dev.id)
      .first<{ ownership: string; current_location: string; status: string; unit_cost: number }>();

    expect(devAfter?.ownership).toBe('STORE'); // Invariant: Vẫn thuộc sở hữu cửa hàng
    expect(devAfter?.current_location).toBe('SUPPLIER'); // Vị trí chuyển sang NCC
    expect(devAfter?.status).toBe('WARRANTY_HOLD');
    expect(devAfter?.unit_cost).toBe(12000000); // Giá trị tài sản không bị giảm thành chi phí
  });
});

