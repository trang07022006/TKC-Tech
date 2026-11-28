// Date and Timezone domain utilities for Asia/Ho_Chi_Minh (UTC+7)
// Invariant: Business dates, period boundaries (00:00 - 23:59), and warranty terms are calculated in Vietnam Time.

export const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const VIETNAM_OFFSET_HOURS = 7;

/**
 * Returns today's date in Vietnam Time as YYYY-MM-DD
 */
export function getVietnamTodayStr(now: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: VIETNAM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(now);
}

/**
 * Calculates milliseconds until the next 00:00:05 in Vietnam Time (UTC+7).
 * Used by daily background jobs that must trigger right after 00:00 Vietnam midnight.
 */
export function msUntilNextVietnamMidnight(now: Date = new Date(), bufferSeconds = 5): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const vnShiftedMs = now.getTime() + VIETNAM_OFFSET_HOURS * 3600 * 1000;
  const elapsedTodayMs = ((vnShiftedMs % dayMs) + dayMs) % dayMs;
  return dayMs - elapsedTodayMs + Math.max(0, bufferSeconds) * 1000;
}

/**
 * Returns current timestamp in Vietnam Time as ISO string with +07:00
 */
export function getVietnamNowISO(): string {
  const now = new Date();
  const utcTime = now.getTime() + now.getTimezoneOffset() * 60000;
  const vnTime = new Date(utcTime + VIETNAM_OFFSET_HOURS * 3600000);
  return vnTime.toISOString().replace('Z', '+07:00');
}

/**
 * Parses YYYY-MM-DD string into Vietnam Date object at 00:00:00
 */
export function parseVietnamDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  if (!year || !month || !day) {
    throw new Error(`Invalid date format: ${dateStr}. Expected YYYY-MM-DD`);
  }
  return new Date(Date.UTC(year, month - 1, day, -VIETNAM_OFFSET_HOURS, 0, 0, 0));
}

/**
 * Formats a Date or ISO string to dd/mm/yyyy in Vietnam time
 */
export function formatVietnamDate(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VIETNAM_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
}

/**
 * Calculates warranty expiration date by adding months to start date.
 * Accurately handles end-of-month, leap years, and preserves calendar date boundary.
 * Example: 31/01 + 1 month -> 28/02 (or 29/02 in leap year).
 */
export function addWarrantyMonths(startDateStr: string, months: number): string {
  const [yearStr, monthStr, dayStr] = startDateStr.split('-');
  let year = parseInt(yearStr, 10);
  let month = parseInt(monthStr, 10); // 1-12
  const day = parseInt(dayStr, 10);

  month += months;
  while (month > 12) {
    month -= 12;
    year += 1;
  }
  while (month < 1) {
    month += 12;
    year -= 1;
  }

  // Days in target month
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const maxDay = daysInMonth[month];
  const targetDay = Math.min(day, maxDay);

  const yStr = String(year).padStart(4, '0');
  const mStr = String(month).padStart(2, '0');
  const dStr = String(targetDay).padStart(2, '0');
  return `${yStr}-${mStr}-${dStr}`;
}

export interface PeriodBounds {
  periodName: string; // YYYY-MM
  startDate: string;  // YYYY-MM-01
  endDate: string;    // YYYY-MM-lastDay
  startISO: string;
  endISO: string;
}

/**
 * Gets exact start and end boundaries for an accounting period YYYY-MM in Vietnam time
 */
export function getPeriodBounds(periodName: string): PeriodBounds {
  const [yearStr, monthStr] = periodName.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);

  if (!year || !month || month < 1 || month > 12) {
    throw new Error(`Invalid period name: ${periodName}. Expected YYYY-MM`);
  }

  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [0, 31, isLeap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const lastDay = daysInMonth[month];

  const startDate = `${periodName}-01`;
  const endDate = `${periodName}-${String(lastDay).padStart(2, '0')}`;
  const startISO = `${startDate}T00:00:00+07:00`;
  const endISO = `${endDate}T23:59:59.999+07:00`;

  return {
    periodName,
    startDate,
    endDate,
    startISO,
    endISO,
  };
}

