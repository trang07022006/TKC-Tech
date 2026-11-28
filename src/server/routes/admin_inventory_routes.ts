import { Hono } from 'hono';
import type { AppDatabase } from '../db/app_database';
import { getQueryCache } from '../db/query_cache';
import { InventoryService } from '../services/inventory_service';
import { getVietnamTodayStr } from '../../domain/dates';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';

export function createAdminInventoryRoutes(db: AppDatabase) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const invService = new InventoryService(db);
  const queryCache = getQueryCache(db);

  router.get('/devices', async (c) => {
    const status = c.req.query('status');
    const ownership = c.req.query('ownership');
    const location = c.req.query('location');
    const search = (c.req.query('search') || '').trim();
    const { page, limit, cursor } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (status && status !== 'ALL') {
      whereSql += ' AND status = ?';
      params.push(status);
    }
    if (ownership && ownership !== 'ALL') {
      whereSql += ' AND ownership = ?';
      params.push(ownership);
    }
    if (location && location !== 'ALL') {
      whereSql += ' AND current_location = ?';
      params.push(location);
    }
    if (search) {
      const like = `%${search}%`;
      whereSql +=
        ' AND (device_code LIKE ? OR brand LIKE ? OR model_name LIKE ? OR imei1 LIKE ? OR imei2 LIKE ?)';
      params.push(like, like, like, like, like);
    }

    const totalRow = await db
      .prepare(`SELECT COUNT(*) as total FROM devices${whereSql}`)
      .bind(...params)
      .first<{ total: number }>();
    const total = totalRow?.total || 0;
    const effectiveWhere = cursor ? `${whereSql} AND id < ?` : whereSql;
    const effectiveParams = cursor ? [...params, cursor] : params;
    const metaBase = buildPaginationMeta(total, page, limit);
    const effectiveOffset = cursor ? 0 : (metaBase.page - 1) * limit;

    const [devices, summaryWrap] = await Promise.all([
      db
        .prepare(`SELECT * FROM devices${effectiveWhere} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .bind(...effectiveParams, limit, effectiveOffset)
        .all<any>(),
      queryCache.getOrComputeAsync('inventory:devices:summary', async () =>
        db
          .prepare(
            `SELECT
               COUNT(*) as totalDevices,
               COALESCE(SUM(CASE WHEN status = 'IN_STOCK' AND ownership = 'STORE' THEN 1 ELSE 0 END), 0) as inStockStore,
               COALESCE(SUM(CASE WHEN ownership = 'CUSTOMER' THEN 1 ELSE 0 END), 0) as customerCustody,
               COALESCE(SUM(CASE WHEN status = 'FAULTY' THEN 1 ELSE 0 END), 0) as faultyCount
             FROM devices`
          )
          .first<any>()
      ),
    ]);

    const lastDev = devices.results[devices.results.length - 1];
    const nextCursor = devices.results.length === limit && lastDev ? Number(lastDev.id) : null;
    const meta = buildPaginationMeta(total, page, limit, nextCursor);

    return c.json({
      success: true,
      count: devices.results.length,
      ...meta,
      summary: summaryWrap.value,
      devices: devices.results,
    });
  });

  router.get('/items', async (c) => {
    const categoryId = c.req.query('category_id');
    const search = (c.req.query('search') || '').trim();
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (categoryId) {
      whereSql += ' AND i.category_id = ?';
      params.push(Number(categoryId));
    }
    if (search) {
      const like = `%${search}%`;
      whereSql += ' AND (i.item_code LIKE ? OR i.name LIKE ?)';
      params.push(like, like);
    }

    const totalRow = await db
      .prepare(`SELECT COUNT(*) as total FROM items i${whereSql}`)
      .bind(...params)
      .first<{ total: number }>();
    const total = totalRow?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const [baseItemsRes, allItemsWrap] = await Promise.all([
      db
        .prepare(
          `SELECT i.*, c.name as category_name, c.type as category_type
           FROM items i
           LEFT JOIN categories c ON i.category_id = c.id
           ${whereSql}
           ORDER BY i.id ASC
           LIMIT ? OFFSET ?`
        )
        .bind(...params, limit, effectiveOffset)
        .all<any>(),
      queryCache.getOrComputeAsync('inventory:items:total', async () =>
        (await db.prepare('SELECT COUNT(*) as totalItems FROM items').first<{ totalItems: number }>())?.totalItems || 0
      ),
    ]);

    const baseItems = baseItemsRes.results;
    const stockByItemId = new Map<number, { total_qty: number; total_cost: number }>();
    if (baseItems.length > 0) {
      const itemIds = baseItems.map((it: any) => it.id);
      const ph = itemIds.map(() => '?').join(',');
      const stockRows = (
        await db
          .prepare(
            `SELECT item_id, COALESCE(SUM(change_qty), 0) as total_qty, COALESCE(SUM(change_cost_amount), 0) as total_cost
             FROM inventory_ledger
             WHERE item_id IN (${ph})
             GROUP BY item_id`
          )
          .bind(...itemIds)
          .all<{ item_id: number; total_qty: number; total_cost: number }>()
      ).results;
      for (const s of stockRows) {
        stockByItemId.set(s.item_id, { total_qty: s.total_qty, total_cost: s.total_cost });
      }
    }

    const enrichedItems = baseItems.map((it: any) => {
      const st = stockByItemId.get(it.id);
      const qty = st?.total_qty || 0;
      return {
        ...it,
        stock_qty: qty,
        stock_quantity: qty,
        stock_cost: st?.total_cost || 0,
      };
    });

    return c.json({
      success: true,
      count: enrichedItems.length,
      ...meta,
      summary: { totalItems: allItemsWrap.value },
      items: enrichedItems,
    });
  });

  router.get('/ledger', async (c) => {
    const { page, limit, cursor } = parsePagination((k) => c.req.query(k), 10);
    const total =
      (await db.prepare('SELECT COUNT(*) as total FROM inventory_ledger').first<{ total: number }>())?.total || 0;
    const metaBase = buildPaginationMeta(total, page, limit);
    const effectiveOffset = cursor ? 0 : (metaBase.page - 1) * limit;

    const ledger = cursor
      ? await db
          .prepare(
            `SELECT l.*, v.voucher_code, v.voucher_type, i.name as item_name, d.device_code, d.brand as device_brand, d.model_name as device_model
             FROM inventory_ledger l
             LEFT JOIN inventory_vouchers v ON l.voucher_id = v.id
             LEFT JOIN items i ON l.item_id = i.id
             LEFT JOIN devices d ON l.device_id = d.id
             WHERE l.id < ?
             ORDER BY l.id DESC
             LIMIT ?`
          )
          .bind(cursor, limit)
          .all<any>()
      : await db
          .prepare(
            `SELECT l.*, v.voucher_code, v.voucher_type, i.name as item_name, d.device_code, d.brand as device_brand, d.model_name as device_model
             FROM inventory_ledger l
             LEFT JOIN inventory_vouchers v ON l.voucher_id = v.id
             LEFT JOIN items i ON l.item_id = i.id
             LEFT JOIN devices d ON l.device_id = d.id
             ORDER BY l.id DESC
             LIMIT ? OFFSET ?`
          )
          .bind(limit, effectiveOffset)
          .all<any>();

    const lastRow = ledger.results[ledger.results.length - 1];
    const nextCursor = ledger.results.length === limit && lastRow ? Number(lastRow.id) : null;
    const meta = buildPaginationMeta(total, page, limit, nextCursor);

    return c.json({
      success: true,
      count: ledger.results.length,
      ...meta,
      ledger: ledger.results,
    });
  });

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
        const accRow = await db
          .prepare('SELECT id FROM cash_accounts WHERE account_type = ? ORDER BY id ASC LIMIT 1')
          .bind(accType)
          .first<{ id: number }>();
        paymentAccountId = body.payment_account_id
          ? Number(body.payment_account_id)
          : (accRow?.id ?? (accType === 'BANK' ? 2 : 1));
      }

      const inferGrade = (rawGrade?: string, rawNotes?: string): 'NEW_SEAL' | '99%' | '95%' | 'FAULTY' => {
        if (rawGrade === 'NEW_SEAL' || rawGrade === '99%' || rawGrade === '95%' || rawGrade === 'FAULTY') {
          return rawGrade;
        }
        const s = `${rawGrade || ''} ${rawNotes || ''}`.toLowerCase();
        if (/seal|100%|mới\s*100|brand\s*new|全新/.test(s)) return 'NEW_SEAL';
        if (/lỗi|hỏng|vỡ|sọc|xác|faulty|故障/.test(s)) return 'FAULTY';
        if (/95%|96%|97%|98%|trầy|xước|phẩy|cấn/.test(s)) return '95%';
        return '99%';
      };

      const normalizedDevices = Array.isArray(body.devices)
        ? body.devices.map((d: any, idx: number) => {
            const notesText = d.notes ? String(d.notes).trim() : '';
            return {
              device_code:
                (d.device_code && String(d.device_code).trim()) ||
                `MAY-${Date.now().toString().slice(-6)}${idx > 0 ? `-${idx + 1}` : ''}`,
              brand: String(d.brand || 'Apple').trim(),
              model_name: String(d.model_name || '').trim(),
              imei1: d.imei1 ? String(d.imei1).trim() : undefined,
              imei2: d.imei2 ? String(d.imei2).trim() : undefined,
              color: d.color ? String(d.color).trim() : undefined,
              capacity: d.capacity ? String(d.capacity).trim() : undefined,
              notes: notesText || undefined,
              purchase_price: Number(d.purchase_price ?? d.unit_cost ?? 0),
              appearance_grade: inferGrade(d.appearance_grade, notesText),
            };
          })
        : undefined;

      const result = await invService.recordPurchaseReceipt({
        voucher_code: voucherCode,
        voucher_date: voucherDate,
        supplier_id: Number(body.supplier_id),
        userId,
        freight_cost: Number(body.freight_cost || 0),
        paid_amount: paidAmount,
        payment_account_id: paymentAccountId,
        devices: normalizedDevices,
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

  router.post('/return-supplier', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const voucherCode = body.voucher_code || `PXT-${Date.now().toString().slice(-6)}`;
      const itemId = body.item_id != null ? Number(body.item_id) : undefined;
      const quantity = body.quantity != null ? Number(body.quantity) : undefined;
      const unitCost = body.unit_cost != null ? Number(body.unit_cost) : undefined;
      const computedRefund =
        body.refund_amount != null
          ? Number(body.refund_amount)
          : quantity != null && unitCost != null
            ? quantity * unitCost
            : 0;

      const result = await invService.returnGoodsToSupplier({
        voucher_code: voucherCode,
        voucher_date: body.voucher_date || body.return_date || getVietnamTodayStr(),
        supplier_id: Number(body.supplier_id),
        userId,
        deviceId: body.device_id ? Number(body.device_id) : undefined,
        itemId,
        quantity,
        unitCost,
        refund_amount: computedRefund,
        refund_method: body.refund_method,
        reason: body.reason || 'Trả hàng lỗi nhà cung cấp',
      });

      return c.json({ success: true, ...result, message: 'Đã ghi nhận phiếu trả hàng nhà cung cấp' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi trả hàng nhà cung cấp' }, 400);
    }
  });

  router.post('/transfer', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const voucherCode = body.voucher_code || `PCV-${Date.now().toString().slice(-6)}`;

      const result = await invService.transferLocation({
        voucher_code: voucherCode,
        voucher_date: body.voucher_date || body.transfer_date || getVietnamTodayStr(),
        from_location: body.from_location,
        to_location: body.to_location,
        userId,
        deviceId: body.device_id ? Number(body.device_id) : undefined,
        itemId: body.item_id ? Number(body.item_id) : undefined,
        quantity: body.quantity !== undefined ? Number(body.quantity) : undefined,
      });

      return c.json({ success: true, ...result, message: 'Đã chuyển vị trí kho nội bộ thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi chuyển vị trí' }, 400);
    }
  });

  router.post('/audit-adjust', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const itemId = Number(body.item_id);
      const bookQty = Number(body.book_qty ?? body.system_qty);
      const actualCountQty = Number(body.actual_count_qty ?? body.actual_qty);
      let unitCost = body.unit_cost != null ? Number(body.unit_cost) : NaN;

      if (!Number.isFinite(unitCost) || unitCost <= 0) {
        const balance = await invService.getPartStockBalance(itemId);
        if (balance.unitCost > 0) {
          unitCost = balance.unitCost;
        } else {
          const itemRow = await db
            .prepare('SELECT standard_price FROM items WHERE id = ?')
            .bind(itemId)
            .first<{ standard_price: number }>();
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
