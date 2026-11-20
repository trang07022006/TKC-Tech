import { describe, it, expect, beforeEach } from 'vitest';
import { createTestDb } from '../helpers/test_db';
import { ReportService } from '../../src/server/services/report_service';
import { D1DatabaseLocal } from '../../src/server/db/d1_adapter';

describe('Phase 6: Month-end Closing, Snapshot & Reopen Procedure (NT21, NT22, KT29)', () => {
  let db: D1DatabaseLocal;
  let reportService: ReportService;

  beforeEach(() => {
    db = createTestDb();
    reportService = new ReportService(db);

    db.getRawDb().exec(`
      INSERT INTO admin_users (id, username, password_salt, password_hash, full_name, status)
      VALUES 
        (1, 'admin1', 's1', 'h1', 'Quản trị viên 1', 'ACTIVE'),
        (2, 'admin2', 's2', 'h2', 'Quản trị viên 2', 'ACTIVE');
    `);
  });

  it('NT21 & NT22 & KT29: Month-end lock creates report snapshot; reopen requires reason and logs audit', async () => {
    // 1. Admin 1 locks period 2026-10 (NT21)
    await reportService.lockAccountingPeriod('2026-10', 1);

    const period = db.prepare('SELECT status, locked_by, report_snapshot_json FROM accounting_periods WHERE period_name = ?')
      .bind('2026-10')
      .first<{ status: string; locked_by: number; report_snapshot_json: string }>();

    expect(period?.status).toBe('LOCKED');
    expect(period?.locked_by).toBe(1);
    expect(period?.report_snapshot_json).toBeDefined();
    const snapshot = JSON.parse(period!.report_snapshot_json);
    expect(snapshot.pnl).toBeDefined();
    expect(snapshot.nxt).toBeDefined();

    // 2. Reopening without reason is rejected
    await expect(reportService.reopenAccountingPeriod('2026-10', 2, '')).rejects.toThrow('MANDATORY_REASON_REQUIRED');
    await expect(reportService.reopenAccountingPeriod('2026-10', 2, 'abc')).rejects.toThrow('MANDATORY_REASON_REQUIRED');

    // 3. Admin 2 reopens period with valid reason (NT22, KT29)
    await reportService.reopenAccountingPeriod('2026-10', 2, 'Bổ sung hóa đơn sửa chữa bỏ quên ngày 31/10');

    const reopenedPeriod = db.prepare('SELECT status, reopened_by, reopen_reason FROM accounting_periods WHERE period_name = ?')
      .bind('2026-10')
      .first<{ status: string; reopened_by: number; reopen_reason: string }>();

    expect(reopenedPeriod?.status).toBe('OPEN');
    expect(reopenedPeriod?.reopened_by).toBe(2);
    expect(reopenedPeriod?.reopen_reason).toBe('Bổ sung hóa đơn sửa chữa bỏ quên ngày 31/10');

    // Verify audit log recorded
    const audit = db.prepare("SELECT action, user_id, new_values FROM audit_logs WHERE action = 'REOPEN_ACCOUNTING_PERIOD'")
      .first<{ action: string; user_id: number; new_values: string }>();

    expect(audit?.user_id).toBe(2);
    expect(audit?.new_values).toContain('Bổ sung hóa đơn sửa chữa bỏ quên ngày 31/10');
  });
});

