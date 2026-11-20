# TKC Tech - Quyết Định Kiến Trúc Kỹ Thuật (QUYET_DINH.md)

Tài liệu này ghi lại toàn bộ các quyết định kiến trúc, thư viện, mô hình dữ liệu và giải pháp kỹ thuật được áp dụng trong quá trình xây dựng hệ thống website và quản lý cho **TKC Tech**.

---

## 1. Kiến Trúc Tổng Thể

Hệ thống được thiết kế theo mô hình **Monorepo / Clean Architecture** hướng Edge-native:

```text
├── src/
│   ├── client/          # Giao diện người dùng (React 19, TypeScript, Tailwind CSS, Vite)
│   │   ├── components/  # Component tái sử dụng: Modal, Table, OfflineBanner, PrintLayout
│   │   ├── pages/       # 11 màn hình nghiệp vụ chính theo đặc tả Word
│   │   ├── hooks/       # Custom hooks: useAuth, useOffline, useApi
│   │   └── utils/       # Định dạng tiền VND, ngày giờ VN, in ấn
│   ├── server/          # Máy chủ API trên Cloudflare Workers (Hono framework)
│   │   ├── auth/        # Xác thực 3 admin, phiên cookie, rate limiting
│   │   ├── routes/      # Endpoints: orders, repairs, warranties, inventory, cash, reports
│   │   ├── middleware/  # Kiểm tra phiên, audit log, idempotency, error handling
│   │   └── index.ts     # Workers fetch handler & routing
│   └── domain/          # Quy tắc nghiệp vụ lõi (thuần TypeScript, zero dependencies)
│       ├── money.ts     # Tính toán tiền tệ VND, giá vốn bình quân, làm tròn bảo toàn tổng
│       ├── dates.ts     # Ranh giới ngày 00:00-23:59 Asia/Ho_Chi_Minh, năm nhuận, hạn bảo hành
│       ├── invariants.ts# Kiểm tra 20 bất biến nghiệp vụ
│       └── privacy.ts   # Quy tắc kiểm tra điều kiện và khử nhận dạng thông tin cá nhân
├── migrations/          # Các tệp SQL migration có phiên bản cho Cloudflare D1
├── seed/                # Fixture dữ liệu mẫu có thể tái tạo (3 admin, 30 máy, 20 linh kiện...)
├── tests/
│   ├── unit/            # Kiểm thử logic tính toán thuần, tiền tệ, ngày giờ
│   ├── integration/     # Kiểm thử API, D1 transactions, tranh chấp máy, idempotency, chốt kỳ
│   └── e2e/             # Kiểm thử trải nghiệm giao diện di động và luồng in ấn
└── docs/                # Toàn bộ tài liệu quy trình, đối chiếu, vận hành
```

---

## 2. Các Quyết Định Kỹ Thuật Chính

### 2.1. Framework Backend: Hono trên Cloudflare Workers
- **Căn cứ:** Hono là web framework siêu nhẹ (< 15KB), được thiết kế tối ưu riêng cho Cloudflare Workers, hỗ trợ đầy đủ Web Standards (Request, Response, Fetch API).
- **Lợi ích:** Không phụ thuộc Node.js runtime nặng nề, khởi động tức thì (0ms cold start), tương thích 100% với môi trường Workers và dễ dàng kiểm thử tích hợp bằng Hono `app.request()`.

### 2.2. Cơ Sở Dữ Liệu: Cloudflare D1 (SQLite Engine)
- **Căn cứ:** D1 là cơ sở dữ liệu quan hệ native của Cloudflare, lưu trữ trên SQLite, hỗ trợ SQL chuẩn, khóa ngoại (`FOREIGN KEY`), chỉ mục (`INDEX`) và ràng buộc duy nhất (`UNIQUE`).
- **Giao dịch nguyên tử (ACID Transactions):** D1 không hỗ trợ cú pháp `BEGIN TRANSACTION ... COMMIT` thủ công qua HTTP API thông thường, nhưng cung cấp cơ chế **`db.batch([stmt1, stmt2, ...])`**. Toàn bộ các câu lệnh trong `batch` được thực thi bên trong một SQLite transaction duy nhất. Nếu bất kỳ câu lệnh nào thất bại hoặc vi phạm ràng buộc (ví dụ `CHECK(available_qty >= 0)`), toàn bộ batch sẽ tự động rollback mà không để lại dữ liệu dở dang.

### 2.3. Giải Pháp Xác Thực và Quản Lý Phiên (Authentication & Sessions)
- **Chuẩn mật khẩu:** Sử dụng thuật toán **PBKDF2** với SHA-256 và 100.000 iterations (thông qua Web Crypto API native `crypto.subtle`), salt ngẫu nhiên 16 bytes. Tuyệt đối không tự sáng chế thuật toán băm mật khẩu và không dùng thư viện ngoài có native C bindings không tương thích Workers.
- **Quản lý phiên (Session Management):** Token phiên ngẫu nhiên 32 bytes (`crypto.getRandomValues`), lưu băm SHA-256 trong bảng `admin_sessions`. Hỗ trợ thu hồi phiên (`revoked_at`), kiểm tra hạn phiên (`expires_at`), và chống tự khóa tài khoản quản trị hoạt động cuối cùng.
- **Nguyên tắc bình đẳng quyền:** Cả 3 tài khoản quản trị mang role `ADMIN`, có cùng quyền hạn trên toàn bộ hệ thống.

### 2.4. Tính Toán Tiền Tệ và Giá Vốn
- **Tiền tệ:** Tiền giao dịch lưu dưới dạng **số nguyên (integer VND)**. Mọi phép cộng trừ thu chi, tiền cọc, công nợ đều thực hiện trên số nguyên để tránh triệt để sai số dấu phẩy động nhị phân (`0.1 + 0.2 != 0.3`).
- **Giá vốn bình quân liên hoàn (Linh kiện):** Sau mỗi lần nhập kho, giá vốn bình quân mới được tính lại. Khi xuất kho, số tiền giá vốn làm tròn về đồng nguyên; phần chênh lệch làm tròn được bảo toàn và cập nhật vào giá trị tồn kho còn lại nhằm đảm bảo bất biến: `Tổng giá trị vốn xuất + Tổng giá trị vốn còn lại = Tổng giá trị vốn đã nhập`.

### 2.5. Xử Lý Tranh Chấp Đồng Thời (Concurrency Control)
- **Optimistic Concurrency Control (OCC):** Áp dụng cột `version INTEGER DEFAULT 1` trên các bảng giao dịch quan trọng (`orders`, `repair_tickets`, `devices`).
- Khi cập nhật: `UPDATE devices SET status = 'RESERVED', version = version + 1 WHERE id = ? AND version = ? AND status = 'IN_STOCK'`.
- Kết hợp với ràng buộc trong batch: Nếu `changes === 0`, lệnh xem như thất bại và batch rollback, trả về mã lỗi HTTP 409 Conflict yêu cầu tải lại dữ liệu mới nhất.

### 2.6. Cơ Chế Idempotency (Chống Gửi Lặp)
- Bảng `idempotency_records` lưu: `key`, `scope`, `user_id`, `request_hash`, `response_code`, `response_body`, `created_at`.
- Khi client gửi kèm header `Idempotency-Key`:
  1. Kiểm tra xem key đã tồn tại trong DB chưa.
  2. Nếu đã có và `request_hash` trùng khớp: Trả ngay kết quả lưu trước đó mà không thực thi lại nghiệp vụ.
  3. Nếu đã có nhưng `request_hash` khác: Báo lỗi xung đột `409 Conflict: Idempotency key payload mismatch`.
  4. Nếu chưa có: Thực thi nghiệp vụ và lưu kết quả trong cùng transaction.

### 2.7. Giao Diện Người Dùng (Frontend UI/UX)
- Thiết kế **Mobile-first**: Thanh điều hướng chính đặt ở đáy màn hình trên thiết bị di động (các nút: Tổng quan, Bán hàng, Sửa chữa, Kho, và nút "Thêm" mở rộng). Desktop hiển thị thanh bên (sidebar) cố định.
- Typography: Cỡ chữ nội dung tối thiểu 16px, nút bấm tối thiểu 44x44px theo chuẩn WCAG touch target.
- Mẫu in hóa đơn / phiếu hẹn: Thiết kế CSS `@media print` tối ưu riêng cho khổ giấy A4 và A5, hỗ trợ mã QR tra cứu bí mật, ẩn hoàn toàn giá vốn và ghi chú nội bộ.

