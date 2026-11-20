import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { RepairService } from '../../src/server/services/repair_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 4: Versioned Quotes & Budget Limit Guard (TH12, KT17)', () => {
  let db: D1DatabaseLocal;
  let repairService: RepairService;

  beforeEach(() => {
    db = createTestDb();
    repairService = new RepairService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-001', 'Nguyễn Văn A', '0912345678', 1);

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES 
        (1, 'CAM-IP12', 'Cụm Camera iPhone 12', 1, 'Bộ', 800000),
        (2, 'IC-NGUON', 'IC Nguồn', 1, 'Con', 300000);

      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'V-INIT-QUOTE', 'IN_OPENING', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (1, '2026-11-01', 1, 'MAIN_STORE', 10, 8000000, 10);
    `);
  });

  it('TH12 & KT17: Cannot issue parts exceeding approved quote budget; unblocked when version 2 is approved', async () => {
    const intake = await repairService.createRepairTicket({
      ticket_code: 'SC-BUDGET-01',
      customer_id: 1,
      userId: 1,
      brand: 'Apple',
      model_name: 'iPhone 12',
      customer_reported_fault: 'Hỏng camera',
    });

    // Quote v1: 500.000 VND
    await repairService.createQuote({
      ticketId: intake.ticketId,
      quoteDate: '2026-11-14',
      itemsDetailJson: JSON.stringify([{ item: 'Sửa camera', price: 500000 }]),
      estimatedFee: 500000,
    });

    await repairService.approveQuote({
      ticketId: intake.ticketId,
      version: 1,
      userId: 1,
      channel: 'CALL',
    });

    // Attempting to issue camera replacement part costing 800.000 VND (exceeds 500.000 VND budget)
    await expect(
      repairService.issuePartsForRepair({
        ticketId: intake.ticketId,
        itemId: 1,
        quantity: 1,
        unitCost: 800000,
        userId: 1,
        date: '2026-11-14',
      })
    ).rejects.toThrow('EXCEEDS_APPROVED_QUOTE_BUDGET');

    // Create Quote v2 with additional fault found (total 900.000 VND)
    await repairService.createQuote({
      ticketId: intake.ticketId,
      quoteDate: '2026-11-15',
      itemsDetailJson: JSON.stringify([{ item: 'Thay cụm camera zin', price: 900000 }]),
      estimatedFee: 900000,
      notes: 'Phát hiện thêm lỗi chạm mạch camera',
    });

    // Customer approves Quote v2 via Zalo
    await repairService.approveQuote({
      ticketId: intake.ticketId,
      version: 2,
      userId: 1,
      channel: 'ZALO',
    });

    // Now issuing part costing 800.000 VND is within 900.000 VND budget -> SUCCESS!
    await expect(
      repairService.issuePartsForRepair({
        ticketId: intake.ticketId,
        itemId: 1,
        quantity: 1,
        unitCost: 800000,
        userId: 1,
        date: '2026-11-15',
      })
    ).resolves.not.toThrow();
  });
});

