import { D1DatabaseLocal } from '../db/d1_adapter';
import { generateRandomHex, hashToken } from '../auth/crypto';
import { addWarrantyMonths } from '../../domain/dates';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class SalesService {
  private db: D1DatabaseLocal;

  constructor(db: D1DatabaseLocal) {
    this.db = db;
  }

  /**
   * Creates a sales order with deposit or reservation (KT08, NT04),
   * or executes direct sale & immediate delivery (Bán ngay - Giao máy).
   * Device is locked/reserved or sold using OCC.
   */
  async createSalesOrder(params: {
    order_code: string;
    partner_id: number;
    userId: number;
    order_date: string;
    deviceId?: number;
    sale_price: number;
    deposit_amount?: number;
    deposit_account_id?: number;
    warranty_months?: number;
    notes?: string;
    deliverImmediately?: boolean;
    cashPayment?: { account_id: number; amount: number };
    bankPayment?: { account_id: number; amount: number };
  }): Promise<{ orderId: number; token?: string; entitlementCode?: string; trackingToken?: string }> {
    assertPeriodUnlocked(this.db, params.order_date);

    const depositAmount = params.deposit_amount || 0;
    const warrantyMonths = params.warranty_months ?? 6;
    const deliverImmediately = !!params.deliverImmediately;

    // Pre-generate warranty token outside the transaction to avoid async hash delays while holding write lock
    let preGeneratedToken: string | undefined;
    let preGeneratedTokenHash: string | undefined;
    if (params.deviceId && deliverImmediately) {
      preGeneratedToken = generateRandomHex(16);
      preGeneratedTokenHash = await hashToken(preGeneratedToken);
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      let costPrice = 0;

      if (params.deviceId) {
        // Check device using conditional update
        const dev = this.db.prepare('SELECT id, status, unit_cost, version FROM devices WHERE id = ?')
          .bind(params.deviceId)
          .first<{ id: number; status: string; unit_cost: number; version: number }>();

        if (!dev || dev.status !== 'IN_STOCK') {
          throw new Error('DEVICE_NOT_AVAILABLE: Máy không có sẵn trong kho để bán hoặc đặt giữ');
        }

        costPrice = dev.unit_cost;

        const nextDeviceStatus = deliverImmediately ? 'SOLD' : 'RESERVED';
        const nextLocation = deliverImmediately ? 'RETURNED_CUSTOMER' : 'MAIN_STORE';

        // Update status using OCC
        const res = this.db.getRawDb().prepare(`
          UPDATE devices 
          SET status = ?, current_location = ?, version = version + 1, updated_at = datetime('now')
          WHERE id = ? AND version = ? AND status = 'IN_STOCK'
        `).run(nextDeviceStatus, nextLocation, params.deviceId, dev.version);

        if (Number(res.changes) === 0) {
          throw new Error('DEVICE_CONCURRENCY_CONFLICT: Máy vừa bị giữ hoặc bán bởi thao tác khác');
        }
      }

      if (deliverImmediately) {
        const cashAmount = params.cashPayment?.amount || 0;
        const bankAmount = params.bankPayment?.amount || 0;
        const totalPaid = cashAmount + bankAmount;
        const remainingDebt = Math.max(0, params.sale_price - totalPaid);

        // 1. Create order as DELIVERED
        const ordRes = this.db.getRawDb().prepare(`
          INSERT INTO orders (
            order_code, partner_id, order_type, status, order_date, delivery_date,
            subtotal, discount_amount, total_amount, paid_amount, remaining_debt,
            created_by, confirmed_by, notes
          ) VALUES (?, ?, 'SALE', 'DELIVERED', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
        `).run(
          params.order_code,
          params.partner_id,
          params.order_date,
          params.order_date,
          params.sale_price,
          params.sale_price,
          totalPaid,
          remainingDebt,
          params.userId,
          params.userId,
          params.notes || null
        );

        const orderId = Number(ordRes.lastInsertRowid);

        // 2. Create order line
        this.db.getRawDb().prepare(`
          INSERT INTO order_lines (
            order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
          ) VALUES (?, 'DEVICE', ?, 1, ?, ?, ?, ?)
        `).run(orderId, params.deviceId || null, params.sale_price, params.sale_price, costPrice, warrantyMonths);

        // 3. Record cash payment if any
        if (cashAmount > 0 && params.cashPayment?.account_id) {
          this.db.getRawDb().prepare(`
            INSERT INTO cash_transactions (
              tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
            ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ?, ?, 'IN', ?, 'RECONCILED', ?)
          `).run(
            `TX-CASH-${params.order_code}`,
            params.cashPayment.account_id,
            params.partner_id,
            orderId,
            cashAmount,
            params.order_date,
            params.userId
          );

          this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
            .run(cashAmount, params.cashPayment.account_id);
        }

        // 4. Record bank payment if any
        if (bankAmount > 0 && params.bankPayment?.account_id) {
          this.db.getRawDb().prepare(`
            INSERT INTO cash_transactions (
              tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
            ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ?, ?, 'IN', ?, 'RECONCILED', ?)
          `).run(
            `TX-BANK-${params.order_code}`,
            params.bankPayment.account_id,
            params.partner_id,
            orderId,
            bankAmount,
            params.order_date,
            params.userId
          );

          this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
            .run(bankAmount, params.bankPayment.account_id);
        }

        // 5. Record debt if remaining debt
        if (remainingDebt > 0) {
          this.db.getRawDb().prepare(`
            INSERT INTO debt_records (
              partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
            ) VALUES (?, ?, 'RECEIVABLE', 'ORDER', ?, ?, 0, ?, 'OPEN')
          `).run(params.partner_id, params.order_date, orderId, remainingDebt, remainingDebt);
        }

        // 6. Record inventory voucher OUT_SALE and ledger
        let entitlementCode: string | undefined;
        let rawToken: string | undefined;

        if (params.deviceId) {
          const vRes = this.db.getRawDb().prepare(`
            INSERT INTO inventory_vouchers (
              voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
            ) VALUES (?, 'OUT_SALE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất bán máy cho khách (Bán ngay)')
          `).run(`PXK-${params.order_code}`, params.order_date, params.partner_id, params.userId, params.userId);

          const voucherId = Number(vRes.lastInsertRowid);

          this.db.getRawDb().prepare(`
            INSERT INTO inventory_ledger (
              voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
            ) VALUES (?, ?, ?, 'MAIN_STORE', -1, ?, 0, 'STORE')
          `).run(voucherId, params.order_date, params.deviceId, -costPrice);

          // 7. Generate Warranty Entitlement & Secret Customer Access Token
          rawToken = preGeneratedToken!;
          const tokenHash = preGeneratedTokenHash!;
          entitlementCode = `BH-${params.order_code}`;
          const endDate = addWarrantyMonths(params.order_date, warrantyMonths);

          const entRes = this.db.getRawDb().prepare(`
            INSERT INTO warranty_entitlements (
              entitlement_code, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
            ) VALUES (?, ?, ?, 'Thân máy & Mainboard', ?, ?, ?, 'ACTIVE', ?)
          `).run(entitlementCode, orderId, params.deviceId, params.order_date, endDate, endDate, tokenHash);

          const entId = Number(entRes.lastInsertRowid);

          this.db.getRawDb().prepare(`
            INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
            VALUES (?, ?, 'WARRANTY', ?, ?)
          `).run(tokenHash, entitlementCode.substring(0, 8), entId, `${endDate}T23:59:59+07:00`);
        }

        this.db.getRawDb().exec('COMMIT');
        return { orderId, entitlementCode, trackingToken: rawToken };
      }

      // Default reservation / deposit flow
      const initialStatus = depositAmount > 0 ? 'DEPOSITED' : 'DRAFT';
      const remainingDebt = params.sale_price - depositAmount;

      // Create order
      const ordRes = this.db.getRawDb().prepare(`
        INSERT INTO orders (
          order_code, partner_id, order_type, status, order_date,
          subtotal, discount_amount, total_amount, paid_amount, remaining_debt,
          created_by, confirmed_by, notes
        ) VALUES (?, ?, 'SALE', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
      `).run(
        params.order_code,
        params.partner_id,
        initialStatus,
        params.order_date,
        params.sale_price,
        params.sale_price,
        depositAmount,
        remainingDebt,
        params.userId,
        params.userId,
        params.notes || null
      );

      const orderId = Number(ordRes.lastInsertRowid);

      // Create order line
      this.db.getRawDb().prepare(`
        INSERT INTO order_lines (
          order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
        ) VALUES (?, 'DEVICE', ?, 1, ?, ?, ?, ?)
      `).run(orderId, params.deviceId || null, params.sale_price, params.sale_price, costPrice, warrantyMonths);

      // If deposit paid, record cash transaction and update balance
      if (depositAmount > 0 && params.deposit_account_id) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_DEPOSIT', ?, ?, 'ORDER_DEPOSIT', ?, ?, 'IN', ?, 'RECONCILED', ?)
        `).run(
          `TX-DEP-${params.order_code}`,
          params.deposit_account_id,
          params.partner_id,
          orderId,
          depositAmount,
          params.order_date,
          params.userId
        );

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
          .run(depositAmount, params.deposit_account_id);
      }

      this.db.getRawDb().exec('COMMIT');
      return { orderId };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Completes handover/delivery of order:
   * Recognizes final payment, registers inventory out-ledger, and activates warranty rights (KT08, NT04, NT05).
   */
  async deliverOrder(params: {
    orderId: number;
    deliveryDate: string;
    userId: number;
    cashPayment?: { account_id: number; amount: number };
    bankPayment?: { account_id: number; amount: number };
  }): Promise<{ entitlementCode?: string; trackingToken?: string }> {
    assertPeriodUnlocked(this.db, params.deliveryDate);

    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?')
      .bind(params.orderId)
      .first<{
        id: number;
        order_code: string;
        partner_id: number;
        status: string;
        total_amount: number;
        paid_amount: number;
        remaining_debt: number;
      }>();

    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.status === 'DELIVERED') throw new Error('ORDER_ALREADY_DELIVERED');

    const line = this.db.prepare('SELECT * FROM order_lines WHERE order_id = ?')
      .bind(params.orderId)
      .first<{
        device_id: number | null;
        unit_price: number;
        cost_price: number;
        warranty_months: number;
      }>();

    const cashAmount = params.cashPayment?.amount || 0;
    const bankAmount = params.bankPayment?.amount || 0;
    const totalAdditionalPayment = cashAmount + bankAmount;

    const newPaidAmount = order.paid_amount + totalAdditionalPayment;
    const newRemainingDebt = order.total_amount - newPaidAmount;

    // Pre-generate warranty token outside the transaction to avoid async delay under lock
    let preGeneratedToken: string | undefined;
    let preGeneratedTokenHash: string | undefined;
    if (line && line.device_id) {
      preGeneratedToken = generateRandomHex(16);
      preGeneratedTokenHash = await hashToken(preGeneratedToken);
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Update order status to DELIVERED
      this.db.getRawDb().prepare(`
        UPDATE orders 
        SET status = 'DELIVERED', delivery_date = ?, paid_amount = ?, remaining_debt = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(params.deliveryDate, newPaidAmount, newRemainingDebt, params.orderId);

      // 2. Record cash payment if any (NT05)
      if (cashAmount > 0 && params.cashPayment?.account_id) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ?, ?, 'IN', ?, 'RECONCILED', ?)
        `).run(`TX-CASH-${order.order_code}`, params.cashPayment.account_id, order.partner_id, order.id, cashAmount, params.deliveryDate, params.userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
          .run(cashAmount, params.cashPayment.account_id);
      }

      // 3. Record bank payment if any (NT05)
      if (bankAmount > 0 && params.bankPayment?.account_id) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ?, ?, 'IN', ?, 'RECONCILED', ?)
        `).run(`TX-BANK-${order.order_code}`, params.bankPayment.account_id, order.partner_id, order.id, bankAmount, params.deliveryDate, params.userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
          .run(bankAmount, params.bankPayment.account_id);
      }

      // 4. Record debt if there is remaining balance
      if (newRemainingDebt > 0) {
        this.db.getRawDb().prepare(`
          INSERT INTO debt_records (
            partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
          ) VALUES (?, ?, 'RECEIVABLE', 'ORDER', ?, ?, 0, ?, 'OPEN')
        `).run(order.partner_id, params.deliveryDate, order.id, newRemainingDebt, newRemainingDebt);
      }

      // 5. Update device to SOLD and write OUT_SALE ledger
      if (line && line.device_id) {
        this.db.getRawDb().prepare("UPDATE devices SET status = 'SOLD', current_location = 'RETURNED_CUSTOMER' WHERE id = ?")
          .run(line.device_id);

        const vRes = this.db.getRawDb().prepare(`
          INSERT INTO inventory_vouchers (
            voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
          ) VALUES (?, 'OUT_SALE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất bán máy cho khách')
        `).run(`PXK-${order.order_code}`, params.deliveryDate, order.partner_id, params.userId, params.userId);

        const voucherId = Number(vRes.lastInsertRowid);

        this.db.getRawDb().prepare(`
          INSERT INTO inventory_ledger (
            voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
          ) VALUES (?, ?, ?, 'MAIN_STORE', -1, ?, 0, 'STORE')
        `).run(voucherId, params.deliveryDate, line.device_id, -line.cost_price);

        // 6. Generate Warranty Entitlement & Secret Customer Access Token
        const rawToken = preGeneratedToken!;
        const tokenHash = preGeneratedTokenHash!;
        const entitlementCode = `BH-${order.order_code}`;
        const endDate = addWarrantyMonths(params.deliveryDate, line.warranty_months);

        const entRes = this.db.getRawDb().prepare(`
          INSERT INTO warranty_entitlements (
            entitlement_code, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
          ) VALUES (?, ?, ?, 'Thân máy & Mainboard', ?, ?, ?, 'ACTIVE', ?)
        `).run(entitlementCode, order.id, line.device_id, params.deliveryDate, endDate, endDate, tokenHash);

        const entId = Number(entRes.lastInsertRowid);

        // Insert public customer lookup token
        this.db.getRawDb().prepare(`
          INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
          VALUES (?, ?, 'WARRANTY', ?, ?)
        `).run(tokenHash, entitlementCode.substring(0, 8), entId, `${endDate}T23:59:59+07:00`);

        this.db.getRawDb().exec('COMMIT');
        return { entitlementCode, trackingToken: rawToken };
      }

      this.db.getRawDb().exec('COMMIT');
      return {};
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Trade-in / Thu cũ đổi mới (TH09, KT15, NT07).
   * Bundles purchase of customer's old phone and sale of new phone with net difference settlement.
   * INVARIANT 6: New phone must be IN_STOCK; records OUT_SALE and COGS; prevents reselling sold device.
   * INVARIANT 17: Validates accounting period is unlocked.
   */
  async recordTradeIn(params: {
    order_code: string;
    partner_id: number;
    userId: number;
    date: string;
    newDeviceId: number;
    newDeviceSalePrice: number;
    oldDeviceBrand: string;
    oldDeviceModel: string;
    oldDeviceImei?: string;
    oldDeviceTradeInPrice: number; // Tiền định giá thu mua máy cũ
    cashCollected: number;
    account_id: number;
    warrantyMonths?: number;
  }): Promise<{ orderId: number; oldDeviceId: number; entitlementCode?: string; trackingToken?: string }> {
    assertPeriodUnlocked(this.db, params.date);

    const netDifference = params.newDeviceSalePrice - params.oldDeviceTradeInPrice;
    if (params.cashCollected > netDifference) {
      throw new Error('OVERPAID_TRADEIN: Tiền khách đưa vượt quá mức chênh lệch cần thanh toán');
    }

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // Cross-slot IMEI uniqueness check on trade-in old device (R14)
      if (params.oldDeviceImei && params.oldDeviceImei.trim()) {
        const cleanImei = params.oldDeviceImei.trim();
        const existingImei = this.db.prepare('SELECT id, device_code FROM devices WHERE imei1 = ? OR imei2 = ?')
          .bind(cleanImei, cleanImei)
          .first<{ id: number; device_code: string }>();
        if (existingImei) {
          throw new Error(`DUPLICATE_IMEI: IMEI ${cleanImei} đã được gán cho thiết bị ${existingImei.device_code}`);
        }
      }

      // 1. Purchase old device into store stock
      const oldDevCode = `DEV-TRADEIN-${params.order_code}`;
      const oldDevRes = this.db.getRawDb().prepare(`
        INSERT INTO devices (
          device_code, brand, model_name, imei1, appearance_grade, ownership, current_location, status, unit_cost
        ) VALUES (?, ?, ?, ?, '95%', 'STORE', 'MAIN_STORE', 'IN_STOCK', ?)
      `).run(oldDevCode, params.oldDeviceBrand, params.oldDeviceModel, params.oldDeviceImei || null, params.oldDeviceTradeInPrice);

      const oldDeviceId = Number(oldDevRes.lastInsertRowid);

      // Record inventory in-voucher for trade-in purchase
      const inVRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'IN_PURCHASE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Thu mua máy cũ trade-in')
      `).run(`PNK-TRADEIN-${params.order_code}`, params.date, params.partner_id, params.userId, params.userId);

      const inVoucherId = Number(inVRes.lastInsertRowid);

      this.db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership)
        VALUES (?, ?, ?, 'MAIN_STORE', 1, ?, 1, 'STORE')
      `).run(inVoucherId, params.date, oldDeviceId, params.oldDeviceTradeInPrice);

      // 2. Sell new device - Check status and optimistic concurrency
      const newDev = this.db.prepare('SELECT id, status, unit_cost, version FROM devices WHERE id = ?')
        .bind(params.newDeviceId)
        .first<{ id: number; status: string; unit_cost: number; version: number }>();

      if (!newDev) throw new Error('NEW_DEVICE_NOT_FOUND: Không tìm thấy thiết bị bán mới');
      if (newDev.status !== 'IN_STOCK') {
        throw new Error('DEVICE_NOT_AVAILABLE: Máy không có sẵn trong kho để bán (đã bán hoặc đang giữ)');
      }

      const updateDevRes = this.db.getRawDb().prepare(`
        UPDATE devices 
        SET status = 'SOLD', current_location = 'RETURNED_CUSTOMER', version = version + 1, updated_at = datetime('now') 
        WHERE id = ? AND version = ? AND status = 'IN_STOCK'
      `).run(params.newDeviceId, newDev.version);

      if (Number(updateDevRes.changes) === 0) {
        throw new Error('DEVICE_CONCURRENCY_CONFLICT: Thiết bị mới vừa bị bán hoặc giữ bởi thao tác khác');
      }

      // Record inventory out-voucher and COGS for new device
      const outVRes = this.db.getRawDb().prepare(`
        INSERT INTO inventory_vouchers (
          voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
        ) VALUES (?, 'OUT_SALE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất bán máy mới trade-in')
      `).run(`PXK-TRADEIN-${params.order_code}`, params.date, params.partner_id, params.userId, params.userId);

      const outVoucherId = Number(outVRes.lastInsertRowid);

      this.db.getRawDb().prepare(`
        INSERT INTO inventory_ledger (
          voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
        ) VALUES (?, ?, ?, 'MAIN_STORE', -1, ?, 0, 'STORE')
      `).run(outVoucherId, params.date, params.newDeviceId, -newDev.unit_cost);

      const remainingDebt = netDifference - params.cashCollected;
      const warrantyMonths = params.warrantyMonths ?? 12;

      const ordRes = this.db.getRawDb().prepare(`
        INSERT INTO orders (
          order_code, partner_id, order_type, status, order_date, delivery_date,
          subtotal, discount_amount, total_amount, paid_amount, remaining_debt, created_by, confirmed_by
        ) VALUES (?, ?, 'TRADE_IN', 'DELIVERED', ?, ?, ?, 0, ?, ?, ?, ?, ?)
      `).run(
        params.order_code,
        params.partner_id,
        params.date,
        params.date,
        params.newDeviceSalePrice,
        params.newDeviceSalePrice,
        params.oldDeviceTradeInPrice + params.cashCollected,
        remainingDebt,
        params.userId,
        params.userId
      );

      const orderId = Number(ordRes.lastInsertRowid);

      // Order lines for both new device and trade-in deduction
      this.db.getRawDb().prepare(`
        INSERT INTO order_lines (
          order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
        ) VALUES (?, 'DEVICE', ?, 1, ?, ?, ?, ?)
      `).run(orderId, params.newDeviceId, params.newDeviceSalePrice, params.newDeviceSalePrice, newDev.unit_cost, warrantyMonths);

      this.db.getRawDb().prepare(`
        INSERT INTO order_lines (
          order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
        ) VALUES (?, 'TRADE_IN_PURCHASE', ?, 1, ?, ?, ?, 0)
      `).run(orderId, oldDeviceId, -params.oldDeviceTradeInPrice, -params.oldDeviceTradeInPrice, params.oldDeviceTradeInPrice);

      // Record net cash collected
      if (params.cashCollected > 0) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'IN_SALE', ?, ?, 'TRADE_IN', ?, ?, 'IN', ?, 'RECONCILED', ?)
        `).run(`TX-TRADEIN-${params.order_code}`, params.account_id, params.partner_id, orderId, params.cashCollected, params.date, params.userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?')
          .run(params.cashCollected, params.account_id);
      }

      // Record debt if there is remaining debt
      if (remainingDebt > 0) {
        this.db.getRawDb().prepare(`
          INSERT INTO debt_records (
            partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
          ) VALUES (?, ?, 'RECEIVABLE', 'ORDER', ?, ?, 0, ?, 'OPEN')
        `).run(params.partner_id, params.date, orderId, remainingDebt, remainingDebt);
      }

      // 3. Generate Warranty Entitlement & Secret Customer Access Token
      const rawToken = generateRandomHex(16);
      const tokenHash = await hashToken(rawToken);
      const entitlementCode = `BH-${params.order_code}`;
      const endDate = addWarrantyMonths(params.date, warrantyMonths);

      const entRes = this.db.getRawDb().prepare(`
        INSERT INTO warranty_entitlements (
          entitlement_code, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
        ) VALUES (?, ?, ?, 'Thân máy & Mainboard (Trade-in)', ?, ?, ?, 'ACTIVE', ?)
      `).run(entitlementCode, orderId, params.newDeviceId, params.date, endDate, endDate, tokenHash);

      const entId = Number(entRes.lastInsertRowid);

      this.db.getRawDb().prepare(`
        INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
        VALUES (?, ?, 'WARRANTY', ?, ?)
      `).run(tokenHash, entitlementCode.substring(0, 8), entId, `${endDate}T23:59:59+07:00`);

      this.db.getRawDb().exec('COMMIT');
      return { orderId, oldDeviceId, entitlementCode, trackingToken: rawToken };
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }

  /**
   * Cancel deposit and free reserved device (TH07, KT08).
   */
  async cancelDeposit(orderId: number, userId: number, refundAmount: number, accountId?: number): Promise<void> {
    assertPeriodUnlocked(this.db, new Date().toISOString().slice(0, 10));

    const order = this.db.prepare('SELECT * FROM orders WHERE id = ?').bind(orderId).first<{
      id: number;
      order_code: string;
      partner_id: number;
      status: string;
      paid_amount: number;
    }>();

    if (!order || order.status !== 'DEPOSITED') {
      throw new Error('ORDER_NOT_IN_DEPOSITED_STATUS');
    }

    const line = this.db.prepare('SELECT device_id FROM order_lines WHERE order_id = ?').bind(orderId).first<{ device_id: number }>();

    this.db.getRawDb().exec('BEGIN IMMEDIATE');
    try {
      // 1. Release device back to IN_STOCK
      if (line && line.device_id) {
        this.db.getRawDb().prepare("UPDATE devices SET status = 'IN_STOCK' WHERE id = ?").run(line.device_id);
      }

      // 2. Cancel order
      this.db.getRawDb().prepare("UPDATE orders SET status = 'CANCELLED', updated_at = datetime('now') WHERE id = ?").run(orderId);

      // 3. Record refund cash transaction if refundAmount > 0
      if (refundAmount > 0 && accountId) {
        this.db.getRawDb().prepare(`
          INSERT INTO cash_transactions (
            tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
          ) VALUES (?, 'OUT_REFUND', ?, ?, 'ORDER_DEPOSIT_REFUND', ?, ?, 'OUT', date('now'), 'RECONCILED', ?)
        `).run(`TX-REF-${order.order_code}`, accountId, order.partner_id, orderId, refundAmount, userId);

        this.db.getRawDb().prepare('UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?')
          .run(refundAmount, accountId);
      }

      this.db.getRawDb().exec('COMMIT');
    } catch (err) {
      this.db.getRawDb().exec('ROLLBACK');
      throw err;
    }
  }
}
