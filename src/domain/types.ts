// Domain types for TKC Tech

export type UserStatus = 'ACTIVE' | 'LOCKED';

export interface AdminUser {
  id: number;
  username: string;
  password_salt: string;
  password_hash: string;
  full_name: string;
  status: UserStatus;
  credential_version?: number;
  created_at: string;
  updated_at: string;
}

export interface AdminSession {
  id: number;
  token_hash: string;
  user_id: number;
  credential_version?: number;
  expires_at: string;
  revoked_at?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
}

export type Ownership = 'STORE' | 'CUSTOMER' | 'CONTRACTOR';
export type DeviceLocation = 'COUNTER' | 'MAIN_STORE' | 'CONTRACTOR' | 'SUPPLIER' | 'RETURNED_CUSTOMER';
export type DeviceStatus = 'IN_STOCK' | 'RESERVED' | 'SOLD' | 'UNDER_REPAIR' | 'WARRANTY_HOLD' | 'RETURNED_TO_CUSTOMER';
export type AppearanceGrade = 'NEW_SEAL' | '99%' | '95%' | 'FAULTY';

export interface Device {
  id: number;
  device_code: string;
  brand: string;
  model_name: string;
  imei1?: string | null;
  imei2?: string | null;
  serial?: string | null;
  color?: string | null;
  capacity?: string | null;
  appearance_grade: AppearanceGrade;
  ownership: Ownership;
  current_location: DeviceLocation;
  status: DeviceStatus;
  unit_cost: number;
  version: number;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export type VoucherType =
  | 'IN_PURCHASE'
  | 'IN_CUSTOMER_RETURN'
  | 'IN_UNUSED_PART'
  | 'IN_OPENING'
  | 'OUT_SALE'
  | 'OUT_REPAIR'
  | 'OUT_WARRANTY'
  | 'OUT_SUPPLIER_RETURN'
  | 'OUT_DAMAGED'
  | 'ADJUST_STOCK'
  | 'TRANSFER_LOCATION';

export type VoucherStatus = 'DRAFT' | 'CONFIRMED' | 'CANCELLED';

export type OrderType = 'SALE' | 'RETURN' | 'EXCHANGE' | 'TRADE_IN';
export type OrderStatus = 'DRAFT' | 'DEPOSITED' | 'PAID' | 'DELIVERED' | 'CANCELLED' | 'RETURNED';

export type RepairStatus =
  | 'RECEIVED'
  | 'CHECKING'
  | 'WAITING_QUOTE_APPROVAL'
  | 'WAITING_PARTS'
  | 'REPAIRING'
  | 'SENT_OUT'
  | 'CHECKING_RESULT'
  | 'WAITING_CUSTOMER_PICKUP'
  | 'DELIVERED'
  | 'CANCELLED_CANNOT_REPAIR';

export type WarrantyEntitlementStatus = 'ACTIVE' | 'SUSPENDED' | 'EXTENDED' | 'REPLACED' | 'EXPIRED' | 'REVOKED';

export type CashTransactionType =
  | 'IN_SALE'
  | 'IN_REPAIR'
  | 'IN_DEBT_COLLECTION'
  | 'IN_DEPOSIT'
  | 'IN_CAPITAL'
  | 'OUT_PURCHASE'
  | 'OUT_REPAIR_PARTS'
  | 'OUT_CONTRACTOR'
  | 'OUT_OPERATING'
  | 'OUT_REFUND'
  | 'OUT_WITHDRAWAL'
  | 'TRANSFER_INTERNAL';

export type DebtType = 'RECEIVABLE' | 'PAYABLE';
export type PeriodStatus = 'OPEN' | 'LOCKING' | 'LOCKED';

