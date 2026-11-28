import type { AppDatabase } from '../db/app_database';

/**
 * Asserts that the given business date does not fall within a LOCKED accounting period.
 * INVARIANT 17 (TH30, KT28, NT21): Locked accounting periods block all transaction writes.
 */
export async function assertPeriodUnlocked(db: AppDatabase, dateStr: string): Promise<void> {
  if (!dateStr) return;
  const cleanDate = dateStr.slice(0, 10);
  const periodMonth = cleanDate.slice(0, 7);

  const lockedPeriod = await db
    .prepare(
      `SELECT period_name, status
       FROM accounting_periods
       WHERE ((start_date <= ? AND end_date >= ?) OR period_name = ?)
         AND status = 'LOCKED'
       LIMIT 1`
    )
    .bind(cleanDate, cleanDate, periodMonth)
    .first<{ period_name: string; status: string }>();

  if (lockedPeriod) {
    throw new Error(
      `PERIOD_LOCKED: Kỳ kế toán ${lockedPeriod.period_name} (ngày ${cleanDate}) đã được chốt khóa. Tuyệt đối không cho phép thêm, sửa hoặc xóa giao dịch tài chính/kho trong kỳ đã khóa.`
    );
  }
}
