import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { WarrantyService } from '../services/warranty_service';
import { InventoryService } from '../services/inventory_service';
import { getWarrantyStatusInfo } from './public_routes';
import { getVietnamTodayStr } from '../../domain/dates';

export function createAdminWarrantyRoutes(db: D1DatabaseLocal) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const warrantyService = new WarrantyService(db);
  const invService = new InventoryService(db);

  // GET /entitlements - List warranty entitlements with device and partner details
  router.get('/entitlements', (c) => {
    const todayStr = getVietnamTodayStr();
    const rows = db.prepare(`
      SELECT 
        w.*,
        d.device_code,
        d.brand as device_brand,
        d.model_name as device_model,
        d.color as device_color,
        d.capacity as device_capacity,
        d.imei1 as device_imei,
        p.name as customer_name,
        p.phone as customer_phone
      FROM warranty_entitlements w
      LEFT JOIN devices d ON w.device_id = d.id
      LEFT JOIN partners p ON (
        (w.order_id IS NOT NULL AND p.id = (SELECT partner_id FROM orders WHERE id = w.order_id))
        OR
        (w.repair_ticket_id IS NOT NULL AND p.id = (SELECT customer_id FROM repair_tickets WHERE id = w.repair_ticket_id))
      )
      ORDER BY w.id DESC
    `).all<any>();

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

    return c.json({ success: true, count: enriched.length, entitlements: enriched });
  });

  // GET /claims - List warranty claims
  router.get('/claims', (c) => {
    const rows = db.prepare(`
      SELECT 
        c.*,
        w.entitlement_code,
        w.component_name,
        w.current_end_date,
        d.device_code,
        d.brand as device_brand,
        d.model_name as device_model,
        d.imei1 as device_imei,
        p.name as customer_name,
        p.phone as customer_phone
      FROM warranty_claims c
      LEFT JOIN warranty_entitlements w ON c.entitlement_id = w.id
      LEFT JOIN devices d ON c.device_id = d.id
      LEFT JOIN partners p ON (
        (w.order_id IS NOT NULL AND p.id = (SELECT partner_id FROM orders WHERE id = w.order_id))
        OR
        (w.repair_ticket_id IS NOT NULL AND p.id = (SELECT customer_id FROM repair_tickets WHERE id = w.repair_ticket_id))
      )
      ORDER BY c.id DESC
    `).all<any>();

    return c.json({ success: true, count: rows.results.length, claims: rows.results });
  });

  // POST /claims - Create claim intake (NT13, F06/N05)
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

  // PATCH /claims/:id & PUT /claims/:id - Persist claim notes/status updates with audit log (F11)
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

      const updated = db.prepare('SELECT * FROM warranty_claims WHERE id = ?').bind(claimId).first<any>();
      return c.json({ success: true, claim: updated, message: 'Đã lưu cập nhật xử lý bảo hành' });
    } catch (err: any) {
      const status = err.message?.includes('CLAIM_NOT_FOUND') ? 404 : 400;
      return c.json({ error: err.message, title: 'Lỗi cập nhật phiếu bảo hành' }, status);
    }
  };
  router.patch('/claims/:id', handleClaimUpdate);
  router.put('/claims/:id', handleClaimUpdate);

  // POST /claims/:id/resolve-part - Resolve claim with replacement part (NT13, KT22)
  router.post('/claims/:id/resolve-part', async (c) => {
    try {
      const claimId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const itemId = Number(body.item_id);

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

      await warrantyService.resolveWithPartReplacement({
        claimId,
        itemId,
        quantity: Number(body.quantity || 1),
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

  // POST /claims/:id/resolve-device - Resolve claim by swapping with replacement device (TH20, KT22, NT14)
  router.post('/claims/:id/resolve-device', async (c) => {
    try {
      const claimId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const result = await warrantyService.resolveWithDeviceReplacement({
        claimId,
        newDeviceId: Number(body.new_device_id),
        userId,
        date: body.date || new Date().toISOString().slice(0, 10),
      });

      return c.json({ success: true, ...result });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi đổi máy bảo hành' }, 400);
    }
  });

  // POST /claims/:id/supplier-reimbursement - Update supplier reimbursement status (KT24)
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
        userId,
      });

      return c.json({ success: true, message: 'Đã cập nhật trạng thái bồi hoàn từ nhà cung cấp' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi cập nhật bồi hoàn' }, 400);
    }
  });

  return router;
}

