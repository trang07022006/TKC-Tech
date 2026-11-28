import {
  type AppDatabase,
  type AppPreparedStatement,
  getResultLastRowId,
  sqlStmt,
} from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { generateRandomHex, hashToken } from '../auth/crypto';
import { addWarrantyMonths, getVietnamTodayStr } from '../../domain/dates';
import { assertPeriodUnlocked } from '../utils/period_guard';

export class SalesService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
  }

  /**
   * Creates a sales order with deposit/reservation (KT08, NT04), or direct sale & immediate delivery.
   * Executes ALL device OCC lock, order, lines, cash, debt, inventory voucher/ledger, and warranty writes
   * inside ONE single atomic `db.batch()` transaction so any mid-flight error or concurrent IMEI sale
   * leaves ZERO partial vouchers or inconsistent balances on Cloudflare D1 or Local SQLite.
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
    await assertPeriodUnlocked(this.db, params.order_date);

    const depositAmount = params.deposit_amount || 0;
    const warrantyMonths = params.warranty_months ?? 6;
    const deliverImmediately = !!params.deliverImmediately;

    if (!Number.isFinite(params.sale_price) || params.sale_price <= 0) {
      throw new Error('INVALID_SALE_PRICE: Giá bán phải lớn hơn 0');
    }
    if (!Number.isFinite(depositAmount) || depositAmount < 0 || depositAmount > params.sale_price) {
      throw new Error('INVALID_DEPOSIT_AMOUNT: Tiền đặt cọc không hợp lệ hoặc vượt quá giá bán');
    }
    if (!Number.isFinite(warrantyMonths) || warrantyMonths < 0) {
      throw new Error('INVALID_WARRANTY_MONTHS: Thời hạn bảo hành không được âm');
    }
    if (deliverImmediately) {
      const cAmt = params.cashPayment?.amount ?? 0;
      const bAmt = params.bankPayment?.amount ?? 0;
      if (cAmt < 0 || bAmt < 0 || cAmt + bAmt > params.sale_price) {
        throw new Error('INVALID_PAYMENT_AMOUNT: Số tiền thanh toán không hợp lệ hoặc vượt quá giá bán');
      }
    }

    let costPrice = 0;
    let devVersion = 0;
    if (params.deviceId) {
      const dev = await this.db
        .prepare('SELECT id, status, unit_cost, version FROM devices WHERE id = ?')
        .bind(params.deviceId)
        .first<{ id: number; status: string; unit_cost: number; version: number }>();

      if (!dev || dev.status !== 'IN_STOCK') {
        throw new Error('DEVICE_NOT_AVAILABLE: Máy không có sẵn trong kho để bán hoặc đặt giữ');
      }
      costPrice = dev.unit_cost;
      devVersion = dev.version;
    }

    let preGeneratedToken: string | undefined;
    let preGeneratedTokenHash: string | undefined;
    if (params.deviceId && deliverImmediately) {
      preGeneratedToken = generateRandomHex(16);
      preGeneratedTokenHash = await hashToken(preGeneratedToken);
    }

    const claimToken = `SALE:${params.order_code}:${generateRandomHex(4)}`;
    const statements: AppPreparedStatement[] = [];

    if (params.deviceId) {
      const nextDeviceStatus = deliverImmediately ? 'SOLD' : 'RESERVED';
      const nextLocation = deliverImmediately ? 'RETURNED_CUSTOMER' : 'MAIN_STORE';
      statements.push(
        sqlStmt(
          this.db,
          `UPDATE devices
           SET status = ?, current_location = ?, version = version + 1, lock_token = ?, updated_at = datetime('now')
           WHERE id = ? AND version = ? AND status = 'IN_STOCK'`,
          nextDeviceStatus,
          nextLocation,
          claimToken,
          params.deviceId,
          devVersion
        )
      );
    }

    const orderInsertIdx = statements.length;
    const orderIdSubquery = '(SELECT id FROM orders WHERE order_code = ?)';

    if (deliverImmediately) {
      const cashAmount = params.cashPayment?.amount || 0;
      const bankAmount = params.bankPayment?.amount || 0;
      const totalPaid = cashAmount + bankAmount;
      const remainingDebt = Math.max(0, params.sale_price - totalPaid);

      // Guarded order INSERT: if device OCC claim matched 0 rows, order_code resolves to NULL -> atomic rollback!
      if (params.deviceId) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO orders (
               order_code, partner_id, order_type, status, order_date, delivery_date,
               subtotal, discount_amount, total_amount, paid_amount, remaining_debt,
               created_by, confirmed_by, notes
             ) VALUES (
               CASE WHEN EXISTS (SELECT 1 FROM devices WHERE id = ? AND lock_token = ?) THEN ? ELSE NULL END,
               ?, 'SALE', 'DELIVERED', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?
             )`,
            params.deviceId,
            claimToken,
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
          )
        );
      } else {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO orders (
               order_code, partner_id, order_type, status, order_date, delivery_date,
               subtotal, discount_amount, total_amount, paid_amount, remaining_debt,
               created_by, confirmed_by, notes
             ) VALUES (?, ?, 'SALE', 'DELIVERED', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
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
          )
        );
      }

      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO order_lines (
             order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
           ) VALUES (${orderIdSubquery}, 'DEVICE', ?, 1, ?, ?, ?, ?)`,
          params.order_code,
          params.deviceId || null,
          params.sale_price,
          params.sale_price,
          costPrice,
          warrantyMonths
        )
      );

      if (cashAmount > 0 && params.cashPayment?.account_id) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO cash_transactions (
               tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
             ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ${orderIdSubquery}, ?, 'IN', ?, 'RECONCILED', ?)`,
            `TX-CASH-${params.order_code}`,
            params.cashPayment.account_id,
            params.partner_id,
            params.order_code,
            cashAmount,
            params.order_date,
            params.userId
          ),
          sqlStmt(
            this.db,
            'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
            cashAmount,
            params.cashPayment.account_id
          )
        );
      }

      if (bankAmount > 0 && params.bankPayment?.account_id) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO cash_transactions (
               tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
             ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ${orderIdSubquery}, ?, 'IN', ?, 'RECONCILED', ?)`,
            `TX-BANK-${params.order_code}`,
            params.bankPayment.account_id,
            params.partner_id,
            params.order_code,
            bankAmount,
            params.order_date,
            params.userId
          ),
          sqlStmt(
            this.db,
            'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
            bankAmount,
            params.bankPayment.account_id
          )
        );
      }

      if (remainingDebt > 0) {
        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO debt_records (
               partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
             ) VALUES (?, ?, 'RECEIVABLE', 'ORDER', ${orderIdSubquery}, ?, 0, ?, 'OPEN')`,
            params.partner_id,
            params.order_date,
            params.order_code,
            remainingDebt,
            remainingDebt
          )
        );
      }

      let entitlementCode: string | undefined;
      if (params.deviceId) {
        const voucherCode = `PXK-${params.order_code}`;
        entitlementCode = `BH-${params.order_code}`;
        const endDate = addWarrantyMonths(params.order_date, warrantyMonths);

        statements.push(
          sqlStmt(
            this.db,
            `INSERT INTO inventory_vouchers (
               voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
             ) VALUES (?, 'OUT_SALE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất bán máy cho khách (Bán ngay)')`,
            voucherCode,
            params.order_date,
            params.partner_id,
            params.userId,
            params.userId
          ),
          sqlStmt(
            this.db,
            `INSERT INTO inventory_ledger (
               voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
             ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', -1, ?, 0, 'STORE')`,
            voucherCode,
            params.order_date,
            params.deviceId,
            -costPrice
          ),
          sqlStmt(
            this.db,
            `INSERT INTO warranty_entitlements (
               entitlement_code, customer_id, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
             ) VALUES (?, ?, ${orderIdSubquery}, ?, 'Thân máy & Mainboard', ?, ?, ?, 'ACTIVE', ?)`,
            entitlementCode,
            params.partner_id,
            params.order_code,
            params.deviceId,
            params.order_date,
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

      try {
        const results = await this.db.batch(statements);
        const orderId = getResultLastRowId(results[orderInsertIdx]);
        return { orderId, entitlementCode, trackingToken: preGeneratedToken };
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (params.deviceId && /NOT NULL constraint failed:\s*orders\.order_code/i.test(msg)) {
          throw new Error('DEVICE_CONCURRENCY_CONFLICT: Máy vừa bị giữ hoặc bán bởi thao tác khác');
        }
        throw err;
      }
    }

    // Default reservation / deposit flow
    const initialStatus = depositAmount > 0 ? 'DEPOSITED' : 'DRAFT';
    const remainingDebt = params.sale_price - depositAmount;

    if (params.deviceId) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO orders (
             order_code, partner_id, order_type, status, order_date,
             subtotal, discount_amount, total_amount, paid_amount, remaining_debt,
             created_by, confirmed_by, notes
           ) VALUES (
             CASE WHEN EXISTS (SELECT 1 FROM devices WHERE id = ? AND lock_token = ?) THEN ? ELSE NULL END,
             ?, 'SALE', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?
           )`,
          params.deviceId,
          claimToken,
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
        )
      );
    } else {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO orders (
             order_code, partner_id, order_type, status, order_date,
             subtotal, discount_amount, total_amount, paid_amount, remaining_debt,
             created_by, confirmed_by, notes
           ) VALUES (?, ?, 'SALE', ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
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
        )
      );
    }

    statements.push(
      sqlStmt(
        this.db,
        `INSERT INTO order_lines (
           order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
         ) VALUES (${orderIdSubquery}, 'DEVICE', ?, 1, ?, ?, ?, ?)`,
        params.order_code,
        params.deviceId || null,
        params.sale_price,
        params.sale_price,
        costPrice,
        warrantyMonths
      )
    );

    if (depositAmount > 0 && params.deposit_account_id) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_DEPOSIT', ?, ?, 'ORDER_DEPOSIT', ${orderIdSubquery}, ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-DEP-${params.order_code}`,
          params.deposit_account_id,
          params.partner_id,
          params.order_code,
          depositAmount,
          params.order_date,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          depositAmount,
          params.deposit_account_id
        )
      );
    }

    try {
      const results = await this.db.batch(statements);
      const orderId = getResultLastRowId(results[orderInsertIdx]);
      return { orderId };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (params.deviceId && /NOT NULL constraint failed:\s*orders\.order_code/i.test(msg)) {
        throw new Error('DEVICE_CONCURRENCY_CONFLICT: Máy vừa bị giữ hoặc bán bởi thao tác khác');
      }
      throw err;
    }
  }

  /**
   * Completes handover/delivery of a reserved/deposited order atomically via `db.batch()`.
   */
  async deliverOrder(params: {
    orderId: number;
    deliveryDate: string;
    userId: number;
    cashPayment?: { account_id: number; amount: number };
    bankPayment?: { account_id: number; amount: number };
  }): Promise<{ entitlementCode?: string; trackingToken?: string }> {
    await assertPeriodUnlocked(this.db, params.deliveryDate);

    const order = await this.db
      .prepare('SELECT * FROM orders WHERE id = ?')
      .bind(params.orderId)
      .first<{
        id: number;
        order_code: string;
        partner_id: number;
        status: string;
        total_amount: number;
        paid_amount: number;
        remaining_debt: number;
        version: number;
      }>();

    if (!order) throw new Error('ORDER_NOT_FOUND');
    if (order.status === 'DELIVERED') throw new Error('ORDER_ALREADY_DELIVERED');
    if (!['DRAFT', 'DEPOSITED'].includes(order.status)) {
      throw new Error(`INVALID_ORDER_STATUS: Không thể bàn giao đơn hàng ở trạng thái ${order.status}`);
    }

    const line = await this.db
      .prepare('SELECT * FROM order_lines WHERE order_id = ?')
      .bind(params.orderId)
      .first<{
        device_id: number | null;
        unit_price: number;
        cost_price: number;
        warranty_months: number;
      }>();

    const cashAmount = params.cashPayment?.amount || 0;
    const bankAmount = params.bankPayment?.amount || 0;
    if (cashAmount < 0 || bankAmount < 0) {
      throw new Error('INVALID_PAYMENT_AMOUNT: Số tiền thanh toán không được âm');
    }
    const newPaidAmount = order.paid_amount + cashAmount + bankAmount;
    if (newPaidAmount > order.total_amount) {
      throw new Error('OVERPAYMENT_NOT_ALLOWED: Tổng tiền thanh toán vượt quá tổng tiền đơn hàng');
    }
    const newRemainingDebt = order.total_amount - newPaidAmount;

    let preGeneratedToken: string | undefined;
    let preGeneratedTokenHash: string | undefined;
    if (line && line.device_id) {
      preGeneratedToken = generateRandomHex(16);
      preGeneratedTokenHash = await hashToken(preGeneratedToken);
    }

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE orders
         SET status = 'DELIVERED', delivery_date = ?, paid_amount = ?, remaining_debt = ?, version = version + 1, updated_at = datetime('now')
         WHERE id = ? AND version = ? AND status IN ('DRAFT', 'DEPOSITED')`,
        params.deliveryDate,
        newPaidAmount,
        newRemainingDebt,
        params.orderId,
        order.version
      ),
    ];

    if (cashAmount > 0 && params.cashPayment?.account_id) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-CASH-${order.order_code}`,
          params.cashPayment.account_id,
          order.partner_id,
          order.id,
          cashAmount,
          params.deliveryDate,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          cashAmount,
          params.cashPayment.account_id
        )
      );
    }

    if (bankAmount > 0 && params.bankPayment?.account_id) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_SALE', ?, ?, 'ORDER', ?, ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-BANK-${order.order_code}`,
          params.bankPayment.account_id,
          order.partner_id,
          order.id,
          bankAmount,
          params.deliveryDate,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          bankAmount,
          params.bankPayment.account_id
        )
      );
    }

    if (newRemainingDebt > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO debt_records (
             partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
           ) VALUES (?, ?, 'RECEIVABLE', 'ORDER', ?, ?, 0, ?, 'OPEN')`,
          order.partner_id,
          params.deliveryDate,
          order.id,
          newRemainingDebt,
          newRemainingDebt
        )
      );
    }

    let entitlementCode: string | undefined;
    if (line && line.device_id) {
      const voucherCode = `PXK-${order.order_code}`;
      entitlementCode = `BH-${order.order_code}`;
      const endDate = addWarrantyMonths(params.deliveryDate, line.warranty_months);

      statements.push(
        sqlStmt(
          this.db,
          "UPDATE devices SET status = 'SOLD', current_location = 'RETURNED_CUSTOMER', updated_at = datetime('now') WHERE id = ?",
          line.device_id
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_vouchers (
             voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
           ) VALUES (
             CASE WHEN EXISTS (SELECT 1 FROM orders WHERE id = ? AND status = 'DELIVERED' AND version = ?) THEN ? ELSE NULL END,
             'OUT_SALE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất bán máy cho khách'
           )`,
          order.id,
          order.version + 1,
          voucherCode,
          params.deliveryDate,
          order.partner_id,
          params.userId,
          params.userId
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (
             voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
           ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', -1, ?, 0, 'STORE')`,
          voucherCode,
          params.deliveryDate,
          line.device_id,
          -line.cost_price
        ),
        sqlStmt(
          this.db,
          `INSERT INTO warranty_entitlements (
             entitlement_code, customer_id, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
           ) VALUES (?, ?, ?, ?, 'Thân máy & Mainboard', ?, ?, ?, 'ACTIVE', ?)`,
          entitlementCode,
          order.partner_id,
          order.id,
          line.device_id,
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

    try {
      await this.db.batch(statements);
      return entitlementCode ? { entitlementCode, trackingToken: preGeneratedToken } : {};
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/NOT NULL constraint failed:\s*inventory_vouchers\.voucher_code/i.test(msg)) {
        throw new Error('ORDER_ALREADY_DELIVERED');
      }
      throw err;
    }
  }

  /**
   * Trade-in / Thu cũ đổi mới (TH09, KT15, NT07) — single atomic `db.batch()` with OCC claim.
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
    oldDeviceTradeInPrice: number;
    cashCollected: number;
    account_id: number;
    warrantyMonths?: number;
  }): Promise<{ orderId: number; oldDeviceId: number; entitlementCode?: string; trackingToken?: string }> {
    await assertPeriodUnlocked(this.db, params.date);

    if (!Number.isFinite(params.newDeviceSalePrice) || params.newDeviceSalePrice <= 0) {
      throw new Error('INVALID_SALE_PRICE: Giá bán máy mới phải lớn hơn 0');
    }
    if (!Number.isFinite(params.oldDeviceTradeInPrice) || params.oldDeviceTradeInPrice < 0) {
      throw new Error('INVALID_TRADEIN_PRICE: Giá thu mua máy cũ không được âm');
    }
    if (!Number.isFinite(params.cashCollected) || params.cashCollected < 0) {
      throw new Error('INVALID_PAYMENT_AMOUNT: Tiền thu thêm không được âm');
    }
    const warrantyMonths = params.warrantyMonths ?? 12;
    if (!Number.isFinite(warrantyMonths) || warrantyMonths < 0) {
      throw new Error('INVALID_WARRANTY_MONTHS: Thời hạn bảo hành không được âm');
    }

    const netDifference = params.newDeviceSalePrice - params.oldDeviceTradeInPrice;
    if (params.cashCollected > netDifference) {
      throw new Error('OVERPAID_TRADEIN: Tiền khách đưa vượt quá mức chênh lệch cần thanh toán');
    }

    if (params.oldDeviceImei && params.oldDeviceImei.trim()) {
      const cleanImei = params.oldDeviceImei.trim();
      const existingImei = await this.db
        .prepare('SELECT id, device_code FROM devices WHERE imei1 = ? OR imei2 = ?')
        .bind(cleanImei, cleanImei)
        .first<{ id: number; device_code: string }>();
      if (existingImei) {
        throw new Error(`DUPLICATE_IMEI: IMEI ${cleanImei} đã được gán cho thiết bị ${existingImei.device_code}`);
      }
    }

    const newDev = await this.db
      .prepare('SELECT id, status, unit_cost, version FROM devices WHERE id = ?')
      .bind(params.newDeviceId)
      .first<{ id: number; status: string; unit_cost: number; version: number }>();

    if (!newDev) throw new Error('NEW_DEVICE_NOT_FOUND: Không tìm thấy thiết bị bán mới');
    if (newDev.status !== 'IN_STOCK') {
      throw new Error('DEVICE_NOT_AVAILABLE: Máy không có sẵn trong kho để bán (đã bán hoặc đang giữ)');
    }

    const rawToken = generateRandomHex(16);
    const tokenHash = await hashToken(rawToken);
    const claimToken = `TI:${params.order_code}:${generateRandomHex(4)}`;
    const oldDevCode = `DEV-TRADEIN-${params.order_code}`;
    const inVoucherCode = `PNK-TRADEIN-${params.order_code}`;
    const outVoucherCode = `PXK-TRADEIN-${params.order_code}`;
    const entitlementCode = `BH-${params.order_code}`;
    const endDate = addWarrantyMonths(params.date, warrantyMonths);
    const remainingDebt = Math.max(0, netDifference - params.cashCollected);

    const statements: AppPreparedStatement[] = [
      // 0. OCC claim new device
      sqlStmt(
        this.db,
        `UPDATE devices
         SET status = 'SOLD', current_location = 'RETURNED_CUSTOMER', version = version + 1, lock_token = ?, updated_at = datetime('now')
         WHERE id = ? AND version = ? AND status = 'IN_STOCK'`,
        claimToken,
        params.newDeviceId,
        newDev.version
      ),
      // 1. Insert order (guarded by OCC lock_token)
      sqlStmt(
        this.db,
        `INSERT INTO orders (
           order_code, partner_id, order_type, status, order_date, delivery_date,
           subtotal, discount_amount, total_amount, paid_amount, remaining_debt, created_by, confirmed_by
         ) VALUES (
           CASE WHEN EXISTS (SELECT 1 FROM devices WHERE id = ? AND lock_token = ?) THEN ? ELSE NULL END,
           ?, 'TRADE_IN', 'DELIVERED', ?, ?, ?, 0, ?, ?, ?, ?, ?
         )`,
        params.newDeviceId,
        claimToken,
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
      ),
      // 2. Purchase old device into store stock
      sqlStmt(
        this.db,
        `INSERT INTO devices (
           device_code, brand, model_name, imei1, appearance_grade, ownership, current_location, status, unit_cost
         ) VALUES (?, ?, ?, ?, '95%', 'STORE', 'MAIN_STORE', 'IN_STOCK', ?)`,
        oldDevCode,
        params.oldDeviceBrand,
        params.oldDeviceModel,
        params.oldDeviceImei || null,
        params.oldDeviceTradeInPrice
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'IN_PURCHASE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Thu mua máy cũ trade-in')`,
        inVoucherCode,
        params.date,
        params.partner_id,
        params.userId,
        params.userId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_ledger (voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership)
         VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, (SELECT id FROM devices WHERE device_code = ?), 'MAIN_STORE', 1, ?, 1, 'STORE')`,
        inVoucherCode,
        params.date,
        oldDevCode,
        params.oldDeviceTradeInPrice
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_vouchers (
           voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
         ) VALUES (?, 'OUT_SALE', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), 'Xuất bán máy mới trade-in')`,
        outVoucherCode,
        params.date,
        params.partner_id,
        params.userId,
        params.userId
      ),
      sqlStmt(
        this.db,
        `INSERT INTO inventory_ledger (
           voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
         ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, 'MAIN_STORE', -1, ?, 0, 'STORE')`,
        outVoucherCode,
        params.date,
        params.newDeviceId,
        -newDev.unit_cost
      ),
      sqlStmt(
        this.db,
        `INSERT INTO order_lines (
           order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
         ) VALUES ((SELECT id FROM orders WHERE order_code = ?), 'DEVICE', ?, 1, ?, ?, ?, ?)`,
        params.order_code,
        params.newDeviceId,
        params.newDeviceSalePrice,
        params.newDeviceSalePrice,
        newDev.unit_cost,
        warrantyMonths
      ),
      sqlStmt(
        this.db,
        `INSERT INTO order_lines (
           order_id, line_type, device_id, quantity, unit_price, line_total, cost_price, warranty_months
         ) VALUES ((SELECT id FROM orders WHERE order_code = ?), 'TRADE_IN_PURCHASE', (SELECT id FROM devices WHERE device_code = ?), 1, ?, ?, ?, 0)`,
        params.order_code,
        oldDevCode,
        -params.oldDeviceTradeInPrice,
        -params.oldDeviceTradeInPrice,
        params.oldDeviceTradeInPrice
      ),
    ];

    if (params.cashCollected > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'IN_SALE', ?, ?, 'TRADE_IN', (SELECT id FROM orders WHERE order_code = ?), ?, 'IN', ?, 'RECONCILED', ?)`,
          `TX-TRADEIN-${params.order_code}`,
          params.account_id,
          params.partner_id,
          params.order_code,
          params.cashCollected,
          params.date,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance + ? WHERE id = ?',
          params.cashCollected,
          params.account_id
        )
      );
    }

    if (remainingDebt > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO debt_records (
             partner_id, tx_date, debt_type, ref_type, ref_id, original_amount, paid_amount, remaining_amount, status
           ) VALUES (?, ?, 'RECEIVABLE', 'ORDER', (SELECT id FROM orders WHERE order_code = ?), ?, 0, ?, 'OPEN')`,
          params.partner_id,
          params.date,
          params.order_code,
          remainingDebt,
          remainingDebt
        )
      );
    }

    statements.push(
      sqlStmt(
        this.db,
        `INSERT INTO warranty_entitlements (
           entitlement_code, customer_id, order_id, device_id, component_name, start_date, original_end_date, current_end_date, status, tracking_code_hash
         ) VALUES (?, ?, (SELECT id FROM orders WHERE order_code = ?), ?, 'Thân máy & Mainboard (Trade-in)', ?, ?, ?, 'ACTIVE', ?)`,
        entitlementCode,
        params.partner_id,
        params.order_code,
        params.newDeviceId,
        params.date,
        endDate,
        endDate,
        tokenHash
      ),
      sqlStmt(
        this.db,
        `INSERT INTO customer_access_tokens (token_hash, token_display_prefix, scope_type, scope_id, expires_at)
         VALUES (?, ?, 'WARRANTY', (SELECT id FROM warranty_entitlements WHERE entitlement_code = ?), ?)`,
        tokenHash,
        entitlementCode.substring(0, 8),
        entitlementCode,
        `${endDate}T23:59:59+07:00`
      )
    );

    try {
      const results = await this.db.batch(statements);
      return {
        orderId: getResultLastRowId(results[1]),
        oldDeviceId: getResultLastRowId(results[2]),
        entitlementCode,
        trackingToken: rawToken,
      };
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/NOT NULL constraint failed:\s*orders\.order_code/i.test(msg)) {
        throw new Error('DEVICE_CONCURRENCY_CONFLICT: Thiết bị mới vừa bị bán hoặc giữ bởi thao tác khác');
      }
      throw err;
    }
  }

  /**
   * Cancel deposit and free reserved device atomically via `db.batch()`.
   */
  async cancelDeposit(
    orderId: number,
    userId: number,
    refundAmount: number,
    accountId?: number,
    cancelDate: string = getVietnamTodayStr()
  ): Promise<void> {
    await assertPeriodUnlocked(this.db, cancelDate);

    if (!Number.isFinite(refundAmount) || refundAmount < 0) {
      throw new Error('INVALID_REFUND_AMOUNT: Số tiền hoàn cọc không được âm');
    }

    const order = await this.db
      .prepare('SELECT id, order_code, partner_id, status, paid_amount FROM orders WHERE id = ?')
      .bind(orderId)
      .first<{
        id: number;
        order_code: string;
        partner_id: number;
        status: string;
        paid_amount: number;
      }>();

    if (!order || order.status !== 'DEPOSITED') {
      throw new Error('ORDER_NOT_IN_DEPOSITED_STATUS');
    }
    if (refundAmount > order.paid_amount) {
      throw new Error(
        `REFUND_EXCEEDS_DEPOSIT: Số tiền hoàn cọc (${refundAmount}) vượt quá số tiền khách đã đặt cọc (${order.paid_amount})`
      );
    }

    const line = await this.db
      .prepare('SELECT device_id FROM order_lines WHERE order_id = ?')
      .bind(orderId)
      .first<{ device_id: number }>();

    const statements: AppPreparedStatement[] = [];
    if (line && line.device_id) {
      statements.push(
        sqlStmt(
          this.db,
          "UPDATE devices SET status = 'IN_STOCK', updated_at = datetime('now') WHERE id = ?",
          line.device_id
        )
      );
    }

    statements.push(
      sqlStmt(
        this.db,
        "UPDATE orders SET status = 'CANCELLED', remaining_debt = 0, updated_at = datetime('now') WHERE id = ? AND status = 'DEPOSITED'",
        orderId
      )
    );

    if (refundAmount > 0) {
      let effectiveAccountId = accountId;
      if (!effectiveAccountId) {
        effectiveAccountId =
          (
            await this.db
              .prepare(
                "SELECT account_id FROM cash_transactions WHERE voucher_ref_type = 'ORDER_DEPOSIT' AND voucher_ref_id = ? ORDER BY id DESC LIMIT 1"
              )
              .bind(orderId)
              .first<{ account_id: number }>()
          )?.account_id ?? 1;
      }

      const account = await this.db
        .prepare('SELECT id, account_name, current_balance FROM cash_accounts WHERE id = ?')
        .bind(effectiveAccountId)
        .first<{ id: number; account_name: string; current_balance: number }>();

      if (!account) {
        throw new Error('ACCOUNT_NOT_FOUND: Không tìm thấy tài khoản quỹ hoàn cọc');
      }
      if (account.current_balance < refundAmount) {
        throw new Error(
          `INSUFFICIENT_FUNDS: Quỹ '${account.account_name}' không đủ số dư để hoàn cọc (Số dư: ${account.current_balance}, Cần hoàn: ${refundAmount})`
        );
      }

      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'OUT_REFUND', ?, ?, 'ORDER_DEPOSIT_REFUND', ?, ?, 'OUT', ?, 'RECONCILED', ?)`,
          `TX-REF-${order.order_code}`,
          effectiveAccountId,
          order.partner_id,
          orderId,
          refundAmount,
          cancelDate,
          userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?',
          refundAmount,
          effectiveAccountId
        )
      );
    }

    await this.db.batch(statements);
  }
}
