import { Hono } from 'hono';
import { D1DatabaseLocal } from '../db/d1_adapter';
import { AuthService } from '../auth/auth_service';
import { BackupService } from '../services/backup_service';
import { PrivacyService } from '../services/privacy_service';

export function createAdminSettingRoutes(db: D1DatabaseLocal, authService: AuthService) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const backupService = new BackupService(db);
  const privacyService = new PrivacyService(db);

  // GET /store - Store settings (F05/N13 unified { store, settings } contract)
  router.get('/store', (c) => {
    const raw = db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();
    const normalized = raw
      ? {
          ...raw,
          name: raw.store_name,
        }
      : null;
    return c.json({ success: true, store: normalized, settings: normalized });
  });

  // PUT /store - Update store settings (F05/N13)
  router.put('/store', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const storeName = (body.store_name ?? body.name ?? '').trim();
      if (!storeName) {
        return c.json({ error: 'MISSING_STORE_NAME: Tên cửa hàng không được để trống', title: 'Lỗi cập nhật cấu hình' }, 400);
      }

      const existing = db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();

      const nextTagline = body.tagline ?? existing?.tagline ?? 'Điện thoại • Sửa chữa • Bảo hành';
      const nextPhone = body.phone ?? body.hotline ?? existing?.phone ?? '';
      const nextAddress = body.address ?? existing?.address ?? '';
      const nextBankName = body.bank_name ?? existing?.bank_name ?? '';
      const nextBankNo = body.bank_account_no ?? existing?.bank_account_no ?? '';
      const nextBankHolder = body.bank_account_name ?? existing?.bank_account_name ?? '';
      const nextVatNotes = body.vat_policy_notes ?? existing?.vat_policy_notes ?? '';

      db.getRawDb().prepare(`
        INSERT INTO store_settings (
          id, store_name, tagline, phone, address, bank_name, bank_account_no, bank_account_name, vat_policy_notes, updated_at
        ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET
          store_name = excluded.store_name,
          tagline = excluded.tagline,
          phone = excluded.phone,
          address = excluded.address,
          bank_name = excluded.bank_name,
          bank_account_no = excluded.bank_account_no,
          bank_account_name = excluded.bank_account_name,
          vat_policy_notes = excluded.vat_policy_notes,
          updated_at = excluded.updated_at
      `).run(
        storeName,
        nextTagline,
        nextPhone,
        nextAddress,
        nextBankName,
        nextBankNo,
        nextBankHolder,
        nextVatNotes
      );

      // Re-read saved settings immediately to confirm persistence
      const saved = db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();
      const normalized = saved
        ? {
            ...saved,
            name: saved.store_name,
          }
        : null;

      db.getRawDb().prepare(`
        INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
        VALUES (?, 'UPDATE_STORE_SETTINGS', 'store_settings', '1', ?)
      `).run(userId, JSON.stringify({ store_name: storeName, phone: nextPhone, address: nextAddress, bank_name: nextBankName }));

      return c.json({ success: true, store: normalized, settings: normalized, message: 'Đã lưu cấu hình cửa hàng' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi cập nhật cấu hình' }, 400);
    }
  });

  // GET /admins - List admin users (3 equal admins, KT01)
  router.get('/admins', (c) => {
    const admins = authService.getAdmins();
    return c.json({ success: true, count: admins.length, admins });
  });

  // POST /admins/:id/lock - Lock admin (KT01: cannot lock last admin)
  router.post('/admins/:id/lock', async (c) => {
    try {
      const targetId = Number(c.req.param('id'));
      const callerId = c.get('userId') || 1;

      await authService.lockAdminUser(targetId, callerId);
      return c.json({ success: true, message: 'Đã khóa tài khoản quản trị viên và thu hồi phiên đăng nhập' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi khóa tài khoản' }, 400);
    }
  });

  // POST /admins/:id/unlock - Unlock admin
  router.post('/admins/:id/unlock', async (c) => {
    try {
      const targetId = Number(c.req.param('id'));
      const callerId = c.get('userId') || 1;

      await authService.unlockAdminUser(targetId, callerId);
      return c.json({ success: true, message: 'Đã mở khóa tài khoản quản trị viên' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi mở khóa tài khoản' }, 400);
    }
  });

  // POST /change-password - Change admin password (PBKDF2 verification)
  router.post('/change-password', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const oldPassword = body.old_password ?? body.oldPassword;
      const newPassword = body.new_password ?? body.newPassword;

      await authService.changePassword(userId, oldPassword, newPassword);
      return c.json({ success: true, message: 'Đổi mật khẩu thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi đổi mật khẩu' }, 400);
    }
  });

  // GET /backup/export - Export complete database JSON manifest (NT24, F05)
  router.get('/backup/export', (c) => {
    try {
      const backup = backupService.createBackup();
      return c.json({
        success: true,
        ...backup,
        schema_version: 2,
        backup,
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi sao lưu dữ liệu' }, 500);
    }
  });

  // POST /backup/drill - Execute recovery drill on independent database (NT25, KT35)
  router.post('/backup/drill', async (c) => {
    try {
      const result = await backupService.runRestoreDrill();
      return c.json({
        success: true,
        ...result,
        status: result.isMatch ? 'PASSED' : 'FAILED',
        tested_at: new Date().toISOString(),
        exported_tables: result.tableCount,
        restored_tables: result.tableCount,
        row_parity_verified: result.isMatch,
        anonymized_pii_preserved: result.anonymizedPreserved,
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi diễn tập phục hồi' }, 500);
    }
  });

  // POST /privacy/check - Check privacy anonymization eligibility (TH31, KT33, KT34, F02/N11)
  router.post('/privacy/check', async (c) => {
    try {
      const body = await c.req.json();
      let partnerId = body.partner_id != null ? Number(body.partner_id) : NaN;

      if ((!Number.isFinite(partnerId) || partnerId <= 0) && body.query) {
        const q = String(body.query).trim();
        const found = db.prepare(`
          SELECT id FROM partners
          WHERE id = ? OR partner_code = ? OR phone = ? OR name LIKE ?
          ORDER BY id ASC LIMIT 1
        `).bind(Number(q) || -1, q, q, `%${q}%`).first<{ id: number }>();
        if (!found) {
          return c.json({ error: 'PARTNER_NOT_FOUND: Không tìm thấy khách hàng phù hợp', title: 'Lỗi kiểm tra bảo mật' }, 404);
        }
        partnerId = found.id;
      }

      if (!Number.isFinite(partnerId) || partnerId <= 0) {
        return c.json({ error: 'INVALID_PARTNER_ID: Thiếu mã khách hàng cần kiểm tra', title: 'Lỗi kiểm tra bảo mật' }, 400);
      }

      const result = privacyService.evaluatePartner(partnerId);
      return c.json({
        success: true,
        ...result,
        eligible: result.isEligible,
        reasons: result.blockReasons,
        customerId: result.partnerId,
        customerName: result.partnerName,
        phone: result.phone,
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi kiểm tra bảo mật' }, 400);
    }
  });

  // POST /privacy/anonymize - Execute customer privacy anonymization (TH31, KT34)
  router.post('/privacy/anonymize', async (c) => {
    try {
      const body = await c.req.json();
      const partnerId = Number(body.partner_id ?? body.customer_id);
      const userId = c.get('userId') || 1;

      await privacyService.anonymizeCustomer(partnerId, userId, body.reason || 'Yêu cầu xóa thông tin');
      return c.json({ success: true, message: 'Đã khử nhận dạng thông tin cá nhân khách hàng thành công' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi khử nhận dạng' }, 400);
    }
  });

  // GET /audit-logs - System audit logs
  router.get('/audit-logs', (c) => {
    const logs = db.prepare(`
      SELECT 
        l.*,
        u.full_name as user_full_name,
        u.username as user_name
      FROM audit_logs l
      LEFT JOIN admin_users u ON l.user_id = u.id
      ORDER BY l.id DESC
      LIMIT 100
    `).all<any>();

    return c.json({ success: true, count: logs.results.length, logs: logs.results });
  });

  return router;
}
