import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 4 & 7: Custody Assets Tracking vs Store Owned Inventory (KT39, Invariant 3)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      -- Store owned device in stock (value 15.000.000 VND)
      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES (1, 'DEV-STORE-01', 'Apple', 'iPhone 14', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 15000000);

      -- Customer device left for a long time (ownership = CUSTOMER, unit_cost = 0)
      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES (2, 'DEV-CUST-LONG', 'Apple', 'iPhone 11 Khách Bỏ Quên', '95%', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR', 0);

      -- Customer device sent to external contractor (ownership = CUSTOMER, current_location = CONTRACTOR)
      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES (3, 'DEV-CUST-CONTRACTOR', 'Samsung', 'S22 Đang Gửi Thợ', '95%', 'CUSTOMER', 'CONTRACTOR', 'UNDER_REPAIR', 0);

      -- Customer device unrepairable not collected yet (ownership = CUSTOMER, status = CANCELLED_CANNOT_REPAIR)
      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost)
      VALUES (4, 'DEV-CUST-UNFIXED', 'Xiaomi', 'Redmi Note Hỏng Main', 'FAULTY', 'CUSTOMER', 'COUNTER', 'UNDER_REPAIR', 0);
    `);
  });

  it('KT39 & Invariant 3: Customer devices remain in custody tracking but NEVER count towards store asset inventory value', () => {
    // 1. Store asset valuation query: ONLY devices with ownership = 'STORE'
    const storeAssetsRow = db.prepare(`
      SELECT 
        COUNT(*) as store_phone_count,
        COALESCE(SUM(unit_cost), 0) as total_asset_value
      FROM devices 
      WHERE ownership = 'STORE' AND status = 'IN_STOCK'
    `).first<{ store_phone_count: number; total_asset_value: number }>();

    expect(storeAssetsRow?.store_phone_count).toBe(1);
    expect(storeAssetsRow?.total_asset_value).toBe(15000000);

    // 2. Custody list query: all devices with ownership = 'CUSTOMER' not returned yet
    const custodyDevices = db.prepare(`
      SELECT device_code, brand, model_name, current_location, status
      FROM devices 
      WHERE ownership = 'CUSTOMER' AND status != 'RETURNED_TO_CUSTOMER'
    `).all<{ device_code: string; brand: string; current_location: string; status: string }>();

    expect(custodyDevices.results).toHaveLength(3);
    const codes = custodyDevices.results.map((d) => d.device_code);
    expect(codes).toContain('DEV-CUST-LONG');
    expect(codes).toContain('DEV-CUST-CONTRACTOR');
    expect(codes).toContain('DEV-CUST-UNFIXED');

    // 3. Invariant: Sum of unit_cost of customer devices is strictly 0
    const custVal = db.prepare("SELECT SUM(unit_cost) as total FROM devices WHERE ownership = 'CUSTOMER'")
      .first<{ total: number }>();
    expect(custVal?.total).toBe(0);
  });
});
