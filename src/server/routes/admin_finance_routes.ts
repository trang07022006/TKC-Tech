import { Hono } from 'hono';
import type { AppDatabase } from '../db/app_database';
import { getQueryCache } from '../db/query_cache';
import { ReportService } from '../services/report_service';
import { getVietnamTodayStr } from '../../domain/dates';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';

export function createAdminFinanceRoutes(db: AppDatabase) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const reportService = new ReportService(db);
  const queryCache = getQueryCache(db);

  router.get('/accounts', async (c) => {
    const { value: accounts, cached } = await queryCache.getOrComputeAsync('finance:accounts', async () => {
      const res = await db
        .prepare(
          `SELECT
             a.*,
             COALESCE(SUM(
               CASE
                 WHEN t.id IS NULL THEN 0
                 WHEN t.direction = 'OUT' THEN -t.amount
                 WHEN t.direction = 'IN' THEN t.amount
                 WHEN t.tx_type LIKE 'OUT_%' THEN -t.amount
                 WHEN t.tx_type = 'TRANSFER_INTERNAL' AND t.tx_code LIKE '%-OUT' THEN -t.amount
                 ELSE t.amount
               END
             ), 0) as calculated_balance
           FROM cash_accounts a
           LEFT JOIN cash_transactions t ON a.id = t.account_id AND t.status = 'RECONCILED'
           GROUP BY a.id
           ORDER BY a.id ASC`
        )
        .all<any>();
      return res.results;
    });
    c.header('X-Cache', cached ? 'HIT' : 'MISS');
    return c.json({ success: true, count: accounts.length, accounts });
  });

  router.get('/transactions', async (c) => {
    const search = (c.req.query('search') || '').trim();
    const { page, limit, cursor } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (search) {
      const like = `%${search}%`;
      whereSql += ' AND (t.tx_code LIKE ? OR t.tx_type LIKE ? OR t.notes LIKE ? OR p.name LIKE ?)';
      params.push(like, like, like, like);
    }

    const total =
      (
        await db
          .prepare(
            `SELECT COUNT(*) as total
             FROM cash_transactions t
             LEFT JOIN partners p ON t.partner_id = p.id
             ${whereSql}`
          )
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;

    const effectiveWhere = cursor ? `${whereSql} AND t.id < ?` : whereSql;
    const effectiveParams = cursor ? [...params, cursor] : params;
    const metaBase = buildPaginationMeta(total, page, limit);
    const effectiveOffset = cursor ? 0 : (metaBase.page - 1) * limit;

    const transactions = await db
      .prepare(
        `SELECT t.*, a.account_name, a.account_type, p.name as partner_name, p.phone as partner_phone, u.full_name as created_by_name
         FROM cash_transactions t
         LEFT JOIN cash_accounts a ON t.account_id = a.id
         LEFT JOIN partners p ON t.partner_id = p.id
         LEFT JOIN admin_users u ON t.created_by = u.id
         ${effectiveWhere}
         ORDER BY t.id DESC
         LIMIT ? OFFSET ?`
      )
      .bind(...effectiveParams, limit, effectiveOffset)
      .all<any>();

    const lastRow = transactions.results[transactions.results.length - 1];
    const nextCursor = transactions.results.length === limit && lastRow ? Number(lastRow.id) : null;
    const meta = buildPaginationMeta(total, page, limit, nextCursor);

    return c.json({
      success: true,
      count: transactions.results.length,
      ...meta,
      transactions: transactions.results,
    });
  });

  router.post('/transfer', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await reportService.transferInternalFunds({
        fromAccountId: Number(body.from_account_id),
        toAccountId: Number(body.to_account_id),
        amount: Number(body.amount),
        date: body.date || getVietnamTodayStr(),
        userId,
        notes: body.notes,
      });

      return c.json({ success: true, message: 'Đã chuyển quỹ nội bộ thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi chuyển quỹ nội bộ' }, 400);
    }
  });

  router.get('/debts', async (c) => {
    const type = c.req.query('type');
    const search = (c.req.query('search') || '').trim();
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (type && type !== 'ALL') {
      whereSql += ' AND d.debt_type = ?';
      params.push(type);
    }
    if (search) {
      const like = `%${search}%`;
      whereSql += ' AND (p.name LIKE ? OR p.phone LIKE ?)';
      params.push(like, like);
    }

    const total =
      (
        await db
          .prepare(`SELECT COUNT(*) as total FROM debt_records d LEFT JOIN partners p ON d.partner_id = p.id${whereSql}`)
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const [debts, summary] = await Promise.all([
      db
        .prepare(
          `SELECT d.*, p.name as partner_name, p.phone as partner_phone, p.is_customer, p.is_supplier, p.is_contractor
           FROM debt_records d
           LEFT JOIN partners p ON d.partner_id = p.id
           ${whereSql}
           ORDER BY d.id DESC
           LIMIT ? OFFSET ?`
        )
        .bind(...params, limit, effectiveOffset)
        .all<any>(),
      db
        .prepare(
          `SELECT
             COALESCE(SUM(CASE WHEN debt_type = 'RECEIVABLE' THEN remaining_amount ELSE 0 END), 0) as totalReceivables,
             COALESCE(SUM(CASE WHEN debt_type = 'PAYABLE' THEN remaining_amount ELSE 0 END), 0) as totalPayables,
             COALESCE(SUM(CASE WHEN remaining_amount > 0 THEN 1 ELSE 0 END), 0) as openCount
           FROM debt_records`
        )
        .first<any>(),
    ]);

    const enriched = debts.results.map((d: any) => {
      const rem = Number(d.remaining_amount ?? 0);
      const role =
        d.is_customer === 1 && d.is_supplier === 1
          ? 'Khách hàng & NCC'
          : d.is_supplier === 1
            ? 'Nhà cung cấp'
            : d.is_contractor === 1
              ? 'Thợ ngoài'
              : 'Khách hàng';
      return {
        ...d,
        phone: d.partner_phone || '',
        role,
        receivable_amount: d.debt_type === 'RECEIVABLE' ? rem : 0,
        payable_amount: d.debt_type === 'PAYABLE' ? rem : 0,
      };
    });

    return c.json({
      success: true,
      count: enriched.length,
      ...meta,
      summary,
      debts: enriched,
    });
  });

  const handleSettleDebt = async (c: any) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const debtType = body.debt_type ? String(body.debt_type).toUpperCase() : 'RECEIVABLE';
      if (debtType !== 'RECEIVABLE' && debtType !== 'PAYABLE') {
        return c.json(
          {
            error: 'INVALID_DEBT_TYPE: Loại công nợ phải là RECEIVABLE (thu nợ) hoặc PAYABLE (trả nợ)',
            title: 'Lỗi thanh toán công nợ',
          },
          400
        );
      }

      await reportService.settleDebt({
        debtId: body.debt_id != null ? Number(body.debt_id) : undefined,
        partnerId: Number(body.partner_id),
        debtType: debtType as 'RECEIVABLE' | 'PAYABLE',
        accountId: Number(body.account_id || 1),
        amount: Number(body.amount),
        date: body.date || getVietnamTodayStr(),
        userId,
        notes: body.notes,
      });

      return c.json({
        success: true,
        message:
          debtType === 'PAYABLE'
            ? 'Đã chi trả công nợ đối tác thành công'
            : 'Đã thu nợ và đồng bộ đơn hàng thành công',
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi thanh toán công nợ' }, 400);
    }
  };
  router.post('/debts/collect', handleSettleDebt);
  router.post('/debts/settle', handleSettleDebt);

  router.get('/pnl', async (c) => {
    try {
      const today = getVietnamTodayStr();
      const startDate = c.req.query('start_date') || c.req.query('startDate') || `${today.slice(0, 7)}-01`;
      const endDate = c.req.query('end_date') || c.req.query('endDate') || today;

      const { value: pnl, cached } = await queryCache.getOrComputeAsync(`finance:pnl:${startDate}:${endDate}`, () =>
        reportService.generateFinancialPnLReport(startDate, endDate)
      );
      c.header('X-Cache', cached ? 'HIT' : 'MISS');
      return c.json({ success: true, pnl, startDate, endDate });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi lập báo cáo P&L' }, 400);
    }
  });

  router.get('/nxt', async (c) => {
    try {
      const today = getVietnamTodayStr();
      const startDate = c.req.query('start_date') || c.req.query('startDate') || `${today.slice(0, 7)}-01`;
      const endDate = c.req.query('end_date') || c.req.query('endDate') || today;

      const { limit } = parsePagination((k) => c.req.query(k), 10);
      const rawItemsPage = Number(c.req.query('itemsPage') || c.req.query('page') || 1);
      const rawDevicesPage = Number(c.req.query('devicesPage') || c.req.query('page') || 1);
      const itemsPage = Number.isFinite(rawItemsPage) && rawItemsPage >= 1 ? Math.floor(rawItemsPage) : 1;
      const devicesPage = Number.isFinite(rawDevicesPage) && rawDevicesPage >= 1 ? Math.floor(rawDevicesPage) : 1;

      const { value: fullNxt, cached } = await queryCache.getOrComputeAsync(`finance:nxt:${startDate}:${endDate}`, () =>
        reportService.generateInventoryNXTReport(startDate, endDate)
      );
      c.header('X-Cache', cached ? 'HIT' : 'MISS');
      const itemsPagination = buildPaginationMeta(fullNxt.items.length, itemsPage, limit);
      const devicesPagination = buildPaginationMeta(fullNxt.devices.length, devicesPage, limit);

      const itemsStart = (itemsPagination.page - 1) * limit;
      const devicesStart = (devicesPagination.page - 1) * limit;

      const nxt = {
        items: fullNxt.items.slice(itemsStart, itemsStart + limit),
        devices: fullNxt.devices.slice(devicesStart, devicesStart + limit),
        itemsPagination,
        devicesPagination,
        totalRows: fullNxt.items.length + fullNxt.devices.length,
      };
      return c.json({ success: true, nxt, ...nxt, startDate, endDate });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi lập báo cáo NXT' }, 400);
    }
  });

  router.get('/periods', async (c) => {
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);
    const total =
      (await db.prepare('SELECT COUNT(*) as total FROM accounting_periods').first<{ total: number }>())?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const periods = await db
      .prepare(
        `SELECT p.*, u1.full_name as locked_by_name, u2.full_name as reopened_by_name
         FROM accounting_periods p
         LEFT JOIN admin_users u1 ON p.locked_by = u1.id
         LEFT JOIN admin_users u2 ON p.reopened_by = u2.id
         ORDER BY p.period_name DESC
         LIMIT ? OFFSET ?`
      )
      .bind(limit, effectiveOffset)
      .all<any>();

    return c.json({ success: true, count: periods.results.length, ...meta, periods: periods.results });
  });

  router.post('/periods/lock', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      await reportService.lockAccountingPeriod(body.period_name, userId);
      return c.json({ success: true, message: `Đã chốt khóa thành công kỳ quản trị ${body.period_name}` });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi chốt khóa kỳ' }, 400);
    }
  });

  router.post('/periods/reopen', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      let periodName = body.period_name as string | undefined;
      if (!periodName && body.period_id) {
        const row = await db
          .prepare('SELECT period_name FROM accounting_periods WHERE id = ?')
          .bind(Number(body.period_id))
          .first<{ period_name: string }>();
        if (!row) {
          return c.json({ error: 'PERIOD_NOT_FOUND: Không tìm thấy kỳ kế toán', title: 'Lỗi mở lại kỳ' }, 404);
        }
        periodName = row.period_name;
      }

      if (!periodName) {
        return c.json({ error: 'MISSING_PERIOD: Vui lòng cung cấp period_name hoặc period_id', title: 'Lỗi mở lại kỳ' }, 400);
      }

      await reportService.reopenAccountingPeriod(periodName, userId, body.reason);
      return c.json({ success: true, message: `Đã mở lại thành công kỳ quản trị ${periodName}` });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi mở lại kỳ' }, 400);
    }
  });

  return router;
}
