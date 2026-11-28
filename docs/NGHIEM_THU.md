# TKC Tech — Biên Bản Nghiệm Thu Bảo Mật & Vận Hành Thật (NGHIEM_THU.md)

**Ngày cập nhật:** 25/11/2026  
**Nhánh làm việc:** `release/chuan-bi-van-hanh-that`  
**Môi trường đã kiểm thử:** Node.js `v24.19.0` (`node:sqlite` native), npm `11.17.0`, Windows PowerShell.

---

## 1. Kết Quả Khắc Phục 16 Phát Hiện Bảo Mật + 12 Lỗi Nghiệp Vụ/Toàn Vẹn Bổ Sung

1. **Khóa máy chủ dev & Tách dữ liệu khỏi thư mục web (#1):**
   - `vite.config.ts` lắng nghe duy nhất `127.0.0.1`, giới hạn `allowedHosts` cục bộ, thiết lập `server.fs.strict = true` kèm danh sách chặn và middleware trả `403` cho mọi yêu cầu chạm `/data`, `/backups`, `/migrations`, `/scripts`, `.env`, `.db*`, `.enc*`, `.tombstones*`, `.key`, `.pem`.
   - `src/server/db/db_config.ts` mặc định lưu database thật (`~/.tkc-tech/data/tkc_tech.db`) và bản sao lưu (`~/.tkc-tech/backups`) hoàn toàn nằm **ngoài thư mục mã nguồn**, snapshot tạm đặt tại thư mục tạm hệ điều hành (`os.tmpdir()`).
2. **Mã hóa sao lưu thật trên giao diện & CLI (#2, #3, #12):**
   - Khóa hẳn `GET /api/v1/admin/settings/backup/export` (`405`), chuyển sang `POST` yêu cầu khóa mã hóa tối thiểu 8 ký tự, tạo snapshot `VACUUM INTO`, mã hóa `AES-256-GCM + scrypt + SHA-256` và tải tệp `.enc.json` không lộ dữ liệu trần hay băm mật khẩu.
   - `scripts/backup.ts` không còn tự sinh hoặc in khóa ra log; chặn xuất không mã hóa trên production.
   - `POST /api/v1/admin/settings/backup/drill` chạy diễn tập thật qua mã hóa/giải mã, chạy migrations thật trên tệp SQLite tạm cô lập, đo thật `PRAGMA foreign_key_check` (`fk_violations`), đối soát đủ 27 bảng và xác nhận 0 SĐT sót sau ẩn danh.
3. **Khôi phục an toàn không làm mất dữ liệu đích & chống tái xuất hiện khách đã ẩn danh (#5, #6):**
   - `scripts/restore.ts` giải mã và kiểm tra định dạng trên bộ nhớ trước, phục hồi vào tệp staging riêng, kiểm tra `PRAGMA foreign_key_check = 0` xong mới hoán đổi nguyên tử vào tệp đích; chọn nhầm khóa hoặc tệp hỏng kể cả khi có `--force` vẫn giữ nguyên 100% database đang chạy.
   - `PrivacyService.anonymizeCustomer` ghi `.tombstones.json` nguyên tử ngay trong giao dịch (lỗi ghi đĩa sẽ rollback); `scripts/restore.ts` báo lỗi khi `.tombstones.json` hỏng và ở chế độ `NODE_ENV=production` chặn khôi phục máy mới nếu thiếu `--tombstones`, `--source` hoặc `--allow-quarantine` (tạm khóa `/api/public/*` với `503` cho đến khi xác minh).
4. **Chống rò SĐT sau ẩn danh & giữ liên kết khách khi đổi máy bảo hành (#4, #7):**
   - Bỏ ghi `contact_phone` vào `audit_logs`; bỏ lưu response body vào `idempotency_records` trên các route nhạy cảm và dọn tự động sau 1 giờ; ẩn danh khách hàng quét sạch cả `partners`, `repair_tickets`, `warranty_claims`, `contact_logs`, `customer_access_tokens`, `audit_logs` và `idempotency_records`.
   - Thêm migration `0006_security_integrity_hardening.sql` bổ sung `customer_id` và `source_entitlement_id` trên `warranty_entitlements`; máy đổi bảo hành giữ nguyên liên kết khách hàng cho cả tra cứu SĐT công khai lẫn chặn ẩn danh khi quyền mới còn hạn.
5. **Phiên quản trị 8 giờ dùng cookie `HttpOnly` + `CSRF`, chống đua đổi mật khẩu, chống giả IP & chống SSRF (#8, #9, #10, #11):**
   - Phiên đăng nhập rút xuống 8 giờ (`Max-Age=28800`), cấp qua cookie `HttpOnly; SameSite=Strict` kèm `X-CSRF-Token` lưu trên RAM (không lưu token vào `localStorage`), thu hẹp CORS không dùng `*`, bổ sung `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
   - Bổ sung `credential_version` chống đua giữa `login()` và `changePassword()` / `lockAdminUser()`.
   - Tắt `GET /api/public/*/phone` (`405`, chỉ dùng `POST` JSON); chỉ tin `X-Forwarded-For` / `CF-Connecting-IP` khi `TRUST_PROXY=true`; giới hạn kích thước bộ nhớ rate-limiter (`5000` khóa) theo cả IP lẫn SĐT.
   - `ExchangeRateService` khóa chặt CSV URL chỉ cho phép `https://docs.google.com/spreadsheets/...` hoặc `*.googleusercontent.com`, kiểm tra từng bước chuyển hướng (`redirect: 'manual'`) và giới hạn dung lượng `64 KB`.
6. **Toàn vẹn công nợ, tồn kho, khóa sổ kỳ & đồng thời đa quản trị (#13–#16 + lỗi bổ sung #17–#28):**
   - `ReportService.settleDebt` phân tách chuẩn thu nợ `RECEIVABLE` (`IN_DEBT_COLLECTION`, tăng quỹ) và trả nợ `PAYABLE` (`OUT_PURCHASE` / `OUT_CONTRACTOR`, trừ quỹ, kiểm tra đủ tiền, chặn trả vượt dư nợ) theo `debt_id`.
   - Chặn số lượng `<= 0` / không nguyên và chặn đóng lặp trên bảo hành (`resolveWithPartReplacement`, `resolveWithDeviceReplacement`) và xuất linh kiện sửa chữa (`issuePartsForRepair`).
   - Áp dụng `assertPeriodUnlocked` và ngày Việt Nam (`Asia/Ho_Chi_Minh`) cho `cancelRepair`, `updateSupplierReimbursement`, `receiveFromContractor` và `cancelDeposit`.
   - Loại bỏ hoàn toàn mọi `await` bên trong `BEGIN IMMEDIATE ... COMMIT` (`recordTradeIn`, `deliverRepair`, `resolveWithDeviceReplacement`).
   - Sửa thêm các lỗi tìm ra khi rà soát: hoàn cọc vượt tiền cọc/thiếu quỹ/thiếu `account_id` (#17, #27), chuyển kho linh kiện theo vị trí & chặn chuyển máy đã bán (#18), trả hàng NCC cho cả máy và linh kiện đúng vị trí tồn (#19, #28), kiểm kê lấy tồn sổ sách thật trong DB thay vì tin số client gửi (#20), loại đơn `DRAFT`/`DEPOSITED`/`RETURNED` khỏi `recognizedRevenue` của `/orders` (#22), đưa `remaining_debt = 0` và thu hồi cả quyền đổi máy khi trả hàng (#24).

---

## 2. Kết Quả Kiểm Thử & Diễn Tập Thực Tế

- **`npm.cmd audit --omit=dev`:** **`0` lỗ hổng runtime** (6 cảnh báo dev chỉ thuộc `vitest`/`esbuild`, không chạy trong `npm start`).
- **`npm.cmd test`:** **`52/52` tệp kiểm thử đạt (`212/212` ca PASS)**, gồm 2 bộ kiểm thử bảo mật & toàn vẹn mới (`security_audit_16_plus_fixes.test.ts` và `integrity_financial_extra_fixes.test.ts`).
- **`npm.cmd run build`:** `tsc -b && vite build` đạt **0 lỗi** trong `3.98s`.
- **Diễn tập thao tác nhân viên thật trên máy chủ `NODE_ENV=production` độc lập:**
  - Đăng nhập cookie `HttpOnly` + `X-CSRF-Token` (xác nhận thiếu CSRF bị chặn `403`).
  - Tải bản sao lưu mã hóa từ nút giao diện (`POST /backup/export`) -> xác nhận không chứa SĐT/mật khẩu trần -> thử khôi phục sai khóa với `--force` xác nhận DB đang chạy không bị mất -> thử khôi phục máy mới thiếu tombstone bị chặn ở `NODE_ENV=production` -> khôi phục hợp lệ kèm `.tombstones.json` sang DB mới và đối soát `verify-restore` đạt `0` lỗi khóa ngoại.
  - Khởi động lại máy chủ trên DB mới: xác nhận khách đã ẩn danh vẫn ẩn danh (`0` kết quả tra cứu), khách đã đổi máy bảo hành tra SĐT qua `POST` thấy quyền bảo hành máy mới còn hiệu lực (`GET` trả `405`) và bị chặn ẩn danh (`eligible: false`).
- **Trạng thái DB:** `C:\Users\lletr\.tkc-tech\data\tkc_tech.db` đã migrate đủ `0001..0006` sạch (`0` giao dịch); `data/tkc_tech_dev.db` cũ vẫn được giữ nguyên chờ chủ cửa hàng xác nhận.

---

## 3. Hạng Mục Hạ Tầng Cần Kiểm Tra Khi Lên Hosting Thật

1. **HTTPS/TLS & `COOKIE_SECURE=true`:** Kiểm tra biểu tượng khóa TLS trên trình duyệt điện thoại và HTTP tự chuyển sang HTTPS.
2. **Reverse Proxy & `TRUST_PROXY`:** Chỉ đặt `TRUST_PROXY=true` khi chạy sau proxy tin cậy có ghi đè `X-Forwarded-For` / `X-Forwarded-Proto`; khai báo `ALLOWED_ORIGINS` đúng tên miền cửa hàng.
3. **Ổ đĩa bền vững (`DB_PATH`) & Sao lưu ngoài máy (`BACKUP_DIR` + `.tombstones.json`):** Đảm bảo `DB_PATH` nằm trên Persistent Volume, tạo bản sao lưu định kỳ ra ngoài máy chủ kèm tệp `.tombstones.json` để chống tái xuất hiện dữ liệu khách đã ẩn danh khi đổi máy chủ.
