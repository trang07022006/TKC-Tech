import { describe, it, expect } from 'vitest';
import { validateProductionReadiness } from '../../src/domain/config/guard';

describe('Domain: Production Readiness Guard (KT41)', () => {
  it('KT41: Blocks activation if test configurations or missing decisions exist', () => {
    const testConfig = {
      isProductionReady: false,
      storeName: 'TKC Tech',
      storePhone: '0900000000', // Test phone
      storeAddress: '123 Đường Kiểm Thử, TP. Hồ Chí Minh', // Test address
      warrantyPolicyConfirmed: false,
      taxPolicyConfirmed: false,
      dataRetentionDaysConfirmed: false,
    };

    const result = validateProductionReadiness(testConfig);
    expect(result.allowed).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
    expect(result.errors.some((e) => e.includes('CHỈ DÙNG KIỂM THỬ'))).toBe(true);
    expect(result.errors.some((e) => e.includes('hotline'))).toBe(true);
    expect(result.errors.some((e) => e.includes('bảo hành'))).toBe(true);
  });

  it('Allows activation only when all store decisions in CAN_CHOT.md are confirmed', () => {
    const readyConfig = {
      isProductionReady: true,
      storeName: 'TKC Tech',
      storePhone: '0987654321',
      storeAddress: 'Số 45 Đường Thật, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh',
      warrantyPolicyConfirmed: true,
      taxPolicyConfirmed: true,
      dataRetentionDaysConfirmed: true,
    };

    const result = validateProductionReadiness(readyConfig);
    expect(result.allowed).toBe(true);
    expect(result.errors).toHaveLength(0);
  });
});

