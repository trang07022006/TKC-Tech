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

let inMemoryCsrfToken: string | null = null;

// Client-side GET request deduplication & short TTL cache (invalidated immediately on any write/logout)
const CLIENT_GET_CACHE_TTL_MS = 5_000;
const MAX_CLIENT_CACHE_ENTRIES = 128;
const clientGetCache = new Map<string, { data: unknown; expiresAt: number }>();
const inFlightGetRequests = new Map<string, Promise<unknown>>();

export function invalidateClientQueryCache() {
  clientGetCache.clear();
  inFlightGetRequests.clear();
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

export function setCsrfToken(csrfToken: string | null) {
  inMemoryCsrfToken = csrfToken || null;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem('tkc_token');
  } catch {
    return null;
  }
}

export function clearAuth() {
  inMemoryCsrfToken = null;
  invalidateClientQueryCache();
  try {
    localStorage.removeItem('tkc_token');
    localStorage.removeItem('tkc_user');
  } catch {
    // Ignore storage error
  }
}

export function getCurrentUser() {
  try {
    const saved = localStorage.getItem('tkc_user');
    if (!saved) return null;
    return JSON.parse(saved);
  } catch {
    return null;
  }
}

/**
 * Core authenticated fetch function.
 * Browser sessions authenticate via HttpOnly SameSite=Strict cookie + in-memory X-CSRF-Token
 * (no session token stored in localStorage). Legacy Bearer header is attached only if an automated
 * test harness explicitly populates tkc_token.
 */
export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const method = (options.method || 'GET').toUpperCase();
  const isCacheableGet =
    method === 'GET' &&
    !options.signal &&
    !path.startsWith('/api/auth/') &&
    !path.includes('/backup/');

  if (isCacheableGet) {
    const cached = clientGetCache.get(path);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data as T;
    }
    const existingFlight = inFlightGetRequests.get(path);
    if (existingFlight) {
      return existingFlight as Promise<T>;
    }
  } else if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    invalidateClientQueryCache();
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    if (inMemoryCsrfToken && !headers['X-CSRF-Token']) {
      headers['X-CSRF-Token'] = inMemoryCsrfToken;
    }
    if (!headers['Idempotency-Key']) {
      headers['Idempotency-Key'] = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
  }

  const executeFetch = async (): Promise<T> => {
    const res = await fetch(path, {
      ...options,
      credentials: 'same-origin',
      headers,
    });

    const contentType = res.headers.get('content-type') || '';
    let data: any = null;
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const rawText = await res.text();
      if (path.startsWith('/api') && rawText.trim().startsWith('<')) {
        const htmlErr = new Error(
          `Máy chủ API không phản hồi định dạng JSON (HTTP ${res.status}). Vui lòng kiểm tra dịch vụ Node backend đang chạy cùng tên miền.`
        ) as Error & { status: number; raw: any };
        htmlErr.status = res.status || 502;
        htmlErr.raw = rawText;
        throw htmlErr;
      }
      data = rawText;
    }

    if (!res.ok) {
      const errorMsg =
        data?.detail || data?.error || data?.message || `Lỗi hệ thống (${res.status})`;
      const err = new Error(errorMsg) as Error & { status: number; raw: any };
      err.status = res.status;
      err.raw = data;
      throw err;
    }

    if (isCacheableGet) {
      if (clientGetCache.size >= MAX_CLIENT_CACHE_ENTRIES) {
        const oldestKey = clientGetCache.keys().next().value;
        if (oldestKey !== undefined) clientGetCache.delete(oldestKey);
      }
      clientGetCache.set(path, { data, expiresAt: Date.now() + CLIENT_GET_CACHE_TTL_MS });
    }

    return data as T;
  };

  if (!isCacheableGet) {
    return executeFetch();
  }

  const promise = executeFetch().finally(() => {
    inFlightGetRequests.delete(path);
  });
  inFlightGetRequests.set(path, promise);
  return promise;
}

export const publicApi = {
  getStoreInfo: () =>
    apiFetch<{
      success: boolean;
      store: { name: string; tagline: string; phone: string; address: string };
    }>('/api/public/store-info'),
};

export const authApi = {
  login: (username: string, password: string) =>
    apiFetch<{
      token: string;
      csrfToken?: string;
      user: { id: number; username: string; full_name: string; status: string };
    }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  logout: () =>
    apiFetch<{ success: boolean; message: string }>('/api/auth/logout', { method: 'POST' }),
  me: () =>
    apiFetch<{
      csrfToken?: string;
      user: { id: number; username: string; full_name: string; status: string };
    }>('/api/auth/me'),
};

// ----------------------------------------------------
// Specific Domain API Services
// ----------------------------------------------------

export interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage?: boolean;
  hasPrevPage?: boolean;
  summary?: any;
}

function buildQuery(paramsObj?: Record<string, string | number | undefined | null>): string {
  if (!paramsObj) return '';
  const params = new URLSearchParams();
  for (const [key, val] of Object.entries(paramsObj)) {
    if (val !== undefined && val !== null && val !== '') {
      params.append(key, String(val));
    }
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

export const salesApi = {
  getOrders: (query?: { page?: number; limit?: number; status?: string; search?: string }) =>
    apiFetch<{ success: boolean; count: number; orders: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/orders${buildQuery({ page: query?.page ?? 1, limit: query?.limit ?? 10, status: query?.status, search: query?.search })}`
    ),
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
  getDevices: (query?: {
    page?: number;
    limit?: number;
    status?: string;
    ownership?: string;
    location?: string;
    search?: string;
  }) =>
    apiFetch<{ success: boolean; count: number; devices: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/inventory/devices${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        status: query?.status,
        ownership: query?.ownership,
        location: query?.location,
        search: query?.search,
      })}`
    ),
  getItems: (query?: { page?: number; limit?: number; category_id?: number; search?: string }) =>
    apiFetch<{ success: boolean; count: number; items: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/inventory/items${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        category_id: query?.category_id,
        search: query?.search,
      })}`
    ),
  getLedger: (page = 1, limit = 10) =>
    apiFetch<{ success: boolean; count: number; ledger: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/inventory/ledger${buildQuery({ page, limit })}`
    ),
  recordPurchase: (payload: {
    supplier_id: number;
    receipt_date: string;
    total_amount: number;
    paid_amount: number;
    payment_method: 'CASH' | 'BANK_TRANSFER' | 'DEBT';
    devices?: Array<{
      device_code?: string;
      brand: string;
      model_name: string;
      imei1?: string;
      imei2?: string;
      color?: string;
      capacity?: string;
      notes?: string;
      purchase_price: number;
      appearance_grade?: 'NEW_SEAL' | '99%' | '95%' | 'FAULTY';
    }>;
    items?: Array<{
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
  getTickets: (query?: { page?: number; limit?: number; status?: string; search?: string }) =>
    apiFetch<{ success: boolean; count: number; tickets: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/repairs${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        status: query?.status,
        search: query?.search,
      })}`
    ),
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
  getContactLogs: (ticketId: number, page = 1, limit = 10) =>
    apiFetch<{ success: boolean; count: number; logs: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/repairs/${ticketId}/contact-logs${buildQuery({ page, limit })}`
    ),
};

export const warrantyApi = {
  getEntitlements: (query?: { page?: number; limit?: number; search?: string; status?: string }) =>
    apiFetch<{ success: boolean; count: number; entitlements: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/warranties/entitlements${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        search: query?.search,
        status: query?.status,
      })}`
    ),
  getClaims: (query?: { page?: number; limit?: number; search?: string; status?: string; tab?: string }) =>
    apiFetch<{ success: boolean; count: number; claims: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/warranties/claims${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        search: query?.search,
        status: query?.status,
        tab: query?.tab,
      })}`
    ),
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
  getTransactions: (queryOrLimit?: { page?: number; limit?: number; search?: string } | number) => {
    const query =
      typeof queryOrLimit === 'number'
        ? { page: 1, limit: queryOrLimit }
        : { page: queryOrLimit?.page ?? 1, limit: queryOrLimit?.limit ?? 10, search: queryOrLimit?.search };
    return apiFetch<{ success: boolean; count: number; transactions: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/finance/transactions${buildQuery(query)}`
    );
  },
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
  getDebts: (query?: { page?: number; limit?: number; type?: string; search?: string }) =>
    apiFetch<{ success: boolean; count: number; debts: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/finance/debts${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        type: query?.type,
        search: query?.search,
      })}`
    ),
  collectDebt: (payload: {
    debt_id?: number;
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
  getPnL: (startDate?: string, endDate?: string) =>
    apiFetch<{ success: boolean; pnl: any }>(
      `${BASE_ADMIN}/finance/pnl${buildQuery({ startDate, endDate })}`
    ),
  getNXT: (
    startDate?: string,
    endDate?: string,
    opts?: { itemsPage?: number; devicesPage?: number; limit?: number }
  ) =>
    apiFetch<{
      success: boolean;
      nxt: {
        items: any[];
        devices: any[];
        itemsPagination?: PaginatedMeta;
        devicesPagination?: PaginatedMeta;
        totalRows?: number;
      };
    }>(
      `${BASE_ADMIN}/finance/nxt${buildQuery({
        startDate,
        endDate,
        itemsPage: opts?.itemsPage ?? 1,
        devicesPage: opts?.devicesPage ?? 1,
        limit: opts?.limit ?? 10,
      })}`
    ),
  getPeriods: (query?: { page?: number; limit?: number }) =>
    apiFetch<{ success: boolean; count: number; periods: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/finance/periods${buildQuery({ page: query?.page ?? 1, limit: query?.limit ?? 10 })}`
    ),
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
  getPartners: (query?: {
    page?: number;
    limit?: number;
    is_customer?: number;
    is_supplier?: number;
    is_contractor?: number;
    search?: string;
  }) =>
    apiFetch<{ success: boolean; count: number; partners: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/partners${buildQuery({
        page: query?.page ?? 1,
        limit: query?.limit ?? 10,
        is_customer: query?.is_customer,
        is_supplier: query?.is_supplier,
        is_contractor: query?.is_contractor,
        search: query?.search,
      })}`
    ),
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
  getNotifications: () =>
    apiFetch<{
      success: boolean;
      openClaims: any[];
      actionableRepairs: any[];
      depositOrders: any[];
      lowStockCount: number;
      firstLowStock: any | null;
      openDebtCount: number;
    }>(`${BASE_ADMIN}/settings/notifications`),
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
  exportBackup: (passphrase: string) =>
    apiFetch<{
      success: boolean;
      format: 'TKC_ENCRYPTED_BACKUP_V1';
      cipher: 'aes-256-gcm';
      kdf: 'scrypt' | 'pbkdf2-sha256';
      salt: string;
      iv: string;
      tag: string;
      ciphertext: string;
      sha256: string;
      createdAt: string;
    }>(`${BASE_ADMIN}/settings/backup/export`, {
      method: 'POST',
      body: JSON.stringify({ passphrase }),
    }),
  runBackupDrill: () =>
    apiFetch<{
      success: boolean;
      status: string;
      drill_mode?: 'LOCAL_ISOLATED_SQLITE' | 'D1_CRYPTO_AND_INTEGRITY_VERIFY';
      tested_at: string;
      exported_tables: number;
      restored_tables: number;
      fk_violations?: number;
      sha256?: string;
      cipher?: string;
      row_parity_verified: boolean;
      anonymized_pii_preserved: boolean;
      total_rows: number;
      details: any;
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
  getAuditLogs: (queryOrLimit?: { page?: number; limit?: number; search?: string } | number) => {
    const query =
      typeof queryOrLimit === 'number'
        ? { page: 1, limit: queryOrLimit }
        : { page: queryOrLimit?.page ?? 1, limit: queryOrLimit?.limit ?? 10, search: queryOrLimit?.search };
    return apiFetch<{ success: boolean; count: number; logs: any[] } & PaginatedMeta>(
      `${BASE_ADMIN}/settings/audit-logs${buildQuery(query)}`
    );
  },
  getExchangeRates: () =>
    apiFetch<{
      success: boolean;
      settings: {
        usdVnd: number;
        twdVnd: number;
        vnDate: string;
        updatedAt: string;
        source: string;
        hasApiKey: boolean;
        maskedApiKey: string;
        usingEnvKey: boolean;
        spreadsheetId: string;
        sheetRange: string;
        csvUrl: string;
      };
    }>(`${BASE_ADMIN}/settings/exchange-rates`),
  updateExchangeRates: (payload: {
    apiKey?: string;
    clearApiKey?: boolean;
    spreadsheetId?: string;
    sheetRange?: string;
    csvUrl?: string;
  }) =>
    apiFetch<{ success: boolean; message: string; settings: any }>(
      `${BASE_ADMIN}/settings/exchange-rates`,
      { method: 'PUT', body: JSON.stringify(payload) }
    ),
  syncExchangeRates: (payload?: {
    apiKey?: string;
    spreadsheetId?: string;
    sheetRange?: string;
    csvUrl?: string;
  }) =>
    apiFetch<{ success: boolean; message: string; rates: any; settings: any }>(
      `${BASE_ADMIN}/settings/exchange-rates/sync`,
      { method: 'POST', body: JSON.stringify(payload || {}) }
    ),
};
