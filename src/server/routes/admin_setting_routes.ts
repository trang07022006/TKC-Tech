import { Hono } from 'hono';
import { type AppDatabase, sqlStmt } from '../db/app_database';
import { getQueryCache } from '../db/query_cache';
import { readEnvString, type RuntimeEnv } from '../runtime_env';
import { AuthService } from '../auth/auth_service';
import { BackupService } from '../services/backup_service';
import { PrivacyService } from '../services/privacy_service';
import { ExchangeRateService } from '../services/exchange_rate_service';
import { parsePagination, buildPaginationMeta } from '../utils/pagination';
import { sanitizeAuditPayload } from '../security';

function sanitizeStoreRow(raw: any) {
  if (!raw) return null;
  const { google_sheets_api_key: _secret, ...safe } = raw;
  return { ...safe, name: raw.store_name };
}

export function createAdminSettingRoutes(
  db: AppDatabase,
  authService: AuthService,
  exchangeRateService: ExchangeRateService = new ExchangeRateService(db),
  env?: RuntimeEnv
) {
  const router = new Hono<{ Variables: { user?: any; userId?: number } }>();
  const backupService = new BackupService(db);
  const privacyService = new PrivacyService(db);
  const queryCache = getQueryCache(db);

  router.get('/notifications', async (c) => {
    const { value, cached } = await queryCache.getOrComputeAsync('settings:notifications', async () => {
      const [openClaimsRes, actionableRepairsRes, depositOrdersRes, lowStockRes, openDebtRow] = await Promise.all([
        db
          .prepare(
            `SELECT c.id, c.claim_code, c.reported_fault, d.model_name as device_model
             FROM warranty_claims c
             LEFT JOIN devices d ON c.device_id = d.id
             WHERE c.status NOT IN ('COMPLETED', 'REJECTED')
             ORDER BY c.id DESC LIMIT 3`
          )
          .all<any>(),
        db
          .prepare(
            `SELECT t.id, t.ticket_code, t.status, t.contact_name, p.name as customer_name,
                    d.brand as device_brand, d.model_name as device_model
             FROM repair_tickets t
             LEFT JOIN partners p ON t.customer_id = p.id
             LEFT JOIN devices d ON t.device_id = d.id
             WHERE t.status IN ('WAITING_QUOTE_APPROVAL', 'WAITING_CUSTOMER_PICKUP', 'RECEIVED', 'REPAIRING')
             ORDER BY t.id DESC LIMIT 3`
          )
          .all<any>(),
        db
          .prepare(
            `SELECT o.id, o.order_code, o.remaining_debt, p.name as customer_name
             FROM orders o
             LEFT JOIN partners p ON o.partner_id = p.id
             WHERE o.status = 'DEPOSITED' OR o.remaining_debt > 0
             ORDER BY o.id DESC LIMIT 2`
          )
          .all<any>(),
        db
          .prepare(
            `SELECT i.id, i.item_code, i.name, i.min_stock, COALESCE(SUM(l.change_qty), 0) as stock_quantity
             FROM items i
             LEFT JOIN inventory_ledger l ON l.item_id = i.id
             GROUP BY i.id, i.item_code, i.name, i.min_stock
             HAVING stock_quantity <= COALESCE(NULLIF(i.min_stock, 0), 2)
             ORDER BY stock_quantity ASC, i.id ASC`
          )
          .all<any>(),
        db
          .prepare("SELECT COUNT(*) as cnt FROM debt_records WHERE remaining_amount > 0 AND status != 'SETTLED'")
          .first<{ cnt: number }>(),
      ]);

      return {
        openClaims: openClaimsRes.results,
        actionableRepairs: actionableRepairsRes.results,
        depositOrders: depositOrdersRes.results,
        lowStockCount: lowStockRes.results.length,
        firstLowStock: lowStockRes.results[0] || null,
        openDebtCount: openDebtRow?.cnt || 0,
      };
    });

    c.header('X-Cache', cached ? 'HIT' : 'MISS');
    return c.json({ success: true, ...value });
  });

  router.get('/store', async (c) => {
    const raw = await db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();
    const normalized = sanitizeStoreRow(raw);
    return c.json({ success: true, store: normalized, settings: normalized });
  });

  router.put('/store', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;

      const storeName = (body.store_name ?? body.name ?? '').trim();
      if (!storeName) {
        return c.json({ error: 'MISSING_STORE_NAME: Tên cửa hàng không được để trống', title: 'Lỗi cập nhật cấu hình' }, 400);
      }

      const existing = await db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();
      const nextTagline = body.tagline ?? existing?.tagline ?? 'Điện thoại • Sửa chữa • Bảo hành';
      const nextPhone = body.phone ?? body.hotline ?? existing?.phone ?? '';
      const nextAddress = body.address ?? existing?.address ?? '';
      const nextBankName = body.bank_name ?? existing?.bank_name ?? '';
      const nextBankNo = body.bank_account_no ?? existing?.bank_account_no ?? '';
      const nextBankHolder = body.bank_account_name ?? existing?.bank_account_name ?? '';
      const nextVatNotes = body.vat_policy_notes ?? existing?.vat_policy_notes ?? '';

      await db.batch([
        sqlStmt(
          db,
          `INSERT INTO store_settings (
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
             updated_at = excluded.updated_at`,
          storeName,
          nextTagline,
          nextPhone,
          nextAddress,
          nextBankName,
          nextBankNo,
          nextBankHolder,
          nextVatNotes
        ),
        sqlStmt(
          db,
          `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
           VALUES (?, 'UPDATE_STORE_SETTINGS', 'store_settings', '1', ?)`,
          userId,
          JSON.stringify(
            sanitizeAuditPayload({
              store_name: storeName,
              has_phone: Boolean(nextPhone),
              has_address: Boolean(nextAddress),
              bank_name: nextBankName,
              has_bank_account: Boolean(nextBankNo),
            })
          )
        ),
      ]);

      const saved = await db.prepare('SELECT * FROM store_settings WHERE id = 1').first<any>();
      const normalized = sanitizeStoreRow(saved);
      return c.json({ success: true, store: normalized, settings: normalized, message: 'Đã lưu cấu hình cửa hàng' });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi cập nhật cấu hình' }, 400);
    }
  });

  router.get('/admins', async (c) => {
    const admins = await authService.getAdmins();
    return c.json({ success: true, count: admins.length, admins });
  });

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

  router.get('/backup/export', (c) => {
    return c.json(
      {
        error:
          'METHOD_NOT_ALLOWED: Không cho phép tải bản sao lưu không mã hóa qua GET. Vui lòng gửi POST kèm khóa mã hóa AES-256-GCM tối thiểu 8 ký tự.',
        status: 405,
      },
      405
    );
  });

  router.post('/backup/export', async (c) => {
    try {
      const body = await c.req.json().catch(() => ({}));
      const userId = c.get('userId') || 1;
      const passphrase = String(
        body.passphrase ??
          body.encryption_key ??
          readEnvString(env, 'BACKUP_KEY', 'BACKUP_ENCRYPTION_KEY')
      ).trim();

      if (passphrase.length < 8) {
        return c.json(
          {
            error: 'INVALID_BACKUP_PASSPHRASE: Vui lòng nhập khóa mã hóa sao lưu tối thiểu 8 ký tự.',
            title: 'Thiếu khóa mã hóa sao lưu',
          },
          400
        );
      }

      const encryptedPkg = await backupService.exportEncryptedBackup(passphrase);

      await sqlStmt(
        db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'EXPORT_ENCRYPTED_BACKUP', 'database_backup', ?, ?)`,
        userId,
        encryptedPkg.sha256.slice(0, 16),
        JSON.stringify({
          format: encryptedPkg.format,
          cipher: encryptedPkg.cipher,
          kdf: encryptedPkg.kdf,
          sha256: encryptedPkg.sha256,
          createdAt: encryptedPkg.createdAt,
        })
      ).run();

      c.header('Cache-Control', 'no-store');
      return c.json({ success: true, ...encryptedPkg });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi sao lưu dữ liệu' }, 400);
    }
  });

  router.post('/backup/drill', async (c) => {
    try {
      const result = await backupService.runRestoreDrill();
      c.header('Cache-Control', 'no-store');
      return c.json({
        success: true,
        ...result,
        status: result.isMatch ? 'PASSED' : 'FAILED',
        drill_mode: result.mode,
        tested_at: new Date().toISOString(),
        exported_tables: result.exportedTables,
        restored_tables: result.restoredTables,
        total_rows: result.totalRows,
        fk_violations: result.fkViolations,
        sha256: result.sha256,
        cipher: result.cipher,
        row_parity_verified: result.isMatch,
        anonymized_pii_preserved: result.anonymizedPreserved,
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi diễn tập phục hồi' }, 500);
    }
  });

  router.post('/privacy/release-quarantine', async (c) => {
    const userId = c.get('userId') || 1;
    await db.batch([
      sqlStmt(db, 'UPDATE store_settings SET public_lookup_quarantined = 0 WHERE id = 1'),
      sqlStmt(
        db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'RELEASE_PUBLIC_LOOKUP_QUARANTINE', 'store_settings', '1', '{"public_lookup_quarantined":0}')`,
        userId
      ),
    ]);
    return c.json({ success: true, message: 'Đã mở lại cổng tra cứu công khai sau khi xác minh ẩn danh.' });
  });

  router.post('/privacy/check', async (c) => {
    try {
      const body = await c.req.json();
      let partnerId = body.partner_id != null ? Number(body.partner_id) : NaN;

      if ((!Number.isFinite(partnerId) || partnerId <= 0) && body.query) {
        const q = String(body.query).trim();
        const found = await db
          .prepare(
            `SELECT id FROM partners
             WHERE id = ? OR partner_code = ? OR phone = ? OR name LIKE ?
             ORDER BY id ASC LIMIT 1`
          )
          .bind(Number(q) || -1, q, q, `%${q}%`)
          .first<{ id: number }>();
        if (!found) {
          return c.json({ error: 'PARTNER_NOT_FOUND: Không tìm thấy khách hàng phù hợp', title: 'Lỗi kiểm tra bảo mật' }, 404);
        }
        partnerId = found.id;
      }

      if (!Number.isFinite(partnerId) || partnerId <= 0) {
        return c.json({ error: 'INVALID_PARTNER_ID: Thiếu mã khách hàng cần kiểm tra', title: 'Lỗi kiểm tra bảo mật' }, 400);
      }

      const result = await privacyService.evaluatePartner(partnerId);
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

  router.get('/audit-logs', async (c) => {
    const search = (c.req.query('search') || '').trim();
    const { page, limit, cursor } = parsePagination((k) => c.req.query(k), 10);

    let whereSql = ' WHERE 1=1';
    const params: any[] = [];
    if (search) {
      const like = `%${search}%`;
      whereSql += ' AND (l.action LIKE ? OR l.entity_type LIKE ? OR u.username LIKE ? OR l.new_values LIKE ?)';
      params.push(like, like, like, like);
    }

    const total =
      (
        await db
          .prepare(`SELECT COUNT(*) as total FROM audit_logs l LEFT JOIN admin_users u ON l.user_id = u.id${whereSql}`)
          .bind(...params)
          .first<{ total: number }>()
      )?.total || 0;
    const effectiveWhere = cursor ? `${whereSql} AND l.id < ?` : whereSql;
    const effectiveParams = cursor ? [...params, cursor] : params;
    const metaBase = buildPaginationMeta(total, page, limit);
    const effectiveOffset = cursor ? 0 : (metaBase.page - 1) * limit;

    const logs = await db
      .prepare(
        `SELECT l.*, u.full_name as user_full_name, u.username as user_name, u.username as username
         FROM audit_logs l
         LEFT JOIN admin_users u ON l.user_id = u.id
         ${effectiveWhere}
         ORDER BY l.id DESC
         LIMIT ? OFFSET ?`
      )
      .bind(...effectiveParams, limit, effectiveOffset)
      .all<any>();

    const lastLog = logs.results[logs.results.length - 1];
    const nextCursor = logs.results.length === limit && lastLog ? Number(lastLog.id) : null;
    const meta = buildPaginationMeta(total, page, limit, nextCursor);

    return c.json({
      success: true,
      count: logs.results.length,
      ...meta,
      logs: logs.results,
    });
  });

  router.get('/exchange-rates', async (c) => {
    return c.json({ success: true, settings: await exchangeRateService.getAdminSettings() });
  });

  router.put('/exchange-rates', async (c) => {
    try {
      const body = await c.req.json();
      const userId = c.get('userId') || 1;
      const settings = await exchangeRateService.updateConfig({
        apiKey: body.apiKey,
        clearApiKey: Boolean(body.clearApiKey),
        spreadsheetId: body.spreadsheetId,
        sheetRange: body.sheetRange,
        csvUrl: body.csvUrl,
      });

      await sqlStmt(
        db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'UPDATE_EXCHANGE_RATE_CONFIG', 'store_settings', '1', ?)`,
        userId,
        JSON.stringify(
          sanitizeAuditPayload({
            hasApiKey: settings.hasApiKey,
            spreadsheetId: settings.spreadsheetId,
            sheetRange: settings.sheetRange,
            hasCsvUrl: Boolean(settings.csvUrl),
          })
        )
      ).run();

      return c.json({
        success: true,
        message: 'Đã lưu cấu hình nguồn tỷ giá Google Sheets',
        settings,
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi lưu cấu hình tỷ giá' }, 400);
    }
  });

  router.post('/exchange-rates/sync', async (c) => {
    try {
      const body = await c.req.json().catch(() => ({}));
      const userId = c.get('userId') || 1;

      if (
        body.apiKey !== undefined ||
        body.spreadsheetId !== undefined ||
        body.sheetRange !== undefined ||
        body.csvUrl !== undefined
      ) {
        await exchangeRateService.updateConfig({
          apiKey: body.apiKey,
          spreadsheetId: body.spreadsheetId,
          sheetRange: body.sheetRange,
          csvUrl: body.csvUrl,
        });
      }

      const currentCfg = await exchangeRateService.getAdminSettings();
      const hasGoogleSource = Boolean((currentCfg.hasApiKey && currentCfg.spreadsheetId) || currentCfg.csvUrl);

      const rates = await exchangeRateService.syncRates({
        force: true,
        strictGoogle: hasGoogleSource,
      });

      await sqlStmt(
        db,
        `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, new_values)
         VALUES (?, 'SYNC_EXCHANGE_RATES', 'store_settings', '1', ?)`,
        userId,
        JSON.stringify(rates)
      ).run();

      return c.json({
        success: true,
        message: `Đã cập nhật tỷ giá ngày ${rates.vnDate}: 1 USD = ${rates.usdVnd.toLocaleString('vi-VN')} ₫, 1 NT$ = ${rates.twdVnd.toLocaleString('vi-VN')} ₫`,
        rates,
        settings: await exchangeRateService.getAdminSettings(),
      });
    } catch (err: any) {
      return c.json({ error: err.message, title: 'Lỗi đồng bộ tỷ giá Google Sheets' }, 400);
    }
  });

  return router;
}
