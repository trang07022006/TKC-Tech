import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 0 Prototype: Accounting Period Locking & Race Condition (KT28)', () => {
  let db: D1DatabaseLocal;

  beforeEach(() => {
    db = createTestDb();
    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE');

      -- Period 2026-10 is LOCKED
      INSERT INTO accounting_periods (period_name, start_date, end_date, status, locked_by, locked_at)
      VALUES ('2026-10', '2026-10-01', '2026-10-31', 'LOCKED', 1, '2026-10-31T23:59:59+07:00');

      -- Period 2026-11 is OPEN
      INSERT INTO accounting_periods (period_name, start_date, end_date, status)
      VALUES ('2026-11', '2026-11-01', '2026-11-30', 'OPEN');
    `);
  });

  function validatePeriodNotLocked(dateStr: string) {
    const periodName = dateStr.substring(0, 7); // YYYY-MM
    const period = db.prepare('SELECT status FROM accounting_periods WHERE period_name = ?')
      .bind(periodName)
      .first<{ status: string }>();
    if (period && period.status === 'LOCKED') {
      throw new Error(`PERIOD_LOCKED: Kỳ kế toán ${periodName} đã chốt khóa. Không thể ghi nhận giao dịch.`);
    }
  }

  it('KT28: Reject any transaction trying to backdate into a locked period', () => {
    // Attempting to post transaction into locked period 2026-10
    expect(() => validatePeriodNotLocked('2026-10-25')).toThrow('PERIOD_LOCKED');

    // Posting into open period 2026-11 succeeds
    expect(() => validatePeriodNotLocked('2026-11-14')).not.toThrow();
  });
});
