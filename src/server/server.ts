import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { D1DatabaseLocal } from './db/d1_adapter';
import { createApp } from './app';
import { runMigrations } from '../../scripts/migrate';
import { resolveDatabasePath } from './db/db_config';

const PORT = Number(process.env.PORT || 8787);
const DB_PATH = resolveDatabasePath(process.env.DB_PATH);
const DIST_DIR = path.resolve(process.cwd(), 'dist');

export function createProductionServer(dbPath?: string) {
  const resolvedDbPath = dbPath ? path.resolve(dbPath) : resolveDatabasePath(process.env.DB_PATH);
  const dir = path.dirname(resolvedDbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new D1DatabaseLocal(resolvedDbPath);
  runMigrations(db);

  const adminCount = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').first<{ cnt: number }>()?.cnt || 0;
  if (adminCount === 0) {
    console.warn(`[CHÚ Ý VẬN HÀNH] Database tại '${resolvedDbPath}' hiện chưa có tài khoản admin.`);
    console.warn(`Vui lòng chạy 'npm run init-admins' để khởi tạo 3 tài khoản quản trị trước khi sử dụng.`);
  }

  const { app, authService, exchangeRateService } = createApp(db);

  // Never allow any /api/* method to fall through to SPA HTML
  app.all('/api/*', (c) => {
    return c.json({ error: 'API endpoint not found', status: 404 }, 404);
  });

  // Serve built static frontend assets when dist/ exists (pre-cached index.html + immutable asset caching)
  if (fs.existsSync(DIST_DIR)) {
    const indexHtmlPath = path.join(DIST_DIR, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexHtmlPath) ? fs.readFileSync(indexHtmlPath, 'utf-8') : null;

    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.res.headers.set('Cache-Control', 'public, max-age=31536000, immutable');
      }
    });
    app.use('/assets/*', serveStatic({ root: './dist' }));

    app.use('/images/*', async (c, next) => {
      await next();
      if (c.res.status === 200) {
        c.res.headers.set('Cache-Control', 'public, max-age=86400');
      }
    });
    app.use('/images/*', serveStatic({ root: './dist' }));
    const faviconSvgPath = path.join(DIST_DIR, 'favicon.svg');
    const cachedFaviconSvg = fs.existsSync(faviconSvgPath) ? fs.readFileSync(faviconSvgPath, 'utf-8') : null;
    app.get('/favicon.svg', (c) => {
      const svg = cachedFaviconSvg ?? (fs.existsSync(faviconSvgPath) ? fs.readFileSync(faviconSvgPath, 'utf-8') : null);
      if (!svg) return c.text('Not Found', 404);
      c.header('Content-Type', 'image/svg+xml; charset=utf-8');
      c.header('Cache-Control', 'public, max-age=86400');
      return c.body(svg);
    });
    app.get('/favicon.ico', (c) => c.redirect('/favicon.svg?v=2', 302));

    app.get('*', (c) => {
      if (c.req.path.startsWith('/api')) {
        return c.json({ error: 'API endpoint not found', status: 404 }, 404);
      }
      const html = cachedIndexHtml ?? fs.readFileSync(indexHtmlPath, 'utf-8');
      c.header('Cache-Control', 'no-cache');
      return c.html(html);
    });
  }

  return { app, db, authService, exchangeRateService };
}

// Start standalone HTTP server when executed directly
const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const { app, exchangeRateService } = createProductionServer(DB_PATH);
  exchangeRateService.startDailyScheduler();
  serve({ fetch: app.fetch, port: PORT }, (info) => {
    console.log(`TKC Tech server listening on http://localhost:${info.port} (DB: ${DB_PATH})`);
  });
}