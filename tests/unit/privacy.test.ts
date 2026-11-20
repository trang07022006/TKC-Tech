import { describe, it, expect } from 'vitest';
import {
  evaluateAnonymizationEligibility,
  createAnonymizedPartner,
} from '../../src/domain/privacy';

describe('Domain: Customer Privacy & Data Protection (KT33, KT34)', () => {
  it('KT33: Customer with multiple devices - active warranty blocks deletion', () => {
    // Khách có 2 máy, 1 máy hết hạn nhưng 1 máy còn hạn bảo hành
    const evalResult = evaluateAnonymizationEligibility({
      partnerId: 101,
      partnerName: 'Nguyễn Văn A',
      activeWarrantyCount: 1, // Vẫn còn 1 quyền bảo hành
      openRepairCount: 0,
      custodyDeviceCount: 0,
      outstandingDebtAmount: 0,
      unsettledDepositAmount: 0,
    });

    expect(evalResult.isEligible).toBe(false);
    expect(evalResult.blockReasons.length).toBeGreaterThan(0);
    expect(evalResult.blockReasons[0]).toContain('1 quyền bảo hành');
  });

  it('KT33: Open repair ticket or custody device blocks deletion', () => {
    const evalRepair = evaluateAnonymizationEligibility({
      partnerId: 102,
      partnerName: 'Trần Thị B',
      activeWarrantyCount: 0,
      openRepairCount: 1, // Đang sửa máy
      custodyDeviceCount: 0,
      outstandingDebtAmount: 0,
      unsettledDepositAmount: 0,
    });
    expect(evalRepair.isEligible).toBe(false);
    expect(evalRepair.blockReasons[0]).toContain('phiếu sửa chữa');

    const evalCustody = evaluateAnonymizationEligibility({
      partnerId: 103,
      partnerName: 'Lê Văn C',
      activeWarrantyCount: 0,
      openRepairCount: 0,
      custodyDeviceCount: 1, // Đang giữ hộ máy
      outstandingDebtAmount: 0,
      unsettledDepositAmount: 0,
    });
    expect(evalCustody.isEligible).toBe(false);
    expect(evalCustody.blockReasons[0]).toContain('giữ hộ');
  });

  it('KT34: Customer with no active obligations is eligible, PII is masked but ID is preserved', () => {
    const evalResult = evaluateAnonymizationEligibility({
      partnerId: 104,
      partnerName: 'Phạm Minh D',
      activeWarrantyCount: 0,
      openRepairCount: 0,
      custodyDeviceCount: 0,
      outstandingDebtAmount: 0,
      unsettledDepositAmount: 0,
    });

    expect(evalResult.isEligible).toBe(true);
    expect(evalResult.blockReasons).toHaveLength(0);

    const anonymized = createAnonymizedPartner(104, 'KH-00104', 'Yêu cầu của khách sau khi hết mục đích lưu');
    expect(anonymized.id).toBe(104);
    expect(anonymized.partner_code).toBe('KH-00104');
    expect(anonymized.phone).toBeNull();
    expect(anonymized.address).toBeNull();
    expect(anonymized.name).toBe('KHÁCH ĐÃ KHỬ NHẬN DẠNG #104');
    expect(anonymized.is_anonymized).toBe(1);
  });
});

