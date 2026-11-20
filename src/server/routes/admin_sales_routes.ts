import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { SalesService } from '../services/sales_service';
import { SalesReturnService } from '../services/sales_return_service';
import { getVietnamTodayStr } from '../../domain/dates';

export function createAdminSalesRoutes(db: D1DatabaseLocal) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const salesService = new SalesService(db);

  const resolveAccountId = (preferredId: number | undefined, accountType: 'CASH' | 'BANK', fallbackId: number) => {
    if (preferredId && Number.isFinite(preferredId)) return preferredId;
    const row = db.prepare('SELECT id FROM cash_accounts WHERE account_type = ? ORDER BY id ASC LIMIT 1')
      .bind(accountType)
      .first<{ id: number }>();
    return row?.id ?? fallbackId;
  };

  // GET / - List sales orders with partner and lines info
  router.get('/', (c) => {
    const orders = db.prepare(`
      SELECT 
        o.*,
        p.name as customer_name,
        p.phone as customer_phone
      FROM orders o
      LEFT JOIN partners p ON o.partner_id = p.id
      ORDER BY o.id DESC
    `).all<any>();

    const lines = db.prepare(`
      SELECT 
        l.*,
        d.device_code,
        d.brand as device_brand,
        d.model_name as device_model,
        d.imei1 as device_imei
      FROM order_lines l
      LEFT JOIN devices d ON l.device_id = d.id
    `).all<any>();

    const linesByOrderId = new Map<number, any[]>();
    for (const l of lines.results) {
      const arr = linesByOrderId.get(l.order_id) || [];
      arr.push(l);
      linesByOrderId.set(l.order_id, arr);
    }

    const enriched = orders.results.map((ord: any) => ({
      ...ord,
      lines: linesByOrderId.get(ord.id) || [],
    }));

    return c.json({ success: true, count: enriched.length, orders: enriched });
  });

  // POST / - Create sales order with deposit or reservation (OCC device check, F05/N02 unified contract)
  router.post('/', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const partnerId = Number(body.partner_id ?? body.customer_id);
      if (!Number.isFinite(partnerId) || partnerId <= 0) {
        return c.json({ error: 'MISSING_PARTNER_ID: Vui lòng chọn khách hàng hợp lệ', title: 'Lỗi tạo đơn bán hàng' }, 400);
      }

      const firstLine = Array.isArray(body.lines) && body.lines.length > 0 ? body.lines[0] : null;

      if (Array.isArray(body.lines) && body.lines.length > 1) {
        return c.json({
          error: 'UNSUPPORTED_MULTI_LINE_SALE: Hệ thống hiện tại áp dụng quy tắc quản lý kho chuẩn: Mỗi đơn bán điện thoại xuất đúng 1 máy theo số IMEI duy nhất (số lượng = 1). Vui lòng tách thành các đơn riêng cho từng thiết bị.',
          title: 'Lỗi tạo đơn bán hàng'
        }, 400);
      }

      if (firstLine && Number(firstLine.quantity || 1) !== 1) {
        return c.json({
          error: 'INVALID_DEVICE_QUANTITY: Mỗi chiếc điện thoại quản lý theo IMEI chỉ có số lượng xuất là 1.',
          title: 'Lỗi tạo đơn bán hàng'
        }, 400);
      }

      const deviceIdRaw = body.device_id ?? firstLine?.device_id;
      const deviceId = deviceIdRaw != null ? Number(deviceIdRaw) : undefined;

      const salePrice =
        body.sale_price != null
          ? Number(body.sale_price)
          : Array.isArray(body.lines) && body.lines.length > 0
            ? body.lines.reduce((sum: number, l: any) => sum + Number(l.unit_price || 0) * Number(l.quantity || 1), 0)
            : NaN;

      if (!Number.isFinite(salePrice) || salePrice <= 0) {
        return c.json({ error: 'INVALID_SALE_PRICE: Giá bán phải lớn hơn 0', title: 'Lỗi tạo đơn bán hàng' }, 400);
      }

      const warrantyMonthsRaw = body.warranty_months ?? firstLine?.warranty_months;
      const warrantyMonths = warrantyMonthsRaw != null ? Number(warrantyMonthsRaw) : 6;
      const depositAmount = body.deposit_amount != null ? Number(body.deposit_amount) : 0;

      const depositAccountId =
        depositAmount > 0
          ? resolveAccountId(
              body.deposit_account_id ? Number(body.deposit_account_id) : undefined,
              body.payment_method === 'BANK_TRANSFER' ? 'BANK' : 'CASH',
              body.payment_method === 'BANK_TRANSFER' ? 2 : 1
            )
          : undefined;

      const orderCode = body.order_code || `DH-${Date.now().toString().slice(-6)}`;
      const orderDate = body.order_date || getVietnamTodayStr();
      const orderType = body.order_type || (depositAmount > 0 ? 'DEPOSIT' : 'SALE');

      const deliverImmediately =
        body.deliver_immediately === true ||
        (orderType === 'SALE' &&
          depositAmount <= 0 &&
          (Number(body.cash_amount || 0) > 0 ||
            Number(body.bank_amount || 0) > 0 ||
            body.payment_method === 'CASH' ||
            body.payment_method === 'BANK_TRANSFER'));

      let cashPayment: { account_id: number; amount: number } | undefined;
      let bankPayment: { account_id: number; amount: number } | undefined;

      if (deliverImmediately) {
        let cashAmt = Number(body.cash_amount || 0);
        let bankAmt = Number(body.bank_amount || 0);

        if (cashAmt === 0 && bankAmt === 0) {
          if (body.payment_method === 'BANK_TRANSFER') {
            bankAmt = salePrice;
          } else {
            cashAmt = salePrice;
          }
        }

        const cashAccId = resolveAccountId(body.cash_account_id ? Number(body.cash_account_id) : undefined, 'CASH', 1);
        const bankAccId = resolveAccountId(body.bank_account_id ? Number(body.bank_account_id) : undefined, 'BANK', 2);

        if (cashAmt > 0) cashPayment = { account_id: cashAccId, amount: cashAmt };
        if (bankAmt > 0) bankPayment = { account_id: bankAccId, amount: bankAmt };
      }

      const result = await salesService.createSalesOrder({
        order_code: orderCode,
        partner_id: partnerId,
        userId,
        order_date: orderDate,
        deviceId,
        sale_price: salePrice,
        deposit_amount: depositAmount,
        deposit_account_id: depositAccountId,
        warranty_months: warrantyMonths,
        notes: body.notes,
        deliverImmediately,
        cashPayment,
        bankPayment,
      });

      const createdOrder = db.prepare('SELECT status FROM orders WHERE id = ?').bind(result.orderId).first<{ status: string }>();

      return c.json(
        {
          success: true,
          ...result,
          order_id: result.orderId,
          order_code: orderCode,
          status: createdOrder?.status || (deliverImmediately ? 'DELIVERED' : depositAmount > 0 ? 'DEPOSITED' : 'DRAFT'),
        },
        201
      );
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi tạo đơn bán hàng' }, 400);
    }
  });

  // POST /:id/deliver - Deliver order with cash/bank payment split
  router.post('/:id/deliver', async (c) => {
    try {
      const orderId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const cashAmt = Number(body.cash_amount || 0);
      const bankAmt = Number(body.bank_amount || 0);
      const cashAccountId = resolveAccountId(body.cash_account_id ? Number(body.cash_account_id) : undefined, 'CASH', 1);
      const bankAccountId = resolveAccountId(body.bank_account_id ? Number(body.bank_account_id) : undefined, 'BANK', 2);

      const result = await salesService.deliverOrder({
        orderId,
        deliveryDate: body.delivery_date || getVietnamTodayStr(),
        userId,
        cashPayment: cashAmt > 0 ? { account_id: cashAccountId, amount: cashAmt } : undefined,
        bankPayment: bankAmt > 0 ? { account_id: bankAccountId, amount: bankAmt } : undefined,
      });

      return c.json({ success: true, ...result, message: 'Đã bàn giao đơn hàng thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi bàn giao đơn hàng' }, 400);
    }
  });

  // POST /trade-in - Thu cũ đổi mới (unified frontend/backend schema)
  router.post('/trade-in', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const partnerId = Number(body.partner_id ?? body.customer_id);
      const newDeviceSalePrice = Number(body.new_device_sale_price ?? body.sale_price);
      const oldDev = body.old_device || {};
      const oldDeviceBrand = body.old_device_brand ?? oldDev.brand ?? 'Khác';
      const oldDeviceModel = body.old_device_model ?? oldDev.model_name;
      const oldDeviceImei = body.old_device_imei ?? oldDev.imei;
      const oldDeviceTradeInPrice = Number(body.old_device_trade_in_price ?? oldDev.trade_in_value);

      const cashPayment = Number(body.customer_cash_payment || 0);
      const bankPayment = Number(body.customer_bank_payment || 0);
      const cashCollected = body.cash_collected != null ? Number(body.cash_collected) : cashPayment + bankPayment;
      const isBank = body.payment_method === 'BANK_TRANSFER' || (bankPayment > 0 && cashPayment === 0);
      const accountId = resolveAccountId(
        body.account_id ? Number(body.account_id) : undefined,
        isBank ? 'BANK' : 'CASH',
        isBank ? 2 : 1
      );

      const orderCode = body.order_code || `DH-TRADEIN-${Date.now().toString().slice(-6)}`;
      const result = await salesService.recordTradeIn({
        order_code: orderCode,
        partner_id: partnerId,
        userId,
        date: body.date || getVietnamTodayStr(),
        newDeviceId: Number(body.new_device_id),
        newDeviceSalePrice,
        oldDeviceBrand,
        oldDeviceModel,
        oldDeviceImei,
        oldDeviceTradeInPrice,
        cashCollected,
        account_id: accountId,
        warrantyMonths: body.warranty_months != null ? Number(body.warranty_months) : 12,
      });

      return c.json({ success: true, ...result, order_id: result.orderId, order_code: orderCode }, 201);
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi thu cũ đổi mới' }, 400);
    }
  });

  // POST /:id/cancel-deposit - Cancel deposit
  router.post('/:id/cancel-deposit', async (c) => {
    try {
      const orderId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await salesService.cancelDeposit(
        orderId,
        userId,
        Number(body.refund_amount || 0),
        body.account_id ? Number(body.account_id) : undefined
      );

      return c.json({ success: true, message: 'Đã hủy cọc và giải phóng thiết bị thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi hủy đơn đặt cọc' }, 400);
    }
  });

  // POST /:id/return - Return delivered order (NT06)
  router.post('/:id/return', async (c) => {
    try {
      const orderId = Number(c.req.param('id'));
      const body = await c.req.json().catch(() => ({}));
      const userId = c.get('userId') || 1;

      const returnService = new SalesReturnService(db);
      const refundAccountId = body.refund_account_id
        ? Number(body.refund_account_id)
        : resolveAccountId(undefined, body.payment_method === 'BANK_TRANSFER' ? 'BANK' : 'CASH', 1);

      const result = await returnService.returnOrder({
        orderId,
        returnDate: body.return_date || getVietnamTodayStr(),
        reason: body.reason || 'Khách hàng đổi trả máy',
        refundAccountId,
        refundAmount: body.refund_amount != null ? Number(body.refund_amount) : undefined,
        restockLocation: body.restock_location || 'MAIN_STORE',
        restockStatus: body.restock_status || 'IN_STOCK',
        userId,
      });

      return c.json({ ...result, message: 'Đã hoàn tất trả hàng và nhập lại máy thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi trả hàng sau bán' }, 400);
    }
  });

  return router;
}

