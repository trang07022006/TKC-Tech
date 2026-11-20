import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { hashToken } from '../auth/crypto';
import { getVietnamTodayStr } from '../../domain/dates';

// In-memory sliding rate limiter per IP to protect against phone enumeration / scraping
interface RateLimitRecord {
  count: number;
  resetAt: number;
}
const ipRateLimits = new Map<string, RateLimitRecord>();

export function checkRateLimit(ip: string, maxAttempts = 10, windowMs = 60 * 1000): boolean {
  const now = Date.now();
  const record = ipRateLimits.get(ip);
  if (!record || now > record.resetAt) {
    ipRateLimits.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (record.count >= maxAttempts) {
    return false;
  }
  record.count++;
  return true;
}

export function resetRateLimits() {
  ipRateLimits.clear();
}

/**
 * Normalizes phone numbers (strips spaces, dots, dashes, country code +84).
 * Returns clean 10-digit phone starting with 0, or empty string if invalid.
 */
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
    // Suspended during active claim processing: protected for claim handling, NOT active for new independent coverage (F10)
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

export function createPublicRoutes(db: D1DatabaseLocal) {
  const router = new Hono();

  // =========================================================================
  // 1. WARRANTY PHONE LOOKUP (Tra cứu bảo hành bằng SĐT)
  // =========================================================================
  const handleWarrantyPhoneLookup = async (c: any, rawPhone: string) => {
    const ip =
      c.req.header('cf-connecting-ip') ||
      c.req.header('x-forwarded-for')?.split(',')[0].trim() ||
      '127.0.0.1';

    // Rate Limiting Check
    if (!checkRateLimit(ip, 10, 60 * 1000)) {
      return c.json(
        {
          error: 'RATE_LIMIT_EXCEEDED: Quý khách đã tra cứu quá nhiều lần trong thời gian ngắn. Vui lòng thử lại sau 1 phút để bảo vệ thông tin.',
        },
        429
      );
    }

    // Validate phone
    const cleanedPhone = normalizePhone(rawPhone);
    if (!cleanedPhone || cleanedPhone.length !== 10 || !cleanedPhone.startsWith('0')) {
      return c.json(
        {
          error: 'INVALID_PHONE: Số điện thoại không đúng định dạng. Vui lòng nhập số điện thoại gồm 10 chữ số (ví dụ: 0901234567 hoặc +84...).',
        },
        400
      );
    }

    // Exact phone matching - NO substring or fuzzy LIKE matching!
    const query = `
      SELECT DISTINCT
        w.id,
        w.entitlement_code,
        d.brand as device_brand,
        d.model_name as device_model,
        d.color as device_color,
        d.capacity as device_capacity,
        w.component_name,
        w.start_date,
        w.current_end_date,
        w.status
      FROM warranty_entitlements w
      JOIN devices d ON w.device_id = d.id
      JOIN partners p ON (
        (w.order_id IS NOT NULL AND p.id = (SELECT partner_id FROM orders WHERE id = w.order_id))
        OR
        (w.repair_ticket_id IS NOT NULL AND p.id = (SELECT customer_id FROM repair_tickets WHERE id = w.repair_ticket_id))
      )
      WHERE (
        p.phone = ?
        OR REPLACE(REPLACE(REPLACE(REPLACE(p.phone, ' ', ''), '.', ''), '-', ''), '+84', '0') = ?
        OR (
          SUBSTR(REPLACE(REPLACE(REPLACE(REPLACE(p.phone, ' ', ''), '.', ''), '-', ''), '+84', '0'), 1, 2) = '84'
          AND '0' || SUBSTR(REPLACE(REPLACE(REPLACE(REPLACE(p.phone, ' ', ''), '.', ''), '-', ''), '+84', '0'), 3) = ?
        )
      )
      AND (p.is_anonymized IS NULL OR p.is_anonymized = 0)
      ORDER BY w.current_end_date DESC
    `;

    const results = db.prepare(query).bind(rawPhone.trim(), cleanedPhone, cleanedPhone).all<{
      id: number;
      entitlement_code: string;
      device_brand: string;
      device_model: string;
      device_color?: string;
      device_capacity?: string;
      component_name: string;
      start_date: string;
      current_end_date: string;
      status: string;
    }>();

    const todayStr = getVietnamTodayStr();

    const whitelistedWarranties = (results.results || []).map((row) => {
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

    return c.json({
      success: true,
      phone_searched: maskPhone(cleanedPhone),
      count: whitelistedWarranties.length,
      warranties: whitelistedWarranties,
    });
  };

  // GET /api/public/warranty/phone?phone=0901234567
  router.get('/warranty/phone', async (c) => {
    const rawPhone = c.req.query('phone') || '';
    return handleWarrantyPhoneLookup(c, rawPhone);
  });

  // POST /api/public/warranty/phone
  router.post('/warranty/phone', async (c) => {
    try {
      const body = await c.req.json();
      return handleWarrantyPhoneLookup(c, body?.phone || '');
    } catch {
      return c.json({ error: 'INVALID_REQUEST: Dữ liệu gửi lên không đúng định dạng JSON' }, 400);
    }
  });

  // =========================================================================
  // 2. REPAIR PHONE LOOKUP (Theo dõi tiến độ sửa chữa bằng SĐT)
  // =========================================================================
  const handleRepairPhoneLookup = async (c: any, rawPhone: string) => {
    const ip =
      c.req.header('cf-connecting-ip') ||
      c.req.header('x-forwarded-for')?.split(',')[0].trim() ||
      '127.0.0.1';

    // Rate Limiting Check
    if (!checkRateLimit(ip, 10, 60 * 1000)) {
      return c.json(
        {
          error: 'RATE_LIMIT_EXCEEDED: Quý khách đã tra cứu quá nhiều lần trong thời gian ngắn. Vui lòng thử lại sau 1 phút để bảo vệ thông tin.',
        },
        429
      );
    }

    // Validate phone
    const cleanedPhone = normalizePhone(rawPhone);
    if (!cleanedPhone || cleanedPhone.length !== 10 || !cleanedPhone.startsWith('0')) {
      return c.json(
        {
          error: 'INVALID_PHONE: Số điện thoại không đúng định dạng. Vui lòng nhập số điện thoại gồm 10 chữ số (ví dụ: 0901234567 hoặc +84...).',
        },
        400
      );
    }

    // Exact phone matching - Prioritize tickets currently in progress!
    const query = `
      SELECT DISTINCT
        t.id,
        t.ticket_code,
        d.brand as device_brand,
        d.model_name as device_model,
        d.color as device_color,
        d.capacity as device_capacity,
        t.customer_reported_fault,
        t.status,
        t.promise_date,
        t.created_at
      FROM repair_tickets t
      JOIN devices d ON t.device_id = d.id
      JOIN partners p ON t.customer_id = p.id
      WHERE (
        p.phone = ?
        OR REPLACE(REPLACE(REPLACE(REPLACE(p.phone, ' ', ''), '.', ''), '-', ''), '+84', '0') = ?
        OR (
          SUBSTR(REPLACE(REPLACE(REPLACE(REPLACE(p.phone, ' ', ''), '.', ''), '-', ''), '+84', '0'), 1, 2) = '84'
          AND '0' || SUBSTR(REPLACE(REPLACE(REPLACE(REPLACE(p.phone, ' ', ''), '.', ''), '-', ''), '+84', '0'), 3) = ?
        )
        OR t.contact_phone = ?
        OR REPLACE(REPLACE(REPLACE(REPLACE(t.contact_phone, ' ', ''), '.', ''), '-', ''), '+84', '0') = ?
      )
      AND (p.is_anonymized IS NULL OR p.is_anonymized = 0)
      ORDER BY 
        CASE 
          WHEN t.status IN ('DELIVERED', 'CANCELLED_CANNOT_REPAIR') THEN 1 
          ELSE 0 
        END ASC,
        t.created_at DESC
    `;

    const results = db.prepare(query).bind(rawPhone.trim(), cleanedPhone, cleanedPhone, rawPhone.trim(), cleanedPhone).all<{
      id: number;
      ticket_code: string;
      device_brand: string;
      device_model: string;
      device_color?: string;
      device_capacity?: string;
      customer_reported_fault: string;
      status: string;
      promise_date?: string;
      created_at: string;
    }>();

    const whitelistedTickets = (results.results || []).map((row) => {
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

    return c.json({
      success: true,
      phone_searched: maskPhone(cleanedPhone),
      count: whitelistedTickets.length,
      tickets: whitelistedTickets,
      notice: 'Tra cứu bằng số điện thoại ở chế độ chỉ đọc tiến độ. Mọi xác nhận sửa chữa hoặc duyệt giá cần thực hiện qua Zalo hoặc mã bí mật.',
    });
  };

  // GET /api/public/repair/phone?phone=0901234567
  router.get('/repair/phone', async (c) => {
    const rawPhone = c.req.query('phone') || '';
    return handleRepairPhoneLookup(c, rawPhone);
  });

  // POST /api/public/repair/phone
  router.post('/repair/phone', async (c) => {
    try {
      const body = await c.req.json();
      return handleRepairPhoneLookup(c, body?.phone || '');
    } catch {
      return c.json({ error: 'INVALID_REQUEST: Dữ liệu gửi lên không đúng định dạng JSON' }, 400);
    }
  });

  // =========================================================================
  // 3. COMPLEMENTARY QR / SECRET TOKEN LOOKUP (Tra cứu bổ sung bằng Token)
  // =========================================================================
  router.get('/track/:token', async (c) => {
    const rawToken = c.req.param('token');
    if (!rawToken || rawToken.length < 6) {
      return c.json({ error: 'Mã tra cứu không hợp lệ' }, 400);
    }

    const tokenHash = await hashToken(rawToken);

    // Look up token
    const tokenRecord = db.prepare(`
      SELECT id, scope_type, scope_id, is_revoked, failure_count, expires_at
      FROM customer_access_tokens
      WHERE token_hash = ?
    `).bind(tokenHash).first<{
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

    // For REPAIR tokens only, enforce token expiry if set; for WARRANTY tokens, always show expired status consistently with phone lookup (F10)
    if (tokenRecord.scope_type === 'REPAIR' && new Date(tokenRecord.expires_at) < new Date()) {
      return c.json({ error: 'Mã tra cứu đã hết hạn' }, 410);
    }

    if (tokenRecord.scope_type === 'REPAIR') {
      const ticket = db.prepare(`
        SELECT 
          t.ticket_code,
          d.brand as device_brand,
          d.model_name as device_model,
          d.color as device_color,
          t.customer_reported_fault,
          t.status,
          t.agreed_check_fee,
          t.promise_date,
          t.created_at
        FROM repair_tickets t
        JOIN devices d ON t.device_id = d.id
        WHERE t.id = ?
      `).bind(tokenRecord.scope_id).first<{
        ticket_code: string;
        device_brand: string;
        device_model: string;
        device_color?: string;
        customer_reported_fault: string;
        status: string;
        agreed_check_fee: number;
        promise_date?: string;
        created_at: string;
      }>();

      if (!ticket) {
        return c.json({ error: 'Hồ sơ sửa chữa không tồn tại' }, 404);
      }

      // Latest approved quote if any
      const quote = db.prepare(`
        SELECT version, estimated_fee, warranty_terms, items_detail_json
        FROM repair_quotes
        WHERE ticket_id = ? AND status = 'APPROVED'
        ORDER BY version DESC LIMIT 1
      `).bind(tokenRecord.scope_id).first<{
        version: number;
        estimated_fee: number;
        warranty_terms?: string;
        items_detail_json: string;
      }>();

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
      const warranty = db.prepare(`
        SELECT 
          w.entitlement_code,
          d.brand as device_brand,
          d.model_name as device_model,
          w.component_name,
          w.start_date,
          w.current_end_date,
          w.status,
          p.terms_text as policy_terms
        FROM warranty_entitlements w
        JOIN devices d ON w.device_id = d.id
        LEFT JOIN warranty_policies p ON w.policy_id = p.id
        WHERE w.id = ?
      `).bind(tokenRecord.scope_id).first<{
        entitlement_code: string;
        device_brand: string;
        device_model: string;
        component_name: string;
        start_date: string;
        current_end_date: string;
        status: string;
        policy_terms?: string;
      }>();

      if (!warranty) {
        return c.json({ error: 'Hồ sơ bảo hành không tồn tại' }, 404);
      }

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
