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
  - Khóa mã hóa tối thiểu 8 ký tự bắt buộc phải do chủ cửa hàng cung cấp (nhập trực tiếp trên giao diện **Sao lưu & Dữ liệu** / **Cài đặt**, hoặc truyền qua `--key` / biến môi trường `BACKUP_KEY` ở dòng lệnh).
  - Hệ thống **không bao giờ** tự sinh khóa ngẫu nhiên rồi in ra log và **không cho phép** tải bản sao lưu JSON trần không mã hóa (`GET /backup/export` trả `405`, cờ `--unencrypted` bị khóa trên production).
  - Chủ cửa hàng phải lưu trữ khóa phục hồi độc lập tại nơi an toàn (trình quản lý mật khẩu cá nhân, USB bảo mật cất két sắt) và sao chép kèm tệp `<ten_db>.tombstones.json` khi sao lưu ra ngoài máy chủ.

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
# 1. Đặt khóa mã hóa bí mật (>= 8 ký tự) trong phiên làm việc và sao lưu database vận hành ngoài thư mục web
$env:BACKUP_KEY = "<KHOA_MA_HOA_SAO_LUU_CUA_CHU_CUA_HANG>"
npm.cmd run backup -- --db "C:\TKC_Data\tkc_tech.db" --out "C:\TKC_Backups\tkc_backup_$(Get-Date -Format 'yyyyMMdd_HHmm').enc.json"

# 2. Xóa biến khóa khỏi phiên PowerShell sau khi hoàn tất
Remove-Item Env:BACKUP_KEY -ErrorAction SilentlyContinue
```

### 2.2. Lệnh Phục Hồi Dữ Liệu An Toàn (Staging + Không Phá Hủy Dữ Liệu Đích)
> [!IMPORTANT]
> - Công cụ luôn giải mã, kiểm tra chữ ký `AES-256-GCM`/`SHA-256`, phục hồi sang tệp tạm và chạy `PRAGMA foreign_key_check` **trước khi** chạm vào tệp database đích. Nếu chọn sai khóa hoặc tệp sao lưu hỏng (kể cả khi có `--force`), database hiện tại vẫn còn nguyên 100%.
> - Trên môi trường `NODE_ENV=production`, khi phục hồi sang máy mới cần truyền kèm `--tombstones <file.tombstones.json>` (hoặc `--source <live.db>`) để tự động tái áp dụng ẩn danh khách đã yêu cầu xóa dữ liệu; nếu thiếu cả hai, có thể dùng `--allow-quarantine` để phục hồi ở chế độ tạm khóa tra cứu công khai (`503`) cho đến khi rà soát xong.

```powershell
# Phục hồi vào database mới độc lập từ tệp sao lưu đã mã hóa kèm tệp tombstones
$env:BACKUP_KEY = "<KHOA_MA_HOA_SAO_LUU_CUA_CHU_CUA_HANG>"
npm.cmd run restore -- --in "C:\TKC_Backups\tkc_backup_YYYYMMDD_HHMM.enc.json" --target "C:\TKC_Backups\restored_verify.db" --tombstones "C:\TKC_Data\tkc_tech.db.tombstones.json"
Remove-Item Env:BACKUP_KEY -ErrorAction SilentlyContinue
```

### 2.3. Lệnh Đối Soát Toàn Diện Sau Phục Hồi
Sau khi phục hồi, chạy script đối chiếu tự động để so khớp 100% dữ liệu và dòng tiền giữa nguồn và đích:
```powershell
npm.cmd run verify-restore -- --source data/tkc_tech.db --target data/restored_verify.db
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
