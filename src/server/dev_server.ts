import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from './db/d1_adapter';
import { createApp } from './app';
import { runSeed } from '../../scripts/seed';
import { runMigrations } from '../../scripts/migrate';

let devDb: D1DatabaseLocal | null = null;
let devApp: any = null;

export async function getDevApp() {
  if (devApp) return devApp;

  // Use persistent database file in project data folder or memory
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbFilePath = path.resolve(dataDir, 'tkc_tech_dev.db');

  devDb = new D1DatabaseLocal(dbFilePath);

  // Apply all migrations idempotently
  runMigrations(devDb);

  // Seed default data if newly created database or no users
  const adminCheck = devDb.prepare('SELECT count(*) as count FROM admin_users').first<{ count: number }>();
  if (!adminCheck || adminCheck.count === 0) {
    await runSeed(devDb);
  }

  const { app } = createApp(devDb);
  devApp = app;

  console.log('✓ Dev API Server initialized with SQLite database:', dbFilePath);
  return devApp;
}
