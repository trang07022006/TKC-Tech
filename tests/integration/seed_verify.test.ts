import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { runSeed } from '../../scripts/seed';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Seed Fixture Verification (Section 20)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();
  });

  it('Seeds 3 admins, 30 devices, 20 parts, 6 accessories, 5+ partners, 15 customers, 8 repair tickets, and 3 accounting periods (2 locked)', async () => {
    await runSeed(db);

    // 1. Admins
    const admins = db.prepare('SELECT COUNT(*) as cnt FROM admin_users').first<{ cnt: number }>();
    expect(admins?.cnt).toBe(3);

    // 2. Devices: exactly 30 devices
    const devices = db.prepare('SELECT COUNT(*) as cnt FROM devices').first<{ cnt: number }>();
    expect(devices?.cnt).toBe(30);

    // Verify dual IMEI device exists (TH02)
    const dualImei = db.prepare('SELECT device_code, imei2 FROM devices WHERE imei2 IS NOT NULL').first<{ device_code: string; imei2: string }>();
    expect(dualImei?.imei2).toContain('SIM2');

    // Verify no-IMEI device exists (TH01)
    const noImei = db.prepare('SELECT device_code FROM devices WHERE imei1 IS NULL').first<{ device_code: string }>();
    expect(noImei?.device_code).toBe('DEV-SEED-01');

    // 3. Parts: at least 20 spare parts
    const partsCount = db.prepare('SELECT COUNT(*) as cnt FROM items WHERE category_id = 2').first<{ cnt: number }>();
    expect(partsCount?.cnt).toBe(20);

    // 4. Accessories: 6 accessories
    const accCount = db.prepare('SELECT COUNT(*) as cnt FROM items WHERE category_id = 3').first<{ cnt: number }>();
    expect(accCount?.cnt).toBe(6);

    // 5. Customers: 15 fake customers
    const custCount = db.prepare("SELECT COUNT(*) as cnt FROM partners WHERE is_customer = 1 AND partner_code LIKE 'KH-%'")
      .first<{ cnt: number }>();
    expect(custCount?.cnt).toBe(15);

    // 6. Repair tickets: 8 repair tickets
    const repairCount = db.prepare('SELECT COUNT(*) as cnt FROM repair_tickets').first<{ cnt: number }>();
    expect(repairCount?.cnt).toBe(8);

    // 7. Periods: 3 months (2 locked, 1 open)
    const lockedPeriods = db.prepare("SELECT COUNT(*) as cnt FROM accounting_periods WHERE status = 'LOCKED'").first<{ cnt: number }>();
    expect(lockedPeriods?.cnt).toBe(2);

    const openPeriods = db.prepare("SELECT COUNT(*) as cnt FROM accounting_periods WHERE status = 'OPEN'").first<{ cnt: number }>();
    expect(openPeriods?.cnt).toBe(1);
  });
});
