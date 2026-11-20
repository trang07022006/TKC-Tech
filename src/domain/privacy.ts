// Customer Personal Data Privacy and Anonymization Logic
// Invariant: Anonymization cleanses personal identifiable information (PII)
// without altering transactional financial, quantity, or cost records.

export interface PartnerPrivacyEvaluation {
  partnerId: number;
  partnerName: string;
  hasActiveWarranty: boolean;
  hasOpenRepair: boolean;
  hasCustodyDevice: boolean;
  hasOutstandingDebtOrDeposit: boolean;
  isEligible: boolean;
  blockReasons: string[];
}

export function evaluateAnonymizationEligibility(params: {
  partnerId: number;
  partnerName: string;
  activeWarrantyCount: number;
  openRepairCount: number;
  custodyDeviceCount: number;
  outstandingDebtAmount: number;
  unsettledDepositAmount: number;
}): PartnerPrivacyEvaluation {
  const blockReasons: string[] = [];

  const hasActiveWarranty = params.activeWarrantyCount > 0;
  if (hasActiveWarranty) {
    blockReasons.push(`Khách hàng còn ${params.activeWarrantyCount} quyền bảo hành đang có hiệu lực`);
  }

  const hasOpenRepair = params.openRepairCount > 0;
  if (hasOpenRepair) {
    blockReasons.push(`Khách hàng còn ${params.openRepairCount} phiếu sửa chữa đang xử lý`);
  }

  const hasCustodyDevice = params.custodyDeviceCount > 0;
  if (hasCustodyDevice) {
    blockReasons.push(`Cửa hàng đang giữ hộ ${params.custodyDeviceCount} thiết bị của khách`);
  }

  const hasOutstandingDebtOrDeposit =
    params.outstandingDebtAmount > 0 || params.unsettledDepositAmount > 0;
  if (hasOutstandingDebtOrDeposit) {
    blockReasons.push('Khách hàng còn công nợ chưa thanh toán hoặc tiền cọc chưa đối soát');
  }

  const isEligible = blockReasons.length === 0;

  return {
    partnerId: params.partnerId,
    partnerName: params.partnerName,
    hasActiveWarranty,
    hasOpenRepair,
    hasCustodyDevice,
    hasOutstandingDebtOrDeposit,
    isEligible,
    blockReasons,
  };
}

export interface AnonymizedPartnerRecord {
  id: number;
  partner_code: string;
  name: string;
  phone: null;
  address: null;
  notes: string;
  is_anonymized: 1;
  anonymized_at: string;
}

export function createAnonymizedPartner(id: number, partnerCode: string, reason: string): AnonymizedPartnerRecord {
  return {
    id,
    partner_code: partnerCode,
    name: `KHÁCH ĐÃ KHỬ NHẬN DẠNG #${id}`,
    phone: null,
    address: null,
    notes: `Đã khử nhận dạng thông tin cá nhân. Lý do: ${reason}`,
    is_anonymized: 1,
    anonymized_at: new Date().toISOString(),
  };
}

