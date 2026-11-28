import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { WarrantyService } from '../../src/server/services/warranty_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 5: Recurring Warranty Claims & Supplier Reimbursement (KT23, KT24)', () => {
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
      VALUES (1, 'KH-001', 'Khách hàng C', '0912121212', 1);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 0);
    `);
  });

  it('KT23: Counts recurring warranty claims per device accurately', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-RECUR-01',
      brand: 'Samsung',
      model_name: 'Galaxy A54',
      unit_cost: 6000000,
      status: 'SOLD',
    });

    const entRes = db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES ('BH-RECUR-01', ?, 'Toàn bộ máy', '2026-11-01', '2027-11-01', '2027-11-01', 'ACTIVE', 'hash_rec')
    `).run(dev.id);
    const entitlementId = Number(entRes.lastInsertRowid);

    expect(await warrantyService.countDeviceClaims(dev.id)).toBe(0);

    // Lần 1: Lỗi loa
    await warrantyService.createClaim({
      claim_code: 'LBH-01',
      entitlement_id: entitlementId,
      claim_date: '2026-11-05',
      received_date: '2026-11-05',
      reported_fault: 'Mất loa ngoài',
      userId: 1,
    });
    expect(await warrantyService.countDeviceClaims(dev.id)).toBe(1);

    // Lần 2: Lỗi tái diễn
    await warrantyService.createClaim({
      claim_code: 'LBH-02',
      entitlement_id: entitlementId,
      claim_date: '2026-11-10',
      received_date: '2026-11-10',
      reported_fault: 'Lại mất loa ngoài sau 5 ngày',
      userId: 1,
    });
    expect(await warrantyService.countDeviceClaims(dev.id)).toBe(2);

    // Lần 3: Cảnh báo lỗi tái diễn nhiều lượt
    await warrantyService.createClaim({
      claim_code: 'LBH-03',
      entitlement_id: entitlementId,
      claim_date: '2026-11-14',
      received_date: '2026-11-14',
      reported_fault: 'Loa rè nghiêm trọng',
      userId: 1,
    });
    const claimCount = await warrantyService.countDeviceClaims(dev.id);
    expect(claimCount).toBe(3);
  });

  it('KT24: Supplier reimbursement - requested is not income until received; does not double-count profit', async () => {
    const dev = await invService.createDevice({
      device_code: 'DEV-REIMB-01',
      brand: 'Apple',
      model_name: 'iPhone 13',
      unit_cost: 10000000,
      status: 'SOLD',
    });

    const entRes = db.getRawDb().prepare(`
      INSERT INTO warranty_entitlements (
        entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
      ) VALUES ('BH-REIMB-01', ?, 'Toàn bộ máy', '2026-11-01', '2027-11-01', '2027-11-01', 'ACTIVE', 'hash_reimb')
    `).run(dev.id);
    const entitlementId = Number(entRes.lastInsertRowid);

    const claim = await warrantyService.createClaim({
      claim_code: 'LBH-SUPP-01',
      entitlement_id: entitlementId,
      claim_date: '2026-11-14',
      received_date: '2026-11-14',
      reported_fault: 'Lỗi bo mạch từ NCC',
      userId: 1,
    });

    // 1. Request supplier reimbursement: 500.000 VND
    await warrantyService.updateSupplierReimbursement({
      claimId: claim.claimId,
      status: 'REQUESTED',
      amount: 500000,
      userId: 1,
    });

    // Invariant KT24: Still 0 cash received
    const cashBefore = db.prepare('SELECT COUNT(*) as cnt FROM cash_transactions').first<{ cnt: number }>();
    expect(cashBefore?.cnt).toBe(0);

    // 2. Supplier approves: status APPROVED, cash still 0
    await warrantyService.updateSupplierReimbursement({
      claimId: claim.claimId,
      status: 'APPROVED',
      amount: 500000,
      userId: 1,
    });
    const cashApproved = db.prepare('SELECT COUNT(*) as cnt FROM cash_transactions').first<{ cnt: number }>();
    expect(cashApproved?.cnt).toBe(0);

    // 3. Supplier transfers money: status RECEIVED -> cash transaction recorded
    await warrantyService.updateSupplierReimbursement({
      claimId: claim.claimId,
      status: 'RECEIVED',
      amount: 500000,
      accountId: 1,
      userId: 1,
    });

    const cashReceived = db.prepare("SELECT amount FROM cash_transactions WHERE voucher_ref_type = 'SUPPLIER_REIMBURSEMENT'")
      .first<{ amount: number }>();
    expect(cashReceived?.amount).toBe(500000);
  });
});

