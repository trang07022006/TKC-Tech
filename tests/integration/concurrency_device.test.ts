import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 0 Prototype: Concurrent Device Reservation (KT09)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();
    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES 
        (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE'),
        (2, 'admin2', 's2', 'h2', 'Quản trị viên 2', 'ACTIVE');

      INSERT INTO partners (id, partner_code, name, phone)
      VALUES 
        (1, 'KH-001', 'Khách hàng 1', '0911111111'),
        (2, 'KH-002', 'Khách hàng 2', '0922222222');

      INSERT INTO devices (id, device_code, brand, model_name, appearance_grade, ownership, current_location, status, unit_cost, version)
      VALUES (1, 'DEV-IP14-001', 'Apple', 'iPhone 14 Pro 128GB', '99%', 'STORE', 'MAIN_STORE', 'IN_STOCK', 15000000, 1);
    `);
  });

  /**
   * Helper simulating an atomic order confirmation using OCC
   */
  async function confirmOrderForDevice(
    adminId: number,
    partnerId: number,
    deviceId: number,
    expectedVersion: number,
    orderCode: string
  ) {
    // 1. Conditional update on device: must be IN_STOCK and match version
    // If another transaction changed version or status, changes will be 0.
    const res = db.getRawDb().prepare(`
      UPDATE devices 
      SET status = 'SOLD', version = version + 1 
      WHERE id = ? AND version = ? AND status = 'IN_STOCK'
    `).run(deviceId, expectedVersion);

    if (Number(res.changes) === 0) {
      throw new Error('DEVICE_ALREADY_RESERVED_OR_SOLD');
    }

    // 2. Insert order
    db.getRawDb().prepare(`
      INSERT INTO orders (order_code, partner_id, order_type, status, order_date, total_amount, paid_amount, created_by)
      VALUES (?, ?, 'SALE', 'PAID', '2026-11-14', 18000000, 18000000, ?)
    `).run(orderCode, partnerId, adminId);

    return { success: true };
  }

  it('KT09: Two admins racing for the same device - exactly ONE succeeds, the second fails cleanly without partial data', async () => {
    // Both admins read the device at version 1
    const dev = db.prepare('SELECT id, version, status FROM devices WHERE id = 1').first<{ id: number; version: number; status: string }>();
    expect(dev?.status).toBe('IN_STOCK');
    expect(dev?.version).toBe(1);

    // Admin 1 attempts confirmation
    const res1 = await confirmOrderForDevice(1, 1, 1, 1, 'ORD-ADMIN1-001');
    expect(res1.success).toBe(true);

    // Admin 2 attempts confirmation with stale version 1
    await expect(confirmOrderForDevice(2, 2, 1, 1, 'ORD-ADMIN2-002')).rejects.toThrow('DEVICE_ALREADY_RESERVED_OR_SOLD');

    // Verification:
    // Device is SOLD, version incremented to 2
    const finalDev = db.prepare('SELECT status, version FROM devices WHERE id = 1').first<{ status: string; version: number }>();
    expect(finalDev?.status).toBe('SOLD');
    expect(finalDev?.version).toBe(2);

    // Exactly 1 order exists
    const orders = db.prepare('SELECT order_code, created_by FROM orders').all<{ order_code: string; created_by: number }>();
    expect(orders.results).toHaveLength(1);
    expect(orders.results[0].order_code).toBe('ORD-ADMIN1-001');
    expect(orders.results[0].created_by).toBe(1);
  });
});

