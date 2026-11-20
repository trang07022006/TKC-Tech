import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';

export function createAdminPartnerRoutes(db: D1DatabaseLocal) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();

  // GET / - List partners (customers, suppliers, contractors)
  router.get('/', (c) => {
    const isCustomer = c.req.query('is_customer');
    const isSupplier = c.req.query('is_supplier');
    const isContractor = c.req.query('is_contractor');

    let sql = 'SELECT * FROM partners WHERE 1=1';
    const params: any[] = [];

    if (isCustomer === '1') {
      sql += ' AND is_customer = 1';
    }
    if (isSupplier === '1') {
      sql += ' AND is_supplier = 1';
    }
    if (isContractor === '1') {
      sql += ' AND is_contractor = 1';
    }
    sql += ' ORDER BY id DESC';

    const partners = db.prepare(sql).bind(...params).all<any>();
    return c.json({ success: true, count: partners.results.length, partners: partners.results });
  });

  // POST / - Create partner
  router.post('/', async (c) => {
    try {
      const body = await c.req.json();
      const code = body.partner_code || `KH-${Date.now().toString().slice(-6)}`;
      const name = (body.name ?? body.partner_name ?? '').trim();
      if (!name) {
        return c.json({ error: 'MISSING_PARTNER_NAME: Tên đối tác không được để trống', title: 'Lỗi tạo đối tác' }, 400);
      }

      const res = db.getRawDb().prepare(`
        INSERT INTO partners (
          partner_code, name, phone, address, notes, is_customer, is_supplier, is_contractor
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        code,
        name,
        body.phone || null,
        body.address || null,
        body.notes || null,
        body.is_customer ? 1 : 0,
        body.is_supplier ? 1 : 0,
        body.is_contractor ? 1 : 0
      );

      const id = Number(res.lastInsertRowid);
      const created = db.prepare('SELECT * FROM partners WHERE id = ?').bind(id).first<any>();
      return c.json({ success: true, partner: created, partner_id: id, partner_code: code }, 201);
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi tạo đối tác' }, 400);
    }
  });

  return router;
}

