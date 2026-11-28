import { type AppDatabase, type AppPreparedStatement, sqlStmt } from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { assertPeriodUnlocked } from '../utils/period_guard';

export interface ReturnSalesOrderParams {
  orderId: number;
  returnDate: string;
  reason: string;
  refundAccountId: number;
  refundAmount?: number;
  restockLocation?: 'MAIN_STORE' | 'COUNTER';
  restockStatus?: 'IN_STOCK' | 'FAULTY';
  userId: number;
}

export interface ReturnSalesOrderResult {
  success: boolean;
  orderId: number;
  orderCode: string;
  refundAmount: number;
  restockedDeviceId?: number;
  voucherCode: string;
}

export class SalesReturnService {
  private db: AppDatabase;

  constructor(db: AppDatabase) {
    this.db = db;
    ensureRuntimeSchema(this.db);
  }

  /**
   * Processes sales return atomically via `db.batch()` (NT06):
   * restocks device, refunds account, settles debt, revokes warranties + swapped descendants + tokens.
   */
  async returnOrder(params: ReturnSalesOrderParams): Promise<ReturnSalesOrderResult> {
    const order = await this.db
      .prepare(
        `SELECT id, order_code, partner_id, order_type, status, total_amount, paid_amount, remaining_debt, delivery_date
         FROM orders WHERE id = ?`
      )
      .bind(params.orderId)
      .first<{
        id: number;
        order_code: string;
        partner_id: number;
        order_type: string;
        status: string;
        total_amount: number;
        paid_amount: number;
        remaining_debt: number;
        delivery_date?: string;
      }>();

    if (!order) {
      throw new Error('ORDER_NOT_FOUND: Không tìm thấy đơn hàng cần trả');
    }
    if (order.status === 'RETURNED') {
      throw new Error('ORDER_ALREADY_RETURNED: Đơn hàng này đã được thực hiện trả hàng trước đó');
    }
    if (!['DELIVERED', 'PAID'].includes(order.status)) {
      throw new Error(
        `INVALID_ORDER_STATUS: Chỉ có thể trả hàng cho đơn đã bàn giao máy (trạng thái hiện tại: ${order.status})`
      );
    }

    await assertPeriodUnlocked(this.db, params.returnDate);

    const line = await this.db
      .prepare(
        `SELECT id, line_type, device_id, quantity, unit_price, cost_price
         FROM order_lines WHERE order_id = ? AND line_type = 'DEVICE'`
      )
      .bind(params.orderId)
      .first<{
        id: number;
        line_type: string;
        device_id?: number;
        quantity: number;
        unit_price: number;
        cost_price: number;
      }>();

    const deviceId = line?.device_id;
    const costPrice = line?.cost_price || 0;

    if (params.refundAmount != null && (!Number.isFinite(params.refundAmount) || params.refundAmount < 0)) {
      throw new Error('INVALID_REFUND_AMOUNT: Số tiền hoàn trả không được âm');
    }
    const maxRefund = order.paid_amount;
    const refundAmount = params.refundAmount != null ? Math.min(params.refundAmount, maxRefund) : maxRefund;

    if (refundAmount > 0) {
      const account = await this.db
        .prepare('SELECT id, current_balance, account_name FROM cash_accounts WHERE id = ?')
        .bind(params.refundAccountId)
        .first<{ id: number; current_balance: number; account_name: string }>();

      if (!account) {
        throw new Error('ACCOUNT_NOT_FOUND: Không tìm thấy tài khoản quỹ chi trả');
      }
      if (account.current_balance < refundAmount) {
        throw new Error(
          `INSUFFICIENT_FUNDS: Quỹ '${account.account_name}' không đủ số dư để hoàn tiền (số dư: ${account.current_balance.toLocaleString('vi-VN')} đ, cần hoàn: ${refundAmount.toLocaleString('vi-VN')} đ)`
        );
      }
    }

    const restockLocation = params.restockLocation || 'MAIN_STORE';
    const restockStatus = params.restockStatus || 'IN_STOCK';
    const voucherCode = `PNK-RET-${order.order_code}`;
    const txCode = `TX-RET-${order.order_code}`;

    const statements: AppPreparedStatement[] = [
      sqlStmt(
        this.db,
        `UPDATE orders
         SET status = 'RETURNED',
             remaining_debt = 0,
             notes = COALESCE(notes, '') || ' [ĐÃ TRẢ HÀNG ' || ? || ': ' || ? || ']',
             updated_at = datetime('now')
         WHERE id = ? AND status IN ('DELIVERED', 'PAID')`,
        params.returnDate,
        params.reason || 'Khách đổi trả máy',
        order.id
      ),
      sqlStmt(
        this.db,
        `UPDATE debt_records
         SET remaining_amount = 0, status = 'SETTLED', updated_at = datetime('now')
         WHERE ref_type = 'ORDER' AND ref_id = ? AND status != 'SETTLED'`,
        order.id
      ),
    ];

    if (refundAmount > 0) {
      statements.push(
        sqlStmt(
          this.db,
          `INSERT INTO cash_transactions (
             tx_code, tx_type, account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, direction, tx_date, status, created_by
           ) VALUES (?, 'OUT_REFUND', ?, ?, 'ORDER_RETURN', ?, ?, 'OUT', ?, 'RECONCILED', ?)`,
          txCode,
          params.refundAccountId,
          order.partner_id,
          order.id,
          refundAmount,
          params.returnDate,
          params.userId
        ),
        sqlStmt(
          this.db,
          'UPDATE cash_accounts SET current_balance = current_balance - ? WHERE id = ?',
          refundAmount,
          params.refundAccountId
        )
      );
    }

    if (deviceId) {
      statements.push(
        sqlStmt(
          this.db,
          `UPDATE devices
           SET status = ?, current_location = ?, version = version + 1, updated_at = datetime('now')
           WHERE id = ?`,
          restockStatus,
          restockLocation,
          deviceId
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_vouchers (
             voucher_code, voucher_type, status, voucher_date, partner_id, created_by, confirmed_by, confirmed_at, notes
           ) VALUES (?, 'IN_CUSTOMER_RETURN', 'CONFIRMED', ?, ?, ?, ?, datetime('now'), ?)`,
          voucherCode,
          params.returnDate,
          order.partner_id,
          params.userId,
          params.userId,
          `Nhập lại máy trả hàng theo đơn ${order.order_code}`
        ),
        sqlStmt(
          this.db,
          `INSERT INTO inventory_ledger (
             voucher_id, record_date, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership
           ) VALUES ((SELECT id FROM inventory_vouchers WHERE voucher_code = ?), ?, ?, ?, 1, ?, 1, 'STORE')`,
          voucherCode,
          params.returnDate,
          deviceId,
          restockLocation,
          costPrice
        )
      );
    }

    statements.push(
      sqlStmt(
        this.db,
        `UPDATE warranty_entitlements
         SET status = 'REVOKED', notes = COALESCE(notes, '') || ' [THU HỒI DO TRẢ MÁY]'
         WHERE order_id = ? OR source_entitlement_id IN (SELECT id FROM warranty_entitlements WHERE order_id = ?)`,
        order.id,
        order.id
      ),
      sqlStmt(
        this.db,
        `UPDATE customer_access_tokens
         SET is_revoked = 1
         WHERE scope_type = 'WARRANTY' AND scope_id IN (
           SELECT id FROM warranty_entitlements
           WHERE order_id = ? OR source_entitlement_id IN (SELECT id FROM warranty_entitlements WHERE order_id = ?)
         )`,
        order.id,
        order.id
      ),
      sqlStmt(
        this.db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'RETURN_SALES_ORDER', 'orders', ?, ?)`,
        params.userId,
        String(order.id),
        `refund_amount=${refundAmount};device_id=${deviceId};status=RETURNED;reason=${params.reason}`
      )
    );

    await this.db.batch(statements);

    return {
      success: true,
      orderId: order.id,
      orderCode: order.order_code,
      refundAmount,
      restockedDeviceId: deviceId,
      voucherCode,
    };
  }
}
