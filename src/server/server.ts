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

export function createProductionServer(dbPath: string = DB_PATH) {
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new D1DatabaseLocal(dbPath);
  runMigrations(db);

  const adminCount = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').first<{ cnt: number }>()?.cnt || 0;
  if (adminCount === 0) {
    console.warn(`[CHÚ Ý VẬN HÀNH] Database tại '${dbPath}' hiện chưa có tài khoản admin.`);
    console.warn(`Vui lòng chạy 'npm run init-admins' để khởi tạo 3 tài khoản quản trị trước khi sử dụng.`);
  }

  const { app, authService } = createApp(db);

  // Serve built static frontend assets when dist/ exists
  if (fs.existsSync(DIST_DIR)) {
    app.use('/assets/*', serveStatic({ root: './dist' }));
    app.use('/favicon.ico', serveStatic({ root: './dist' }));
    app.get('*', (c) => {
      if (c.req.path.startsWith('/api/')) {
        return c.json({ error: 'API endpoint not found', status: 404 }, 404);
      }
      const indexHtml = fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf-8');
      return c.html(indexHtml);
    });
  }

  return { app, db, authService };
}

// Start standalone HTTP server when executed directly
const isMainModule =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const { app } = createProductionServer(DB_PATH);
  serve({ fetch: app.fetch, port: PORT }, (info) => {
    console.log(`TKC Tech server listening on http://localhost:${info.port} (DB: ${DB_PATH})`);
  });
}