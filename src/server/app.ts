import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { compress } from 'hono/compress';
import { type AppDatabase, sqlStmt } from './db/app_database';
import { ensureRuntimeSchema } from './db/schema_guard';
import { getQueryCache } from './db/query_cache';
import {
  resolveRuntimeEnv,
  readEnvString,
  isProductionRuntime,
  type RuntimeEnv,
} from './runtime_env';
import { AuthService } from './auth/auth_service';
import { hashToken, timingSafeCompare, formatSafeApiError } from './security';
import { createAuthRoutes, extractSessionCookie } from './routes/auth_routes';
import { createPublicRoutes } from './routes/public_routes';
import { createAdminSalesRoutes } from './routes/admin_sales_routes';
import { createAdminInventoryRoutes } from './routes/admin_inventory_routes';
import { createAdminRepairRoutes } from './routes/admin_repair_routes';
import { createAdminWarrantyRoutes } from './routes/admin_warranty_routes';
import { createAdminFinanceRoutes } from './routes/admin_finance_routes';
import { createAdminPartnerRoutes } from './routes/admin_partner_routes';
import { createAdminSettingRoutes } from './routes/admin_setting_routes';
import { ExchangeRateService } from './services/exchange_rate_service';
import { getVietnamTodayStr } from '../domain/dates';

function isAllowedOrigin(
  origin: string | undefined,
  hostHeader: string | undefined,
  env: RuntimeEnv
): boolean {
  if (!origin) return true;
  const configured = readEnvString(env, 'ALLOWED_ORIGINS')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes(origin)) return true;

  try {
    const parsed = new URL(origin);
    if (hostHeader && parsed.host.toLowerCase() === hostHeader.toLowerCase()) {
      return true;
    }
    if (
      !isProductionRuntime(env) &&
      ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname.toLowerCase())
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

export function createApp(db: AppDatabase, envOverrides?: Partial<RuntimeEnv>) {
  ensureRuntimeSchema(db);
  const runtimeEnv = resolveRuntimeEnv(envOverrides);
  const isCfWorker = readEnvString(runtimeEnv, 'CF_WORKER') === 'true' || Boolean(db.isRemoteD1);

  const app = new Hono<{
    Variables: { user?: any; userId?: number; authSource?: 'bearer' | 'cookie'; csrfToken?: string };
  }>();
  const authService = new AuthService(db);
  const exchangeRateService = new ExchangeRateService(db, globalThis.fetch, runtimeEnv);
  const queryCache = getQueryCache(db);
  let lastIdempotencyPruneMs = 0;

  // Transparent Gzip/Deflate compression on Node (Cloudflare Edge compresses automatically on Workers)
  if (!isCfWorker) {
    app.use('*', compress());
  }

  // Security headers + Server-Timing + Cache-Control + write-triggered query cache invalidation
  app.use('*', async (c, next) => {
    const startMs = performance.now();
    await next();
    const elapsedMs = (performance.now() - startMs).toFixed(2);

    const method = c.req.method.toUpperCase();
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
      c.res &&
      c.res.status < 400 &&
      !c.req.path.startsWith('/api/public/') &&
      !c.req.path.startsWith('/api/v1/public/')
    ) {
      queryCache.invalidateAll();
    }

    c.res.headers.set('X-Content-Type-Options', 'nosniff');
    c.res.headers.set('X-Frame-Options', 'DENY');
    c.res.headers.set('Referrer-Policy', 'no-referrer');
    if (c.req.path.startsWith('/api')) {
      c.res.headers.set('Server-Timing', `app;dur=${elapsedMs}`);
    } else if (!c.res.headers.has('Content-Security-Policy')) {
      c.res.headers.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      );
    }
    const trustProxy = readEnvString(runtimeEnv, 'TRUST_PROXY') === 'true' || isCfWorker;
    if (
      c.req.url.startsWith('https://') ||
      readEnvString(runtimeEnv, 'COOKIE_SECURE') === 'true' ||
      (trustProxy && c.req.header('x-forwarded-proto') === 'https')
    ) {
      c.res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (
      c.req.path.startsWith('/api/auth') ||
      c.req.path.startsWith('/api/admin') ||
      c.req.path.startsWith('/api/v1/admin') ||
      c.req.path.startsWith('/api/public') ||
      c.req.path.startsWith('/api/v1/public')
    ) {
      if (!c.res.headers.has('Cache-Control')) {
        c.res.headers.set('Cache-Control', 'no-store');
      }
    }
  });

  // Restricted CORS middleware (no wildcard '*')
  app.use(
    '*',
    cors({
      origin: (origin, c) => {
        const host = c.req.header('host');
        return isAllowedOrigin(origin, host, runtimeEnv) ? origin || '' : '';
      },
      credentials: true,
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-CSRF-Token'],
    })
  );

  // Auth extraction + CSRF guard middleware
  app.use('*', async (c, next) => {
    const authHeader = c.req.header('Authorization');
    const bearerToken = authHeader?.startsWith('Bearer ')
      ? authHeader.replace(/^Bearer\s+/i, '').trim()
      : '';
    const cookieToken = !bearerToken ? extractSessionCookie(c.req.header('Cookie')) : null;
    const activeToken = bearerToken || cookieToken || '';
    const authSource: 'bearer' | 'cookie' | undefined = bearerToken
      ? 'bearer'
      : cookieToken
        ? 'cookie'
        : undefined;

    if (activeToken && authSource) {
      const user = await authService.validateSession(activeToken);
      if (user) {
        const expectedCsrf = await authService.deriveCsrfToken(activeToken);
        const method = c.req.method.toUpperCase();
        const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
        const isLoginOrPublic =
          c.req.path === '/api/auth/login' ||
          c.req.path.startsWith('/api/public/') ||
          c.req.path.startsWith('/api/v1/public/');

        if (authSource === 'cookie' && isMutating && !isLoginOrPublic) {
          const originHeader = c.req.header('origin');
          const hostHeader = c.req.header('host');
          if (originHeader && !isAllowedOrigin(originHeader, hostHeader, runtimeEnv)) {
            return c.json(
              { error: 'CSRF_ORIGIN_MISMATCH: Nguồn gốc yêu cầu (Origin) không hợp lệ', status: 403 },
              403
            );
          }

          const sentCsrf = (c.req.header('X-CSRF-Token') || '').trim();
          if (!sentCsrf || !timingSafeCompare(sentCsrf, expectedCsrf)) {
            return c.json(
              {
                error:
                  'CSRF_TOKEN_INVALID: Thiếu hoặc sai mã xác thực chống giả mạo yêu cầu (X-CSRF-Token). Vui lòng tải lại trang và thử lại.',
                status: 403,
              },
              403
            );
          }
        }

        c.set('user', user);
        c.set('userId', user.id);
        c.set('authSource', authSource);
        c.set('csrfToken', expectedCsrf);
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

  // HTTP Idempotency middleware for mutating admin requests (F07, N10, KT11) — 100% async D1-safe
  const idempotencyGuard = async (c: any, next: any) => {
    const method = c.req.method.toUpperCase();
    const idemKey = c.req.header('Idempotency-Key')?.trim();
    if (!idemKey || !['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      await next();
      return;
    }

    const pathLower = c.req.path.toLowerCase();
    if (
      pathLower.includes('/privacy/') ||
      pathLower.includes('/backup/') ||
      pathLower.includes('/change-password') ||
      pathLower.includes('/exchange-rates')
    ) {
      await next();
      return;
    }

    const nowMs = Date.now();
    if (nowMs - lastIdempotencyPruneMs > 5 * 60 * 1000) {
      lastIdempotencyPruneMs = nowMs;
      try {
        await db.prepare("DELETE FROM idempotency_records WHERE created_at < datetime('now', '-1 hour')").run();
      } catch {
        // Ignore cleanup error
      }
    }

    const rawBody = await c.req.raw.clone().text();
    const scope = `${method}:${c.req.path}`;
    const requestHash = await hashToken(`${scope}:${rawBody}`);
    const userId = c.get('userId') || null;

    const existing = await db
      .prepare(
        `SELECT request_hash, response_status, response_body
         FROM idempotency_records
         WHERE idempotency_key = ?`
      )
      .bind(idemKey)
      .first<{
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
          'Cache-Control': 'no-store',
          'X-Idempotent-Replayed': 'true',
        },
      });
    }

    try {
      await sqlStmt(
        db,
        `INSERT INTO idempotency_records (
           idempotency_key, scope, user_id, request_hash, response_status, response_body
         ) VALUES (?, ?, ?, ?, 0, '')`,
        idemKey,
        scope,
        userId,
        requestHash
      ).run();
    } catch {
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

      if (c.res && c.res.status >= 200 && c.res.status < 300) {
        const responseBody = await c.res.clone().text();
        await sqlStmt(
          db,
          `UPDATE idempotency_records
           SET response_status = ?, response_body = ?
           WHERE idempotency_key = ?`,
          c.res.status,
          responseBody,
          idemKey
        ).run();
      } else {
        await sqlStmt(
          db,
          'DELETE FROM idempotency_records WHERE idempotency_key = ? AND response_status = 0',
          idemKey
        ).run();
      }
    } catch (err) {
      await sqlStmt(
        db,
        'DELETE FROM idempotency_records WHERE idempotency_key = ? AND response_status = 0',
        idemKey
      ).run();
      throw err;
    }
  };

  app.use('/api/admin/*', adminGuard, idempotencyGuard);
  app.use('/api/v1/admin/*', adminGuard, idempotencyGuard);

  // Mount public & auth routes
  const authRoutes = createAuthRoutes(db, authService, runtimeEnv);
  const publicRoutes = createPublicRoutes(db, runtimeEnv);

  app.route('/api/auth', authRoutes);
  app.route('/api/public', publicRoutes);
  app.route('/api/v1/public', publicRoutes);

  // Public daily exchange rates endpoint
  const handlePublicExchangeRates = async (c: any) => {
    let rates = await exchangeRateService.getStoredRates();
    if (rates.vnDate !== getVietnamTodayStr() && !readEnvString(runtimeEnv, 'VITEST')) {
      try {
        rates = await exchangeRateService.syncRates({ force: false });
      } catch {
        // Fallback to stored/default rates when offline
      }
    }
    return c.json({ success: true, rates });
  };
  app.get('/api/public/exchange-rates', handlePublicExchangeRates);
  app.get('/api/v1/public/exchange-rates', handlePublicExchangeRates);

  // Mount Admin Business Routes (Both /api/v1/admin/* and /api/admin/*)
  const salesRoutes = createAdminSalesRoutes(db);
  const inventoryRoutes = createAdminInventoryRoutes(db);
  const repairRoutes = createAdminRepairRoutes(db);
  const warrantyRoutes = createAdminWarrantyRoutes(db);
  const financeRoutes = createAdminFinanceRoutes(db);
  const partnerRoutes = createAdminPartnerRoutes(db);
  const settingRoutes = createAdminSettingRoutes(db, authService, exchangeRateService, runtimeEnv);

  app.route('/api/v1/admin/orders', salesRoutes);
  app.route('/api/v1/admin/inventory', inventoryRoutes);
  app.route('/api/v1/admin/repairs', repairRoutes);
  app.route('/api/v1/admin/warranties', warrantyRoutes);
  app.route('/api/v1/admin/finance', financeRoutes);
  app.route('/api/v1/admin/partners', partnerRoutes);
  app.route('/api/v1/admin/settings', settingRoutes);

  app.route('/api/admin/orders', salesRoutes);
  app.route('/api/admin/inventory', inventoryRoutes);
  app.route('/api/admin/repairs', repairRoutes);
  app.route('/api/admin/warranties', warrantyRoutes);
  app.route('/api/admin/finance', financeRoutes);
  app.route('/api/admin/partners', partnerRoutes);
  app.route('/api/admin/settings', settingRoutes);

  // Health check
  app.get('/api/health', (c) => {
    return c.json({
      status: 'ok',
      runtime: isCfWorker ? 'cloudflare-workers-d1' : 'node-sqlite',
      env: readEnvString(runtimeEnv, 'APP_ENV', 'NODE_ENV') || 'development',
      time: new Date().toISOString(),
    });
  });

  // Guarantee JSON error & 404 responses for all /api/* routes (never index.html)
  app.onError((err, c) => {
    console.error('[API Unhandled Error]', err);
    return c.json(
      {
        error: formatSafeApiError(err, isProductionRuntime(runtimeEnv)),
        status: 500,
      },
      500
    );
  });

  app.notFound((c) => {
    if (c.req.path === '/api' || c.req.path.startsWith('/api/')) {
      return c.json({ error: 'API endpoint not found', status: 404 }, 404);
    }
    return c.text('Not Found', 404);
  });

  return { app, authService, exchangeRateService };
}
