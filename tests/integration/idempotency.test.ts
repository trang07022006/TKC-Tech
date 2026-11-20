import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 0 Prototype: Idempotency Key Handling (KT11)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();
    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');
    `);
  });

  // Simulated Web Crypto SHA-256 hash
  async function computeHash(text: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(text);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  async function executeWithIdempotency<T>(
    key: string,
    scope: string,
    userId: number,
    payload: string,
    operation: () => Promise<{ status: number; body: T }>
  ): Promise<{ status: number; body: T; fromCache: boolean }> {
    const requestHash = await computeHash(payload);

    // 1. Check existing record
    const existing = db.prepare(`
      SELECT request_hash, response_status, response_body 
      FROM idempotency_records 
      WHERE idempotency_key = ?
    `).bind(key).first<{ request_hash: string; response_status: number; response_body: string }>();

    if (existing) {
      if (existing.request_hash !== requestHash) {
        throw new Error('409_CONFLICT_PAYLOAD_MISMATCH');
      }
      return {
        status: existing.response_status,
        body: JSON.parse(existing.response_body) as T,
        fromCache: true,
      };
    }

    // 2. Execute new operation
    const result = await operation();

    // 3. Store idempotency record
    db.getRawDb().prepare(`
      INSERT INTO idempotency_records (idempotency_key, scope, user_id, request_hash, response_status, response_body)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(key, scope, userId, requestHash, result.status, JSON.stringify(result.body));

    return {
      status: result.status,
      body: result.body,
      fromCache: false,
    };
  }

  it('KT11: Idempotency replay returns old result; different payload returns 409 Conflict', async () => {
    const key = 'idem-req-uuid-1234';
    const payloadA = JSON.stringify({ deviceId: 1, amount: 5000000 });
    const payloadB = JSON.stringify({ deviceId: 1, amount: 6000000 }); // Different amount

    let executionCount = 0;
    const op = async () => {
      executionCount++;
      return { status: 201, body: { orderId: 999, message: 'Created' } };
    };

    // First call: executes operation
    const res1 = await executeWithIdempotency(key, 'ORDERS', 1, payloadA, op);
    expect(res1.status).toBe(201);
    expect(res1.body.orderId).toBe(999);
    expect(res1.fromCache).toBe(false);
    expect(executionCount).toBe(1);

    // Second call with EXACT SAME key and payload (network retry): returns cached, does NOT re-execute
    const res2 = await executeWithIdempotency(key, 'ORDERS', 1, payloadA, op);
    expect(res2.status).toBe(201);
    expect(res2.body.orderId).toBe(999);
    expect(res2.fromCache).toBe(true);
    expect(executionCount).toBe(1); // Still 1

    // Third call with SAME key but DIFFERENT payload: throws 409 conflict
    await expect(executeWithIdempotency(key, 'ORDERS', 1, payloadB, op)).rejects.toThrow('409_CONFLICT_PAYLOAD_MISMATCH');
  });
});
