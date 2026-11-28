import { createApp } from '../server/app';
import { wrapCloudflareD1, type CloudflareD1DatabaseLike } from '../server/db/app_database';
import type { RuntimeEnv } from '../server/runtime_env';
import { formatSafeApiError } from '../server/security';

export interface AssetsFetcher {
  fetch(input: Request | string | URL, init?: RequestInit): Promise<Response>;
}

export interface WorkerEnv extends Partial<RuntimeEnv> {
  DB?: CloudflareD1DatabaseLike;
  ASSETS?: AssetsFetcher;
}

export interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException?(): void;
}

function buildRuntimeEnv(env: WorkerEnv, requestUrl: URL): Partial<RuntimeEnv> {
  const appEnv = (env.APP_ENV || 'staging').trim();
  const nodeEnv = (env.NODE_ENV || (appEnv === 'production' ? 'production' : 'staging')).trim();
  const cookieSecure =
    env.COOKIE_SECURE !== undefined && String(env.COOKIE_SECURE).trim() !== ''
      ? String(env.COOKIE_SECURE).trim()
      : requestUrl.protocol === 'https:'
        ? 'true'
        : 'false';

  return {
    APP_ENV: appEnv,
    NODE_ENV: nodeEnv,
    TIMEZONE: env.TIMEZONE || 'Asia/Ho_Chi_Minh',
    CF_WORKER: 'true',
    TRUST_PROXY: env.TRUST_PROXY || 'true',
    COOKIE_SECURE: cookieSecure,
    ALLOWED_ORIGINS: env.ALLOWED_ORIGINS,
    APP_ENCRYPTION_KEY: env.APP_ENCRYPTION_KEY,
    SESSION_SECRET: env.SESSION_SECRET,
    ALLOW_FX_EGRESS: env.ALLOW_FX_EGRESS,
    GOOGLE_SHEETS_API_KEY: env.GOOGLE_SHEETS_API_KEY,
    GOOGLE_SHEETS_ID: env.GOOGLE_SHEETS_ID,
    GOOGLE_SHEETS_RANGE: env.GOOGLE_SHEETS_RANGE,
    GOOGLE_SHEETS_CSV_URL: env.GOOGLE_SHEETS_CSV_URL,
    BACKUP_KEY: env.BACKUP_KEY,
    BACKUP_ENCRYPTION_KEY: env.BACKUP_ENCRYPTION_KEY,
  };
}

function jsonErrorResponse(message: string, status: number): Response {
  return new Response(JSON.stringify({ error: message, status }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

function withSecurityHeaders(res: Response, isHttps: boolean): Response {
  const headers = new Headers(res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'no-referrer');
  const contentType = (headers.get('Content-Type') || '').toLowerCase();
  if (contentType.includes('text/html')) {
    if (!headers.has('Content-Security-Policy')) {
      headers.set(
        'Content-Security-Policy',
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
      );
    }
    headers.set('Cache-Control', 'no-cache');
  }
  if (isHttps) {
    headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export async function handleWorkerFetch(
  request: Request,
  env: WorkerEnv,
  ctx?: WorkerExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (pathname === '/favicon.ico') {
    return Response.redirect(new URL('/favicon.svg?v=2', url.origin).toString(), 301);
  }

  // Every /api and /api/* request MUST go through the Hono backend and return JSON (never index.html).
  if (pathname === '/api' || pathname.startsWith('/api/')) {
    if (!env.DB) {
      return jsonErrorResponse(
        'D1_BINDING_MISSING: Chưa cấu hình D1 database binding tên DB trong môi trường Worker.',
        500
      );
    }

    const runtimeEnv = buildRuntimeEnv(env, url);
    try {
      const db = wrapCloudflareD1(env.DB);
      const { app } = createApp(db, runtimeEnv);
      const response = await app.fetch(request, env as any, ctx as any);
      return response;
    } catch (err) {
      console.error('[Worker API Fatal Error]', err);
      const isProd = runtimeEnv.APP_ENV === 'production' || runtimeEnv.NODE_ENV === 'production';
      return jsonErrorResponse(formatSafeApiError(err, isProd), 500);
    }
  }

  // Non-API requests fall back to Cloudflare Workers Static Assets (Vite dist/ SPA)
  if (env.ASSETS && typeof env.ASSETS.fetch === 'function') {
    const assetResponse = await env.ASSETS.fetch(request);
    return withSecurityHeaders(assetResponse, url.protocol === 'https:');
  }

  return new Response('Not Found', { status: 404 });
}

export default {
  fetch: handleWorkerFetch,
};
