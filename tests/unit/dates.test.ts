import { describe, it, expect } from 'vitest';
import {
  addWarrantyMonths,
  getPeriodBounds,
  formatVietnamDate,
  parseVietnamDate,
} from '../../src/domain/dates';

describe('Domain: Date, Timezone & Warranty Calculation (KT21, KT37)', () => {
  it('KT21: Warranty calculation with leap year and end-of-month capping', () => {
    // 31/01/2024 (leap year) + 1 month -> 29/02/2024
    expect(addWarrantyMonths('2024-01-31', 1)).toBe('2024-02-29');

    // 31/01/2025 (non-leap year) + 1 month -> 28/02/2025
    expect(addWarrantyMonths('2025-01-31', 1)).toBe('2025-02-28');

    // 29/02/2024 + 12 months (1 year) -> 28/02/2025
    expect(addWarrantyMonths('2024-02-29', 12)).toBe('2025-02-28');

    // 31/03/2026 + 1 month -> 30/04/2026 (April has 30 days)
    expect(addWarrantyMonths('2026-03-31', 1)).toBe('2026-04-30');

    // Standard 6-month warranty: 15/05/2026 -> 15/11/2026
    expect(addWarrantyMonths('2026-05-15', 6)).toBe('2026-11-15');
  });

  it('KT37: Accounting period boundaries in Vietnam Time (00:00 to 23:59)', () => {
    const boundsNov2026 = getPeriodBounds('2026-11');
    expect(boundsNov2026.startDate).toBe('2026-11-01');
    expect(boundsNov2026.endDate).toBe('2026-11-30');
    expect(boundsNov2026.startISO).toBe('2026-11-01T00:00:00+07:00');
    expect(boundsNov2026.endISO).toBe('2026-11-30T23:59:59.999+07:00');

    const boundsFebLeap = getPeriodBounds('2024-02');
    expect(boundsFebLeap.endDate).toBe('2024-02-29');

    const boundsFebNonLeap = getPeriodBounds('2026-02');
    expect(boundsFebNonLeap.endDate).toBe('2026-02-28');
  });

  it('parseVietnamDate and formatVietnamDate format to dd/mm/yyyy', () => {
    const d = parseVietnamDate('2026-11-14');
    const formatted = formatVietnamDate(d);
    expect(formatted).toBe('14/11/2026');
  });
});

