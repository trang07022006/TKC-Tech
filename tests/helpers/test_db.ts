import fs from 'node:fs';
import path from 'node:path';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

export function createTestDb(): D1DatabaseLocal {
  const db = new D1DatabaseLocal(':memory:');
  const migrationPath = path.resolve(__dirname, '../../migrations/0001_initial_schema.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf-8');
  db.getRawDb().exec(migrationSql);
  return db;
}

