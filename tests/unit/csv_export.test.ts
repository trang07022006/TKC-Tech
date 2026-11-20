import { describe, it, expect } from 'vitest';
import { sanitizeCsvField, exportToCsv } from '../../src/server/utils/csv_export';

describe('Phase 7: CSV Sanitization & Anti-Formula Injection (KT38, TH34)', () => {
  it('KT38: Escapes formula triggers (=, +, -, @) to prevent malicious execution in Excel/Sheets', () => {
    expect(sanitizeCsvField('=1+1')).toBe("'=1+1");
    expect(sanitizeCsvField('+cmd|calc')).toBe("'+cmd|calc");
    expect(sanitizeCsvField('-500000')).toBe("'-500000");
    expect(sanitizeCsvField('@import')).toBe("'@import");
  });

  it('KT38: Preserves string format and leading zero on phone numbers', () => {
    const phone = '0988776655';
    const sanitized = sanitizeCsvField(phone);
    expect(sanitized).toBe('0988776655');
  });

  it('exportToCsv produces compliant CSV output', () => {
    const data = [
      { code: 'DEV-01', name: 'iPhone 13, 128GB', phone: '0912345678', note: '=SUM(A1:A10)' },
    ];
    const headers = [
      { key: 'code' as const, label: 'Mã máy' },
      { key: 'name' as const, label: 'Tên máy' },
      { key: 'phone' as const, label: 'Số ĐT' },
      { key: 'note' as const, label: 'Ghi chú' },
    ];

    const csv = exportToCsv(headers, data);
    expect(csv).toContain('Mã máy,Tên máy,Số ĐT,Ghi chú');
    expect(csv).toContain('"iPhone 13, 128GB"'); // Wrapped in quotes due to comma
    expect(csv).toContain("'=SUM(A1:A10)"); // Neutralized
  });
});

