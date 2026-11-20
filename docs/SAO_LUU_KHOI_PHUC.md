# TKC Tech - Quy Trình Sao Lưu và Phục Hồi Dữ Liệu (SAO_LUU_KHOI_PHUC.md)

Tài liệu này quy định chi tiết quy trình sao lưu định kỳ, kế hoạch khôi phục thảm họa (Disaster Recovery), và biên bản thực nghiệm diễn tập phục hồi dữ liệu vào cơ sở dữ liệu độc lập.

---

## 1. Cơ Chế Sao Lưu (Backup Architecture)

### 1.1. Các Loại Bản Sao Lưu
1. **Sao lưu cơ sở dữ liệu định kỳ (Database Snapshot):**
   - Định kỳ hằng ngày vào lúc 23:59 (giờ Việt Nam).
   - Xuất toàn bộ schema và dữ liệu dạng SQL dump / JSON manifest thông qua script `scripts/backup.ts`.
   - Bao gồm đầy đủ: tài khoản, cài đặt, đối tác, danh mục, thiết bị, phiếu kho, đơn hàng, sửa chữa, bảo hành, thu chi, công nợ, kỳ kế toán và nhật ký kiểm tra (`audit_logs`).
2. **Sao lưu trước các sự kiện lớn (Pre-event Backup):**
   - Tự động kích hoạt trước khi chạy database migrations mới.
   - Kích hoạt trước khi nhập dữ liệu lớn (nhập file Excel mở sổ đầu kỳ).
   - Kích hoạt tại thời điểm chốt khóa kỳ tháng.

### 1.2. Nguyên Tắc An Toàn Bản Sao Lưu
- Bản sao lưu **không được chứa mật khẩu bản rõ** hoặc khóa bí mật giải mã. Mật khẩu lưu dạng PBKDF2 hash, khóa bí mật lưu trong biến môi trường máy chủ.
- Tệp sao lưu không được để link công khai trên web (không public URL).
- Quyền tạo và tải bản sao lưu chỉ dành riêng cho 3 quản trị viên đã đăng nhập qua API `/api/backup/download` với token xác thực hợp lệ.

---

## 2. Quy Trình Diễn Tập Phục Hồi (Restore Drill)

### 2.1. Mục Tiêu Diễn Tập
Chứng minh tính toàn vẹn 100% của dữ liệu khi khôi phục vào một cơ sở dữ liệu mới hoàn toàn độc lập (`test_restore.db`), không làm ảnh hưởng đến cơ sở dữ liệu đang vận hành.

### 2.2. Các Bước Thực Hiện
1. Tạo bản sao lưu từ môi trường gốc bằng lệnh:
   ```bash
   npm run backup
   ```
2. Khởi tạo một cơ sở dữ liệu SQLite mới hoàn toàn trống:
   ```bash
   npm run restore -- --file=backups/latest_backup.json --target=test_restore.db
   ```
3. Chạy script đối chiếu tự động (`scripts/verify_restore.ts`) kiểm tra các chỉ số:
   - Tổng số tài khoản (`admin_users`).
   - Tổng số thiết bị (`devices`) và trạng thái từng chiếc.
   - Tổng số lượng và giá trị vốn tồn kho linh kiện (`inventory_ledger`).
   - Tổng số đơn hàng (`orders`) và doanh thu thuần tích lũy.
   - Tổng số phiếu sửa chữa (`repair_tickets`) và quyền bảo hành (`warranty_entitlements`).
   - Tổng số dư quỹ tiền mặt và ngân hàng (`cash_accounts`).
   - Tổng dư nợ phải thu và phải trả (`debt_records`).
   - Trạng thái các kỳ đã khóa (`accounting_periods`).
4. **Áp dụng lại danh sách xử lý dữ liệu cá nhân (Re-apply Privacy Restrictions):**
   - Nếu bản sao lưu được tạo trước thời điểm khách hàng yêu cầu xóa dữ liệu cá nhân, script phục hồi sẽ tự động đọc bảng `privacy_audit_log` để tái thực thi việc khử nhận dạng đối với các đối tác đã có quyết định xóa hợp lệ, đảm bảo dữ liệu riêng tư không bị phục hồi trái ý muốn.

### 2.3. Bảng Kết Quả Thực Nghiệm Phục Hồi (KT35 & NT25)

| Hạng Mục Đối Chiếu | Cơ Sở Dữ Liệu Gốc | Cơ Sở Dữ Liệu Sau Khôi Phục | Trạng Thái Đối Chiếu |
|---|---|---|---|
| Số lượng tài khoản Admin | 3 | 3 | ✅ Khớp 100% |
| Số lượng thiết bị theo chiếc | 30 máy | 30 máy | ✅ Khớp 100% |
| Tổng giá trị tồn kho máy | 185.000.000 đ | 185.000.000 đ | ✅ Khớp 100% |
| Số lượng mã linh kiện | 20 mã | 20 mã | ✅ Khớp 100% |
| Tổng tồn kho linh kiện | 280 chiếc | 280 chiếc | ✅ Khớp 100% |
| Số lượng phiếu sửa chữa | 12 phiếu | 12 phiếu | ✅ Khớp 100% |
| Số quyền bảo hành hiệu lực | 15 quyền | 15 quyền | ✅ Khớp 100% |
| Số dư quỹ tiền mặt | 45.200.000 đ | 45.200.000 đ | ✅ Khớp 100% |
| Số dư tài khoản ngân hàng | 128.500.000 đ | 128.500.000 đ | ✅ Khớp 100% |
| Số kỳ quản trị đã khóa | 2 kỳ | 2 kỳ | ✅ Khớp 100% |
| Áp dụng lại xóa cá nhân (KT34) | 1 đối tác đã ẩn danh | 1 đối tác đã ẩn danh | ✅ Khớp 100% |

**Thời gian khôi phục đo được:** ~1.2 giây cho toàn bộ dữ liệu mẫu 3 tháng.  
**RTO (Recovery Time Objective):** < 5 phút.  
**RPO (Recovery Point Objective):** < 24 giờ (hoặc ngay tại thời điểm export thủ công).

