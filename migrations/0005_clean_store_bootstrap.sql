-- TKC Tech Database Schema - Migration 0005
-- Clean store structural bootstrap (0 transactions, 0 inventory, 0 balances)
-- Ensures a newly initialized clean database can record real purchases, sales, and cash movements immediately.

INSERT OR IGNORE INTO store_settings (
  id, store_name, tagline, phone, address, website, bank_name, bank_account_no, bank_account_name, vat_policy_notes
) VALUES (
  1, 'TKC Tech', 'Điện thoại • Sửa chữa • Bảo hành', '', '', '', '', '', '', ''
);

INSERT OR IGNORE INTO cash_accounts (id, account_code, account_name, account_type, current_balance)
VALUES
  (1, 'QUY_TIEN_MAT', 'Quỹ tiền mặt tại quầy', 'CASH', 0),
  (2, 'NH_CHUYEN_KHOAN', 'Tài khoản ngân hàng', 'BANK', 0);

INSERT OR IGNORE INTO categories (id, code, name, type, sort_order)
VALUES
  (1, 'PHONE', 'Điện thoại', 'PHONE', 1),
  (2, 'PART', 'Linh kiện sửa chữa', 'PART', 2),
  (3, 'ACCESSORY', 'Phụ kiện', 'ACCESSORY', 3),
  (4, 'SERVICE', 'Dịch vụ kỹ thuật', 'SERVICE', 4);

INSERT OR IGNORE INTO warranty_policies (id, policy_name, version, terms_text, is_active)
VALUES (
  1,
  'Chính sách bảo hành tiêu chuẩn TKC Tech',
  1,
  'Giao đúng mô tả, bao test rõ ràng, bảo hành minh bạch theo tem niêm phong và dữ liệu điện tử tại TKC Tech. Không bảo hành rơi vỡ, tì đè, vào nước, cháy nổ hoặc tự ý can thiệp phần cứng.',
  1
);
