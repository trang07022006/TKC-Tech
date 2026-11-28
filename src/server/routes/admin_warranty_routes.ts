import { Hono } from 'hono';
import type { AppDatabase } from '../db/app_database';
import { WarrantyService } from '../services/warranty_service';
import { InventoryService } from '../services/inventory_service';
import { getWarrantyStatusInfo } from './public_routes';
import { getVietnamTodayStr } from '../../domain/dates';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';

export function createAdminWarrantyRoutes(db: AppDatabase) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const warrantyService = new WarrantyService(db);
  const invService = new InventoryService(db);

  router.get('/entitlements', async (c) => {
    const todayStr = getVietnamTodayStr();
    const status = c.req.query('status');
    const search = (c.req.query('search') || '').trim();
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);

    const fromSql = `
      FROM warranty_entitlements w
      LEFT JOIN devices d ON w.device_id = d.id
      LEFT JOIN partners p ON p.id = COALESCE(
        w.customer_id,
        (SELECT partner_id FROM orders WHERE id = w.order_id),
        (SELECT customer_id FROM repair_tickets WHERE id = w.repair_ticket_id)
      )
    `;

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (status && status !== 'ALL') {
      whereSql += ' AND w.status = ?';
      params.push(status);
    }
    if (search) {
      const like = `%${search}%`;
      whereSql +=
        ' AND (w.entitlement_code LIKE ? OR d.model_name LIKE ? OR d.imei1 LIKE ? OR p.name LIKE ? OR p.phone LIKE ? OR w.component_name LIKE ?)';
      params.push(like, like, like, like, like, like);
    }

    const total =
      (
        await db
          .prepare(`SELECT COUNT(*) as total ${fromSql} ${whereSql}`)
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const rows = await db
      .prepare(
        `SELECT w.*, d.device_code, d.brand as device_brand, d.model_name as device_model,
                d.color as device_color, d.capacity as device_capacity, d.imei1 as device_imei,
                p.name as customer_name, p.phone as customer_phone
         ${fromSql}
         ${whereSql}
         ORDER BY w.id DESC
         LIMIT ? OFFSET ?`
      )
      .bind(...params, limit, effectiveOffset)
      .all<any>();

    const enriched = rows.results.map((r: any) => {
      const statusInfo = getWarrantyStatusInfo(r.status, r.current_end_date, todayStr, r.start_date);
      return {
        ...r,
        status_label: statusInfo.statusLabel,
        is_valid: statusInfo.isValid,
        is_suspended: statusInfo.isSuspended,
        is_claim_protected: statusInfo.isClaimProtected,
        days_remaining: statusInfo.daysRemaining,
      };
    });

    return c.json({
      success: true,
      count: enriched.length,
      ...meta,
      entitlements: enriched,
    });
  });

  router.get('/claims', async (c) => {
    const todayStr = getVietnamTodayStr();
    const status = c.req.query('status');
    const tab = c.req.query('tab');
    const search = (c.req.query('search') || '').trim();
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);

    const fromSql = `
      FROM warranty_claims c
      LEFT JOIN warranty_entitlements w ON c.entitlement_id = w.id
      LEFT JOIN devices d ON c.device_id = d.id
      LEFT JOIN partners p ON p.id = COALESCE(
        w.customer_id,
        (SELECT partner_id FROM orders WHERE id = w.order_id),
        (SELECT customer_id FROM repair_tickets WHERE id = w.repair_ticket_id)
      )
    `;

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (status && status !== 'ALL') {
      whereSql += ' AND c.status = ?';
      params.push(status);
    } else if (tab === 'HISTORY') {
      whereSql += " AND c.status IN ('COMPLETED', 'REJECTED')";
    }
    if (search) {
      const like = `%${search}%`;
      whereSql +=
        ' AND (c.claim_code LIKE ? OR d.model_name LIKE ? OR d.imei1 LIKE ? OR p.name LIKE ? OR p.phone LIKE ? OR w.component_name LIKE ? OR c.reported_fault LIKE ?)';
      params.push(like, like, like, like, like, like, like);
    }

    const total =
      (
        await db
          .prepare(`SELECT COUNT(*) as total ${fromSql} ${whereSql}`)
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const [rows, claimStats, entStats] = await Promise.all([
      db
        .prepare(
          `SELECT c.*, w.entitlement_code, w.component_name, w.current_end_date,
                  d.device_code, d.brand as device_brand, d.model_name as device_model,
                  d.color as device_color, d.capacity as device_storage, d.imei1 as device_imei,
                  p.name as customer_name, p.phone as customer_phone
           ${fromSql}
           ${whereSql}
           ORDER BY c.id DESC
           LIMIT ? OFFSET ?`
        )
        .bind(...params, limit, effectiveOffset)
        .all<any>(),
      db
        .prepare(
          `SELECT
             COUNT(*) as totalClaims,
             COALESCE(SUM(CASE WHEN status NOT IN ('COMPLETED', 'REJECTED') THEN 1 ELSE 0 END), 0) as processingCount,
             COALESCE(SUM(CASE WHEN status = 'WAITING_CUSTOMER' THEN 1 ELSE 0 END), 0) as waitingCustomerCount
           FROM warranty_claims`
        )
        .first<any>(),
      db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN status IN ('ACTIVE', 'EXTENDED') AND current_end_date >= ? THEN 1 ELSE 0 END), 0) as activeEntitlements,
             COALESCE(SUM(CASE WHEN status IN ('ACTIVE', 'EXTENDED') AND current_end_date >= ? AND current_end_date <= date(?, '+30 days') THEN 1 ELSE 0 END), 0) as expiringSoonCount
           FROM warranty_entitlements`
        )
        .bind(todayStr, todayStr, todayStr)
        .first<any>(),
    ]);

    return c.json({
      success: true,
      count: rows.results.length,
      ...meta,
      summary: {
        ...claimStats,
        ...entStats,
      },
      claims: rows.results,
    });
  });

  router.post('/claims', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const today = getVietnamTodayStr();

      const claimCode = body.claim_code || `BH-CLAIM-${Date.now().toString().slice(-6)}`;
      const result = await warrantyService.createClaim({
        claim_code: claimCode,
        entitlement_id: Number(body.entitlement_id),
        claim_date: body.claim_date || body.received_date || today,
        received_date: body.received_date || today,
        reported_fault: body.reported_fault || 'Khách báo lỗi',
        contact_phone: body.contact_phone,
        userId,
      });

      return c.json(
        {
          success: true,
          ...result,
          claim_id: result.claimId,
          claim_code: result.claimCode,
          tracking_token: result.trackingToken,
        },
        201
      );
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi tiếp nhận bảo hành' }, 400);
    }
  });

  const handleClaimUpdate = async (c: any) => {
    try {
      const claimId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await warrantyService.updateClaim({
        claimId,
        notes: body.notes ?? body.resolution_notes,
        verifiedFault: body.verified_fault,
        status: body.status,
        userId,
      });

      const updated = await db.prepare('SELECT * FROM warranty_claims WHERE id = ?').bind(claimId).first<any>();
      return c.json({ success: true, claim: updated, message: 'Đã lưu cập nhật xử lý bảo hành' });
    } catch (err: any) {
      const status = err.message?.includes('CLAIM_NOT_FOUND') ? 404 : 400;
      return c.json({ error: err.message, title: 'Lỗi cập nhật phiếu bảo hành' }, status);
    }
  };
  router.patch('/claims/:id', handleClaimUpdate);
  router.put('/claims/:id', handleClaimUpdate);

  router.post('/claims/:id/resolve-part', async (c) => {
    try {
      const claimId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const itemId = Number(body.item_id);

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

      await warrantyService.resolveWithPartReplacement({
        claimId,
        itemId,
        quantity: body.quantity !== undefined ? Number(body.quantity) : 1,
        unitCost,
        userId,
        date: body.date || getVietnamTodayStr(),
        notes: body.resolution_notes ?? body.notes,
      });

      return c.json({ success: true, message: 'Đã hoàn tất thay thế linh kiện bảo hành' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi xử lý linh kiện bảo hành' }, 400);
    }
  });

  router.post('/claims/:id/resolve-device', async (c) => {
    try {
      const claimId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const result = await warrantyService.resolveWithDeviceReplacement({
        claimId,
        newDeviceId: Number(body.new_device_id),
        userId,
        date: body.date || getVietnamTodayStr(),
        notes: body.resolution_notes ?? body.notes,
      });

      return c.json({ success: true, ...result });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi đổi máy bảo hành' }, 400);
    }
  });

  router.post('/claims/:id/supplier-reimbursement', async (c) => {
    try {
      const claimId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await warrantyService.updateSupplierReimbursement({
        claimId,
        status: body.status,
        amount: Number(body.amount),
        accountId: body.account_id ? Number(body.account_id) : undefined,
        date: body.date || getVietnamTodayStr(),
        userId,
      });

      return c.json({ success: true, message: 'Đã cập nhật trạng thái bồi hoàn từ nhà cung cấp' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi cập nhật bồi hoàn' }, 400);
    }
  });

  return router;
}
