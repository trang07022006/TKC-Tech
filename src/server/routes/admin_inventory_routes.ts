import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { InventoryService } from '../services/inventory_service';
import { getVietnamTodayStr } from '../../domain/dates';

export function createAdminInventoryRoutes(db: D1DatabaseLocal) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const invService = new InventoryService(db);

  // GET /devices - List phone devices
  router.get('/devices', (c) => {
    const status = c.req.query('status');
    let sql = 'SELECT * FROM devices';
    const params: any[] = [];

    if (status && status !== 'ALL') {
      sql += ' WHERE status = ?';
      params.push(status);
    }
    sql += ' ORDER BY id DESC';

    const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const devices = stmt.all<any>();

    return c.json({ success: true, count: devices.results.length, devices: devices.results });
  });

  // GET /items - List spare parts and accessories with real-time stock balances
  router.get('/items', (c) => {
    const items = db.prepare(`
      SELECT 
        i.*,
        c.name as category_name,
        c.type as category_type,
        COALESCE(s.total_qty, 0) as stock_qty,
        COALESCE(s.total_qty, 0) as stock_quantity,
        COALESCE(s.total_cost, 0) as stock_cost
      FROM items i
      LEFT JOIN categories c ON i.category_id = c.id
      LEFT JOIN (
        SELECT item_id, SUM(change_qty) as total_qty, SUM(change_cost_amount) as total_cost
        FROM inventory_ledger
        WHERE item_id IS NOT NULL
        GROUP BY item_id
      ) s ON i.id = s.item_id
      ORDER BY i.id ASC
    `).all<any>();

    return c.json({ success: true, count: items.results.length, items: items.results });
  });

  // GET /ledger - List inventory ledger movements
  router.get('/ledger', (c) => {
    const ledger = db.prepare(`
      SELECT 
        l.*,
        v.voucher_code,
        v.voucher_type,
        i.name as item_name,
        d.device_code,
        d.brand as device_brand,
        d.model_name as device_model
      FROM inventory_ledger l
      LEFT JOIN inventory_vouchers v ON l.voucher_id = v.id
      LEFT JOIN items i ON l.item_id = i.id
      LEFT JOIN devices d ON l.device_id = d.id
      ORDER BY l.id DESC
      LIMIT 100
    `).all<any>();

    return c.json({ success: true, count: ledger.results.length, ledger: ledger.results });
  });

  // POST /purchase - Record purchase receipt (F05/N03 unified frontend & backend schema)
  router.post('/purchase', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const voucherCode = body.voucher_code || `PNK-${Date.now().toString().slice(-6)}`;
      const voucherDate = body.voucher_date || body.receipt_date || getVietnamTodayStr();

      const rawParts = Array.isArray(body.parts)
        ? body.parts
        : Array.isArray(body.items)
          ? body.items
          : undefined;

      const normalizedParts = rawParts?.map((p: any) => ({
        item_id: Number(p.item_id),
        quantity: Number(p.quantity),
        unit_price: Number(p.unit_price ?? p.unit_cost),
      }));

      const paidAmount = body.payment_method === 'DEBT' ? 0 : Number(body.paid_amount || 0);
      let paymentAccountId: number | undefined;
      if (paidAmount > 0) {
        const accType = body.payment_method === 'BANK_TRANSFER' ? 'BANK' : 'CASH';
        const accRow = db.prepare('SELECT id FROM cash_accounts WHERE account_type = ? ORDER BY id ASC LIMIT 1')
          .bind(accType)
          .first<{ id: number }>();
        paymentAccountId = body.payment_account_id ? Number(body.payment_account_id) : (accRow?.id ?? (accType === 'BANK' ? 2 : 1));
      }

      const result = await invService.recordPurchaseReceipt({
        voucher_code: voucherCode,
        voucher_date: voucherDate,
        supplier_id: Number(body.supplier_id),
        userId,
        freight_cost: Number(body.freight_cost || 0),
        paid_amount: paidAmount,
        payment_account_id: paymentAccountId,
        devices: body.devices,
        parts: normalizedParts,
      });

      return c.json(
        {
          success: true,
          ...result,
          receipt_id: result.voucherId,
          receipt_code: voucherCode,
        },
        201
      );
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi nhập hàng' }, 400);
    }
  });

  // POST /return-supplier - Return goods to supplier
  router.post('/return-supplier', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const voucherCode = body.voucher_code || `PXT-${Date.now().toString().slice(-6)}`;
      const result = await invService.returnGoodsToSupplier({
        voucher_code: voucherCode,
        voucher_date: body.voucher_date || new Date().toISOString().slice(0, 10),
        supplier_id: Number(body.supplier_id),
        userId,
        deviceId: body.device_id ? Number(body.device_id) : undefined,
        refund_amount: Number(body.refund_amount),
        reason: body.reason || 'Trả hàng lỗi',
      });

      return c.json({ success: true, ...result });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi trả hàng nhà cung cấp' }, 400);
    }
  });

  // POST /transfer - Internal warehouse transfer
  router.post('/transfer', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const voucherCode = body.voucher_code || `PCV-${Date.now().toString().slice(-6)}`;
      const result = await invService.transferLocation({
        voucher_code: voucherCode,
        voucher_date: body.voucher_date || new Date().toISOString().slice(0, 10),
        from_location: body.from_location,
        to_location: body.to_location,
        userId,
        deviceId: body.device_id ? Number(body.device_id) : undefined,
        itemId: body.item_id ? Number(body.item_id) : undefined,
        quantity: body.quantity ? Number(body.quantity) : undefined,
      });

      return c.json({ success: true, ...result });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi chuyển vị trí' }, 400);
    }
  });

  // POST /audit-adjust - Stock count variance adjustment (F05 unified contract)
  router.post('/audit-adjust', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const itemId = Number(body.item_id);
      const bookQty = Number(body.book_qty ?? body.system_qty);
      const actualCountQty = Number(body.actual_count_qty ?? body.actual_qty);
      let unitCost = body.unit_cost != null ? Number(body.unit_cost) : NaN;

      if (!Number.isFinite(unitCost) || unitCost <= 0) {
        const balance = invService.getPartStockBalance(itemId);
        if (balance.unitCost > 0) {
          unitCost = balance.unitCost;
        } else {
          const itemRow = db.prepare('SELECT standard_price FROM items WHERE id = ?').bind(itemId).first<{ standard_price: number }>();
          unitCost = itemRow?.standard_price || 0;
        }
      }

      const voucherCode = body.voucher_code || `PKK-${Date.now().toString().slice(-6)}`;
      const result = await invService.recordStockAuditAdjustment({
        voucher_code: voucherCode,
        voucher_date: body.voucher_date || body.audit_date || getVietnamTodayStr(),
        userId,
        itemId,
        bookQty,
        actualCountQty,
        unitCost,
        reason: body.reason || 'Điều chỉnh kiểm kê định kỳ',
      });

      return c.json({ success: true, ...result, message: 'Đã lưu biên bản điều chỉnh kiểm kê' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi điều chỉnh kiểm kê' }, 400);
    }
  });

  return router;
}

