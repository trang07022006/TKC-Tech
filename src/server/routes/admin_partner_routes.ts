import { Hono } from 'hono';
import { type AppDatabase, getResultLastRowId, sqlStmt } from '../db/app_database';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';

export function createAdminPartnerRoutes(db: AppDatabase) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();

  router.get('/', async (c) => {
    const isCustomer = c.req.query('is_customer');
    const isSupplier = c.req.query('is_supplier');
    const isContractor = c.req.query('is_contractor');
    const search = (c.req.query('search') || '').trim();
    const { page, limit } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];

    if (isCustomer === '1') whereSql += ' AND is_customer = 1';
    if (isSupplier === '1') whereSql += ' AND is_supplier = 1';
    if (isContractor === '1') whereSql += ' AND is_contractor = 1';
    if (search) {
      const like = `%${search}%`;
      whereSql += ' AND (name LIKE ? OR phone LIKE ? OR partner_code LIKE ?)';
      params.push(like, like, like);
    }

    const total =
      (
        await db
          .prepare(`SELECT COUNT(*) as total FROM partners${whereSql}`)
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;
    const meta = buildPaginationMeta(total, page, limit);
    const effectiveOffset = (meta.page - 1) * limit;

    const [partners, summary] = await Promise.all([
      db
        .prepare(`SELECT * FROM partners${whereSql} ORDER BY id DESC LIMIT ? OFFSET ?`)
        .bind(...params, limit, effectiveOffset)
        .all<any>(),
      db
        .prepare(
          `SELECT
             COUNT(*) as totalPartners,
             COALESCE(SUM(CASE WHEN is_customer = 1 THEN 1 ELSE 0 END), 0) as customers,
             COALESCE(SUM(CASE WHEN is_supplier = 1 THEN 1 ELSE 0 END), 0) as suppliers,
             COALESCE(SUM(CASE WHEN is_contractor = 1 THEN 1 ELSE 0 END), 0) as contractors
           FROM partners`
        )
        .first<any>(),
    ]);

    return c.json({
      success: true,
      count: partners.results.length,
      ...meta,
      summary,
      partners: partners.results,
    });
  });

  router.post('/', async (c) => {
    try {
      const body = await c.req.json();
      const code = body.partner_code || `KH-${Date.now().toString().slice(-6)}`;
      const name = (body.name ?? body.partner_name ?? '').trim();
      if (!name) {
        return c.json({ error: 'MISSING_PARTNER_NAME: Tên đối tác không được để trống', title: 'Lỗi tạo đối tác' }, 400);
      }

      const res = await sqlStmt(
        db,
        `INSERT INTO partners (
           partner_code, name, phone, address, notes, is_customer, is_supplier, is_contractor
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        code,
        name,
        body.phone || null,
        body.address || null,
        body.notes || null,
        body.is_customer ? 1 : 0,
        body.is_supplier ? 1 : 0,
        body.is_contractor ? 1 : 0
      ).run();

      const id = getResultLastRowId(res);
      const created = await db.prepare('SELECT * FROM partners WHERE id = ?').bind(id).first<any>();
      return c.json({ success: true, partner: created, partner_id: id, partner_code: code }, 201);
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi tạo đối tác' }, 400);
    }
  });

  return router;
}
