import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { WarrantyService } from '../../src/server/services/warranty_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 5: Warranty Rights, Free Claims & Device Replacement (NT13, NT14, KT20, KT22)', () => {
  let db: D1DatabaseLocal;
  let warrantyService: WarrantyService;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    warrantyService = new WarrantyService(db);
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-BH-01', 'Đỗ Văn Bảo Hành', '0988888999', 1);

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PIN-IP13-BH', 'Pin iPhone 13 Bảo Hành', 1, 'Viên', 400000);

      -- Seed stock: 5 pin (cost 200.000 đ/viên)
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'PNK-BH-01', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (1, '2026-11-01', 1, 'MAIN_STORE', 5, 1000000, 5);
    `);
  });

  it('KT20: One phone can have multiple entitlements with different expiration dates', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-IP13-MULTI-01',
      brand: 'Apple',
      model_name: 'iPhone 13',
      unit_cost: 10000000,
      status: 'SOLD',
    });

    // Entitlement 1: Screen warranty 3 months (ends 2027-02-14)
    db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES ('BH-MAN-01', ?, 'Màn hình hiển thị', '2026-11-14', '2027-02-14', '2027-02-14', 'ACTIVE', 'hash1')
    `).run(dev.id);

    // Entitlement 2: Mainboard warranty 12 months (ends 2027-11-14)
    db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES ('BH-MAIN-01', ?, 'Bo mạch chủ (Mainboard)', '2026-11-14', '2027-11-14', '2027-11-14', 'ACTIVE', 'hash2')
    `).run(dev.id);

    const entitlements = db.prepare('SELECT entitlement_code, component_name, current_end_date FROM warranty_entitlements WHERE device_id = ?')
      .bind(dev.id)
      .all<{ entitlement_code: string; component_name: string; current_end_date: string }>();

    expect(entitlements.results).toHaveLength(2);
    expect(entitlements.results[0].current_end_date).toBe('2027-02-14');
    expect(entitlements.results[1].current_end_date).toBe('2027-11-14');
  });

  it('NT13 & Invariant 14: Warranty claim with free part replacement: 0 revenue, cost charged to warranty', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-IP13-CLAIM-01',
      brand: 'Apple',
      model_name: 'iPhone 13',
      unit_cost: 10000000,
      status: 'SOLD',
    });

    // Active entitlement
    const entRes = db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES ('BH-CLAIM-01', ?, 'Pin bảo hành', '2026-11-01', '2027-05-01', '2027-05-01', 'ACTIVE', 'hash_claim')
    `).run(dev.id);
    const entitlementId = Number(entRes.lastInsertRowid);

    // Intake claim
    const claim = await warrantyService.createClaim({
      claim_code: 'LBH-2026-0001',
      entitlement_id: entitlementId,
      claim_date: '2026-11-14',
      received_date: '2026-11-14',
      reported_fault: 'Pin tụt nhanh sập nguồn',
      userId: 1,
    });
    expect(claim.claimId).toBeDefined();

    // Resolve with free pin replacement (unit cost 200.000 VND)
    await warrantyService.resolveWithPartReplacement({
      claimId: claim.claimId,
      itemId: 1,
      quantity: 1,
      unitCost: 200000,
      userId: 1,
      date: '2026-11-14',
    });

    // Invariant: Pin stock decreased by 1
    expect((await invService.getPartStockBalance(1)).totalQty).toBe(4);

    // Invariant: Claim is COMPLETED with resolution_cost = 200.000 VND
    const claimRow = db.prepare('SELECT status, resolution_cost, resolution_type FROM warranty_claims WHERE id = ?')
      .bind(claim.claimId)
      .first<{ status: string; resolution_cost: number; resolution_type: string }>();
    expect(claimRow?.status).toBe('COMPLETED');
    expect(claimRow?.resolution_cost).toBe(200000);
    expect(claimRow?.resolution_type).toBe('REPLACE_PART');

    // Invariant 14: Absolutely NO sales revenue was generated
    const salesCount = db.prepare("SELECT COUNT(*) as cnt FROM cash_transactions WHERE tx_type = 'IN_SALE'").first<{ cnt: number }>();
    expect(salesCount?.cnt).toBe(0);
  });

  it('TH20 & KT22 & NT14: Warranty device swap: issues replacement phone, retrieves faulty phone, transfers warranty term, no fake revenue', async () => {
    // Old phone
    const oldDev = await invService.createDevice({
      device_code: 'DEV-OLD-DEFECTIVE',
      brand: 'Apple',
      model_name: 'iPhone 13 128GB Lỗi Màn',
      unit_cost: 10000000,
      status: 'SOLD',
    });

    // Replacement phone in stock
    const replDev = await invService.createDevice({
      device_code: 'DEV-REPLACEMENT-01',
      brand: 'Apple',
      model_name: 'iPhone 13 128GB Chuẩn',
      unit_cost: 10500000,
      status: 'IN_STOCK',
    });

    // Old entitlement (ends 2027-05-14)
    const entRes = db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES ('BH-OLD-01', ?, 'Toàn bộ máy', '2026-11-14', '2027-05-14', '2027-05-14', 'ACTIVE', 'hash_old')
    `).run(oldDev.id);
    const oldEntId = Number(entRes.lastInsertRowid);

    // Create warranty claim
    const claim = await warrantyService.createClaim({
      claim_code: 'LBH-SWAP-01',
      entitlement_id: oldEntId,
      claim_date: '2026-11-14',
      received_date: '2026-11-14',
      reported_fault: 'Mất nguồn không sửa được',
      userId: 1,
    });

    // Swap phone
    const swapRes = await warrantyService.resolveWithDeviceReplacement({
      claimId: claim.claimId,
      newDeviceId: replDev.id,
      userId: 1,
      date: '2026-11-15',
    });

    expect(swapRes.newEntitlementCode).toBeDefined();

    // 1. Replacement phone status is now SOLD
    const replDevStatus = db.prepare('SELECT status, current_location FROM devices WHERE id = ?')
      .bind(replDev.id)
      .first<{ status: string; current_location: string }>();
    expect(replDevStatus?.status).toBe('SOLD');
    expect(replDevStatus?.current_location).toBe('RETURNED_CUSTOMER');

    // 2. Old phone status is WARRANTY_HOLD, FAULTY
    const oldDevStatus = db.prepare('SELECT status, appearance_grade, current_location FROM devices WHERE id = ?')
      .bind(oldDev.id)
      .first<{ status: string; appearance_grade: string; current_location: string }>();
    expect(oldDevStatus?.status).toBe('WARRANTY_HOLD');
    expect(oldDevStatus?.appearance_grade).toBe('FAULTY');
    expect(oldDevStatus?.current_location).toBe('MAIN_STORE');

    // 3. Old entitlement is REPLACED
    const oldEntStatus = db.prepare('SELECT status FROM warranty_entitlements WHERE id = ?').bind(oldEntId).first<{ status: string }>();
    expect(oldEntStatus?.status).toBe('REPLACED');

    // 4. New entitlement inherited remaining period (2027-05-14)
    const newEnt = db.prepare('SELECT current_end_date, status, device_id FROM warranty_entitlements WHERE entitlement_code = ?')
      .bind(swapRes.newEntitlementCode)
      .first<{ current_end_date: string; status: string; device_id: number }>();
    expect(newEnt?.status).toBe('ACTIVE');
    expect(newEnt?.device_id).toBe(replDev.id);
    expect(newEnt?.current_end_date).toBe('2027-05-14');

    // 5. Invariant KT22: Absolutely NO fake sales revenue created
    const saleOrders = db.prepare("SELECT COUNT(*) as cnt FROM orders WHERE status = 'DELIVERED'").first<{ cnt: number }>();
    expect(saleOrders?.cnt).toBe(0);
  });
});

