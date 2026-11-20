import { D1DatabaseLocal } from '../db/d1_adapter';
import { generateRandomHex, hashToken } from '../auth/crypto';
import { addWarrantyMonths } from '../../domain/dates';
import { RepairStatus } from '../../domain/types';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class RepairService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Intakes a customer device for repair (NT08).
   * Invariant 3: Device has ownership = 'CUSTOMER'. It is NEVER counted in store inventory assets!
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

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Create or register customer device with ownership = 'CUSTOMER'
      const devCode = `DEV-CUST-${params.ticket_code}`;
      const devRes = this.db.getRawDb().prepare(`
        INSERT INTO devices (
          device_code, brand, model_name, imei1, serial, color, appearance_grade,
          ownership, current_location, status, unit_cost
        ) VALUES (?, ?, ?, ?, ?, ?, '95%', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR', 0)
      `).run(devCode, params.brand, params.model_name, params.imei1 || null, params.serial || null, params.color || null);

      const deviceId = Number(devRes.lastInsertRowid);

      // 2. Create repair ticket (stores per-ticket contact_phone separately from partner record)
      const tickRes = this.db.getRawDb().prepare(`
        INSERT INTO repair_tickets (
          ticket_code, customer_id, device_id, contact_phone, contact_name, customer_reported_fault,
          received_condition, accessories_received, agreed_check_fee,
          promise_date, status, tracking_code_hash, created_by, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RECEIVED', ?, ?, ?)
      `).run(
        params.ticket_code,
        params.customer_id,
        deviceId,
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
      );

      const ticketId = Number(tickRes.lastInsertRowid);

      // 3. Create public access token
      const expiresFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      this.db.getRawDb().prepare(`
        INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
        VALUES (?, ?, 'REPAIR', ?, ?)
      `).run(trackingCodeHash, params.ticket_code.substring(0, 8), ticketId, expiresFuture);

      this.db.getRawDb().exec('COMMIT');
      return { ticketId, ticketCode: params.ticket_code, trackingToken: rawToken, trackingCodeHash };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Creates a versioned repair quote (TH12, NT09)
   */
  async createQuote(params: {
    ticketId: number;
    quoteDate: string;
    itemsDetailJson: string;
    estimatedFee: number;
    warrantyTerms?: string;
    notes?: string;
  }): Promise<{ quoteId: number; version: number }> {
    // Get current max version
    const maxVerRow = this.db.prepare('SELECT MAX(version) as max_ver FROM repair_quotes WHERE ticket_id = ?')
      .bind(params.ticketId)
      .first<{ max_ver: number | null }>();

    const nextVersion = (maxVerRow?.max_ver || 0) + 1;

    const res = this.db.getRawDb().prepare(`
      INSERT INTO repair_quotes (
        ticket_id, version, quote_date, items_detail_json, estimated_fee, warranty_terms, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, 'SENT', ?)
    `).run(
      params.ticketId,
      nextVersion,
      params.quoteDate,
      params.itemsDetailJson,
      params.estimatedFee,
      params.warrantyTerms || null,
      params.notes || null
    );

    // Update ticket status to WAITING_QUOTE_APPROVAL
    this.db.getRawDb().prepare("UPDATE repair_tickets SET status = 'WAITING_QUOTE_APPROVAL', updated_at = datetime('now') WHERE id = ?")
      .run(params.ticketId);

    return { quoteId: Number(res.lastInsertRowid), version: nextVersion };
  }

  /**
   * Approves a specific quote version by customer via Call/Zalo/Counter (NT09)
   */
  async approveQuote(params: {
    ticketId: number;
    version: number;
    userId: number;
    channel: 'CALL' | 'ZALO' | 'COUNTER';
    notes?: string;
  }): Promise<void> {
    const quote = this.db.prepare('SELECT id FROM repair_quotes WHERE ticket_id = ? AND version = ?')
      .bind(params.ticketId, params.version)
      .first<{ id: number }>();

    if (!quote) throw new Error('QUOTE_VERSION_NOT_FOUND');

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE repair_quotes
        SET status = 'APPROVED', approved_at = datetime('now'), approval_channel = ?, approved_by_user_id = ?, notes = ?
        WHERE id = ?
      `).run(params.channel, params.userId, params.notes || null, quote.id);

      // Transition ticket to REPAIRING
      this.db.getRawDb().prepare("UPDATE repair_tickets SET status = 'REPAIRING', updated_at = datetime('now') WHERE id = ?")
        .run(params.ticketId);

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Issues spare parts for repair.
   * INVARIANT KT17: Cannot issue parts exceeding approved quote budget without a newly approved version!
   */
  async issuePartsForRepair(params: {
    ticketId: number;
    itemId: number;
    quantity: number;
    unitCost: number;
    userId: number;
    date: string;
  }): Promise<void> {
    assertPeriodUnlocked(this.db, params.date);

    // 1. Verify approved quote exists
    const approvedQuote = this.db.prepare("SELECT estimated_fee FROM repair_quotes WHERE ticket_id = ? AND status = 'APPROVED' ORDER BY version DESC LIMIT 1")
      .bind(params.ticketId)
      .first<{ estimated_fee: number }>();

    if (!approvedQuote) {
      throw new Error('NO_APPROVED_QUOTE: Chưa có báo giá được khách hàng duyệt, không được xuất linh kiện');
    }

    const currentPartsCostRow = this.db.prepare('SELECT COALESCE(SUM((quantity - returned_qty) * unit_cost), 0) as total FROM repair_parts_used WHERE ticket_id = ?')
      .bind(params.ticketId)
      .first<{ total: number }>();

    const currentCost = currentPartsCostRow?.total || 0;
    const additionalCost = params.quantity * params.unitCost;

    // 2. Check budget limit against approved quote (KT17)
    if (currentCost + additionalCost > approvedQuote.estimated_fee) {
      throw new Error(`EXCEEDS_APPROVED_QUOTE_BUDGET: Chi phí linh kiện (${currentCost + additionalCost} đ) vượt quá mức khách duyệt (${approvedQuote.estimated_fee} đ). Cần lập báo giá mới để khách duyệt tiếp.`);
    }

    // 3. Prevent negative stock (INSUFFICIENT_STOCK)
    const stockRow = this.db.prepare('SELECT COALESCE(SUM(change_qty), 0) as current_qty FROM inventory_ledger WHERE item_id = ?')
      .bind(params.itemId)
      .first<{ current_qty: number }>();
    const currentStock = stockRow?.current_qty || 0;
    if (currentStock < params.quantity) {
      throw new Error(`INSUFFICIENT_STOCK: Không đủ số lượng linh kiện trong kho để xuất sửa chữa (Tồn: ${currentStock}, Cần xuất: ${params.quantity})`);
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // Record used part
      this.db.getRawDb().prepare(`
        INSERT INTO repair_parts_used (ticket_id, item_id, quantity, unit_cost, total_cost)
        VALUES (?, ?, ?, ?, ?)
      `).run(params.ticketId, params.itemId, params.quantity, params.unitCost, additionalCost);

      // Record out-ledger
      const vRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'OUT_REPAIR', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Xuất linh kiện sửa chữa')
      `).run(`PXK-SC-${params.ticketId}-${params.itemId}-${generateRandomHex(4)}`, params.date, params.userId, params.userId);

      const voucherId = Number(vRes.lastInsertRowid);

      this.db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (
          voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty
        ) VALUES (?, ?, ?, 'MAIN_STORE', ?, ?, 0)
      `).run(voucherId, params.date, params.itemId, -params.quantity, -additionalCost);

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Returns unused parts from repair back to store stock (TH15, KT18, R09).
   * Supports partial multiple returns up to the originally issued quantity.
   */
  async returnUnusedParts(params: {
    usedPartId: number;
    returnQty: number;
    condition: 'NEW' | 'FAULTY';
    userId: number;
    date: string;
  }): Promise<void> {
    assertPeriodUnlocked(this.db, params.date);

    const partUsed = this.db.prepare('SELECT * FROM repair_parts_used WHERE id = ?')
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

    if (!partUsed) {
      throw new Error('PART_USED_NOT_FOUND');
    }

    const alreadyReturned = partUsed.returned_qty ?? (partUsed.is_returned === 1 ? partUsed.quantity : 0);
    const remainingReturnable = partUsed.quantity - alreadyReturned;

    if (remainingReturnable <= 0) {
      throw new Error('PART_ALREADY_RETURNED');
    }
    if (params.returnQty <= 0 || params.returnQty > remainingReturnable) {
      throw new Error('RETURN_QTY_EXCEEDS_ISSUED');
    }

    const newReturnedQty = alreadyReturned + params.returnQty;
    const fullyReturned = newReturnedQty >= partUsed.quantity ? 1 : 0;

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE repair_parts_used 
        SET returned_qty = ?, is_returned = ?, returned_condition = ?
        WHERE id = ?
      `).run(newReturnedQty, fullyReturned, params.condition, params.usedPartId);

      // Only good parts return to good stock
      if (params.condition === 'NEW') {
        const vRes = this.db.getRawDb().prepare(`
          INSERT INTO inventory_vouchers (
            voucher_code, voucher_type, status, voucher_date, created_by, confirmed_by, confirmed_at, notes
          ) VALUES (?, 'IN_UNUSED_PART', 'CONFIRMED', ?, ?, ?, datetime('now'), 'Hoàn nhập linh kiện thừa từ phiếu sửa')
        `).run(`PNK-RETURN-${partUsed.ticket_id}-${generateRandomHex(4)}`, params.date, params.userId, params.userId);

        const voucherId = Number(vRes.lastInsertRowid);
        const costReturned = params.returnQty * partUsed.unit_cost;

        this.db.getRawDb().prepare(`
          INSERT INTO inventory_ledger (voucher_id, record_date, item_id, location, change_qty, change_cost_amount, resulting_qty)
          VALUES (?, ?, ?, 'MAIN_STORE', ?, ?, 0)
        `).run(voucherId, params.date, partUsed.item_id, params.returnQty, costReturned);
      }

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Dispatches repair device to external contractor (TH16, KT16, NT10)
   * Invariant: Changes device location to CONTRACTOR; does NOT close ticket.
   */
  async dispatchToContractor(params: {
    ticketId: number;
    contractorId: number;
    dispatchDate: string;
    expectedReturnDate?: string;
    estimatedFee: number;
    userId?: number;
  }): Promise<{ dispatchId: number }> {
    const ticket = this.db.prepare('SELECT device_id FROM repair_tickets WHERE id = ?')
      .bind(params.ticketId)
      .first<{ device_id: number }>();

    if (!ticket) throw new Error('TICKET_NOT_FOUND');

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Update ticket status to SENT_OUT
      this.db.getRawDb().prepare("UPDATE repair_tickets SET status = 'SENT_OUT', updated_at = datetime('now') WHERE id = ?")
        .run(params.ticketId);

      // 2. Update device location to CONTRACTOR
      this.db.getRawDb().prepare("UPDATE devices SET current_location = 'CONTRACTOR' WHERE id = ?")
        .run(ticket.device_id);

      // 3. Record dispatch
      const res = this.db.getRawDb().prepare(`
        INSERT INTO repair_contractor_dispatches (
          ticket_id, contractor_id, dispatch_date, expected_return_date, estimated_fee, status
        ) VALUES (?, ?, ?, ?, ?, 'DISPATCHED')
      `).run(params.ticketId, params.contractorId, params.dispatchDate, params.expectedReturnDate || null, params.estimatedFee);

      const dispatchId = Number(res.lastInsertRowid);

      if (params.userId) {
        this.db.getRawDb().prepare(`
          INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
          VALUES (?, 'DISPATCH_CONTRACTOR', 'repair_tickets', ?, ?)
        `).run(params.userId, String(params.ticketId), JSON.stringify({ dispatchId, contractorId: params.contractorId }));
      }

      this.db.getRawDb().exec('COMMIT');
      return { dispatchId };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Receives phone back from contractor with actual fee (NT10)
   */
  async receiveFromContractor(params: {
    dispatchId: number;
    actualFee: number;
    actualReturnDate: string;
    resultNotes?: string;
    isSuccess: boolean;
  }): Promise<void> {
    const dispatch = this.db.prepare('SELECT ticket_id, contractor_id FROM repair_contractor_dispatches WHERE id = ?')
      .bind(params.dispatchId)
      .first<{ ticket_id: number; contractor_id: number }>();

    if (!dispatch) throw new Error('DISPATCH_NOT_FOUND');

    const ticket = this.db.prepare('SELECT device_id FROM repair_tickets WHERE id = ?')
      .bind(dispatch.ticket_id)
      .first<{ device_id: number }>();

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      const status = params.isSuccess ? 'RETURNED_SUCCESS' : 'RETURNED_FAILED';
      this.db.getRawDb().prepare(`
        UPDATE repair_contractor_dispatches 
        SET actual_fee = ?, actual_return_date = ?, result_notes = ?, status = ?
        WHERE id = ?
      `).run(params.actualFee, params.actualReturnDate, params.resultNotes || null, status, params.dispatchId);

      // Move device back to COUNTER
      if (ticket) {
        this.db.getRawDb().prepare("UPDATE devices SET current_location = 'COUNTER' WHERE id = ?")
          .run(ticket.device_id);
      }

      // Transition ticket to CHECKING_RESULT or WAITING_CUSTOMER_PICKUP
      const nextTicketStatus: RepairStatus = params.isSuccess ? 'WAITING_CUSTOMER_PICKUP' : 'CHECKING_RESULT';
      this.db.getRawDb().prepare("UPDATE repair_tickets SET status = ?, updated_at = datetime('now') WHERE id = ?")
        .run(nextTicketStatus, dispatch.ticket_id);

      // Record payable debt to contractor
      if (params.actualFee > 0) {
        this.db.getRawDb().prepare(`
          INSERT INTO debt_records (
            partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
          ) VALUES (?, ?, 'PAYABLE', 'CONTRACTOR_FEE', ?, ?, 0, ?, 'OPEN')
        `).run(dispatch.contractor_id, params.actualReturnDate, params.dispatchId, params.actualFee, params.actualFee);
      }

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Completes repair and delivers phone to customer with payment and warranty activation (NT11, R12, N12).
   */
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
    assertPeriodUnlocked(this.db, params.deliveryDate);

    const ticket = this.db.prepare('SELECT * FROM repair_tickets WHERE id = ?')
      .bind(params.ticketId)
      .first<{ id: number; ticket_code: string; customer_id: number; device_id: number; status: string }>();

    if (!ticket) throw new Error('TICKET_NOT_FOUND');

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Update ticket status to DELIVERED
      this.db.getRawDb().prepare("UPDATE repair_tickets SET status = 'DELIVERED', updated_at = datetime('now') WHERE id = ?")
        .run(params.ticketId);

      // 2. Return device to customer
      this.db.getRawDb().prepare("UPDATE devices SET status = 'RETURNED_TO_CUSTOMER', current_location = 'RETURNED_CUSTOMER' WHERE id = ?")
        .run(ticket.device_id);

      // 3. Record repair income cash transaction(s) and sync account balance
      if (params.cashPayment || params.bankPayment) {
        if (params.cashPayment && params.cashPayment.amount > 0) {
          this.db.getRawDb().prepare(`
            INSERT INTO cash_transactions (
              tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
            ) VALUES (?, 'IN_REPAIR', ?, ?, 'REPAIR_TICKET', ?, ?, 'IN', ?, 'RECONCILED', ?)
          `).run(`TX-REP-CASH-${ticket.ticket_code}`, params.cashPayment.account_id, ticket.customer_id, ticket.id, params.cashPayment.amount, params.deliveryDate, params.userId);

          this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
            .run(params.cashPayment.amount, params.cashPayment.account_id);
        }
        if (params.bankPayment && params.bankPayment.amount > 0) {
          this.db.getRawDb().prepare(`
            INSERT INTO cash_transactions (
              tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
            ) VALUES (?, 'IN_REPAIR', ?, ?, 'REPAIR_TICKET', ?, ?, 'IN', ?, 'RECONCILED', ?)
          `).run(`TX-REP-BANK-${ticket.ticket_code}`, params.bankPayment.account_id, ticket.customer_id, ticket.id, params.bankPayment.amount, params.deliveryDate, params.userId);

          this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
            .run(params.bankPayment.amount, params.bankPayment.account_id);
        }
      } else if (params.collectedFee > 0) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_REPAIR', ?, ?, 'REPAIR_TICKET', ?, ?, 'IN', ?, 'RECONCILED', ?)
        `).run(`TX-REP-${ticket.ticket_code}`, params.accountId, ticket.customer_id, ticket.id, params.collectedFee, params.deliveryDate, params.userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
          .run(params.collectedFee, params.accountId);
      }

      // 4. Activate warranty entitlement for repair if months > 0
      const warrantyMonths = params.warrantyMonths ?? 3;
      let entitlementCode: string | undefined;
      let trackingToken: string | undefined;

      if (warrantyMonths > 0) {
        entitlementCode = `BH-SC-${ticket.ticket_code}`;
        const endDate = addWarrantyMonths(params.deliveryDate, warrantyMonths);
        const rawToken = generateRandomHex(16);
        const tokenHash = await hashToken(rawToken);
        trackingToken = rawToken;

        const entRes = this.db.getRawDb().prepare(`
          INSERT INTO warranty_entitlements (
            entitlement_code, repair_ticket_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
          ) VALUES (?, ?, ?, 'Linh kiện và công sửa chữa', ?, ?, ?, 'ACTIVE', ?)
        `).run(entitlementCode, ticket.id, ticket.device_id, params.deliveryDate, endDate, endDate, tokenHash);

        const entId = Number(entRes.lastInsertRowid);

        this.db.getRawDb().prepare(`
          INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
          VALUES (?, ?, 'WARRANTY', ?, ?)
        `).run(tokenHash, entitlementCode.substring(0, 8), entId, `${endDate}T23:59:59+07:00`);
      }

      this.db.getRawDb().exec('COMMIT');
      return entitlementCode ? { entitlementCode, trackingToken } : {};
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Cancels repair (cannot repair or customer declined) (TH13, TH14, KT18, NT12).
   */
  async cancelRepair(params: {
    ticketId: number;
    userId: number;
    reason: string;
    collectedCheckFee?: number;
    accountId?: number;
  }): Promise<void> {
    const ticket = this.db.prepare('SELECT * FROM repair_tickets WHERE id = ?')
      .bind(params.ticketId)
      .first<{ id: number; ticket_code: string; customer_id: number; device_id: number }>();

    if (!ticket) throw new Error('TICKET_NOT_FOUND');

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      this.db.getRawDb().prepare(`
        UPDATE repair_tickets 
        SET status = 'CANCELLED_CANNOT_REPAIR', notes = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(params.reason, params.ticketId);

      this.db.getRawDb().prepare("UPDATE devices SET status = 'RETURNED_TO_CUSTOMER', current_location = 'RETURNED_CUSTOMER' WHERE id = ?")
        .run(ticket.device_id);

      // Collect inspection fee if agreed
      if (params.collectedCheckFee && params.collectedCheckFee > 0 && params.accountId) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_REPAIR', ?, ?, 'CHECK_FEE', ?, ?, 'IN', date('now'), 'RECONCILED', ?)
        `).run(`TX-FEE-${ticket.ticket_code}`, params.accountId, ticket.customer_id, ticket.id, params.collectedCheckFee, params.userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
          .run(params.collectedCheckFee, params.accountId);
      }

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }
}
