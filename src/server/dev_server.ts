import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from './db/d1_adapter';
import { createApp } from './app';
import { runSeed } from '../../scripts/seed';
import { runMigrations } from '../../scripts/migrate';
import { resolveDatabasePath } from './db/db_config';

let devDb: D1DatabaseLocal | null = null;
let devApp: any = null;
let devFxService: any = null;

export function closeDevApp() {
  if (devFxService) {
    try {
      devFxService.stopDailyScheduler();
    } catch {
      // Ignore cleanup errors
    }
    devFxService = null;
  }
  if (devDb) {
    try {
      devDb.close();
    } catch {
      // Ignore close errors
    }
    devDb = null;
  }
  devApp = null;
}

export async function getDevApp() {
  if (devApp) return devApp;

  const isExplicitDemoMode = process.env.TKC_DEMO_MODE === 'true';
  const defaultStoreDbPath = resolveDatabasePath(process.env.DB_PATH);
  const dbFilePath = isExplicitDemoMode
    ? path.resolve(process.env.DB_PATH || path.join(path.dirname(defaultStoreDbPath), 'tkc_tech_demo.db'))
    : defaultStoreDbPath;

  const dataDir = path.dirname(dbFilePath);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  devDb = new D1DatabaseLocal(dbFilePath);
  runMigrations(devDb);

  // NEVER auto-seed demo data into clean/store databases.
  // Only seed when operator explicitly opts into TKC_DEMO_MODE=true AND targets a *demo* database file.
  if (isExplicitDemoMode) {
    const baseName = path.basename(dbFilePath).toLowerCase();
    if (!baseName.includes('demo')) {
      throw new Error(
        `LỖI BẢO VỆ DỮ LIỆU: TKC_DEMO_MODE=true yêu cầu tệp database có chữ 'demo' (ví dụ: data/tkc_tech_demo.db), từ chối nạp vào '${dbFilePath}'.`
      );
    }
    const adminCheck = devDb.prepare('SELECT count(*) as count FROM admin_users').first<{ count: number }>();
    if (!adminCheck || adminCheck.count === 0) {
      await runSeed(devDb);
    }
  } else {
    const adminCheck = devDb.prepare('SELECT count(*) as count FROM admin_users').first<{ count: number }>();
    if (!adminCheck || adminCheck.count === 0) {
      console.warn(`[CHẾ ĐỘ SẠCH] Database tại '${dbFilePath}' đang trống và chưa có admin.`);
      console.warn(`-> Hệ thống GIỮ NGUYÊN trạng thái sạch (không tự nạp dữ liệu mẫu).`);
      console.warn(`-> Chạy 'npm.cmd run init-admins' để tạo 3 quản trị viên, hoặc đặt TKC_DEMO_MODE=true cho bản demo riêng.`);
    }
  }

  const { app, exchangeRateService } = createApp(devDb);
  exchangeRateService.startDailyScheduler();
  devFxService = exchangeRateService;
  devApp = app;

  console.log('✓ Dev API Server initialized with SQLite database:', dbFilePath);
  return devApp;
}
