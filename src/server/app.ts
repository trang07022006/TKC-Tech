import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { D1DatabaseLocal } from './db/d1_adapter';
import { AuthService } from './auth/auth_service';
import { hashToken } from './auth/crypto';
import { createAuthRoutes } from './routes/auth_routes';
import { createPublicRoutes } from './routes/public_routes';
import { createAdminSalesRoutes } from './routes/admin_sales_routes';
import { createAdminInventoryRoutes } from './routes/admin_inventory_routes';
import { createAdminRepairRoutes } from './routes/admin_repair_routes';
import { createAdminWarrantyRoutes } from './routes/admin_warranty_routes';
import { createAdminFinanceRoutes } from './routes/admin_finance_routes';
import { createAdminPartnerRoutes } from './routes/admin_partner_routes';
import { createAdminSettingRoutes } from './routes/admin_setting_routes';

export function createApp(db: D1DatabaseLocal) {
  const app = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const authService = new AuthService(db);

  // CORS middleware
  app.use('*', cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  }));

  // Auth extraction middleware
  app.use('*', async (c, next) => {
    const authHeader = c.req.header('Authorization');
    const token = authHeader?.replace(/^Bearer\s+/i, '');
    if (token) {
      const user = await authService.validateSession(token);
      if (user) {
        c.set('user', user);
        c.set('userId', user.id);
      }
    }
    await next();
  });

  // Admin guard middleware for /api/admin/* and /api/v1/admin/* (KT02)
  const adminGuard = async (c: any, next: any) => {
    const user = c.get('user');
    if (!user) {
      return c.json({ error: 'UNAUTHORIZED: Yêu cầu đăng nhập quản trị viên', status: 401 }, 401);
    }
    if (user.status === 'LOCKED') {
      return c.json({ error: 'ACCOUNT_LOCKED: Tài khoản đã bị khóa', status: 403 }, 403);
    }
    await next();
  };

  // HTTP Idempotency middleware for mutating admin requests (F07, N10, KT11)
  const idempotencyGuard = async (c: any, next: any) => {
    const method = c.req.method.toUpperCase();
    const idemKey = c.req.header('Idempotency-Key')?.trim();
    if (!idemKey || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      await next();
      return;
    }

    const rawBody = await c.req.raw.clone().text();
    const scope = `${method}:${c.req.path}`;
    const requestHash = await hashToken(`${scope}:${rawBody}`);
    const userId = c.get('userId') || null;

    // Check existing or try to atomically reserve in-flight execution
    const existing = db.prepare(`
      SELECT request_hash, response_status, response_body
      FROM idempotency_records
      WHERE idempotency_key = ?
    `).bind(idemKey).first<{
      request_hash: string;
      response_status: number;
      response_body: string;
    }>();

    if (existing) {
      if (existing.request_hash !== requestHash) {
        return c.json(
          {
            error: 'IDEMPOTENCY_CONFLICT: Khóa Idempotency-Key đã được dùng với nội dung yêu cầu khác',
            status: 409,
          },
          409
        );
      }
      if (existing.response_status === 0) {
        return c.json(
          {
            error: 'IDEMPOTENCY_IN_FLIGHT: Yêu cầu này đang được xử lý đồng thời. Vui lòng chờ phản hồi.',
            status: 409,
          },
          409
        );
      }
      return new Response(existing.response_body, {
        status: existing.response_status,
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotent-Replayed': 'true',
        },
      });
    }

    // Atomically reserve this idempotency key in-flight
    try {
      db.getRawDb().prepare(`
        INSERT INTO idempotency_records (
          idempotency_key, scope, user_id, request_hash, response_status, response_body
        ) VALUES (?, ?, ?, ?, 0, '')
      `).run(idemKey, scope, userId, requestHash);
    } catch {
      // Race condition: another request just reserved it
      return c.json(
        {
          error: 'IDEMPOTENCY_IN_FLIGHT: Yêu cầu này đang được xử lý đồng thời. Vui lòng chờ phản hồi.',
          status: 409,
        },
        409
      );
    }

    try {
      await next();

      // Persist successful responses (2xx)
      if (c.res && c.res.status >= 200 && c.res.status < 300) {
        const responseBody = await c.res.clone().text();
        db.getRawDb().prepare(`
          UPDATE idempotency_records 
          SET response_status = ?, response_body = ?
          WHERE idempotency_key = ?
        `).run(c.res.status, responseBody, idemKey);
      } else {
        // Clear in-flight record on non-success so client can retry
        db.getRawDb().prepare('DELETE FROM idempotency_records WHERE idempotency_key = ? AND response_status = 0')
          .run(idemKey);
      }
    } catch (err) {
      // Clear in-flight record on unhandled error
      db.getRawDb().prepare('DELETE FROM idempotency_records WHERE idempotency_key = ? AND response_status = 0')
        .run(idemKey);
      throw err;
    }
  };

  app.use('/api/admin/*', adminGuard, idempotencyGuard);
  app.use('/api/v1/admin/*', adminGuard, idempotencyGuard);

  // Mount public & auth routes
  const authRoutes = createAuthRoutes(db, authService);
  const publicRoutes = createPublicRoutes(db);

  app.route('/api/auth', authRoutes);
  app.route('/api/public', publicRoutes);
  app.route('/api/v1/public', publicRoutes);

  // Mount Admin Business Routes (Both /api/v1/admin/* and /api/admin/* for compatibility)
  const salesRoutes = createAdminSalesRoutes(db);
  const inventoryRoutes = createAdminInventoryRoutes(db);
  const repairRoutes = createAdminRepairRoutes(db);
  const warrantyRoutes = createAdminWarrantyRoutes(db);
  const financeRoutes = createAdminFinanceRoutes(db);
  const partnerRoutes = createAdminPartnerRoutes(db);
  const settingRoutes = createAdminSettingRoutes(db, authService);

  // v1 endpoints
  app.route('/api/v1/admin/orders', salesRoutes);
  app.route('/api/v1/admin/inventory', inventoryRoutes);
  app.route('/api/v1/admin/repairs', repairRoutes);
  app.route('/api/v1/admin/warranties', warrantyRoutes);
  app.route('/api/v1/admin/finance', financeRoutes);
  app.route('/api/v1/admin/partners', partnerRoutes);
  app.route('/api/v1/admin/settings', settingRoutes);

  // Legacy compatibility endpoints
  app.route('/api/admin/orders', salesRoutes);
  app.route('/api/admin/inventory', inventoryRoutes);
  app.route('/api/admin/repairs', repairRoutes);
  app.route('/api/admin/warranties', warrantyRoutes);
  app.route('/api/admin/finance', financeRoutes);
  app.route('/api/admin/partners', partnerRoutes);
  app.route('/api/admin/settings', settingRoutes);

  // Health check
  app.get('/api/health', (c) => {
    return c.json({ status: 'ok', time: new Date().toISOString() });
  });

  return { app, authService };
}

