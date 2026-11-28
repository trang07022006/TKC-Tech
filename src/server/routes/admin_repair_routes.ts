import { Hono } from 'hono';
import { type AppDatabase, sqlStmt } from '../db/app_database';
import { RepairService } from '../services/repair_service';
import { InventoryService } from '../services/inventory_service';
import { getRepairStatusInfo } from './public_routes';
import { getVietnamTodayStr } from '../../domain/dates';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';

export function createAdminRepairRoutes(db: AppDatabase) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const repairService = new RepairService(db);
  const invService = new InventoryService(db);

  router.get('/', async (c) => {
    const status = c.req.query('status');
    const search = (c.req.query('search') || '').trim();
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (status && status !== 'ALL') {
      whereSql += ' AND t.status = ?';
      params.push(status);
    }
    if (search) {
      const like = `%${search}%`;
      whereSql +=
        ' AND (t.ticket_code LIKE ? OR p.name LIKE ? OR p.phone LIKE ? OR t.contact_phone LIKE ? OR d.model_name LIKE ? OR d.imei1 LIKE ?)';
      params.push(like, like, like, like, like, like);
    }

    const total =
      (
        await db
          .prepare(
            `SELECT COUNT(*) as total
             FROM repair_tickets t
             LEFT JOIN partners p ON t.customer_id = p.id
             LEFT JOIN devices d ON t.device_id = d.id
             ${whereSql}`
          )
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;

    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const [tickets, summary] = await Promise.all([
      db
        .prepare(
          `SELECT t.*, p.name as customer_name, p.phone as customer_phone,
                  d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.imei1 as device_imei
           FROM repair_tickets t
           LEFT JOIN partners p ON t.customer_id = p.id
           LEFT JOIN devices d ON t.device_id = d.id
           ${whereSql}
           ORDER BY
             CASE WHEN t.status IN ('DELIVERED', 'CANCELLED_CANNOT_REPAIR') THEN 1 ELSE 0 END ASC,
             t.id DESC
           LIMIT ? OFFSET ?`
        )
        .bind(...params, limit, effectiveOffset)
        .all<any>(),
      db
        .prepare(
          `SELECT
             COUNT(*) as totalTickets,
             COALESCE(SUM(CASE WHEN status IN ('RECEIVED', 'CHECKING', 'REPAIRING', 'WAITING_PARTS', 'SENT_OUT', 'CHECKING_RESULT') THEN 1 ELSE 0 END), 0) as activeRepairs,
             COALESCE(SUM(CASE WHEN status IN ('WAITING_QUOTE_APPROVAL', 'WAITING_CUSTOMER_PICKUP') THEN 1 ELSE 0 END), 0) as waitingAction,
             COALESCE(SUM(CASE WHEN status = 'DELIVERED' THEN 1 ELSE 0 END), 0) as deliveredCount
           FROM repair_tickets`
        )
        .first<any>(),
    ]);

    const enriched = tickets.results.map((t: any) => {
      const statusInfo = getRepairStatusInfo(t.status);
      return {
        ...t,
        status_label: statusInfo.label,
        progress_step: statusInfo.step,
        is_in_progress: statusInfo.inProgress,
      };
    });

    return c.json({
      success: true,
      count: enriched.length,
      ...meta,
      summary,
      tickets: enriched,
    });
  });

  router.get('/:id', async (c) => {
    const id = Number(c.req.param('id'));
    const ticket = await db
      .prepare(
        `SELECT t.*, p.name as customer_name, p.phone as customer_phone,
                d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.imei1 as device_imei
         FROM repair_tickets t
         LEFT JOIN partners p ON t.customer_id = p.id
         LEFT JOIN devices d ON t.device_id = d.id
         WHERE t.id = ?`
      )
      .bind(id)
      .first<any>();

    if (!ticket) {
      return c.json({ error: 'Không tìm thấy phiếu sửa chữa' }, 404);
    }

    const [quotes, partsUsed, dispatches] = await Promise.all([
      db.prepare('SELECT * FROM repair_quotes WHERE ticket_id = ? ORDER BY version DESC').bind(id).all<any>(),
      db
        .prepare(
          `SELECT pu.*, i.name as item_name, i.item_code
           FROM repair_parts_used pu
           LEFT JOIN items i ON pu.item_id = i.id
           WHERE pu.ticket_id = ?`
        )
        .bind(id)
        .all<any>(),
      db
        .prepare(
          `SELECT cd.*, p.name as contractor_name
           FROM repair_contractor_dispatches cd
           LEFT JOIN partners p ON cd.contractor_id = p.id
           WHERE cd.ticket_id = ?`
        )
        .bind(id)
        .all<any>(),
    ]);

    return c.json({
      success: true,
      ticket: {
        ...ticket,
        status_label: getRepairStatusInfo(ticket.status).label,
        quotes: quotes.results,
        parts_used: partsUsed.results,
        dispatches: dispatches.results,
      },
    });
  });

  router.post('/', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const ticketCode = body.ticket_code || `SC-${Date.now().toString().slice(-6)}`;
      const result = await repairService.createRepairTicket({
        ticket_code: ticketCode,
        customer_id: Number(body.customer_id),
        brand: body.brand || 'Apple',
        model_name: body.model_name,
        imei1: body.imei1 ?? body.imei,
        serial: body.serial ?? body.serial_number,
        color: body.color,
        contact_phone: body.contact_phone,
        contact_name: body.contact_name,
        customer_reported_fault: body.customer_reported_fault ?? body.reported_fault ?? 'Cần kiểm tra máy',
        received_condition: body.received_condition ?? body.physical_condition ?? 'Bình thường',
        accessories_received: body.accessories_received,
        agreed_check_fee: Number(body.agreed_check_fee || 0),
        promise_date: body.promise_date ?? body.estimated_completion_date,
        notes: body.notes,
        userId,
      });

      return c.json(
        {
          success: true,
          ...result,
          ticket_id: result.ticketId,
          ticket_code: ticketCode,
          tracking_token: result.trackingToken,
        },
        201
      );
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi tiếp nhận sửa chữa' }, 400);
    }
  });

  router.post('/:id/quotes', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
      const body = await c.req.json();

      const result = await repairService.createQuote({
        ticketId,
        quoteDate: body.quote_date || getVietnamTodayStr(),
        itemsDetailJson:
          typeof body.items_detail === 'string' ? body.items_detail : JSON.stringify(body.items_detail || []),
        estimatedFee: Number(body.estimated_fee),
        warrantyTerms: body.warranty_terms,
        notes: body.notes,
      });

      return c.json({ success: true, ...result }, 201);
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi lập báo giá' }, 400);
    }
  });

  router.post('/:id/quotes/:version/approve', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
      const version = Number(c.req.param('version'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await repairService.approveQuote({
        ticketId,
        version,
        userId,
        channel: body.channel || 'ZALO',
        notes: body.notes,
      });

      return c.json({ success: true, message: `Đã duyệt báo giá phiên bản v${version}` });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi duyệt báo giá' }, 400);
    }
  });

  router.post('/:id/parts', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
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

      await repairService.issuePartsForRepair({
        ticketId,
        itemId,
        quantity: body.quantity !== undefined ? Number(body.quantity) : 1,
        unitCost,
        userId,
        date: body.date || getVietnamTodayStr(),
      });

      return c.json({ success: true, message: 'Đã xuất linh kiện thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi xuất linh kiện' }, 400);
    }
  });

  router.post('/:id/return-parts', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const rawReturnQty = body.return_qty !== undefined ? body.return_qty : body.quantity;

      await repairService.returnUnusedParts({
        usedPartId: Number(body.used_part_id),
        returnQty: rawReturnQty !== undefined ? Number(rawReturnQty) : 1,
        condition: body.condition || 'NEW',
        userId,
        date: body.date || getVietnamTodayStr(),
      });

      return c.json({ success: true, message: 'Đã hoàn nhập linh kiện thừa về kho' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi hoàn linh kiện' }, 400);
    }
  });

  router.post('/:id/dispatch', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const result = await repairService.dispatchToContractor({
        ticketId,
        contractorId: Number(body.contractor_id),
        dispatchDate: body.dispatch_date || getVietnamTodayStr(),
        expectedReturnDate: body.expected_return_date,
        estimatedFee: Number(body.estimated_fee || 0),
        userId,
      });

      return c.json({ success: true, ...result });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi gửi thợ ngoài' }, 400);
    }
  });

  router.post('/:id/deliver', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const resolveAccount = async (type: 'CASH' | 'BANK', fallback: number): Promise<number> => {
        const row = await db
          .prepare('SELECT id FROM cash_accounts WHERE account_type = ? ORDER BY id ASC LIMIT 1')
          .bind(type)
          .first<{ id: number }>();
        return row?.id ?? fallback;
      };

      const cashAmt = Number(body.cash_amount || 0);
      const bankAmt = Number(body.bank_amount || 0);
      const totalFee = Number(body.collected_fee ?? body.final_amount ?? cashAmt + bankAmt);

      let accountId = body.account_id ? Number(body.account_id) : await resolveAccount('CASH', 1);
      let cashPayment: { account_id: number; amount: number } | undefined;
      let bankPayment: { account_id: number; amount: number } | undefined;

      if (!body.account_id) {
        if (body.payment_method === 'SPLIT' || (cashAmt > 0 && bankAmt > 0)) {
          if (cashAmt > 0) cashPayment = { account_id: await resolveAccount('CASH', 1), amount: cashAmt };
          if (bankAmt > 0) bankPayment = { account_id: await resolveAccount('BANK', 2), amount: bankAmt };
        } else if (body.payment_method === 'BANK_TRANSFER' || (bankAmt > 0 && cashAmt === 0)) {
          accountId = await resolveAccount('BANK', 2);
        }
      }

      const result = await repairService.deliverRepair({
        ticketId,
        deliveryDate: body.delivery_date || getVietnamTodayStr(),
        collectedFee: totalFee,
        accountId,
        cashPayment,
        bankPayment,
        userId,
        warrantyMonths: body.warranty_months != null ? Number(body.warranty_months) : 3,
      });

      return c.json({
        success: true,
        ...result,
        entitlement_code: result.entitlementCode,
        tracking_token: result.trackingToken,
        message: 'Đã bàn giao máy sửa và kích hoạt bảo hành thành công',
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi bàn giao máy sửa' }, 400);
    }
  });

  router.post('/:id/cancel', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await repairService.cancelRepair({
        ticketId,
        reason: body.reason || 'Không sửa được',
        collectedCheckFee: Number(body.collected_check_fee || 0),
        accountId: body.account_id ? Number(body.account_id) : 1,
        date: body.date || getVietnamTodayStr(),
        userId,
      });

      return c.json({ success: true, message: 'Đã hoàn tất trả máy không sửa' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi đóng phiếu sửa' }, 400);
    }
  });

  router.post('/:id/contact-log', async (c) => {
    try {
      const ticketId = Number(c.req.param('id'));
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const ticket = await db
        .prepare('SELECT customer_id, contact_phone FROM repair_tickets WHERE id = ?')
        .bind(ticketId)
        .first<{ customer_id: number; contact_phone?: string }>();

      if (!ticket) {
        return c.json(
          { error: 'TICKET_NOT_FOUND: Không tìm thấy phiếu sửa chữa', title: 'Lỗi ghi nhật ký liên hệ' },
          404
        );
      }

      await sqlStmt(
        db,
        `INSERT INTO contact_logs (
           partner_id, ticket_id, channel, contact_type, contact_result, contacted_by, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        ticket.customer_id,
        ticketId,
        body.channel || 'ZALO',
        body.contact_type || 'QUOTE',
        body.contact_result || 'CONNECTED',
        userId,
        body.notes || 'Đã liên hệ thành công qua Zalo'
      ).run();

      return c.json({ success: true, message: 'Đã lưu nhật ký liên hệ thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi ghi nhật ký liên hệ' }, 400);
    }
  });

  router.get('/:id/contact-logs', async (c) => {
    const ticketId = Number(c.req.param('id'));
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);
    const total =
      (
        await db
          .prepare('SELECT COUNT(*) as total FROM contact_logs WHERE ticket_id = ?')
          .bind(ticketId)
          .first<{ total: number }>()
      )?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const logs = await db
      .prepare(
        `SELECT cl.*, u.username as contacted_by_username, u.full_name as contacted_by_name
         FROM contact_logs cl
         LEFT JOIN admin_users u ON cl.contacted_by = u.id
         WHERE cl.ticket_id = ?
         ORDER BY cl.id DESC
         LIMIT ? OFFSET ?`
      )
      .bind(ticketId, limit, effectiveOffset)
      .all<any>();

    return c.json({ success: true, count: logs.results.length, ...meta, logs: logs.results });
  });

  return router;
}
