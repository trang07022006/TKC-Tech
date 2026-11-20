# TKC Tech — Quy Trình Sao Lưu và Phục Hồi Dữ Liệu (SAO_LUU_KHOI_PHUC.md)

Tài liệu này quy định chi tiết quy trình sao lưu định kỳ, cơ chế tạo snapshot nhất quán trong khi hệ thống đang ghi, mã hóa bảo vệ thông tin khách hàng, kế hoạch khôi phục thảm họa (Disaster Recovery), và kịch bản diễn tập phục hồi vào cơ sở dữ liệu độc lập.

---

## 1. Cơ Chế Sao Lưu Nhất Quán & Mã Hóa An Toàn

### 1.1. Bản Sao Lưu Điểm-Thời-Gian (Point-in-Time Snapshot)
- **Tạo snapshot nguyên tử:** Script `scripts/backup.ts` sử dụng câu lệnh `VACUUM INTO` của SQLite để tạo bản snapshot tạm thời hoàn toàn nhất quán về mặt giao dịch ngay cả khi cửa hàng đang có nhân viên thực hiện bán hàng hoặc ghi sổ quỹ.
- **Dữ liệu được sao lưu:** Bao gồm toàn bộ cấu trúc bảng và dữ liệu 27 bảng nghiệp vụ: tài khoản quản trị (đã băm PBKDF2), cấu hình cửa hàng, đối tác, thiết bị từng chiếc, linh kiện, phiếu kho, đơn hàng, bảo hành, sửa chữa, quỹ tiền mặt, ngân hàng, công nợ, kỳ kế toán, nhật ký kiểm toán và nhật ký xóa dữ liệu cá nhân (`privacy_audit_log`).

### 1.2. Mã Hóa AES-256-GCM & Kiểm Tra Toàn Vẹn
- **Thuật toán mã hóa:** Chuẩn công nghiệp `AES-256-GCM` kết hợp hàm phái sinh khóa `scrypt` với muối ngẫu nhiên (salt 16 bytes) và IV 12 bytes.
- **Xác thực toàn vẹn (Integrity Check):** Bản mã hóa được bảo vệ bởi GCM Authentication Tag và mã băm `SHA-256` của toàn bộ ciphertext. Mọi hành vi sửa đổi dữ liệu hay nhập sai khóa giải mã sẽ bị phát hiện và từ chối khôi phục ngay lập tức.
- **Nguyên tắc quản lý khóa (Secret Separation):**
  - Khóa giải mã được truyền qua tham số `--key` hoặc biến môi trường `BACKUP_KEY`.
  - Tuyệt đối không lưu khóa trong file sao lưu hoặc đẩy lên kho mã nguồn Git.
  - Chủ cửa hàng phải lưu trữ khóa phục hồi độc lập tại nơi an toàn (ví dụ: trình quản lý mật khẩu cá nhân, USB bảo mật cất két sắt).

### 1.3. Lưu Trữ Ngoài Máy (Offsite Backup) & Vòng Đời Bản Sao Lưu
- **Lưu trữ ngoài máy:** Tệp sao lưu sau khi tạo cần được sao chép ra thiết bị lưu trữ ngoài (ổ cứng gắn ngoài, USB bảo mật) hoặc đồng bộ lên bộ nhớ đám mây riêng tư có phân quyền nghiêm ngặt.
- **Chính sách lưu trữ:**
  - Sao lưu hằng ngày: Lưu trữ trong 30 ngày gần nhất.
  - Sao lưu chốt kỳ tháng: Lưu trữ vĩnh viễn phục vụ đối soát thuế và kế toán.
  - Các bản sao lưu quá hạn cần được hủy an toàn (xóa vĩnh viễn ghi đè).

---

## 2. Quy Trình Vận Hành Bằng Dòng Lệnh (CLI)

### 2.1. Lệnh Sao Lưu Dữ Liệu
```powershell
# 1. Sao lưu database mặc định với khóa mã hóa chỉ định
npm.cmd run backup -- --key "MatKhauSaoLuu@TKC2026"

# 2. Sao lưu database chỉ định cụ thể (ví dụ bản production)
npm.cmd run backup -- --db data/tkc_tech.db --out backups/tkc_backup_20261120.enc.json --key "MatKhauSaoLuu@TKC2026"

# 3. Sao lưu không mã hóa (chỉ dùng cho môi trường kiểm thử nội bộ)
npm.cmd run backup -- --db data/tkc_tech_dev.db --out backups/test_plain.json --unencrypted
```

### 2.2. Lệnh Phục Hồi Dữ Liệu Vào Cơ Sở Dữ Liệu Độc Lập
> [!IMPORTANT]
> Script phục hồi có cơ chế bảo vệ: nếu file đích đã tồn tại và không rỗng, script sẽ từ chối ghi đè để tránh vô tình phá hủy database đang vận hành. Để ghi đè có chủ đích, cần thêm cờ `--force`.

```powershell
# Phục hồi vào database mới độc lập từ tệp sao lưu đã mã hóa
npm.cmd run restore -- --in backups/tkc_backup_20261120.enc.json --target data/restored_test.db --key "MatKhauSaoLuu@TKC2026"
```

### 2.3. Lệnh Đối Soát Toàn Diện Sau Phục Hồi
Sau khi phục hồi, chạy script đối chiếu tự động để so khớp 100% dữ liệu và dòng tiền giữa nguồn và đích:
```powershell
npm.cmd run verify-restore -- --source data/tkc_tech.db --target data/restored_test.db
```

---

## 3. Bảng Chỉ Mục Đối Soát Phục Hồi (KT35 & NT25)

Script `scripts/verify_restore.ts` tự động đối soát các chỉ mục then chốt sau:

| Chỉ Mục Đối Soát | Cơ Chế Kiểm Tra | Tiêu Chuẩn Nghiệm Thu |
|---|---|---|
| Kiểm tra khóa ngoại (`PRAGMA foreign_key_check`) | Quét toàn bộ ràng buộc quan hệ | 0 vi phạm (Pass) |
| Tài khoản quản trị (`admin_users`) | Đếm số lượng tài khoản | Khớp 100% |
| Danh mục thiết bị (`devices`) | Đếm tổng số lượng máy | Khớp 100% |
| Tồn kho linh kiện (`inventory_ledger_qty`) | Tổng lượng linh kiện theo sổ kho | Khớp 100% |
| Đơn hàng bán (`orders`) | Đếm số lượng đơn hàng | Khớp 100% |
| Doanh thu thuần tích lũy (`orders_total_rev`) | Tổng giá trị đơn hàng | Khớp 100% |
| Hồ sơ sửa chữa (`repair_tickets`) | Tổng số phiếu sửa chữa | Khớp 100% |
| Quyền bảo hành (`warranty_entitlements`) | Tổng số quyền bảo hành | Khớp 100% |
| Số dư tiền quỹ (`cash_balance`) | Tổng cân đối thu/chi tất cả các quỹ | Khớp 100% (0đ sai lệch) |
| Công nợ khách & đối tác (`debt_records`) | Tổng số bản ghi công nợ | Khớp 100% |
| Kỳ kế toán đã khóa (`accounting_periods`) | Số kỳ kế toán và trạng thái khóa | Khớp 100% |
| Tái áp dụng khử nhận dạng (KT34) | Quét bảng `privacy_audit_log` | Tự động khử nhận dạng khách đã xóa |

---

## 4. Kế Hoạch Ứng Phó Khi Mất Máy Chủ (Disaster Recovery Plan)

Khi máy chủ bị hỏng hoặc mất thiết bị:
1. **Thiết lập máy chủ mới:** Cài đặt Node.js v24+, tải mã nguồn từ kho Git được cấp quyền.
2. **Cài đặt thư viện:** Chạy `npm.cmd ci --omit=dev`.
3. **Lấy bản sao lưu ngoài máy:** Tải bản sao lưu mới nhất (`*.enc.json`) từ bộ nhớ ngoài.
4. **Phục hồi cơ sở dữ liệu:**
   ```powershell
   npm.cmd run restore -- --in backups/tkc_tech_backup_latest.enc.json --target data/tkc_tech.db --key "<MẬT_KHẨU_CẤT_KÉT>"
   ```
5. **Chạy Migration bổ sung (nếu có):**
   ```powershell
   npm.cmd run migrate -- --db data/tkc_tech.db
   ```
6. **Đối soát & Khởi động lại dịch vụ:**
   ```powershell
   npm.cmd run start
   ```
- **Thời gian phục hồi mục tiêu (RTO):** < 5 phút.
- **Mức độ mất dữ liệu mục tiêu (RPO):** Tối đa 24 giờ (hoặc kể từ lần sao lưu gần nhất).
