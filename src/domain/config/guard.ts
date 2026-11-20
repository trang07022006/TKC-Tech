// Production Readiness Guard
// Ensures that test configurations labeled 'CHỈ DÙNG KIỂM THỬ' cannot be silently used as real store decisions in production.

export interface StoreProductionConfig {
  isProductionReady: boolean;
  storeName: string;
  storePhone: string;
  storeAddress: string;
  warrantyPolicyConfirmed: boolean;
  taxPolicyConfirmed: boolean;
  dataRetentionDaysConfirmed: boolean;
}

export function validateProductionReadiness(config: StoreProductionConfig): {
  allowed: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (!config.isProductionReady) {
    errors.push('Hệ thống đang ở chế độ CHỈ DÙNG KIỂM THỬ. Cần xác nhận vận hành thật trong cài đặt.');
  }

  if (config.storePhone === '0900000000' || !config.storePhone) {
    errors.push('Số điện thoại hotline cửa hàng chưa được cấu hình số thực tế.');
  }

  if (config.storeAddress.includes('Đường Kiểm Thử') || !config.storeAddress) {
    errors.push('Địa chỉ cửa hàng chưa được cấu hình địa chỉ thực tế.');
  }

  if (!config.warrantyPolicyConfirmed) {
    errors.push('Chính sách thời hạn bảo hành thực tế (CAN_CHOT.md Mục 1 & 2) chưa được chủ cửa hàng chốt.');
  }

  if (!config.taxPolicyConfirmed) {
    errors.push('Quy chế xử lý thuế (CAN_CHOT.md Mục 7) chưa được xác nhận.');
  }

  if (!config.dataRetentionDaysConfirmed) {
    errors.push('Thời hạn lưu trữ dữ liệu cá nhân (CAN_CHOT.md Mục 5) chưa được xác nhận.');
  }

  return {
    allowed: errors.length === 0,
    errors,
  };
}

