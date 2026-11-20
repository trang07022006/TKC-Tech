import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { ReportService } from '../services/report_service';
import { getVietnamTodayStr } from '../../domain/dates';

export function createAdminFinanceRoutes(db: D1DatabaseLocal) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const reportService = new ReportService(db);

  // GET /accounts - List cash & bank accounts with signed live balances (F04, N07)
  router.get('/accounts', (c) => {
    const accounts = db.prepare(`
      SELECT 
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
      ORDER BY a.id ASC
    `).all<any>();

    return c.json({ success: true, count: accounts.results.length, accounts: accounts.results });
  });

  // GET /transactions - List cashbook transactions
  router.get('/transactions', (c) => {
    const transactions = db.prepare(`
      SELECT 
        t.*,
        a.account_name,
        a.account_type,
        p.name as partner_name,
        p.phone as partner_phone,
        u.full_name as created_by_name
      FROM cash_transactions t
      LEFT JOIN cash_accounts a ON t.account_id = a.id
      LEFT JOIN partners p ON t.partner_id = p.id
      LEFT JOIN admin_users u ON t.created_by = u.id
      ORDER BY t.id DESC
      LIMIT 100
    `).all<any>();

    return c.json({ success: true, count: transactions.results.length, transactions: transactions.results });
  });

  // POST /transfer - Internal fund transfer (KT26)
  router.post('/transfer', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await reportService.transferInternalFunds({
        fromAccountId: Number(body.from_account_id),
        toAccountId: Number(body.to_account_id),
        amount: Number(body.amount),
        date: body.date || new Date().toISOString().slice(0, 10),
        userId,
        notes: body.notes,
      });

      return c.json({ success: true, message: 'Đã chuyển quỹ nội bộ thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi chuyển quỹ nội bộ' }, 400);
    }
  });

  // GET /debts - List receivables and payables
  router.get('/debts', (c) => {
    const type = c.req.query('type');
    let sql = `
      SELECT 
        d.*,
        p.name as partner_name,
        p.phone as partner_phone
      FROM debt_records d
      LEFT JOIN partners p ON d.partner_id = p.id
    `;
    const params: any[] = [];
    if (type && type !== 'ALL') {
      sql += ' WHERE d.debt_type = ?';
      params.push(type);
    }
    sql += ' ORDER BY d.id DESC';

    const stmt = params.length > 0 ? db.prepare(sql).bind(...params) : db.prepare(sql);
    const debts = stmt.all<any>();

    return c.json({ success: true, count: debts.results.length, debts: debts.results });
  });

  // POST /debts/collect - Collect debt from customer (KT26, order synchronized)
  router.post('/debts/collect', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      await reportService.collectCustomerDebt({
        partnerId: Number(body.partner_id),
        accountId: Number(body.account_id || 1),
        amount: Number(body.amount),
        date: body.date || new Date().toISOString().slice(0, 10),
        userId,
      });

      return c.json({ success: true, message: 'Đã thu nợ và đồng bộ đơn hàng thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi thu nợ khách hàng' }, 400);
    }
  });

  // GET /pnl - Managerial Profit and Loss report (F05/N09: accepts both startDate/endDate & start_date/end_date)
  router.get('/pnl', (c) => {
    try {
      const today = getVietnamTodayStr();
      const startDate = c.req.query('start_date') || c.req.query('startDate') || `${today.slice(0, 7)}-01`;
      const endDate = c.req.query('end_date') || c.req.query('endDate') || today;

      const pnl = reportService.generateFinancialPnLReport(startDate, endDate);
      return c.json({ success: true, pnl, startDate, endDate });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi lập báo cáo P&L' }, 400);
    }
  });

  // GET /nxt - Monthly Nhập Xuất Tồn report (items + devices, F05/N09 unified nested & flat contract)
  router.get('/nxt', (c) => {
    try {
      const today = getVietnamTodayStr();
      const startDate = c.req.query('start_date') || c.req.query('startDate') || `${today.slice(0, 7)}-01`;
      const endDate = c.req.query('end_date') || c.req.query('endDate') || today;

      const nxt = reportService.generateInventoryNXTReport(startDate, endDate);
      return c.json({ success: true, nxt, ...nxt, startDate, endDate });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi lập báo cáo NXT' }, 400);
    }
  });

  // GET /periods - List accounting periods
  router.get('/periods', (c) => {
    const periods = db.prepare(`
      SELECT 
        p.*,
        u1.full_name as locked_by_name,
        u2.full_name as reopened_by_name
      FROM accounting_periods p
      LEFT JOIN admin_users u1 ON p.locked_by = u1.id
      LEFT JOIN admin_users u2 ON p.reopened_by = u2.id
      ORDER BY p.period_name DESC
    `).all<any>();

    return c.json({ success: true, count: periods.results.length, periods: periods.results });
  });

  // POST /periods/lock - Lock month-end period (NT21, KT28)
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

  // POST /periods/reopen - Reopen locked period with mandatory reason (NT22, KT29, F05)
  router.post('/periods/reopen', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      let periodName = body.period_name as string | undefined;
      if (!periodName && body.period_id) {
        const row = db.prepare('SELECT period_name FROM accounting_periods WHERE id = ?')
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

