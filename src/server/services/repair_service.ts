import {
  type AppDatabase,
  type AppPreparedStatement,
  getResultLastRowId,
  sqlStmt,
} from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { generateRandomHex, hashToken } from '../auth/crypto';
import { addWarrantyMonths, getVietnamTodayStr } from '../../domain/dates';
import { RepairStatus } from '../../domain/types';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class RepairService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
  }

  /**
   * Intakes a customer device for repair atomically via `db.batch()` (NT08).
   */
  async createRepairTicket(params: {
    ticket_code: string;
    customer_id: number;
    userId: number;
    brand: string;
    model_name: string;
    imei1?: string;
    serial?: string;
    color?: string;
    contact_phone?: string;
    contact_name?: string;
    customer_reported_fault: string;
    received_condition?: string;
    accessories_received?: string;
    agreed_check_fee?: number;
    promise_date?: string;
    notes?: string;
  }): Promise<{ ticketId: number; ticketCode: string; trackingToken: string; trackingCodeHash: string }> {
    const rawToken = generateRandomHex(16);
    const trackingCodeHash = await hashToken(rawToken);
    const devCode = `DEV-CUST-${params.ticket_code}`;
    const expiresFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();

    const results = await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO devices (
           device_code, brand, model_name, imei1, serial, color, appearance_grade,
           ownership, current_location, status, unit_cost
         ) VALUES (?, ?, ?, ?, ?, ?, '95%', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR', 0)`,
        devCode,
        params.brand,
        params.model_name,
        params.imei1 || null,
        params.serial || null,
        params.color || null
      ),
      sqlStmt(
        this.db,
        `INSERT INTO repair_tickets (
           ticket_code, customer_id, device_id, contact_phone, contact_name, customer_reported_fault,
           received_condition, accessories_received, agreed_check_fee,
           promise_date, status, tracking_code_hash, created_by, notes
         ) VALUES (?, ?, (SELECT id FROM devices WHERE device_code = ?), ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?, ?)`,
        params.ticket_code,
        params.customer_id,
        devCode,
        params.contact_phone || null,
        params.contact_name || null,
        params.customer_reported_fault,
        params.received_condition || null,
        params.accessories_received || null,
        params.agreed_check_fee || 0,
        params.promise_date || null,
        trackingCodeHash,
        params.userId,
        params.notes || null
      ),
      sqlStmt(
        this.db,
        `INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
         VALUES (?, ?, 'REPAIR', (SELECT id FROM repair_tickets WHERE ticket_code = ?), ?)`,
        trackingCodeHash,
        params.ticket_code.substring(0, 8),
        params.ticket_code,
        expiresFuture
      ),
    ]);

    return {
      ticketId: getResultLastRowId(results[1]),
      ticketCode: params.ticket_code,
      trackingToken: rawToken,
      trackingCodeHash,
    };
  }

  async createQuote(params: {
    ticketId: number;
    quoteDate: string;
    itemsDetailJson: string;
    estimatedFee: number;
    warrantyTerms?: string;
    notes?: string;
  }): Promise<{ quoteId: number; version: number }> {
    if (!Number.isFinite(params.estimatedFee) || params.estimatedFee < 0) {
      throw new Error('INVALID_QUOTE_FEE: Chi phí báo giá không hợp lệ');
    }

    const maxVerRow = await this.db
      .prepare('SELECT MAX(version) as max_ver FROM repair_quotes WHERE ticket_id = ?')
      .bind(params.ticketId)
      .first<{ max_ver: number | null }>();
    const nextVersion = (maxVerRow?.max_ver || 0) + 1;

    const results = await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO repair_quotes (
           ticket_id, version, quote_date, items_detail_json, estimated_fee, warranty_terms, status, notes
         ) VALUES (?, ?, ?, ?, ?, ?, 'SENT', ?)`,
        params.ticketId,
        nextVersion,
        params.quoteDate,
        params.itemsDetailJson,
        params.estimatedFee,
        params.warrantyTerms || null,
        params.notes || null
      ),
      sqlStmt(
        this.db,
        "UPDATE repair_tickets SET status = 'WAITING_QUOTE_APPROVAL', updated_at = datetime('now') WHERE id = ?",
        params.ticketId
      ),
    ]);

    return { quoteId: getResultLastRowId(results[0]), version: nextVersion };
  }

  async approveQuote(params: {
    ticketId: number;
    version: number;
    userId: number;
    channel: 'CALL' | 'ZALO' | 'COUNTER';
    notes?: string;
  }): Promise<void> {
    const quote = await this.db
      .prepare('SELECT id FROM repair_quotes WHERE ticket_id = ? AND version = ?')
      .bind(params.ticketId, params.version)
      .first<{ id: number }>();

    if (!quote) throw new Error('QUOTE_VERSION_NOT_FOUND');

    await this.db.batch([
      sqlStmt(
        this.db,
        `UPDATE repair_quotes
         SET status = 'APPROVED', approved_at = datetime('now'), approval_channel = ?, approved_by_user_id = ?, notes = ?
         WHERE id = ?`,
        params.channel,
        params.userId,
        params.notes || null,
        quote.id
      ),
      sqlStmt(
        this.db,
        "UPDATE repair_tickets SET status = 'REPAIRING', updated_at = datetime('now') WHERE id = ?",
        params.ticketId
      ),
    ]);
  }

  async issuePartsForRepair(params: {
    ticketId: number;
    itemId: number;
    quantity: number;
    unitCost: number;
    userId: number;
    date: string;
  }): Promise<void> {
    await assertPeriodUnlocked(this.db, params.date);

    if (!Number.isInteger(params.quantity) || params.quantity <= 0) {
      throw new Error('INVALID_QUANTITY: Số lượng linh kiện xuất sửa chữa phải là số nguyên dương (> 0)');
    }
    if (!Number.isFinite(params.unitCost) || params.unitCost < 0) {
      throw new Error('INVALID_UNIT_COST: Đơn giá vốn linh kiện không được âm');
    }

    const [ticket, approvedQuote, currentPartsCostRow, stockRow] = await Promise.all([
      this.db
        .prepare('SELECT id, status FROM repair_tickets WHERE id = ?')
        .bind(params.ticketId)
        .first<{ id: number; status: string }>(),
      this.db
        .prepare(
          "SELECT estimated_fee FROM repair_quotes WHERE ticket_id = ? AND status = 'APPROVED' ORDER BY version DESC LIMIT 1"
        )
        .bind(params.ticketId)
        .first<{ estimated_fee: number }>(),
      this.db
        .prepare('SELECT COALESCE(SUM((quantity - returned_qty) * unit_cost), 0) as total FROM repair_parts_used WHERE ticket_id = ?')
        .bind(params.ticketId)
        .first<{ total: number }>(),
      this.db
        .prepare('SELECT COALESCE(SUM(change_qty), 0) as current_qty FROM inventory_ledger WHERE item_id = ?')
        .bind(params.itemId)
        .first<{ current_qty: number }>(),
    ]);

    if (!ticket) throw new Error('TICKET_NOT_FOUND');
    if (['DELIVERED', 'CANCELLED_CANNOT_REPAIR'].includes(ticket.status)) {
      throw new Error('TICKET_CLOSED: Không thể xuất thêm linh kiện cho phiếu sửa đã đóng');
    }
    if (!approvedQuote) {
      throw new Error('NO_APPROVED_QUOTE: Chưa có báo giá được khách hàng duyệt, không được xuất linh kiện');
    }

    const currentCost = currentPartsCostRow?.total || 0;
    const additionalCost = params.quantity * params.unitCost;
    if (currentCost + additionalCost > approvedQuote.estimated_fee) {
      throw new Error(
        `EXCEEDS_APPROVED_QUOTE_BUDGET: Chi phí linh kiện (${currentCost + additionalCost} đ) vượt quá mức khách duyệt (${approvedQuote.estimated_fee} đ). Cần lập báo giá mới để khách duyệt tiếp.`
      );
    }

    const currentStock = stockRow?.current_qty || 0;
    if (currentStock < params.quantity) {
      throw new Error(
        `INSUFFICIENT_STOCK: Không đủ số lượng linh kiện trong kho để xuất sửa chữa (Tồn: ${currentStock}, Cần xuất: ${params.quantity})`
      );
    }

    const voucherCode = `PXK-SC-${params.ticketId}-${params.itemId}-${generateRandomHex(4)}`;
    await this.db.batch([
      sqlStmt(
        this.db,
        `INSERT INTO repair_parts_used (ticket_id, item_id, quantity, unit_cost, total_cost)
         VALUES (?, ?, ?, ?, ?)`,
        params.ticketId,
        params.itemId,
        params.quantity,
        params.unitCost,
        additionalCost
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'OUT_REPAIR', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Xuất linh kiện sửa chữa')`,
        voucherCode,
        params.date,
        params.userId,
        params.userId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_ledger (
           voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty
         ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', ?, ?, ?)`,
        voucherCode,
        params.date,
        params.itemId,
        -params.quantity,
        -additionalCost,
        currentStock - params.quantity
      ),
    ]);
  }

  async returnUnusedParts(params: {
    usedPartId: number;
    returnQty: number;
    condition: 'NEW' | 'FAULTY';
    userId: number;
    date: string;
  }): Promise<void> {
    await assertPeriodUnlocked(this.db, params.date);

    const partUsed = await this.db
      .prepare('SELECT * FROM repair_parts_used WHERE id = ?')
      .bind(params.usedPartId)
      .first<{
        id: number;
        ticket_id: number;
        item_id: number;
        quantity: number;
        unit_cost: number;
        returned_qty?: number;
        is_returned: number;
      }>();

    if (!partUsed) throw new Error('PART_USED_NOT_FOUND');

    const alreadyReturned = partUsed.returned_qty ?? (partUsed.is_returned === 1 ? partUsed.quantity : 0);
    const remainingReturnable = partUsed.quantity - alreadyReturned;
    if (remainingReturnable <= 0) throw new Error('PART_ALREADY_RETURNED');
    if (!Number.isInteger(params.returnQty) || params.returnQty <= 0 || params.returnQty > remainingReturnable) {
      throw new Error('RETURN_QTY_EXCEEDS_ISSUED');
    }

    const newReturnedQty = alreadyReturned + params.returnQty;
    const fullyReturned = newReturnedQty >= partUsed.quantity ? 1 : 0;

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE repair_parts_used
         SET returned_qty = ?, is_returned = ?, returned_condition = ?
         WHERE id = ?`,
        newReturnedQty,
        fullyReturned,
        params.condition,
        params.usedPartId
      ),
    ];

    if (params.condition === 'NEW') {
      const voucherCode = `PNK-RETURN-${partUsed.ticket_id}-${generateRandomHex(4)}`;
      const costReturned = params.returnQty * partUsed.unit_cost;
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO inventory_vouchers (
             voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
           ) VALUES (?, 'IN_UNUSED_PART', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Hoàn nhập linh kiện thừa từ phiếu sửa')`,
          voucherCode,
          params.date,
          params.userId,
          params.userId
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
           VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', ?, ?, 0)`,
          voucherCode,
          params.date,
          partUsed.item_id,
          params.returnQty,
          costReturned
        )
      );
    }

    await this.db.batch(statements);
  }

  async dispatchToContractor(params: {
    ticketId: number;
    contractorId: number;
    dispatchDate: string;
    expectedReturnDate?: string;
    estimatedFee: number;
    userId?: number;
  }): Promise<{ dispatchId: number }> {
    const ticket = await this.db
      .prepare('SELECT device_id FROM repair_tickets WHERE id = ?')
      .bind(params.ticketId)
      .first<{ device_id: number }>();

    if (!ticket) throw new Error('TICKET_NOT_FOUND');

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        "UPDATE repair_tickets SET status = 'SENT_OUT', updated_at = datetime('now') WHERE id = ?",
        params.ticketId
      ),
      sqlStmt(this.db, "UPDATE devices SET current_location = 'CONTRACTOR' WHERE id = ?", ticket.device_id),
      sqlStmt(
        this.db,
        `INSERT INTO repair_contractor_dispatches (
           ticket_id, contractor_id, dispatch_date, expected_return_date, estimated_fee, status
         ) VALUES (?, ?, ?, ?, ?, 'DISPATCHED')`,
        params.ticketId,
        params.contractorId,
        params.dispatchDate,
        params.expectedReturnDate || null,
        params.estimatedFee
      ),
    ];

    const results = await this.db.batch(statements);
    const dispatchId = getResultLastRowId(results[2]);

    if (params.userId) {
      await sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'DISPATCH_CONTRACTOR', 'repair_tickets', ?, ?)`,
        params.userId,
        String(params.ticketId),
        JSON.stringify({ dispatchId, contractorId: params.contractorId })
      ).run();
    }

    return { dispatchId };
  }

  async receiveFromContractor(params: {
    dispatchId: number;
    actualFee: number;
    actualReturnDate: string;
    resultNotes?: string;
    isSuccess: boolean;
  }): Promise<void> {
    await assertPeriodUnlocked(this.db, params.actualReturnDate);
    if (!Number.isFinite(params.actualFee) || params.actualFee < 0) {
      throw new Error('INVALID_CONTRACTOR_FEE: Chi phí thợ ngoài thực tế không được âm');
    }

    const dispatch = await this.db
      .prepare('SELECT ticket_id, contractor_id, status FROM repair_contractor_dispatches WHERE id = ?')
      .bind(params.dispatchId)
      .first<{ ticket_id: number; contractor_id: number; status: string }>();

    if (!dispatch) throw new Error('DISPATCH_NOT_FOUND');
    if (dispatch.status !== 'DISPATCHED') {
      throw new Error('DISPATCH_ALREADY_CLOSED: Phiếu gửi thợ ngoài này đã được nhận lại trước đó');
    }

    const ticket = await this.db
      .prepare('SELECT device_id FROM repair_tickets WHERE id = ?')
      .bind(dispatch.ticket_id)
      .first<{ device_id: number }>();

    const status = params.isSuccess ? 'RETURNED_SUCCESS' : 'RETURNED_FAILED';
    const nextTicketStatus: RepairStatus = params.isSuccess ? 'WAITING_CUSTOMER_PICKUP' : 'CHECKING_RESULT';

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE repair_contractor_dispatches
         SET actual_fee = ?, actual_return_date = ?, result_notes = ?, status = ?
         WHERE id = ?`,
        params.actualFee,
        params.actualReturnDate,
        params.resultNotes || null,
        status,
        params.dispatchId
      ),
      sqlStmt(
        this.db,
        "UPDATE repair_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?",
        nextTicketStatus,
        dispatch.ticket_id
      ),
    ];

    if (ticket) {
      statements.push(
        sqlStmt(this.db, "UPDATE devices SET current_location = 'COUNTER' WHERE id = ?", ticket.device_id)
      );
    }

    if (params.actualFee > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO debt_records (
             partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
           ) VALUES (?, ?, 'PAYABLE', 'CONTRACTOR_FEE', ?, ?, 0, ?, 'OPEN')`,
          dispatch.contractor_id,
          params.actualReturnDate,
          params.dispatchId,
          params.actualFee,
          params.actualFee
        )
      );
    }

    await this.db.batch(statements);
  }

  async deliverRepair(params: {
    ticketId: number;
    deliveryDate: string;
    collectedFee: number;
    accountId: number;
    userId: number;
    warrantyMonths?: number;
    cashPayment?: { account_id: number; amount: number };
    bankPayment?: { account_id: number; amount: number };
  }): Promise<{ entitlementCode?: string; trackingToken?: string }> {
    await assertPeriodUnlocked(this.db, params.deliveryDate);

    if (!Number.isFinite(params.collectedFee) || params.collectedFee < 0) {
      throw new Error('INVALID_PAYMENT_AMOUNT: Phí sửa chữa thực thu không được âm');
    }
    if ((params.cashPayment && params.cashPayment.amount < 0) || (params.bankPayment && params.bankPayment.amount < 0)) {
      throw new Error('INVALID_PAYMENT_AMOUNT: Số tiền thanh toán không được âm');
    }
    const warrantyMonths = params.warrantyMonths ?? 3;
    if (!Number.isFinite(warrantyMonths) || warrantyMonths < 0) {
      throw new Error('INVALID_WARRANTY_MONTHS: Thời hạn bảo hành sửa chữa không được âm');
    }

    const ticket = await this.db
      .prepare('SELECT * FROM repair_tickets WHERE id = ?')
      .bind(params.ticketId)
      .first<{ id: number; ticket_code: string; customer_id: number; device_id: number; status: string }>();

    if (!ticket) throw new Error('TICKET_NOT_FOUND');
    if (['DELIVERED', 'CANCELLED_CANNOT_REPAIR'].includes(ticket.status)) {
      throw new Error(`TICKET_ALREADY_CLOSED: Phiếu sửa chữa đã ở trạng thái ${ticket.status}`);
    }

    let preGeneratedToken: string | undefined;
    let preGeneratedTokenHash: string | undefined;
    if (warrantyMonths > 0) {
      preGeneratedToken = generateRandomHex(16);
      preGeneratedTokenHash = await hashToken(preGeneratedToken);
    }

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        "UPDATE repair_tickets SET status = 'DELIVERED', updated_at = datetime('now') WHERE id = ?",
        params.ticketId
      ),
      sqlStmt(
        this.db,
        "UPDATE devices SET status = 'RETURNED_TO_CUSTOMER', current_location = 'RETURNED_CUSTOMER' WHERE id = ?",
        ticket.device_id
      ),
    ];

    if (params.cashPayment || params.bankPayment) {
      if (params.cashPayment && params.cashPayment.amount > 0) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO cash_transactions (
               tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
             ) VALUES (?, 'IN_REPAIR', ?, ?, 'REPAIR_TICKET', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
            `TX-REP-CASH-${ticket.ticket_code}`,
            params.cashPayment.account_id,
            ticket.customer_id,
            ticket.id,
            params.cashPayment.amount,
            params.deliveryDate,
            params.userId
          ),
          sqlStmt(
            this.db,
            'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
            params.cashPayment.amount,
            params.cashPayment.account_id
          )
        );
      }
      if (params.bankPayment && params.bankPayment.amount > 0) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO cash_transactions (
               tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
             ) VALUES (?, 'IN_REPAIR', ?, ?, 'REPAIR_TICKET', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
            `TX-REP-BANK-${ticket.ticket_code}`,
            params.bankPayment.account_id,
            ticket.customer_id,
            ticket.id,
            params.bankPayment.amount,
            params.deliveryDate,
            params.userId
          ),
          sqlStmt(
            this.db,
            'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
            params.bankPayment.amount,
            params.bankPayment.account_id
          )
        );
      }
    } else if (params.collectedFee > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_REPAIR', ?, ?, 'REPAIR_TICKET', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-REP-${ticket.ticket_code}`,
          params.accountId,
          ticket.customer_id,
          ticket.id,
          params.collectedFee,
          params.deliveryDate,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          params.collectedFee,
          params.accountId
        )
      );
    }

    let entitlementCode: string | undefined;
    if (warrantyMonths > 0) {
      entitlementCode = `BH-SC-${ticket.ticket_code}`;
      const endDate = addWarrantyMonths(params.deliveryDate, warrantyMonths);
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO warranty_entitlements (
             entitlement_code, customer_id, repair_ticket_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
           ) VALUES (?, ?, ?, ?, 'Linh kiện và công sửa chữa', ?, ?, ?, 'ACTIVE', ?)`,
          entitlementCode,
          ticket.customer_id,
          ticket.id,
          ticket.device_id,
          params.deliveryDate,
          endDate,
          endDate,
          preGeneratedTokenHash!
        ),
        sqlStmt(
          this.db,
          `INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
           VALUES (?, ?, 'WARRANTY', (SELECT id FROM warranty_entitlements WHERE entitlement_code = ?), ?)`,
          preGeneratedTokenHash!,
          entitlementCode.substring(0, 8),
          entitlementCode,
          `${endDate}T23:59:59+07:00`
        )
      );
    }

    await this.db.batch(statements);
    return entitlementCode ? { entitlementCode, trackingToken: preGeneratedToken } : {};
  }

  async cancelRepair(params: {
    ticketId: number;
    userId: number;
    reason: string;
    collectedCheckFee?: number;
    accountId?: number;
    date?: string;
  }): Promise<void> {
    const cancelDate = params.date || getVietnamTodayStr();
    await assertPeriodUnlocked(this.db, cancelDate);

    if (params.collectedCheckFee != null && (!Number.isFinite(params.collectedCheckFee) || params.collectedCheckFee < 0)) {
      throw new Error('INVALID_CHECK_FEE: Phí kiểm tra máy không được âm');
    }

    const ticket = await this.db
      .prepare('SELECT * FROM repair_tickets WHERE id = ?')
      .bind(params.ticketId)
      .first<{ id: number; ticket_code: string; customer_id: number; device_id: number; status: string }>();

    if (!ticket) throw new Error('TICKET_NOT_FOUND');
    if (['DELIVERED', 'CANCELLED_CANNOT_REPAIR'].includes(ticket.status)) {
      throw new Error(`TICKET_ALREADY_CLOSED: Phiếu sửa chữa đã đóng (${ticket.status})`);
    }

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE repair_tickets
         SET status = 'CANCELLED_CANNOT_REPAIR', notes = ?, updated_at = datetime('now')
         WHERE id = ?`,
        params.reason,
        params.ticketId
      ),
      sqlStmt(
        this.db,
        "UPDATE devices SET status = 'RETURNED_TO_CUSTOMER', current_location = 'RETURNED_CUSTOMER' WHERE id = ?",
        ticket.device_id
      ),
    ];

    if (params.collectedCheckFee && params.collectedCheckFee > 0 && params.accountId) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_REPAIR', ?, ?, 'CHECK_FEE', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-FEE-${ticket.ticket_code}`,
          params.accountId,
          ticket.customer_id,
          ticket.id,
          params.collectedCheckFee,
          cancelDate,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          params.collectedCheckFee,
          params.accountId
        )
      );
    }

    await this.db.batch(statements);
  }
}
