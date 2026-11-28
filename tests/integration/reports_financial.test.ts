import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { ReportService } from '../../src/server/services/report_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 6: Managerial Financial P&L Report (NT20)', () => {
  let db: D1DatabaseLocal;
  let reportService: ReportService;

  beforeEach(() => {
    db = createTestDb();
    reportService = new ReportService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-001', 'Khách hàng PnL', '0911223344', 1);

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 50000000);

      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status)
      VALUES (1, 'DEV-PNL-01', 'Apple', 'iPhone 13', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK');

      INSERT INTO warranty_entitlements (id, entitlement_code, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash)
      VALUES (1, 'BH-PNL-01', 1, 'Máy', '2026-11-01', '2027-11-01', '2027-11-01', 'ACTIVE', 'hash_pnl');

      -- 1. Sales Order delivered: Revenue 20.000.000 VND
      INSERT INTO orders (id, order_code, partner_id, order_type, status, order_date, delivery_date, total_amount, paid_amount, created_by)
      VALUES (1, 'DH-01', 1, 'SALE', 'DELIVERED', '2026-11-05', '2026-11-05', 20000000, 20000000, 1);

      -- COGS: 16.000.000 VND
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (1, 'PXK-01', 'OUT_SALE', 'CONFIRMED', '2026-11-05', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (1, '2026-11-05', 'MAIN_STORE', -1, -16000000, 0);

      -- 2. Repair Service: Revenue 1.500.000 VND
      INSERT INTO cash_transactions (id, tx_code, tx_type, account_id, amount, tx_date, status, created_by)
      VALUES (1, 'TX-SC-01', 'IN_REPAIR', 1, 1500000, '2026-11-10', 'RECONCILED', 1);

      -- Direct Service Cost (Parts 400.000 + Contractor 200.000 = 600.000 VND)
      INSERT INTO inventory_vouchers (id, voucher_code, voucher_type, status, voucher_date, created_by)
      VALUES (2, 'PXK-SC-01', 'OUT_REPAIR', 'CONFIRMED', '2026-11-10', 1);

      INSERT INTO inventory_ledger (voucher_id, record_date, location, change_qty, change_cost_amount, resulting_qty)
      VALUES (2, '2026-11-10', 'MAIN_STORE', -1, -400000, 0);

      INSERT INTO repair_tickets (id, ticket_code, customer_id, device_id, customer_reported_fault, tracking_code_hash, created_by)
      VALUES (1, 'SC-01', 1, 1, 'Lỗi', 'hash', 1);

      INSERT INTO repair_contractor_dispatches (ticket_id, contractor_id, dispatch_date, actual_return_date, actual_fee, status)
      VALUES (1, 1, '2026-11-10', '2026-11-11', 200000, 'RETURNED_SUCCESS');

      -- 3. Warranty Expense: 300.000 VND
      INSERT INTO warranty_claims (id, claim_code, entitlement_id, device_id, claim_date, received_date, reported_fault, resolution_cost, status, closed_date, created_by)
      VALUES (1, 'LBH-01', 1, 1, '2026-11-12', '2026-11-12', 'Lỗi pin', 300000, 'COMPLETED', '2026-11-13', 1);

      -- 4. Operating Expense: 1.000.000 VND (tiền điện, mặt bằng)
      INSERT INTO cash_transactions (id, tx_code, tx_type, account_id, amount, tx_date, status, created_by)
      VALUES (2, 'TX-OP-01', 'OUT_OPERATING', 1, 1000000, '2026-11-14', 'RECONCILED', 1);
    `);
  });

  it('NT20: P&L Report correctly computes Net Revenue, Gross Profit, Warranty, Overhead and Net Profit', async () => {
    const pnl = await reportService.generateFinancialPnLReport('2026-11-01', '2026-11-30');

    // Net Revenue = 20.000.000 (sale) + 1.500.000 (repair) = 21.500.000 VND
    expect(pnl.netRevenue).toBe(21500000);

    // COGS = 16.000.000 VND
    // Direct Service Costs = 400.000 (parts) + 200.000 (contractor) = 600.000 VND
    // Gross Profit = 21.500.000 - 16.000.000 - 600.000 = 4.900.000 VND
    expect(pnl.grossProfit).toBe(4900000);

    // Managerial Net Profit = Gross Profit (4.9M) - Warranty (300k) - Operating (1M) = 3.600.000 VND
    expect(pnl.managerialNetProfit).toBe(3600000);

    // Gross margin % = (4.9M / 21.5M) * 100 = 22.79%
    expect(pnl.grossMarginPercentage).toBe(22.79);
    expect(pnl.grossMarginDisplay).toBe('22.79%');
  });
});
