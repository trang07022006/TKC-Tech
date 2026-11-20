/**
 * Centralized API Client for TKC Tech Frontend
 * Connects directly to the backend REST API endpoints with authentication,
 * error handling (RFC 9457 Problem Details & Vietnamese messages), and typed helpers.
 */

const BASE_ADMIN = '/api/v1/admin';

export interface ApiError {
  status?: number;
  title?: string;
  detail?: string;
  error?: string;
  message?: string;
}

export function getToken(): string | null {
  return localStorage.getItem('tkc_token');
}

export function setToken(token: string) {
  localStorage.setItem('tkc_token', token);
}

export function clearAuth() {
  localStorage.removeItem('tkc_token');
  localStorage.removeItem('tkc_user');
}

export function getCurrentUser() {
  const saved = localStorage.getItem('tkc_user');
  if (!saved) return null;
  try {
    return JSON.parse(saved);
  } catch {
    return null;
  }
}

/**
 * Core authenticated fetch function.
 * Never auto-authenticates or bundles demo credentials (F01).
 */
export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const method = (options.method || 'GET').toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) && !headers['Idempotency-Key']) {
    headers['Idempotency-Key'] = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  let data: any = null;
  if (contentType.includes('application/json')) {
    data = await res.json();
  } else {
    data = await res.text();
  }

  if (!res.ok) {
    const errorMsg =
      data?.detail || data?.error || data?.message || `Lỗi hệ thống (${res.status})`;
    const err = new Error(errorMsg) as Error & { status: number; raw: any };
    err.status = res.status;
    err.raw = data;
    throw err;
  }

  return data as T;
}

export const authApi = {
  login: (username: string, password: string) =>
    apiFetch<{ token: string; user: { id: number; username: string; full_name: string; status: string } }>(
      '/api/auth/login',
      { method: 'POST', body: JSON.stringify({ username, password }) }
    ),
  logout: () =>
    apiFetch<{ success: boolean; message: string }>('/api/auth/logout', { method: 'POST' }),
  me: () =>
    apiFetch<{ user: { id: number; username: string; full_name: string; status: string } }>('/api/auth/me'),
};

// ----------------------------------------------------
// Specific Domain API Services
// ----------------------------------------------------

export const salesApi = {
  getOrders: () => apiFetch<{ success: boolean; count: number; orders: any[] }>(`${BASE_ADMIN}/orders`),
  createOrder: (payload: {
    customer_id: number;
    order_type: 'SALE' | 'DEPOSIT';
    deliver_immediately?: boolean;
    deposit_amount?: number;
    lines: Array<{
      item_id?: number;
      device_id?: number;
      quantity: number;
      unit_price: number;
      warranty_months?: number;
    }>;
    payment_method: 'CASH' | 'BANK_TRANSFER' | 'SPLIT';
    cash_amount?: number;
    bank_amount?: number;
    bank_code?: string;
  }) =>
    apiFetch<{ success: boolean; order_id: number; order_code: string; status: string }>(
      `${BASE_ADMIN}/orders`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  deliverOrder: (
    orderId: number,
    payload: {
      payment_method: 'CASH' | 'BANK_TRANSFER' | 'SPLIT';
      cash_amount?: number;
      bank_amount?: number;
      bank_code?: string;
    }
  ) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/orders/${orderId}/deliver`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  tradeIn: (payload: {
    customer_id: number;
    new_device_id: number;
    sale_price: number;
    old_device: {
      brand: string;
      model_name: string;
      imei: string;
      trade_in_value: number;
      condition_notes?: string;
    };
    payment_method: 'CASH' | 'BANK_TRANSFER' | 'SPLIT';
    customer_cash_payment?: number;
    customer_bank_payment?: number;
    warranty_months?: number;
  }) =>
    apiFetch<{ success: boolean; order_id: number; order_code: string }>(
      `${BASE_ADMIN}/orders/trade-in`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  cancelDeposit: (orderId: number, payload: { action: 'FORFEIT' | 'REFUND'; refund_amount?: number }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/orders/${orderId}/cancel-deposit`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  returnOrder: (
    orderId: number,
    payload?: {
      reason?: string;
      refund_account_id?: number;
      refund_amount?: number;
      payment_method?: 'CASH' | 'BANK_TRANSFER';
      restock_location?: 'MAIN_STORE' | 'COUNTER';
      restock_status?: 'IN_STOCK' | 'FAULTY';
    }
  ) =>
    apiFetch<{ success: boolean; message: string; voucherCode: string }>(
      `${BASE_ADMIN}/orders/${orderId}/return`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    ),
};

export const inventoryApi = {
  getDevices: (query?: { status?: string; ownership?: string; location?: string }) => {
    const params = new URLSearchParams();
    if (query?.status) params.append('status', query.status);
    if (query?.ownership) params.append('ownership', query.ownership);
    if (query?.location) params.append('location', query.location);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ success: boolean; count: number; devices: any[] }>(`${BASE_ADMIN}/inventory/devices${qs}`);
  },
  getItems: (query?: { category_id?: number; search?: string }) => {
    const params = new URLSearchParams();
    if (query?.category_id) params.append('category_id', String(query.category_id));
    if (query?.search) params.append('search', query.search);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ success: boolean; count: number; items: any[] }>(`${BASE_ADMIN}/inventory/items${qs}`);
  },
  getLedger: (limit = 100) =>
    apiFetch<{ success: boolean; count: number; ledger: any[] }>(`${BASE_ADMIN}/inventory/ledger?limit=${limit}`),
  recordPurchase: (payload: {
    supplier_id: number;
    receipt_date: string;
    total_amount: number;
    paid_amount: number;
    payment_method: 'CASH' | 'BANK_TRANSFER' | 'DEBT';
    items: Array<{
      item_id: number;
      quantity: number;
      unit_cost: number;
    }>;
  }) =>
    apiFetch<{ success: boolean; receipt_id: number; receipt_code: string }>(
      `${BASE_ADMIN}/inventory/purchase`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  returnSupplier: (payload: {
    supplier_id: number;
    return_date: string;
    item_id: number;
    quantity: number;
    unit_cost: number;
    refund_method: 'CASH' | 'BANK_TRANSFER' | 'REDUCE_DEBT';
    reason: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/inventory/return-supplier`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  transferLocation: (payload: {
    transfer_date: string;
    from_location: 'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR';
    to_location: 'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR';
    item_id?: number;
    device_id?: number;
    quantity?: number;
    reason?: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/inventory/transfer`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  auditAdjust: (payload: {
    audit_date: string;
    item_id: number;
    system_qty: number;
    actual_qty: number;
    reason: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/inventory/audit-adjust`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};

export const repairApi = {
  getTickets: () => apiFetch<{ success: boolean; count: number; tickets: any[] }>(`${BASE_ADMIN}/repairs`),
  getTicket: (id: number) => apiFetch<{ success: boolean; ticket: any }>(`${BASE_ADMIN}/repairs/${id}`),
  createTicket: (payload: {
    customer_id: number;
    contact_phone?: string;
    brand: string;
    model_name: string;
    imei?: string;
    serial_number?: string;
    passcode?: string;
    physical_condition?: string;
    reported_fault: string;
    estimated_completion_date?: string;
  }) =>
    apiFetch<{ success: boolean; ticket_id: number; ticket_code: string; tracking_token: string }>(
      `${BASE_ADMIN}/repairs`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  createQuote: (payload: {
    ticket_id: number;
    quote_total: number;
    lines: Array<{
      item_id?: number;
      service_name: string;
      quantity: number;
      unit_price: number;
      warranty_months?: number;
    }>;
  }) =>
    apiFetch<{ success: boolean; version: number }>(
      `${BASE_ADMIN}/repairs/${payload.ticket_id}/quotes`,
      {
        method: 'POST',
        body: JSON.stringify({
          estimated_fee: payload.quote_total,
          items_detail: payload.lines,
        }),
      }
    ),
  approveQuote: (ticketId: number, version: number, payload: { channel: 'ZALO' | 'CALL' | 'IN_PERSON'; note?: string }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/repairs/${ticketId}/quotes/${version}/approve`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  issueParts: (payload: {
    ticket_id: number;
    item_id: number;
    quantity: number;
    unit_cost?: number;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/repairs/${payload.ticket_id}/parts`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  returnParts: (payload: {
    ticket_id: number;
    used_part_id?: number;
    item_id?: number;
    return_qty?: number;
    quantity?: number;
    condition?: 'NEW' | 'FAULTY';
    reason?: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/repairs/${payload.ticket_id}/return-parts`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  deliverRepair: (
    ticketId: number,
    payload: {
      final_amount: number;
      payment_method: 'CASH' | 'BANK_TRANSFER' | 'SPLIT';
      cash_amount?: number;
      bank_amount?: number;
      warranty_months?: number;
    }
  ) =>
    apiFetch<{ success: boolean; message: string; entitlement_code?: string; tracking_token?: string }>(
      `${BASE_ADMIN}/repairs/${ticketId}/deliver`,
      { method: 'POST', body: JSON.stringify({ collected_fee: payload.final_amount, ...payload }) }
    ),
  cancelRepair: (ticketId: number, reason: string) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/repairs/${ticketId}/cancel`,
      { method: 'POST', body: JSON.stringify({ ticket_id: ticketId, reason }) }
    ),
  recordContactLog: (
    ticketId: number,
    payload: {
      channel?: 'ZALO' | 'PHONE' | 'DIRECT';
      contact_type?: 'INTAKE' | 'QUOTE' | 'READY' | 'REMINDER';
      contact_result?: 'CONNECTED' | 'UNREACHABLE' | 'DECLINED';
      notes?: string;
    }
  ) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/repairs/${ticketId}/contact-log`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getContactLogs: (ticketId: number) =>
    apiFetch<{ success: boolean; count: number; logs: any[] }>(
      `${BASE_ADMIN}/repairs/${ticketId}/contact-logs`
    ),
};

export const warrantyApi = {
  getEntitlements: (query?: { search?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (query?.search) params.append('search', query.search);
    if (query?.status) params.append('status', query.status);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ success: boolean; count: number; entitlements: any[] }>(`${BASE_ADMIN}/warranties/entitlements${qs}`);
  },
  getClaims: () => apiFetch<{ success: boolean; count: number; claims: any[] }>(`${BASE_ADMIN}/warranties/claims`),
  createClaim: (payload: {
    entitlement_id: number;
    received_date: string;
    reported_fault: string;
    contact_phone?: string;
  }) =>
    apiFetch<{ success: boolean; claim_id: number; claim_code: string; tracking_token: string }>(
      `${BASE_ADMIN}/warranties/claims`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  updateClaim: (
    claimId: number,
    payload: {
      notes?: string;
      resolution_notes?: string;
      verified_fault?: string;
      status?: 'CHECKING' | 'PROCESSING' | 'WAITING_CUSTOMER' | 'COMPLETED' | 'REJECTED';
    }
  ) =>
    apiFetch<{ success: boolean; claim: any; message: string }>(
      `${BASE_ADMIN}/warranties/claims/${claimId}`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),
  resolvePart: (
    claimId: number,
    payload: {
      item_id: number;
      quantity: number;
      resolution_notes: string;
      warranty_extension_days?: number;
    }
  ) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/warranties/claims/${claimId}/resolve-part`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  resolveDevice: (
    claimId: number,
    payload: {
      new_device_id: number;
      resolution_notes: string;
    }
  ) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/warranties/claims/${claimId}/resolve-device`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};

export const financeApi = {
  getAccounts: () => apiFetch<{ success: boolean; count: number; accounts: any[] }>(`${BASE_ADMIN}/finance/accounts`),
  getTransactions: (limit = 100) =>
    apiFetch<{ success: boolean; count: number; transactions: any[] }>(`${BASE_ADMIN}/finance/transactions?limit=${limit}`),
  transferFunds: (payload: {
    from_account_id: number;
    to_account_id: number;
    amount: number;
    notes?: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/finance/transfer`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getDebts: () => apiFetch<{ success: boolean; count: number; debts: any[] }>(`${BASE_ADMIN}/finance/debts`),
  collectDebt: (payload: {
    partner_id: number;
    amount: number;
    debt_type: 'RECEIVABLE' | 'PAYABLE';
    account_id: number;
    notes?: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/finance/debts/collect`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  getPnL: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ success: boolean; pnl: any }>(`${BASE_ADMIN}/finance/pnl${qs}`);
  },
  getNXT: (startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ success: boolean; nxt: { items: any[]; devices: any[] } }>(`${BASE_ADMIN}/finance/nxt${qs}`);
  },
  getPeriods: () => apiFetch<{ success: boolean; count: number; periods: any[] }>(`${BASE_ADMIN}/finance/periods`),
  lockPeriod: (payload: { period_name: string; start_date: string; end_date: string }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/finance/periods/lock`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  reopenPeriod: (payload: { period_id: number; reason: string }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/finance/periods/reopen`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};

export const partnersApi = {
  getPartners: (query?: { is_customer?: number; is_supplier?: number; is_contractor?: number }) => {
    const params = new URLSearchParams();
    if (query?.is_customer !== undefined) params.append('is_customer', String(query.is_customer));
    if (query?.is_supplier !== undefined) params.append('is_supplier', String(query.is_supplier));
    if (query?.is_contractor !== undefined) params.append('is_contractor', String(query.is_contractor));
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiFetch<{ success: boolean; count: number; partners: any[] }>(`${BASE_ADMIN}/partners${qs}`);
  },
  createPartner: (payload: {
    partner_name: string;
    phone?: string;
    address?: string;
    is_customer: boolean;
    is_supplier: boolean;
    is_contractor: boolean;
    notes?: string;
  }) =>
    apiFetch<{ success: boolean; partner_id: number; partner_code: string }>(
      `${BASE_ADMIN}/partners`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
};

export const settingsApi = {
  getStore: () => apiFetch<{ success: boolean; store: any }>(`${BASE_ADMIN}/settings/store`),
  updateStore: (payload: {
    name: string;
    tagline: string;
    phone: string;
    address: string;
    bank_name: string;
    bank_account_no: string;
    bank_account_name: string;
    vat_policy_notes?: string;
  }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/settings/store`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),
  getAdmins: () => apiFetch<{ success: boolean; count: number; admins: any[] }>(`${BASE_ADMIN}/settings/admins`),
  lockAdmin: (id: number) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/settings/admins/${id}/lock`,
      { method: 'POST' }
    ),
  unlockAdmin: (id: number) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/settings/admins/${id}/unlock`,
      { method: 'POST' }
    ),
  changePassword: (payload: { old_password?: string; new_password?: string; newPassword?: string }) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/settings/change-password`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  exportBackup: () => apiFetch<{ success: boolean; schema_version: number; timestamp: string; tables: Record<string, any[]> }>(`${BASE_ADMIN}/settings/backup/export`),
  runBackupDrill: () =>
    apiFetch<{
      success: boolean;
      status: string;
      tested_at: string;
      exported_tables: number;
      restored_tables: number;
      row_parity_verified: boolean;
      anonymized_pii_preserved: boolean;
      total_rows: number;
      details: string;
    }>(`${BASE_ADMIN}/settings/backup/drill`, { method: 'POST' }),
  checkPrivacy: (query: string) =>
    apiFetch<{ eligible: boolean; customerName: string; phone: string; customerId: number; reasons: string[] }>(
      `${BASE_ADMIN}/settings/privacy/check`,
      { method: 'POST', body: JSON.stringify({ query }) }
    ),
  anonymizeCustomer: (customerId: number, reason: string) =>
    apiFetch<{ success: boolean; message: string }>(
      `${BASE_ADMIN}/settings/privacy/anonymize`,
      { method: 'POST', body: JSON.stringify({ partner_id: customerId, reason }) }
    ),
  getAuditLogs: (limit = 50) =>
    apiFetch<{ success: boolean; count: number; logs: any[] }>(`${BASE_ADMIN}/settings/audit-logs?limit=${limit}`),
};
