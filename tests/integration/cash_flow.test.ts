import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { ReportService } from '../../src/server/services/report_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 6: Cash Flow Classification & Debt Settlements (KT26)', () => {
  let db: D1DatabaseLocal;
  let reportService: ReportService;

  beforeEach(() => {
    db = createTestDb();
    reportService = new ReportService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      INSERT INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
      VALUES 
        (1, 'QUY_MAT', 'Quỹ tiền mặt', 'CASH', 5000000),
        (2, 'NH_MB', 'Tài khoản Ngân hàng MB', 'BANK', 10000000);

      INSERT INTO partners (id, partner_code, name, phone, is_customer)
      VALUES (1, 'KH-NO', 'Khách hàng Nợ Cũ', '0911223344', 1);

      -- Outstanding debt: 4.000.000 VND
      INSERT INTO debt_records (id, partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status)
      VALUES (1, 1, '2026-11-01', 'RECEIVABLE', 'ORDER', 100, 4000000, 0, 4000000, 'OPEN');
    `);
  });

  it('KT26: Debt collection increases cash and decreases AR; does NOT create new sales revenue', async () => {
    // Collect 2.500.000 VND of debt
    await reportService.collectCustomerDebt({
      partnerId: 1,
      accountId: 1,
      amount: 2500000,
      date: '2026-11-14',
      userId: 1,
    });

    // 1. Verify cash transaction recorded as IN_DEBT_COLLECTION
    const tx = db.prepare("SELECT tx_type, amount FROM cash_transactions WHERE tx_type = 'IN_DEBT_COLLECTION'")
      .first<{ tx_type: string; amount: number }>();
    expect(tx?.amount).toBe(2500000);

    // 2. Verify remaining debt reduced from 4.000.000 to 1.500.000
    const debt = db.prepare('SELECT paid_amount, remaining_amount, status FROM debt_records WHERE id = 1')
      .first<{ paid_amount: number; remaining_amount: number; status: string }>();
    expect(debt?.paid_amount).toBe(2500000);
    expect(debt?.remaining_amount).toBe(1500000);
    expect(debt?.status).toBe('PARTIALLY_PAID');

    // 3. Invariant KT26: No sales revenue created in orders!
    const ordersCount = db.prepare('SELECT COUNT(*) as cnt FROM orders').first<{ cnt: number }>();
    expect(ordersCount?.cnt).toBe(0);
  });

  it('KT26: Internal cash transfer between Fund and Bank has 0 impact on P&L', async () => {
    await reportService.transferInternalFunds({
      fromAccountId: 1,
      toAccountId: 2,
      amount: 2000000,
      date: '2026-11-14',
      userId: 1,
    });

    // Verify 2 complementary transactions recorded: -OUT and -IN
    const trfTxs = db.prepare("SELECT COUNT(*) as cnt FROM cash_transactions WHERE tx_type = 'TRANSFER_INTERNAL'").first<{ cnt: number }>();
    expect(trfTxs?.cnt).toBe(2);

    // Invariant: P&L revenue and expenses are completely unaffected
    const pnl = await reportService.generateFinancialPnLReport('2026-11-01', '2026-11-30');
    expect(pnl.netRevenue).toBe(0);
    expect(pnl.managerialNetProfit).toBe(0);
  });
});

