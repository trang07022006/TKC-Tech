import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { RepairService } from '../../src/server/services/repair_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 4: Failed Repairs, Unused Parts & Consumed Costs (TH14, TH15, KT18, NT12)', () => {
  let db: D1DatabaseLocal;
  let repairService: RepairService;
  let invService: InventoryService;

  beforeEach(() => {
    db = createTestDb();
    repairService = new RepairService(db);
    invService = new InventoryService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-001', 'Hoàng Văn Thất Bại', '0933333333', 1);

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES 
        (1, 'CAP-TEST', 'Cáp Test Màn', 1, 'Sợi', 100000),
        (2, 'IC-AUDIO', 'IC Âm thanh', 1, 'Con', 200000);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 1000000);

      -- Seed stock
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'PNK-01', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES 
        (1, '2026-11-01', 1, 'MAIN_STORE', 5, 500000, 5),
        (1, '2026-11-01', 2, 'MAIN_STORE', 5, 1000000, 5);
    `);
  });

  it('TH14 & TH15 & KT18 & NT12: Sửa thất bại: Chi phí tiêu hao vẫn ghi nhận, đồ chưa dùng hoàn kho, thu phí kiểm tra', async () => {
    // 1. Intake customer phone with agreed check fee 50.000 VND
    const intake = await repairService.createRepairTicket({
      ticket_code: 'SC-FAIL-01',
      customer_id: 1,
      userId: 1,
      brand: 'Apple',
      model_name: 'iPhone 11 Vô Nước',
      customer_reported_fault: 'Rơi nước mất nguồn',
      agreed_check_fee: 50000,
    });

    // 2. Quote approved for testing: 600.000 VND
    await repairService.createQuote({
      ticketId: intake.ticketId,
      quoteDate: '2026-11-14',
      itemsDetailJson: JSON.stringify([{ item: 'Kiểm tra và cứu nguồn', price: 600000 }]),
      estimatedFee: 600000,
    });
    await repairService.approveQuote({ ticketId: intake.ticketId, version: 1, userId: 1, channel: 'CALL' });

    // 3. Issue 1 IC Audio (consumed/soldered during attempt, cost 200.000 VND)
    await repairService.issuePartsForRepair({
      ticketId: intake.ticketId,
      itemId: 2,
      quantity: 1,
      unitCost: 200000,
      userId: 1,
      date: '2026-11-14',
    });

    // 4. Issue 2 Cáp Test (cost 100.000/sợi = 200.000 VND)
    await repairService.issuePartsForRepair({
      ticketId: intake.ticketId,
      itemId: 1,
      quantity: 2,
      unitCost: 100000,
      userId: 1,
      date: '2026-11-14',
    });

    // Technicians test: 1 cáp test chưa dùng hoàn trả về kho tốt
    const usedCableRow = db.prepare('SELECT id FROM repair_parts_used WHERE ticket_id = ? AND item_id = 1')
      .bind(intake.ticketId)
      .first<{ id: number }>();

    await repairService.returnUnusedParts({
      usedPartId: usedCableRow!.id,
      returnQty: 1,
      condition: 'NEW',
      userId: 1,
      date: '2026-11-14',
    });

    // Stock for Cáp test: 5 - 2 + 1 = 4
    expect((await invService.getPartStockBalance(1)).totalQty).toBe(4);

    // 5. Board damaged beyond repair: Cancel repair, collect agreed check fee 50.000 VND
    await repairService.cancelRepair({
      ticketId: intake.ticketId,
      userId: 1,
      reason: 'Đứt mạch ngầm trên mainboard không thể cứu',
      collectedCheckFee: 50000,
      accountId: 1,
    });

    // Verify ticket status is CANCELLED_CANNOT_REPAIR
    const ticket = db.prepare('SELECT status FROM repair_tickets WHERE id = ?')
      .bind(intake.ticketId)
      .first<{ status: string }>();
    expect(ticket?.status).toBe('CANCELLED_CANNOT_REPAIR');

    // Customer device is returned to customer
    const dev = db.prepare("SELECT status FROM devices WHERE device_code LIKE 'DEV-CUST-%'")
      .first<{ status: string }>();
    expect(dev?.status).toBe('RETURNED_TO_CUSTOMER');

    // Consumed parts cost remains on record: 200.000 (IC) + 100.000 (1 cable used, 1 returned) = 300.000 VND
    const consumedParts = db.prepare('SELECT SUM((quantity - returned_qty) * unit_cost) as total FROM repair_parts_used WHERE ticket_id = ?')
      .bind(intake.ticketId)
      .first<{ total: number }>();
    expect(consumedParts?.total).toBe(300000);

    // Check fee collected: 50.000 VND
    const feeTx = db.prepare("SELECT amount FROM cash_transactions WHERE voucher_ref_type = 'CHECK_FEE' AND voucher_ref_id = ?")
      .bind(intake.ticketId)
      .first<{ amount: number }>();
    expect(feeTx?.amount).toBe(50000);

    // No service repair revenue was falsely created
    const saleRev = db.prepare("SELECT COUNT(*) as cnt FROM cash_transactions WHERE tx_type = 'IN_SALE'").first<{ cnt: number }>();
    expect(saleRev?.cnt).toBe(0);
  });
});

