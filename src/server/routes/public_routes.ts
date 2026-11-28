import { Hono } from 'hono';
import type { AppDatabase } from '../db/app_database';
import { ensureRuntimeSchema } from '../db/schema_guard';
import { getQueryCache } from '../db/query_cache';
import type { RuntimeEnv } from '../runtime_env';
import { hashToken } from '../auth/crypto';
import { getVietnamTodayStr } from '../../domain/dates';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';
import { getTrustedClientIp } from '../utils/request_ip';
import { createSlidingRateLimiter, D1RateLimiter } from '../security';

// Legacy in-memory limiter retained for direct unit tests (`checkRateLimit` / `resetRateLimits`)
const publicRateLimiter = createSlidingRateLimiter({
  maxAttempts: 10,
  windowMs: 60 * 1000,
  maxKeys: 5000,
});
const activeLocalDbsForReset = new Set<AppDatabase>();

export function checkRateLimit(key: string, maxAttempts = 10, windowMs = 60 * 1000): boolean {
  return publicRateLimiter.consume(key, Date.now(), { maxAttempts, windowMs });
}

export function resetRateLimits() {
  publicRateLimiter.reset();
  for (const db of activeLocalDbsForReset) {
    try {
      if (typeof db.getRawDb === 'function') {
        db.getRawDb().exec('DELETE FROM rate_limit_buckets');
      }
    } catch {
      activeLocalDbsForReset.delete(db);
    }
  }
}

export function normalizePhone(rawPhone: string): string {
  if (!rawPhone) return '';
  let cleaned = rawPhone.trim().replace(/\s+/g, '').replace(/[\.\-\(\)]/g, '');
  if (cleaned.startsWith('+84')) {
    cleaned = '0' + cleaned.slice(3);
  } else if (cleaned.startsWith('84') && cleaned.length >= 11) {
    cleaned = '0' + cleaned.slice(2);
  }
  return cleaned.replace(/\D/g, '');
}

export function maskPhone(phone: string): string {
  if (!phone || phone.length <= 6) return phone;
  return phone.slice(0, 4) + '***' + phone.slice(-3);
}

export function getWarrantyStatusInfo(
  status: string,
  endDateStr: string,
  todayStr: string,
  startDateStr?: string
) {
  const endParts = endDateStr.split('-').map(Number);
  const todayParts = todayStr.split('-').map(Number);
  const endUtc = Date.UTC(endParts[0], endParts[1] - 1, endParts[2]);
  const todayUtc = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  const diffDays = Math.round((endUtc - todayUtc) / (24 * 60 * 60 * 1000));
  const daysRemaining = Math.max(0, diffDays);

  const isExpiredByDate = endDateStr < todayStr;
  const isBeforeStart = Boolean(startDateStr && todayStr < startDateStr);

  let isValid = false;
  let isSuspended = false;
  let isClaimProtected = false;
  let statusLabel = '';

  if (status === 'SUSPENDED') {
    isValid = false;
    isSuspended = true;
    isClaimProtected = true;
    statusLabel = 'Đang tạm dừng (Đang xử lý bảo hành)';
  } else if (status === 'REPLACED') {
    isValid = false;
    statusLabel = 'Đã đổi thiết bị';
  } else if (status === 'REVOKED') {
    isValid = false;
    statusLabel = 'Đã thu hồi quyền';
  } else if (status === 'EXPIRED' || isExpiredByDate) {
    isValid = false;
    statusLabel = 'Hết hạn bảo hành';
  } else if (isBeforeStart) {
    isValid = false;
    statusLabel = 'Chưa đến ngày hiệu lực';
  } else if (status === 'EXTENDED') {
    isValid = true;
    statusLabel = 'Đã gia hạn (Còn hiệu lực)';
  } else if (status === 'ACTIVE') {
    isValid = true;
    statusLabel = 'Còn hiệu lực';
  } else {
    isValid = false;
    statusLabel = 'Hết hạn bảo hành';
  }

  return {
    isValid,
    isSuspended,
    isClaimProtected,
    statusLabel,
    daysRemaining: isBeforeStart || !isValid ? (status === 'SUSPENDED' ? daysRemaining : 0) : daysRemaining,
  };
}

export function getRepairStatusInfo(status: string) {
  switch (status) {
    case 'RECEIVED':
      return { label: 'Đã tiếp nhận', step: 1, inProgress: true };
    case 'CHECKING':
      return { label: 'Đang kiểm tra lỗi', step: 2, inProgress: true };
    case 'WAITING_QUOTE_APPROVAL':
      return { label: 'Chờ khách duyệt giá', step: 2, inProgress: true };
    case 'WAITING_PARTS':
      return { label: 'Đang đợi linh kiện', step: 2, inProgress: true };
    case 'REPAIRING':
      return { label: 'Đang tiến hành sửa', step: 2, inProgress: true };
    case 'SENT_OUT':
      return { label: 'Gửi chuyên gia bên ngoài', step: 2, inProgress: true };
    case 'CHECKING_RESULT':
      return { label: 'Kiểm tra chất lượng', step: 2, inProgress: true };
    case 'WAITING_CUSTOMER_PICKUP':
      return { label: 'Đã sửa xong - Chờ khách nhận', step: 3, inProgress: true };
    case 'DELIVERED':
      return { label: 'Đã bàn giao máy', step: 4, inProgress: false };
    case 'CANCELLED_CANNOT_REPAIR':
      return { label: 'Không sửa được / Đã trả máy', step: 4, inProgress: false };
    default:
      return { label: status, step: 2, inProgress: true };
  }
}

export function createPublicRoutes(db: AppDatabase, env?: RuntimeEnv) {
  ensureRuntimeSchema(db);
  if (!db.isRemoteD1) {
    activeLocalDbsForReset.add(db);
  }
  const router = new Hono();
  const queryCache = getQueryCache(db);
  // Distributed D1 rate limiter shared across all Cloudflare Worker isolates
  const distributedLimiter = new D1RateLimiter(db, {
    maxAttempts: 10,
    windowMs: 60 * 1000,
  });

  const buildPhoneIndexVariants = (cleanedPhone: string): [string, string, string] => [
    cleanedPhone,
    `+84${cleanedPhone.slice(1)}`,
    `84${cleanedPhone.slice(1)}`,
  ];

  const isPublicLookupQuarantined = async (): Promise<boolean> => {
    try {
      const row = await db
        .prepare('SELECT public_lookup_quarantined FROM store_settings WHERE id = 1')
        .first<{ public_lookup_quarantined?: number }>();
      return row?.public_lookup_quarantined === 1;
    } catch {
      return false;
    }
  };

  // Public store contact/branding info (no bank account or internal secrets exposed)
  router.get('/store-info', async (c) => {
    const { value, cached } = await queryCache.getOrComputeAsync(
      'public:store-info',
      async () => {
        const store = await db
          .prepare('SELECT store_name, tagline, phone, address FROM store_settings WHERE id = 1')
          .first<{ store_name?: string; tagline?: string; phone?: string; address?: string }>();
        return {
          name: store?.store_name || 'TKC Tech',
          tagline: store?.tagline || 'Điện thoại • Sửa chữa • Bảo hành',
          phone: store?.phone || '',
          address: store?.address || '',
        };
      },
      30_000
    );
    c.header('X-Cache', cached ? 'HIT' : 'MISS');
    return c.json({ success: true, store: value });
  });

  // =========================================================================
  // 1. WARRANTY PHONE LOOKUP (POST only, distributed D1 rate limiting)
  // =========================================================================
  const handleWarrantyPhoneLookup = async (
    c: any,
    rawPhone: string,
    rawPage?: string | number,
    rawLimit?: string | number
  ) => {
    c.header('Cache-Control', 'no-store');
    if (await isPublicLookupQuarantined()) {
      return c.json(
        {
          error:
            'SERVICE_QUARANTINED: Cổng tra cứu đang tạm khóa để đối soát bảo mật dữ liệu sau phục hồi. Quý khách vui lòng liên hệ trực tiếp cửa hàng.',
        },
        503
      );
    }

    const ip = getTrustedClientIp(c, env);
    if (!(await distributedLimiter.consume(`pub:ip:${ip}`, { maxAttempts: 10, windowMs: 60 * 1000 }))) {
      return c.json(
        {
          error:
            'RATE_LIMIT_EXCEEDED: Quý khách đã tra cứu quá nhiều lần trong thời gian ngắn. Vui lòng thử lại sau 1 phút để bảo vệ thông tin.',
        },
        429
      );
    }

    const cleanedPhone = normalizePhone(rawPhone);
    if (!cleanedPhone || cleanedPhone.length !== 10 || !cleanedPhone.startsWith('0')) {
      return c.json(
        {
          error:
            'INVALID_PHONE: Số điện thoại không đúng định dạng. Vui lòng nhập số điện thoại gồm 10 chữ số (ví dụ: 0901234567 hoặc +84...).',
        },
        400
      );
    }

    if (!(await distributedLimiter.consume(`pub:wphone:${cleanedPhone}`, { maxAttempts: 10, windowMs: 60 * 1000 }))) {
      return c.json(
        {
          error: 'RATE_LIMIT_EXCEEDED: Số điện thoại này đã được tra cứu quá nhiều lần trong 1 phút. Vui lòng thử lại sau.',
        },
        429
      );
    }

    const phoneVariants = buildPhoneIndexVariants(cleanedPhone);
    const matchingPartners = await db
      .prepare(
        `SELECT id FROM partners
         WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') IN (?, ?, ?)
           AND (is_anonymized IS NULL OR is_anonymized = 0)`
      )
      .bind(...phoneVariants)
      .all<{ id: number }>();

    const partnerIds = (matchingPartners.results || []).map((p) => p.id);
    let warrantyRows: any[] = [];

    if (partnerIds.length > 0) {
      const ph = partnerIds.map(() => '?').join(',');
      const unionQuery = `
        SELECT
          w.id, w.entitlement_code,
          d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.capacity as device_capacity,
          w.component_name, w.start_date, w.current_end_date, w.status
        FROM warranty_entitlements w
        JOIN devices d ON w.device_id = d.id
        WHERE w.customer_id IN (${ph})
        UNION
        SELECT
          w.id, w.entitlement_code,
          d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.capacity as device_capacity,
          w.component_name, w.start_date, w.current_end_date, w.status
        FROM orders o
        JOIN warranty_entitlements w ON w.order_id = o.id
        JOIN devices d ON w.device_id = d.id
        WHERE o.partner_id IN (${ph})
        UNION
        SELECT
          w.id, w.entitlement_code,
          d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.capacity as device_capacity,
          w.component_name, w.start_date, w.current_end_date, w.status
        FROM repair_tickets t
        JOIN warranty_entitlements w ON w.repair_ticket_id = t.id
        JOIN devices d ON w.device_id = d.id
        WHERE t.customer_id IN (${ph})
        ORDER BY current_end_date DESC
      `;
      const res = await db
        .prepare(unionQuery)
        .bind(...partnerIds, ...partnerIds, ...partnerIds)
        .all<any>();
      warrantyRows = res.results || [];
    }

    const todayStr = getVietnamTodayStr();
    const allWarranties = warrantyRows.map((row) => {
      const statusInfo = getWarrantyStatusInfo(row.status, row.current_end_date, todayStr, row.start_date);
      const deviceLabel = [
        row.device_brand,
        row.device_model,
        row.device_capacity,
        row.device_color ? `(${row.device_color})` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        entitlement_code: row.entitlement_code,
        device: deviceLabel,
        component: row.component_name,
        start_date: row.start_date,
        end_date: row.current_end_date,
        status: row.status,
        status_label: statusInfo.statusLabel,
        is_valid: statusInfo.isValid,
        is_suspended: statusInfo.isSuspended,
        is_claim_protected: statusInfo.isClaimProtected,
        days_remaining: statusInfo.daysRemaining,
      };
    });

    const { page, limit } = parsePagination(
      (k) => (k === 'page' ? rawPage ?? c.req.query('page') : rawLimit ?? c.req.query('limit')),
      10,
      50
    );
    const meta = buildPaginationMeta(allWarranties.length, page, limit);
    const startIdx = (meta.page - 1) * limit;
    const pagedWarranties = allWarranties.slice(startIdx, startIdx + limit);

    return c.json({
      success: true,
      phone_searched: maskPhone(cleanedPhone),
      count: pagedWarranties.length,
      ...meta,
      warranties: pagedWarranties,
    });
  };

  router.get('/warranty/phone', (c) => {
    c.header('Allow', 'POST');
    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        error:
          'METHOD_NOT_ALLOWED: Không hỗ trợ truyền số điện thoại trên URL (GET). Vui lòng gửi POST JSON tới /api/public/warranty/phone.',
        status: 405,
      },
      405
    );
  });

  router.post('/warranty/phone', async (c) => {
    try {
      const body = await c.req.json();
      return handleWarrantyPhoneLookup(c, body?.phone || '', body?.page, body?.limit);
    } catch {
      return c.json({ error: 'INVALID_REQUEST: Dữ liệu gửi lên không đúng định dạng JSON' }, 400);
    }
  });

  // =========================================================================
  // 2. REPAIR PHONE LOOKUP (POST only, distributed D1 rate limiting)
  // =========================================================================
  const handleRepairPhoneLookup = async (
    c: any,
    rawPhone: string,
    rawPage?: string | number,
    rawLimit?: string | number
  ) => {
    c.header('Cache-Control', 'no-store');
    if (await isPublicLookupQuarantined()) {
      return c.json(
        {
          error:
            'SERVICE_QUARANTINED: Cổng tra cứu đang tạm khóa để đối soát bảo mật dữ liệu sau phục hồi. Quý khách vui lòng liên hệ trực tiếp cửa hàng.',
        },
        503
      );
    }

    const ip = getTrustedClientIp(c, env);
    if (!(await distributedLimiter.consume(`pub:ip:${ip}`, { maxAttempts: 10, windowMs: 60 * 1000 }))) {
      return c.json(
        {
          error:
            'RATE_LIMIT_EXCEEDED: Quý khách đã tra cứu quá nhiều lần trong thời gian ngắn. Vui lòng thử lại sau 1 phút để bảo vệ thông tin.',
        },
        429
      );
    }

    const cleanedPhone = normalizePhone(rawPhone);
    if (!cleanedPhone || cleanedPhone.length !== 10 || !cleanedPhone.startsWith('0')) {
      return c.json(
        {
          error:
            'INVALID_PHONE: Số điện thoại không đúng định dạng. Vui lòng nhập số điện thoại gồm 10 chữ số (ví dụ: 0901234567 hoặc +84...).',
        },
        400
      );
    }

    if (!(await distributedLimiter.consume(`pub:rphone:${cleanedPhone}`, { maxAttempts: 10, windowMs: 60 * 1000 }))) {
      return c.json(
        {
          error: 'RATE_LIMIT_EXCEEDED: Số điện thoại này đã được tra cứu quá nhiều lần trong 1 phút. Vui lòng thử lại sau.',
        },
        429
      );
    }

    const phoneVariants = buildPhoneIndexVariants(cleanedPhone);
    const query = `
      SELECT
        id, ticket_code, device_brand, device_model, device_color, device_capacity,
        customer_reported_fault, status, promise_date, created_at
      FROM (
        SELECT
          t.id, t.ticket_code,
          d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.capacity as device_capacity,
          t.customer_reported_fault, t.status, t.promise_date, t.created_at
        FROM partners p
        JOIN repair_tickets t ON t.customer_id = p.id
        JOIN devices d ON t.device_id = d.id
        WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(p.phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') IN (?, ?, ?)
          AND (p.is_anonymized IS NULL OR p.is_anonymized = 0)
        UNION
        SELECT
          t.id, t.ticket_code,
          d.brand as device_brand, d.model_name as device_model, d.color as device_color, d.capacity as device_capacity,
          t.customer_reported_fault, t.status, t.promise_date, t.created_at
        FROM repair_tickets t
        JOIN partners p ON t.customer_id = p.id
        JOIN devices d ON t.device_id = d.id
        WHERE REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(t.contact_phone, ''), ' ', ''), '.', ''), '-', ''), '(', ''), ')', '') IN (?, ?, ?)
          AND (p.is_anonymized IS NULL OR p.is_anonymized = 0)
      )
      ORDER BY
        CASE
          WHEN status IN ('DELIVERED', 'CANCELLED_CANNOT_REPAIR') THEN 1
          ELSE 0
        END ASC,
        created_at DESC
    `;

    const results = await db.prepare(query).bind(...phoneVariants, ...phoneVariants).all<any>();
    const allTickets = (results.results || []).map((row: any) => {
      const statusInfo = getRepairStatusInfo(row.status);
      const deviceLabel = [
        row.device_brand,
        row.device_model,
        row.device_capacity,
        row.device_color ? `(${row.device_color})` : '',
      ]
        .filter(Boolean)
        .join(' ');

      return {
        ticket_code: row.ticket_code,
        device: deviceLabel,
        received_date: row.created_at ? row.created_at.slice(0, 10) : '',
        promise_date: row.promise_date || null,
        status: row.status,
        status_label: statusInfo.label,
        progress_step: statusInfo.step,
        is_in_progress: statusInfo.inProgress,
      };
    });

    const { page, limit } = parsePagination(
      (k) => (k === 'page' ? rawPage ?? c.req.query('page') : rawLimit ?? c.req.query('limit')),
      10,
      50
    );
    const meta = buildPaginationMeta(allTickets.length, page, limit);
    const startIdx = (meta.page - 1) * limit;
    const pagedTickets = allTickets.slice(startIdx, startIdx + limit);

    return c.json({
      success: true,
      phone_searched: maskPhone(cleanedPhone),
      count: pagedTickets.length,
      ...meta,
      tickets: pagedTickets,
      notice:
        'Tra cứu bằng số điện thoại ở chế độ chỉ đọc tiến độ. Mọi xác nhận sửa chữa hoặc duyệt giá cần thực hiện qua Zalo hoặc mã bí mật.',
    });
  };

  router.get('/repair/phone', (c) => {
    c.header('Allow', 'POST');
    c.header('Cache-Control', 'no-store');
    return c.json(
      {
        error:
          'METHOD_NOT_ALLOWED: Không hỗ trợ truyền số điện thoại trên URL (GET). Vui lòng gửi POST JSON tới /api/public/repair/phone.',
        status: 405,
      },
      405
    );
  });

  router.post('/repair/phone', async (c) => {
    try {
      const body = await c.req.json();
      return handleRepairPhoneLookup(c, body?.phone || '', body?.page, body?.limit);
    } catch {
      return c.json({ error: 'INVALID_REQUEST: Dữ liệu gửi lên không đúng định dạng JSON' }, 400);
    }
  });

  // =========================================================================
  // 3. COMPLEMENTARY QR / SECRET TOKEN LOOKUP
  // =========================================================================
  router.get('/track/:token', async (c) => {
    c.header('Cache-Control', 'no-store');
    if (await isPublicLookupQuarantined()) {
      return c.json(
        {
          error:
            'SERVICE_QUARANTINED: Cổng tra cứu đang tạm khóa để đối soát bảo mật dữ liệu sau phục hồi. Quý khách vui lòng liên hệ trực tiếp cửa hàng.',
        },
        503
      );
    }
    const rawToken = c.req.param('token');
    if (!rawToken || rawToken.length < 6) {
      return c.json({ error: 'Mã tra cứu không hợp lệ' }, 400);
    }

    const tokenHash = await hashToken(rawToken);
    const tokenRecord = await db
      .prepare(
        `SELECT id, scope_type, scope_id, is_revoked, failure_count, expires_at
         FROM customer_access_tokens
         WHERE token_hash = ?`
      )
      .bind(tokenHash)
      .first<{
        id: number;
        scope_type: 'REPAIR' | 'WARRANTY';
        scope_id: number;
        is_revoked: number;
        failure_count: number;
        expires_at: string;
      }>();

    if (!tokenRecord || tokenRecord.is_revoked === 1) {
      return c.json({ error: 'Mã tra cứu không tồn tại hoặc đã bị thu hồi' }, 404);
    }

    if (tokenRecord.scope_type === 'REPAIR' && new Date(tokenRecord.expires_at) < new Date()) {
      return c.json({ error: 'Mã tra cứu đã hết hạn' }, 410);
    }

    if (tokenRecord.scope_type === 'REPAIR') {
      const [ticket, quote] = await Promise.all([
        db
          .prepare(
            `SELECT
               t.ticket_code, d.brand as device_brand, d.model_name as device_model, d.color as device_color,
               t.customer_reported_fault, t.status, t.agreed_check_fee, t.promise_date, t.created_at
             FROM repair_tickets t
             JOIN devices d ON t.device_id = d.id
             WHERE t.id = ?`
          )
          .bind(tokenRecord.scope_id)
          .first<any>(),
        db
          .prepare(
            `SELECT version, estimated_fee, warranty_terms, items_detail_json
             FROM repair_quotes
             WHERE ticket_id = ? AND status = 'APPROVED'
             ORDER BY version DESC LIMIT 1`
          )
          .bind(tokenRecord.scope_id)
          .first<any>(),
      ]);

      if (!ticket) return c.json({ error: 'Hồ sơ sửa chữa không tồn tại' }, 404);
      const statusInfo = getRepairStatusInfo(ticket.status);

      return c.json({
        type: 'REPAIR',
        ticket: {
          ticket_code: ticket.ticket_code,
          device: `${ticket.device_brand} ${ticket.device_model}`,
          fault: ticket.customer_reported_fault,
          status: ticket.status,
          status_label: statusInfo.label,
          progress_step: statusInfo.step,
          check_fee: ticket.agreed_check_fee,
          promise_date: ticket.promise_date,
          created_at: ticket.created_at,
          approved_quote: quote
            ? {
                version: quote.version,
                estimated_fee: quote.estimated_fee,
                warranty_terms: quote.warranty_terms,
              }
            : null,
        },
      });
    }

    if (tokenRecord.scope_type === 'WARRANTY') {
      const warranty = await db
        .prepare(
          `SELECT
             w.entitlement_code, d.brand as device_brand, d.model_name as device_model,
             w.component_name, w.start_date, w.current_end_date, w.status, p.terms_text as policy_terms
           FROM warranty_entitlements w
           JOIN devices d ON w.device_id = d.id
           LEFT JOIN warranty_policies p ON w.policy_id = p.id
           WHERE w.id = ?`
        )
        .bind(tokenRecord.scope_id)
        .first<any>();

      if (!warranty) return c.json({ error: 'Hồ sơ bảo hành không tồn tại' }, 404);
      const todayStr = getVietnamTodayStr();
      const statusInfo = getWarrantyStatusInfo(warranty.status, warranty.current_end_date, todayStr, warranty.start_date);

      return c.json({
        type: 'WARRANTY',
        warranty: {
          entitlement_code: warranty.entitlement_code,
          device: `${warranty.device_brand} ${warranty.device_model}`,
          component: warranty.component_name,
          start_date: warranty.start_date,
          end_date: warranty.current_end_date,
          status: warranty.status,
          status_label: statusInfo.statusLabel,
          is_valid: statusInfo.isValid,
          is_suspended: statusInfo.isSuspended,
          is_claim_protected: statusInfo.isClaimProtected,
          days_remaining: statusInfo.daysRemaining,
          terms: warranty.policy_terms,
        },
      });
    }

    return c.json({ error: 'Unknown scope' }, 400);
  });

  return router;
}
