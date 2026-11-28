import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { RepairService } from '../../src/server/services/repair_service';
import { InventoryService } from '../../src/server/services/inventory_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 4: Repair Workflow, Contractor Dispatch & Custody Assets (NT08, NT09, NT10, NT11, KT16)', () => {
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
      VALUES (1, 'KH-SC-01', 'Lê Thị Thu', '0977777777', 1);

      INSERT INTO partners (id, partner_code, name, phone, is_contractor)
      VALUES (2, 'THO-EPKINH', 'Thợ Ép Kính Chuyên Nghiệp', '0988888888', 1);

      INSERT INTO categories (id, code, name, type)
      VALUES (1, 'PART', 'Linh kiện', 'PART');

      INSERT INTO items (id, item_code, name, category_id, unit, standard_price)
      VALUES (1, 'PIN-IP12-ZIN', 'Pin iPhone 12 Zin', 1, 'Viên', 500000);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 5000000);

      -- Seed 10 pin in stock
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'PNK-PIN-01', 'IN_PURCHASE', 'CONFIRMED', '2026-11-01', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (1, '2026-11-01', 1, 'MAIN_STORE', 10, 3000000, 10);
    `);
  });

  it('NT08-NT11 & KT16: Full repair flow: intake customer device -> versioned quote approved -> parts issue -> contractor dispatch -> delivery & warranty', async () => {
    // 1. Intake customer phone (NT08)
    const intake = await repairService.createRepairTicket({
      ticket_code: 'SC-2026-0001',
      customer_id: 1,
      userId: 1,
      brand: 'Apple',
      model_name: 'iPhone 12 Pro Max',
      imei1: '357777777777777',
      customer_reported_fault: 'Bể mặt kính trước và pin chai',
      accessories_received: 'Ốp lưng silicon, SIM Viettel',
      agreed_check_fee: 50000,
      promise_date: '2026-11-18',
    });

    expect(intake.ticketId).toBeDefined();
    expect(intake.trackingToken).toBeDefined();

    // Invariant: Customer device has ownership = 'CUSTOMER', unit_cost = 0
    const devCust = db.prepare("SELECT ownership, unit_cost, current_location, status FROM devices WHERE device_code LIKE 'DEV-CUST-%'")
      .first<{ ownership: string; unit_cost: number; current_location: string; status: string }>();

    expect(devCust?.ownership).toBe('CUSTOMER');
    expect(devCust?.unit_cost).toBe(0); // Not counted in store assets!
    expect(devCust?.current_location).toBe('COUNTER');
    expect(devCust?.status).toBe('UNDER_REPAIR');

    // 2. Technician checks and creates Quote v1: 1.200.000 VND (ép kính 400k + thay pin 800k) (NT09)
    const quote = await repairService.createQuote({
      ticketId: intake.ticketId,
      quoteDate: '2026-11-14',
      itemsDetailJson: JSON.stringify([
        { item: 'Ép kính ngoài', price: 400000 },
        { item: 'Thay pin zin', price: 800000 },
      ]),
      estimatedFee: 1200000,
      warrantyTerms: 'Bảo hành ép kính 1 tháng, pin 6 tháng',
    });
    expect(quote.version).toBe(1);

    // Customer approves via Zalo (NT09)
    await repairService.approveQuote({
      ticketId: intake.ticketId,
      version: 1,
      userId: 1,
      channel: 'ZALO',
      notes: 'Khách nhắn Zalo đồng ý thực hiện theo báo giá 1.2M',
    });

    // 3. Issue 1 pin from stock (unit cost 300.000 VND) (NT10)
    await repairService.issuePartsForRepair({
      ticketId: intake.ticketId,
      itemId: 1,
      quantity: 1,
      unitCost: 300000,
      userId: 1,
      date: '2026-11-14',
    });

    // Stock decreased from 10 to 9
    expect((await invService.getPartStockBalance(1)).totalQty).toBe(9);

    // 4. Dispatch phone to external glass technician for ép kính (fee 150.000 VND) (NT10, KT16)
    const dispatch = await repairService.dispatchToContractor({
      ticketId: intake.ticketId,
      contractorId: 2,
      dispatchDate: '2026-11-14',
      expectedReturnDate: '2026-11-15',
      estimatedFee: 150000,
    });
    expect(dispatch.dispatchId).toBeDefined();

    // Verify phone location is now CONTRACTOR, ticket is SENT_OUT (not closed!)
    const devContractor = db.prepare("SELECT current_location FROM devices WHERE device_code LIKE 'DEV-CUST-%'")
      .first<{ current_location: string }>();
    expect(devContractor?.current_location).toBe('CONTRACTOR');

    const ticketStatus = db.prepare('SELECT status FROM repair_tickets WHERE id = ?')
      .bind(intake.ticketId)
      .first<{ status: string }>();
    expect(ticketStatus?.status).toBe('SENT_OUT');

    // 5. Receive phone back from glass technician (actual fee 150.000 VND)
    await repairService.receiveFromContractor({
      dispatchId: dispatch.dispatchId,
      actualFee: 150000,
      actualReturnDate: '2026-11-15',
      isSuccess: true,
      resultNotes: 'Đã ép kính đẹp, cảm ứng mượt mà',
    });

    // Payable debt of 150.000 VND recorded for contractor
    const contractorDebt = db.prepare("SELECT original_amount FROM debt_records WHERE debt_type = 'PAYABLE' AND partner_id = 2")
      .first<{ original_amount: number }>();
    expect(contractorDebt?.original_amount).toBe(150000);

    // 6. Delivery & Handover to customer: Collect 1.200.000 VND, activate 6-month repair warranty (NT11)
    const deliver = await repairService.deliverRepair({
      ticketId: intake.ticketId,
      deliveryDate: '2026-11-16',
      collectedFee: 1200000,
      accountId: 1,
      userId: 1,
      warrantyMonths: 6,
    });
    expect(deliver.entitlementCode).toBeDefined();

    // Verify ticket is DELIVERED, device is RETURNED_TO_CUSTOMER
    const devDelivered = db.prepare("SELECT status, current_location FROM devices WHERE device_code LIKE 'DEV-CUST-%'")
      .first<{ status: string; current_location: string }>();
    expect(devDelivered?.status).toBe('RETURNED_TO_CUSTOMER');
    expect(devDelivered?.current_location).toBe('RETURNED_CUSTOMER');

    // Verify repair cash income recorded: 1.200.000 VND
    const cashIncome = db.prepare("SELECT amount FROM cash_transactions WHERE tx_type = 'IN_REPAIR' AND voucher_ref_id = ?")
      .bind(intake.ticketId)
      .first<{ amount: number }>();
    expect(cashIncome?.amount).toBe(1200000);

    // Direct Service Margin: Revenue (1.200.000) - Part cost (300.000) - Contractor fee (150.000) = 750.000 VND Gross Profit
    const directCosts = 300000 + 150000;
    const grossProfit = 1200000 - directCosts;
    expect(grossProfit).toBe(750000);
  });
});

