import { type AppDatabase, type AppPreparedStatement, sqlStmt } from '../db/app_database';
import { calculateFinancialPnL, FinancialPnLReport } from '../../domain/money';
import { getPeriodBounds } from '../../domain/dates';
import { assertPeriodUnlocked } from '../utils/period_guard';
import { generateRandomHex } from '../auth/crypto';

export class ReportService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
  }

  /**
   * Internal cash transfer between store fund and bank account atomically via `db.batch()`.
   */
  async transferInternalFunds(params: {
    fromAccountId: number;
    toAccountId: number;
    amount: number;
    date: string;
    userId: number;
    notes?: string;
  }): Promise<void> {
    await assertPeriodUnlocked(this.db, params.date);

    if (params.fromAccountId === params.toAccountId) {
      throw new Error('SAME_ACCOUNT: Tài khoản chuyển và nhận phải khác nhau');
    }
    if (!Number.isFinite(params.amount) || params.amount <= 0) {
      throw new Error('INVALID_AMOUNT: Số tiền chuyển phải lớn hơn 0');
    }

    const code = `TX-TRF-${Date.now()}-${generateRandomHex(4)}`;
    await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO cash_transactions (
           tx_code, tx_type, account_id, amount, direction, tx_date, status, created_by, notes
         ) VALUES (?, 'TRANSFER_INTERNAL', ?, ?, 'OUT', ?, 'RECONCILED', ?, ?)`,
        `${code}-OUT`,
        params.fromAccountId,
        params.amount,
        params.date,
        params.userId,
        params.notes || `Chuyển nội bộ sang TK #${params.toAccountId}`
      ),
      sqlStmt(
        this.db,
        'UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?',
        params.amount,
        params.fromAccountId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO cash_transactions (
           tx_code, tx_type, account_id, amount, direction, tx_date, status, created_by, notes
         ) VALUES (?, 'TRANSFER_INTERNAL', ?, ?, 'IN', ?, 'RECONCILED', ?, ?)`,
        `${code}-IN`,
        params.toAccountId,
        params.amount,
        params.date,
        params.userId,
        params.notes || `Nhận chuyển nội bộ từ TK #${params.fromAccountId}`
      ),
      sqlStmt(
        this.db,
        'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
        params.amount,
        params.toAccountId
      ),
    ]);
  }

  /**
   * Settles either a customer RECEIVABLE (inflow) or supplier/contractor PAYABLE (outflow) atomically.
   */
  async settleDebt(params: {
    debtId?: number;
    partnerId: number;
    debtType?: 'RECEIVABLE' | 'PAYABLE';
    accountId: number;
    amount: number;
    date: string;
    userId: number;
    notes?: string;
  }): Promise<void> {
    await assertPeriodUnlocked(this.db, params.date);

    if (!Number.isFinite(params.amount) || params.amount <= 0) {
      throw new Error('INVALID_AMOUNT: Số tiền thanh toán công nợ phải lớn hơn 0');
    }

    const requestedType = params.debtType || 'RECEIVABLE';
    if (requestedType !== 'RECEIVABLE' && requestedType !== 'PAYABLE') {
      throw new Error('INVALID_DEBT_TYPE: Loại công nợ phải là RECEIVABLE hoặc PAYABLE');
    }

    const debt = params.debtId
      ? await this.db
          .prepare(
            `SELECT id, partner_id, debt_type, remaining_amount, ref_type, ref_id
             FROM debt_records
             WHERE id = ? AND status != 'SETTLED'`
          )
          .bind(params.debtId)
          .first<{
            id: number;
            partner_id: number;
            debt_type: 'RECEIVABLE' | 'PAYABLE';
            remaining_amount: number;
            ref_type: string;
            ref_id: number | null;
          }>()
      : await this.db
          .prepare(
            `SELECT id, partner_id, debt_type, remaining_amount, ref_type, ref_id
             FROM debt_records
             WHERE partner_id = ? AND debt_type = ? AND status != 'SETTLED'
             ORDER BY id ASC LIMIT 1`
          )
          .bind(params.partnerId, requestedType)
          .first<{
            id: number;
            partner_id: number;
            debt_type: 'RECEIVABLE' | 'PAYABLE';
            remaining_amount: number;
            ref_type: string;
            ref_id: number | null;
          }>();

    if (!debt) {
      throw new Error(
        requestedType === 'PAYABLE'
          ? 'NO_OUTSTANDING_PAYABLE: Không tìm thấy khoản nợ phải trả còn mở của đối tác này'
          : 'NO_OUTSTANDING_RECEIVABLE: Không tìm thấy khoản nợ phải thu còn mở của khách hàng này'
      );
    }

    if (params.partnerId && debt.partner_id !== params.partnerId) {
      throw new Error('DEBT_PARTNER_MISMATCH: Khoản công nợ không thuộc về đối tác đã chọn');
    }
    if (params.debtType && debt.debt_type !== params.debtType) {
      throw new Error(`DEBT_TYPE_MISMATCH: Khoản nợ thuộc loại ${debt.debt_type}, không khớp với lệnh ${params.debtType}`);
    }
    if (params.amount > debt.remaining_amount) {
      throw new Error(
        `OVERPAYMENT_NOT_ALLOWED: Số tiền thanh toán (${params.amount}) vượt quá dư nợ còn lại (${debt.remaining_amount})`
      );
    }

    const account = await this.db
      .prepare('SELECT id, account_name, current_balance FROM cash_accounts WHERE id = ?')
      .bind(params.accountId)
      .first<{ id: number; account_name: string; current_balance: number }>();
    if (!account) {
      throw new Error('ACCOUNT_NOT_FOUND: Không tìm thấy tài khoản quỹ thanh toán');
    }
    if (debt.debt_type === 'PAYABLE' && account.current_balance < params.amount) {
      throw new Error(
        `INSUFFICIENT_FUNDS: Quỹ '${account.account_name}' không đủ số dư để chi trả nợ (Số dư: ${account.current_balance}, Cần chi: ${params.amount})`
      );
    }

    const randomSuffix = generateRandomHex(4);
    const statements: AppPreparedStatement[] = [];

    if (debt.debt_type === 'RECEIVABLE') {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by, notes
           ) VALUES (?, 'IN_DEBT_COLLECTION', ?, ?, 'DEBT_RECORD', ?, ?, 'IN', ?, 'RECONCILED', ?, ?)`,
          `TX-THUNO-${Date.now()}-${randomSuffix}`,
          params.accountId,
          debt.partner_id,
          debt.id,
          params.amount,
          params.date,
          params.userId,
          params.notes || 'Thu nợ khách hàng'
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          params.amount,
          params.accountId
        )
      );
    } else {
      const payableTxType = debt.ref_type === 'CONTRACTOR_FEE' ? 'OUT_CONTRACTOR' : 'OUT_PURCHASE';
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by, notes
           ) VALUES (?, ?, ?, ?, 'DEBT_RECORD', ?, ?, 'OUT', ?, 'RECONCILED', ?, ?)`,
          `TX-TRANO-${Date.now()}-${randomSuffix}`,
          payableTxType,
          params.accountId,
          debt.partner_id,
          debt.id,
          params.amount,
          params.date,
          params.userId,
          params.notes || 'Chi trả công nợ nhà cung cấp / đối tác'
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?',
          params.amount,
          params.accountId
        )
      );
    }

    const newRemaining = Math.max(0, debt.remaining_amount - params.amount);
    const newStatus = newRemaining === 0 ? 'SETTLED' : 'PARTIALLY_PAID';

    statements.push(
      sqlStmt(
        this.db,
        `UPDATE debt_records
         SET remaining_amount = ?, paid_amount = paid_amount + ?, status = ?, updated_at = datetime('now')
         WHERE id = ?`,
        newRemaining,
        params.amount,
        newStatus,
        debt.id
      )
    );

    if (debt.debt_type === 'RECEIVABLE' && debt.ref_type === 'ORDER' && debt.ref_id) {
      statements.push(
        sqlStmt(
          this.db,
          `UPDATE orders
           SET paid_amount = paid_amount + ?,
               remaining_debt = MAX(0, remaining_debt - ?),
               status = CASE WHEN MAX(0, remaining_debt - ?) = 0 AND status = 'DELIVERED' THEN 'PAID' ELSE status END,
               updated_at = datetime('now')
           WHERE id = ?`,
          params.amount,
          params.amount,
          params.amount,
          debt.ref_id
        )
      );
    }

    await this.db.batch(statements);
  }

  async collectCustomerDebt(params: {
    partnerId: number;
    accountId: number;
    amount: number;
    date: string;
    userId: number;
  }): Promise<void> {
    await this.settleDebt({ ...params, debtType: 'RECEIVABLE' });
  }

  /**
   * Generates managerial P&L report using consolidated single-pass indexed SQL.
   */
  async generateFinancialPnLReport(startDate: string, endDate: string): Promise<FinancialPnLReport> {
    const [salesRevRow, cashPnlRow, ledgerPnlRow, contractorFeeRow, warrantyCostRow] = await Promise.all([
      this.db
        .prepare(
          `SELECT COALESCE(SUM(total_amount), 0) as total_sales
           FROM orders
           WHERE status IN ('DELIVERED', 'PAID') AND delivery_date >= ? AND delivery_date <= ?`
        )
        .bind(startDate, endDate)
        .first<{ total_sales: number }>(),
      this.db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN tx_type = 'IN_REPAIR' THEN amount ELSE 0 END), 0) as total_repairs,
             COALESCE(SUM(CASE WHEN tx_type = 'OUT_OPERATING' THEN amount ELSE 0 END), 0) as total_op
           FROM cash_transactions
           WHERE tx_type IN ('IN_REPAIR', 'OUT_OPERATING') AND tx_date >= ? AND tx_date <= ?`
        )
        .bind(startDate, endDate)
        .first<{ total_repairs: number; total_op: number }>(),
      this.db
        .prepare(
          `SELECT
             COALESCE(SUM(
               CASE
                 WHEN v.voucher_type = 'OUT_SALE' THEN ABS(l.change_cost_amount)
                 WHEN v.voucher_type = 'IN_CUSTOMER_RETURN' THEN -ABS(l.change_cost_amount)
                 ELSE 0
               END
             ), 0) as total_cogs,
             COALESCE(SUM(CASE WHEN v.voucher_type = 'OUT_REPAIR' THEN ABS(l.change_cost_amount) ELSE 0 END), 0) as total_parts,
             COALESCE(SUM(CASE WHEN v.voucher_type = 'IN_UNUSED_PART' THEN l.change_cost_amount ELSE 0 END), 0) as total_returned
           FROM inventory_ledger l
           JOIN inventory_vouchers v ON l.voucher_id = v.id
           WHERE v.voucher_type IN ('OUT_SALE', 'IN_CUSTOMER_RETURN', 'OUT_REPAIR', 'IN_UNUSED_PART')
             AND l.record_date >= ? AND l.record_date <= ?`
        )
        .bind(startDate, endDate)
        .first<{ total_cogs: number; total_parts: number; total_returned: number }>(),
      this.db
        .prepare(
          `SELECT COALESCE(SUM(actual_fee), 0) as total_contractor
           FROM repair_contractor_dispatches
           WHERE status = 'RETURNED_SUCCESS' AND actual_return_date >= ? AND actual_return_date <= ?`
        )
        .bind(startDate, endDate)
        .first<{ total_contractor: number }>(),
      this.db
        .prepare(
          `SELECT COALESCE(SUM(resolution_cost), 0) as total_warranty
           FROM warranty_claims
           WHERE status = 'COMPLETED' AND closed_date >= ? AND closed_date <= ?`
        )
        .bind(startDate, endDate)
        .first<{ total_warranty: number }>(),
    ]);

    const recognizedRevenue = (salesRevRow?.total_sales || 0) + (cashPnlRow?.total_repairs || 0);
    const operatingExpenses = cashPnlRow?.total_op || 0;
    const costOfGoodsSold = ledgerPnlRow?.total_cogs || 0;
    const netRepairPartsCost = Math.max(0, (ledgerPnlRow?.total_parts || 0) - (ledgerPnlRow?.total_returned || 0));
    const directServiceCosts = netRepairPartsCost + (contractorFeeRow?.total_contractor || 0);
    const warrantyCosts = warrantyCostRow?.total_warranty || 0;

    return calculateFinancialPnL({
      recognizedRevenue,
      discounts: 0,
      customerReturns: 0,
      costOfGoodsSold,
      directServiceCosts,
      warrantyCosts,
      operatingExpenses,
      losses: 0,
      adjustments: 0,
    });
  }

  /**
   * Generates monthly inventory report (Nhập - Xuất - Tồn - NT19) using 2 single-pass SQL queries in parallel.
   */
  async generateInventoryNXTReport(startDate: string, endDate: string): Promise<{
    items: Array<{
      itemId: number;
      itemCode: string;
      itemName: string;
      openingQty: number;
      openingCost: number;
      inQty: number;
      inCost: number;
      outQty: number;
      outCost: number;
      closingQty: number;
      closingCost: number;
    }>;
    devices: Array<{
      deviceId: number;
      deviceCode: string;
      deviceName: string;
      imei: string;
      openingQty: number;
      openingCost: number;
      inQty: number;
      inCost: number;
      outQty: number;
      outCost: number;
      closingQty: number;
      closingCost: number;
    }>;
  }> {
    const [itemRows, deviceRows] = await Promise.all([
      this.db
        .prepare(
          `SELECT
             i.id as itemId,
             i.item_code as itemCode,
             i.name as itemName,
             COALESCE(SUM(CASE WHEN l.record_date < ? THEN l.change_qty ELSE 0 END), 0) as openingQty,
             COALESCE(SUM(CASE WHEN l.record_date < ? THEN l.change_cost_amount ELSE 0 END), 0) as openingCost,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty > 0 THEN l.change_qty ELSE 0 END), 0) as inQty,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty > 0 THEN l.change_cost_amount ELSE 0 END), 0) as inCost,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty < 0 THEN ABS(l.change_qty) ELSE 0 END), 0) as outQty,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty < 0 THEN ABS(l.change_cost_amount) ELSE 0 END), 0) as outCost
           FROM items i
           LEFT JOIN inventory_ledger l ON l.item_id = i.id AND l.record_date <= ?
           GROUP BY i.id, i.item_code, i.name
           ORDER BY i.id ASC`
        )
        .bind(
          startDate,
          startDate,
          startDate,
          endDate,
          startDate,
          endDate,
          startDate,
          endDate,
          startDate,
          endDate,
          endDate
        )
        .all<any>(),
      this.db
        .prepare(
          `SELECT
             d.id as deviceId,
             d.device_code as deviceCode,
             d.brand,
             d.model_name,
             d.imei1,
             COALESCE(SUM(CASE WHEN l.record_date < ? THEN l.change_qty ELSE 0 END), 0) as openingQty,
             COALESCE(SUM(CASE WHEN l.record_date < ? THEN l.change_cost_amount ELSE 0 END), 0) as openingCost,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty > 0 THEN l.change_qty ELSE 0 END), 0) as inQty,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty > 0 THEN l.change_cost_amount ELSE 0 END), 0) as inCost,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty < 0 THEN ABS(l.change_qty) ELSE 0 END), 0) as outQty,
             COALESCE(SUM(CASE WHEN l.record_date >= ? AND l.record_date <= ? AND l.change_qty < 0 THEN ABS(l.change_cost_amount) ELSE 0 END), 0) as outCost
           FROM devices d
           JOIN inventory_ledger l ON l.device_id = d.id AND l.record_date <= ?
           WHERE d.ownership = 'STORE'
           GROUP BY d.id, d.device_code, d.brand, d.model_name, d.imei1
           HAVING openingQty != 0 OR inQty != 0 OR outQty != 0 OR (openingQty + inQty - outQty) != 0
           ORDER BY d.id ASC`
        )
        .bind(
          startDate,
          startDate,
          startDate,
          endDate,
          startDate,
          endDate,
          startDate,
          endDate,
          startDate,
          endDate,
          endDate
        )
        .all<any>(),
    ]);

    return {
      items: (itemRows.results || []).map((r: any) => ({
        itemId: r.itemId,
        itemCode: r.itemCode,
        itemName: r.itemName,
        openingQty: r.openingQty,
        openingCost: r.openingCost,
        inQty: r.inQty,
        inCost: r.inCost,
        outQty: r.outQty,
        outCost: r.outCost,
        closingQty: r.openingQty + r.inQty - r.outQty,
        closingCost: r.openingCost + r.inCost - r.outCost,
      })),
      devices: (deviceRows.results || []).map((r: any) => ({
        deviceId: r.deviceId,
        deviceCode: r.deviceCode,
        deviceName: `${r.brand} ${r.model_name}`,
        imei: r.imei1 || '',
        openingQty: r.openingQty,
        openingCost: r.openingCost,
        inQty: r.inQty,
        inCost: r.inCost,
        outQty: r.outQty,
        outCost: r.outCost,
        closingQty: r.openingQty + r.inQty - r.outQty,
        closingCost: r.openingCost + r.inCost - r.outCost,
      })),
    };
  }

  async lockAccountingPeriod(periodName: string, userId: number): Promise<void> {
    const bounds = getPeriodBounds(periodName);
    const existing = await this.db
      .prepare('SELECT id, status FROM accounting_periods WHERE period_name = ?')
      .bind(periodName)
      .first<{ id: number; status: string }>();

    if (existing && existing.status === 'LOCKED') {
      throw new Error('PERIOD_ALREADY_LOCKED: Kỳ này đã được chốt khóa');
    }

    const [pnlReport, nxtReport] = await Promise.all([
      this.generateFinancialPnLReport(bounds.startDate, bounds.endDate),
      this.generateInventoryNXTReport(bounds.startDate, bounds.endDate),
    ]);
    const snapshotJson = JSON.stringify({ pnl: pnlReport, nxt: nxtReport });
    const nowISO = new Date().toISOString();

    if (existing) {
      await sqlStmt(
        this.db,
        `UPDATE accounting_periods
         SET status = 'LOCKED', locked_by = ?, locked_at = ?, report_snapshot_json = ?, updated_at = ?
         WHERE id = ?`,
        userId,
        nowISO,
        snapshotJson,
        nowISO,
        existing.id
      ).run();
    } else {
      await sqlStmt(
        this.db,
        `INSERT INTO accounting_periods (
           period_name, start_date, end_date, status, locked_by, locked_at, report_snapshot_json
         ) VALUES (?, ?, ?, 'LOCKED', ?, ?, ?)`,
        periodName,
        bounds.startDate,
        bounds.endDate,
        userId,
        nowISO,
        snapshotJson
      ).run();
    }
  }

  async reopenAccountingPeriod(periodName: string, userId: number, reason: string): Promise<void> {
    if (!reason || reason.trim().length < 5) {
      throw new Error('MANDATORY_REASON_REQUIRED: Mở lại kỳ bắt buộc phải nhập lý do chi tiết (tối thiểu 5 ký tự)');
    }

    const existing = await this.db
      .prepare('SELECT id, status FROM accounting_periods WHERE period_name = ?')
      .bind(periodName)
      .first<{ id: number; status: string }>();

    if (!existing || existing.status !== 'LOCKED') {
      throw new Error('PERIOD_NOT_LOCKED');
    }

    const nowISO = new Date().toISOString();
    await this.db.batch([
      sqlStmt(
        this.db,
        `UPDATE accounting_periods
         SET status = 'OPEN', reopened_by = ?, reopened_at = ?, reopen_reason = ?, updated_at = ?
         WHERE id = ?`,
        userId,
        nowISO,
        reason,
        nowISO,
        existing.id
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'REOPEN_ACCOUNTING_PERIOD', 'accounting_periods', ?, ?)`,
        userId,
        periodName,
        `status=OPEN,reason=${reason}`
      ),
    ]);
  }
}
