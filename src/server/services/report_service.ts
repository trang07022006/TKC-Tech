import { D1DatabaseLocal } from '../db/d1_adapter';
import { calculateFinancialPnL, FinancialPnLReport } from '../../domain/money';
import { getPeriodBounds } from '../../domain/dates';
import { assertPeriodUnlocked } from '../utils/period_guard';
import { generateRandomHex } from '../auth/crypto';

export class ReportService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Internal cash transfer between store fund and bank account (TH26, KT26).
   * Invariant: Does not affect P&L revenue or expenses!
   */
  async transferInternalFunds(params: {
    fromAccountId: number;
    toAccountId: number;
    amount: number;
    date: string;
    userId: number;
    notes?: string;
  }): Promise<void> {
    assertPeriodUnlocked(this.db, params.date);

    if (params.fromAccountId === params.toAccountId) {
      throw new Error('SAME_ACCOUNT: Tài khoản chuyển và nhận phải khác nhau');
    }
    if (params.amount <= 0) {
      throw new Error('INVALID_AMOUNT');
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      const code = `TX-TRF-${Date.now()}-${generateRandomHex(4)}`;
      // Out from source (direction = 'OUT')
      this.db.getRawDb().prepare(`
        INSERT INTO cash_transactions (
          tx_code, tx_type, account_id, amount, direction, tx_date, status, created_by, notes
        ) VALUES (?, 'TRANSFER_INTERNAL', ?, ?, 'OUT', ?, 'RECONCILED', ?, ?)
      `).run(`${code}-OUT`, params.fromAccountId, params.amount, params.date, params.userId, params.notes || `Chuyển nội bộ sang TK #${params.toAccountId}`);

      this.db.getRawDb().prepare(`
        UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?
      `).run(params.amount, params.fromAccountId);

      // In to destination (direction = 'IN')
      this.db.getRawDb().prepare(`
        INSERT INTO cash_transactions (
          tx_code, tx_type, account_id, amount, direction, tx_date, status, created_by, notes
        ) VALUES (?, 'TRANSFER_INTERNAL', ?, ?, 'IN', ?, 'RECONCILED', ?, ?)
      `).run(`${code}-IN`, params.toAccountId, params.amount, params.date, params.userId, params.notes || `Nhận chuyển nội bộ từ TK #${params.fromAccountId}`);

      this.db.getRawDb().prepare(`
        UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?
      `).run(params.amount, params.toAccountId);

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Collects debt from customer (KT26).
   * Invariant: Increases cash, decreases AR, does NOT create sales revenue again!
   * Synchronizes underlying order's paid_amount and remaining_debt if ref_type is ORDER!
   */
  async collectCustomerDebt(params: {
    partnerId: number;
    accountId: number;
    amount: number;
    date: string;
    userId: number;
  }): Promise<void> {
    assertPeriodUnlocked(this.db, params.date);

    const debt = this.db.prepare("SELECT id, remaining_amount, ref_type, ref_id FROM debt_records WHERE partner_id = ? AND debt_type = 'RECEIVABLE' AND status != 'SETTLED' ORDER BY id ASC LIMIT 1")
      .bind(params.partnerId)
      .first<{ id: number; remaining_amount: number; ref_type: string; ref_id: number | null }>();

    if (!debt) throw new Error('NO_OUTSTANDING_RECEIVABLE');

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Record cash collection and update account balance
      const randomSuffix = generateRandomHex(4);
      this.db.getRawDb().prepare(`
        INSERT INTO cash_transactions (
          tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
        ) VALUES (?, 'IN_DEBT_COLLECTION', ?, ?, 'DEBT_RECORD', ?, ?, 'IN', ?, 'RECONCILED', ?)
      `).run(`TX-THUNO-${Date.now()}-${randomSuffix}`, params.accountId, params.partnerId, debt.id, params.amount, params.date, params.userId);

      this.db.getRawDb().prepare(`
        UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?
      `).run(params.amount, params.accountId);

      // 2. Reduce debt in debt_records
      const newRemaining = Math.max(0, debt.remaining_amount - params.amount);
      const newStatus = newRemaining === 0 ? 'SETTLED' : 'PARTIALLY_PAID';

      this.db.getRawDb().prepare(`
        UPDATE debt_records 
        SET remaining_amount = ?, paid_amount = paid_amount + ?, status = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(newRemaining, params.amount, newStatus, debt.id);

      // 3. Synchronize underlying order if debt is from an order
      if (debt.ref_type === 'ORDER' && debt.ref_id) {
        this.db.getRawDb().prepare(`
          UPDATE orders 
          SET paid_amount = paid_amount + ?, remaining_debt = MAX(0, remaining_debt - ?), updated_at = datetime('now')
          WHERE id = ?
        `).run(params.amount, params.amount, debt.ref_id);

        const updatedOrd = this.db.prepare('SELECT remaining_debt, status FROM orders WHERE id = ?')
          .bind(debt.ref_id).first<{ remaining_debt: number; status: string }>();
        if (updatedOrd && updatedOrd.remaining_debt === 0 && updatedOrd.status === 'DELIVERED') {
          this.db.getRawDb().prepare("UPDATE orders SET status = 'PAID' WHERE id = ?").run(debt.ref_id);
        }
      }

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Generates managerial P&L report according to Section 14 formula
   */
  generateFinancialPnLReport(startDate: string, endDate: string): FinancialPnLReport {
    // 1. Recognized Revenue: delivered/paid sales orders + delivered repairs
    const salesRevRow = this.db.prepare(`
      SELECT COALESCE(SUM(total_amount), 0) as total_sales
      FROM orders 
      WHERE status IN ('DELIVERED', 'PAID') AND delivery_date >= ? AND delivery_date <= ?
    `).bind(startDate, endDate).first<{ total_sales: number }>();

    const repairRevRow = this.db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total_repairs
      FROM cash_transactions
      WHERE tx_type = 'IN_REPAIR' AND tx_date >= ? AND tx_date <= ?
    `).bind(startDate, endDate).first<{ total_repairs: number }>();

    const recognizedRevenue = (salesRevRow?.total_sales || 0) + (repairRevRow?.total_repairs || 0);

    // 2. Cost of Goods Sold (delivered orders minus returns)
    const cogsRow = this.db.prepare(`
      SELECT COALESCE(SUM(
        CASE
          WHEN v.voucher_type = 'OUT_SALE' THEN ABS(l.change_cost_amount)
          WHEN v.voucher_type = 'IN_CUSTOMER_RETURN' THEN -ABS(l.change_cost_amount)
          ELSE 0
        END
      ), 0) as total_cogs
      FROM inventory_ledger l
      JOIN inventory_vouchers v ON l.voucher_id = v.id
      WHERE v.voucher_type IN ('OUT_SALE', 'IN_CUSTOMER_RETURN') AND l.record_date >= ? AND l.record_date <= ?
    `).bind(startDate, endDate).first<{ total_cogs: number }>();

    const costOfGoodsSold = cogsRow?.total_cogs || 0;

    // 3. Direct Service Costs (repair parts issued minus unused parts returned + contractor dispatches)
    const repairPartsCostRow = this.db.prepare(`
      SELECT COALESCE(SUM(ABS(l.change_cost_amount)), 0) as total_parts
      FROM inventory_ledger l
      JOIN inventory_vouchers v ON l.voucher_id = v.id
      WHERE v.voucher_type = 'OUT_REPAIR' AND l.record_date >= ? AND l.record_date <= ?
    `).bind(startDate, endDate).first<{ total_parts: number }>();

    const repairPartsReturnedRow = this.db.prepare(`
      SELECT COALESCE(SUM(l.change_cost_amount), 0) as total_returned
      FROM inventory_ledger l
      JOIN inventory_vouchers v ON l.voucher_id = v.id
      WHERE v.voucher_type = 'IN_UNUSED_PART' AND l.record_date >= ? AND l.record_date <= ?
    `).bind(startDate, endDate).first<{ total_returned: number }>();

    const netRepairPartsCost = Math.max(0, (repairPartsCostRow?.total_parts || 0) - (repairPartsReturnedRow?.total_returned || 0));

    const contractorFeeRow = this.db.prepare(`
      SELECT COALESCE(SUM(actual_fee), 0) as total_contractor
      FROM repair_contractor_dispatches
      WHERE status = 'RETURNED_SUCCESS' AND actual_return_date >= ? AND actual_return_date <= ?
    `).bind(startDate, endDate).first<{ total_contractor: number }>();

    const directServiceCosts = netRepairPartsCost + (contractorFeeRow?.total_contractor || 0);

    // 4. Warranty Costs
    const warrantyCostRow = this.db.prepare(`
      SELECT COALESCE(SUM(resolution_cost), 0) as total_warranty
      FROM warranty_claims
      WHERE status = 'COMPLETED' AND closed_date >= ? AND closed_date <= ?
    `).bind(startDate, endDate).first<{ total_warranty: number }>();

    const warrantyCosts = warrantyCostRow?.total_warranty || 0;

    // 5. Operating Expenses
    const opExpRow = this.db.prepare(`
      SELECT COALESCE(SUM(amount), 0) as total_op
      FROM cash_transactions
      WHERE tx_type = 'OUT_OPERATING' AND tx_date >= ? AND tx_date <= ?
    `).bind(startDate, endDate).first<{ total_op: number }>();

    const operatingExpenses = opExpRow?.total_op || 0;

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
   * Generates monthly inventory report (Nhập - Xuất - Tồn - NT19)
   * INVARIANT KT05 & NT19: Covers both spare parts/accessories (items) AND phone devices (devices)!
   */
  generateInventoryNXTReport(startDate: string, endDate: string): {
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
  } {
    const items = this.db.prepare('SELECT id, item_code, name FROM items').all<{ id: number; item_code: string; name: string }>();

    const itemResults = [];
    for (const itm of items.results) {
      // Opening before startDate
      const openRow = this.db.prepare(`
        SELECT COALESCE(SUM(change_qty), 0) as qty, COALESCE(SUM(change_cost_amount), 0) as cost
        FROM inventory_ledger WHERE item_id = ? AND record_date < ?
      `).bind(itm.id, startDate).first<{ qty: number; cost: number }>();

      // Period In
      const inRow = this.db.prepare(`
        SELECT COALESCE(SUM(change_qty), 0) as qty, COALESCE(SUM(change_cost_amount), 0) as cost
        FROM inventory_ledger WHERE item_id = ? AND record_date >= ? AND record_date <= ? AND change_qty > 0
      `).bind(itm.id, startDate, endDate).first<{ qty: number; cost: number }>();

      // Period Out
      const outRow = this.db.prepare(`
        SELECT COALESCE(SUM(ABS(change_qty)), 0) as qty, COALESCE(SUM(ABS(change_cost_amount)), 0) as cost
        FROM inventory_ledger WHERE item_id = ? AND record_date >= ? AND record_date <= ? AND change_qty < 0
      `).bind(itm.id, startDate, endDate).first<{ qty: number; cost: number }>();

      const openingQty = openRow?.qty || 0;
      const openingCost = openRow?.cost || 0;
      const inQty = inRow?.qty || 0;
      const inCost = inRow?.cost || 0;
      const outQty = outRow?.qty || 0;
      const outCost = outRow?.cost || 0;
      const closingQty = openingQty + inQty - outQty;
      const closingCost = openingCost + inCost - outCost;

      itemResults.push({
        itemId: itm.id,
        itemCode: itm.item_code,
        itemName: itm.name,
        openingQty,
        openingCost,
        inQty,
        inCost,
        outQty,
        outCost,
        closingQty,
        closingCost,
      });
    }

    // Devices (Phone devices owned by store)
    const devices = this.db.prepare(`
      SELECT DISTINCT d.id, d.device_code, d.brand, d.model_name, d.imei1, d.unit_cost
      FROM devices d
      JOIN inventory_ledger l ON l.device_id = d.id
      WHERE d.ownership = 'STORE'
      ORDER BY d.id ASC
    `).all<{
      id: number;
      device_code: string;
      brand: string;
      model_name: string;
      imei1?: string;
      unit_cost: number;
    }>();

    const deviceResults = [];
    for (const dev of devices.results) {
      const openRow = this.db.prepare(`
        SELECT COALESCE(SUM(change_qty), 0) as qty, COALESCE(SUM(change_cost_amount), 0) as cost
        FROM inventory_ledger WHERE device_id = ? AND record_date < ?
      `).bind(dev.id, startDate).first<{ qty: number; cost: number }>();

      const inRow = this.db.prepare(`
        SELECT COALESCE(SUM(change_qty), 0) as qty, COALESCE(SUM(change_cost_amount), 0) as cost
        FROM inventory_ledger WHERE device_id = ? AND record_date >= ? AND record_date <= ? AND change_qty > 0
      `).bind(dev.id, startDate, endDate).first<{ qty: number; cost: number }>();

      const outRow = this.db.prepare(`
        SELECT COALESCE(SUM(ABS(change_qty)), 0) as qty, COALESCE(SUM(ABS(change_cost_amount)), 0) as cost
        FROM inventory_ledger WHERE device_id = ? AND record_date >= ? AND record_date <= ? AND change_qty < 0
      `).bind(dev.id, startDate, endDate).first<{ qty: number; cost: number }>();

      const openingQty = openRow?.qty || 0;
      const openingCost = openRow?.cost || 0;
      const inQty = inRow?.qty || 0;
      const inCost = inRow?.cost || 0;
      const outQty = outRow?.qty || 0;
      const outCost = outRow?.cost || 0;
      const closingQty = openingQty + inQty - outQty;
      const closingCost = openingCost + inCost - outCost;

      // Include if active or in stock
      if (openingQty !== 0 || inQty !== 0 || outQty !== 0 || closingQty !== 0) {
        deviceResults.push({
          deviceId: dev.id,
          deviceCode: dev.device_code,
          deviceName: `${dev.brand} ${dev.model_name}`,
          imei: dev.imei1 || '',
          openingQty,
          openingCost,
          inQty,
          inCost,
          outQty,
          outCost,
          closingQty,
          closingCost,
        });
      }
    }

    return { items: itemResults, devices: deviceResults };
  }

  /**
   * Month-end closing process: locks period and takes snapshot (NT21, KT28)
   */
  async lockAccountingPeriod(periodName: string, userId: number): Promise<void> {
    const bounds = getPeriodBounds(periodName);
    const existing = this.db.prepare('SELECT id, status FROM accounting_periods WHERE period_name = ?')
      .bind(periodName)
      .first<{ id: number; status: string }>();

    const pnlReport = this.generateFinancialPnLReport(bounds.startDate, bounds.endDate);
    const nxtReport = this.generateInventoryNXTReport(bounds.startDate, bounds.endDate);
    const snapshotJson = JSON.stringify({ pnl: pnlReport, nxt: nxtReport });
    const nowISO = new Date().toISOString();

    if (existing) {
      if (existing.status === 'LOCKED') {
        throw new Error('PERIOD_ALREADY_LOCKED: Kỳ này đã được chốt khóa');
      }
      this.db.getRawDb().prepare(`
        UPDATE accounting_periods
        SET status = 'LOCKED', locked_by = ?, locked_at = ?, report_snapshot_json = ?, updated_at = ?
        WHERE id = ?
      `).run(userId, nowISO, snapshotJson, nowISO, existing.id);
    } else {
      this.db.getRawDb().prepare(`
        INSERT INTO accounting_periods (
          period_name, start_date, end_date, status, locked_by, locked_at, report_snapshot_json
        ) VALUES (?, ?, ?, 'LOCKED', ?, ?, ?)
      `).run(periodName, bounds.startDate, bounds.endDate, userId, nowISO, snapshotJson);
    }
  }

  /**
   * Reopens a locked accounting period with mandatory reason (NT22, KT29).
   */
  async reopenAccountingPeriod(periodName: string, userId: number, reason: string): Promise<void> {
    if (!reason || reason.trim().length < 5) {
      throw new Error('MANDATORY_REASON_REQUIRED: Mở lại kỳ bắt buộc phải nhập lý do chi tiết (tối thiểu 5 ký tự)');
    }

    const existing = this.db.prepare('SELECT id, status FROM accounting_periods WHERE period_name = ?')
      .bind(periodName)
      .first<{ id: number; status: string }>();

    if (!existing || existing.status !== 'LOCKED') {
      throw new Error('PERIOD_NOT_LOCKED');
    }

    const nowISO = new Date().toISOString();

    this.db.getRawDb().prepare(`
      UPDATE accounting_periods
      SET status = 'OPEN', reopened_by = ?, reopened_at = ?, reopen_reason = ?, updated_at = ?
      WHERE id = ?
    `).run(userId, nowISO, reason, nowISO, existing.id);

    // Audit log
    this.db.getRawDb().prepare(`
      INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
      VALUES (?, 'REOPEN_ACCOUNTING_PERIOD', 'accounting_periods', ?, ?)
    `).run(userId, periodName, `status=OPEN,reason=${reason}`);
  }
}

