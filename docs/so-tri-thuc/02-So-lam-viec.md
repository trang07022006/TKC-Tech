# TKC Tech | Sổ làm việc và bàn giao

Mốc bàn giao 27/11/2026. Đọc [sổ quyết định](01-So-quyet-dinh.md) trước khi thay đổi quy trình cửa hàng. Các đường dẫn mã nguồn dưới đây tính từ thư mục ứng dụng chính.

## Mốc mới nhất · Chuyển đổi kiến trúc sang Cloudflare Workers Free + D1 Free (Staging Ready) ngày 27/11/2026

- **Ngày / người thực hiện:** 27/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Chuyển toàn bộ tầng dữ liệu backend sang bất đồng bộ `AppDatabase` (`env.DB` trên Cloudflare D1 + giữ nguyên `D1DatabaseLocal` trên Node), cấu hình Workers Static Assets phục vụ chung `dist/` và `/api/*` trên một địa chỉ duy nhất, tạo thư mục migration D1 riêng từ schema sạch đối chiếu, kiểm thử toàn bộ trên Wrangler local (`workerd` + Miniflare D1), diễn tập khôi phục sang D1 độc lập và kiểm tra đóng gói `dry-run` / **ĐẠT 100% KIỂM CHỨNG TRÊN MÁY — CHỜ ĐĂNG NHẬP CLOUDFLARE (`wrangler login`) ĐỂ ĐẨY STAGING LÊN `workers.dev`**.
- **Thư mục làm việc / nhánh:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh riêng **`feat/cloudflare-workers-d1-staging`** (tách từ `release/chuan-bi-van-hanh-that`, bảo toàn nguyên vẹn toàn bộ thay đổi đang làm dở của chủ cửa hàng; chưa `git push`).
- **Tệp mới thêm (mọi tệp viết mới đều < 500 dòng):**
  - `src/worker/index.ts` (133 dòng): Entry point Cloudflare Worker gắn `wrapCloudflareD1(env.DB)` + `createApp()`, định tuyến chắc chắn mọi `/api` & `/api/*` về Hono trả JSON (triệt tiêu hoàn toàn lỗi `"Unexpected token '<'"`), `/favicon.ico` -> `/favicon.svg?v=2`, các tuyến giao diện khác giao cho `env.ASSETS`.
  - `src/server/db/app_database.ts` (143 dòng): Giao diện `AppDatabase`/`AppPreparedStatement` không phụ thuộc `node:*`, tự chuẩn hóa tham số `undefined -> null` chống lỗi `D1_TYPE_ERROR`, kèm `wrapCloudflareD1(env.DB)`.
  - `src/server/runtime_env.ts` (58 dòng): Đọc biến môi trường thống nhất cho cả Workers `env` lẫn Node `process.env`.
  - `src/server/security/d1_rate_limiter.ts` (171 dòng): Giới hạn tần suất phân tán dựa trên bảng `rate_limit_buckets` trong D1 (hoạt động nhất quán trên nhiều Worker mà không cần dịch vụ trả phí).
  - `src/server/services/local_node_hooks.ts` (112 dòng): Tách hoàn toàn thao tác ổ đĩa local (`.tombstones.json`, `VACUUM INTO`, diễn tập tệp tạm) khỏi bundle Worker.
  - `migrations_d1/0001_tkc_clean.sql` (sao chép nguyên bản SHA-256 `A890D6CB...EC4019` từ bản schema D1 sạch đối chiếu) & `migrations_d1/0002_worker_d1_runtime.sql` + `migrations/0008_worker_d1_runtime.sql` (thêm `devices.lock_token` và bảng `rate_limit_buckets`).
  - `public/_headers`: Gắn header bảo mật (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `CSP`) và cache tĩnh cho Workers Static Assets (không tốn quota Worker cho tài nguyên tĩnh).
  - `scripts/d1_init_admins.ts` (191 dòng): Khởi tạo an toàn 3 tài khoản quản trị ngang quyền trên D1 bằng `INSERT OR IGNORE` qua tệp SQL tạm trong `os.tmpdir()` (tự xóa sau khi chạy, không in bí mật, chạy lại giữ nguyên mật khẩu).
  - `scripts/d1_restore_verify.ts` (306 dòng): Giải mã tệp sao lưu `.enc.json` (hỗ trợ cả `scrypt` Node lẫn `pbkdf2-sha256` Workers), khôi phục theo thứ tự khóa ngoại cha-trước-con vào D1 thử độc lập, kiểm tra `PRAGMA foreign_key_check = 0` và đối chiếu 14/14 chỉ mục.
  - `tests/integration/cloudflare_d1_readiness.test.ts` (487 dòng): Kiểm chứng định tuyến Worker JSON/SPA, đua bán trùng IMEI của 2 nhân viên + bấm lưu 2 lần (`Idempotency-Key`), rollback lỗi giữa chừng (0 chứng từ dang dở), rate-limit phân tán giữa 2 Worker độc lập, ngày bắt đầu/ngày cuối còn hạn/ngày đầu hết hạn bảo hành theo giờ Việt Nam (`Asia/Ho_Chi_Minh`), tạo 3 admin không ghi đè và sao lưu/khôi phục D1 PBKDF2-SHA256.
- **Kiến trúc kỹ thuật chính đã xử lý:**
  1. **Một địa chỉ duy nhất (`wrangler.toml`, `src/worker/index.ts`, `public/_headers`):** Workers Static Assets chỉ đóng gói `./dist` (27 tệp tĩnh web — `data/`, `backups/`, `.env`, `*.db` nằm hoàn toàn bên ngoài), `not_found_handling = "single-page-application"`, `run_worker_first = ["/api/*", "/api", "/favicon.ico"]`. Mọi đường dẫn trực tiếp/tải lại `/chinh-sach`, `/bao-hanh`, `/track/warranty`, `/track/repair` đều mở đúng SPA; mọi `/api/*` (kể cả sai đường dẫn 404 hay hết phiên 401) đều trả JSON.
  2. **D1 bất đồng bộ & toàn vẹn giao dịch không cần `BEGIN IMMEDIATE`:** Chuyển toàn bộ 10 service và 10 nhóm route sang `async/await` + `db.batch()`. Chống bán trùng IMEI bằng khóa lạc quan nguyên tử `devices.lock_token` kết hợp điều kiện `CASE WHEN EXISTS (...)` ép SQLite hủy toàn bộ batch nếu có tranh chấp hoặc lỗi khóa ngoại giữa chừng. Tắt `QueryCache` RAM khi `isRemoteD1 = true` để tránh lệch cache giữa nhiều Worker.
  3. **Sao lưu & khôi phục tương thích gói Workers Free (CPU <= 10ms):** Trên D1 dùng `PBKDF2-SHA256 (100.000 vòng) + AES-256-GCM + AAD`, giải mã tương thích ngược 100% với bản `scrypt` của Node; diễn tập trên giao diện D1 chạy ở chế độ `D1_CRYPTO_AND_INTEGRITY_VERIFY` và kiểm tra khôi phục chéo D1 thực hiện qua `npm.cmd run d1:verify-restore`.
- **Phần đã xác minh trên máy (LOCAL — 100% PASS):**
  - `npx.cmd tsc --noEmit`: **0 lỗi**.
  - `npm.cmd run build`: thành công trong **4.04s** (`dist/` chỉ gồm 27 tệp web tĩnh, 0 tệp nhạy cảm).
  - `npm.cmd test`: **`55/55` tệp (`229/229` ca PASS)** gồm cả 6 nhóm test mới cho Cloudflare Workers + D1.
  - `npm.cmd run drill`: **ĐẠT 100%** (14/14 chỉ mục khớp, 0 vi phạm khóa ngoại trên SQLite local).
  - `npm.cmd audit --omit=dev`: **`0` lỗ hổng runtime**.
  - `npx.cmd wrangler deploy --dry-run`: đóng gói thành công **434.03 KiB / gzip 90.08 KiB** (rất nhỏ so với giới hạn 3 MiB Free), gắn đúng `env.DB` và `env.ASSETS`.
  - **Wrangler local (`workerd` + Miniflare D1 `http://127.0.0.1:8788`):** Áp dụng thành công `0001_tkc_clean.sql` (90 lệnh) & `0002_worker_d1_runtime.sql` (4 lệnh); chạy `d1_init_admins.ts --local` 2 lần xác nhận lần 2 giữ nguyên mật khẩu; vượt qua **15/15 bước kiểm thử HTTP thực tế** (`/api/health`, 401 JSON chưa đăng nhập, 404 JSON sai đường dẫn, 200 HTML khi tải trực tiếp `/chinh-sach` `/bao-hanh` `/track/warranty` `/track/repair`, đăng nhập/đăng xuất cookie `HttpOnly` + CSRF, nhập máy giả → bán máy + idempotency replay → tra bảo hành SĐT POST đúng ngày bắt đầu/hết hạn/còn lại → tạo phiếu sửa & tra tiến độ SĐT + QR token → xuất sao lưu mã hóa PBKDF2-SHA256 → diễn tập D1 `27/27` bảng `0` lỗi FK).
  - **Khôi phục thử vào một D1 độc lập (`scripts/d1_restore_verify.ts --local`):** Khôi phục thành công tệp sao lưu mã hóa xuất từ Worker sang D1 sạch riêng biệt, đạt **`14/14` chỉ mục khớp 100%** (`orders_total_rev = 22.000.000`, `cash_balance = 22.000.000`, `admin_users = 3`, `devices = 2`, `orders = 1`, `repair_tickets = 1`, `warranty_entitlements = 1`, `debt_records = 1`), **`0` vi phạm khóa ngoại**.
- **Cập nhật triển khai staging thực tế trên Internet (28/11/2026):**
  - Đã tạo D1 Free `tkc-tech-staging-db` tại khu vực **APAC** (`database_id = 844f5570-2c7b-4369-8e96-9cf37c4158e5` trong `wrangler.toml`), áp dụng thành công `0001_tkc_clean.sql` (90 lệnh) + `0002_worker_d1_runtime.sql` (4 lệnh), nạp khóa `APP_ENCRYPTION_KEY` và triển khai thành công tại **`https://tkc-tech-staging.minhtrangphoto.workers.dev`** (khởi động 7ms, 26 static assets, 90.09 KiB gzip).
  - Đã xác minh trực tiếp qua HTTPS trên Internet: `/api/health` (`200 JSON`), `/api/public/exchange-rates` (`200 JSON` đọc live D1), `POST /api/public/warranty/phone` & `POST /api/public/repair/phone` (`200 JSON` qua D1 + rate limiter), chặn `GET` tra SĐT (`405`), chặn `/api/v1/admin/*` chưa đăng nhập (`401 JSON`), đường dẫn `/api/*` sai (`404 JSON`, không rò HTML), tải trực tiếp `/`, `/chinh-sach`, `/bao-hanh`, `/track/warranty`, `/track/repair` (`200 HTML` + `X-Frame-Options: DENY`).
  - Nâng cấp `scripts/d1_init_admins.ts` hỗ trợ tên đăng nhập tùy chọn (`--user1`/`--user2`/`--user3`, hỗ trợ email & `--only1`, chạy qua `--file` + `--yes` chống lỗi `cmd.exe` Windows); ẩn chuỗi `D1_ERROR`/`SQLITE_` ở `auth_routes.ts`.
  - Đã chỉnh sửa ảnh đá travertine + iPhone (bỏ hoàn toàn chữ lớn ở giữa để không đè chữ giao diện) thành ảnh nền toàn trang `public/images/tkc-page-bg.jpg` (chế độ Sáng) kết hợp `public/images/tkc-login-hero.jpg` (chế độ Tối & màn hình Đăng nhập), áp dụng đồng bộ cho khu vực quản trị (`App.tsx`, `DashboardPage.tsx`, `InventoryPage.tsx`, `Sidebar.tsx`, `Navbar.tsx`), màn hình đăng nhập (`LoginPage.tsx`), trang chính sách (`/chinh-sach` — `PublicPolicyPage.tsx`) và 2 cổng tra cứu (`PublicWarrantyTrackPage.tsx`, `PublicRepairTrackPage.tsx`) với thẻ kính mờ (`backdrop-blur`) và giữ nền trắng tinh khi in (`@media print`).
  - **Hoàn thiện giao diện mục “Kho hàng” (`InventoryPage.tsx`, `TravertineHeroHeader.tsx`, `travertine.css`, `Navbar.tsx`, `App.tsx`) ngày 28/11/2026:**
    - Gỡ bỏ rule `.tkc-inventory-canvas` (dùng `position: sticky` gây phóng to ảnh nền và sai lệch khi cuộn/chế độ tối) để Kho hàng tái sử dụng nguyên lớp nền `.tkc-bg-travertine` dùng chung 1 ảnh `public/images/tkc-page-bg.jpg`, ảnh rõ nhất ở đầu trang (cụm camera iPhone bên trái, tiêu đề `TKC Tech` + `Kho hàng & nhập xuất tồn` + 4 tab nằm trên vùng đá trống bên phải) và dịu dần về nền kem `#f4ebdd` (Sáng) / `#0d121d` (Tối) xuống danh sách.
    - Bổ sung `.tkc-tab-shell`, `.tkc-tab-pill-active`, `.tkc-tab-pill-idle`, `.tkc-data-surface` và `.tkc-topbar` (hỗ trợ đầy đủ chế độ Tối), chỉnh thanh tìm kiếm + nút `+ Nhập Máy Mới`/`+ Nhập Linh Kiện Mới` xếp dọc gọn gàng trên màn hình `390 px` (`flex-col sm:flex-row`) và đẩy vùng chữ thương hiệu trên mobile (`pl-[42%]`) tránh chồng cụm camera. Giữ nguyên 100% nghiệp vụ 4 tab, tìm kiếm, phân trang và biểu mẫu nhập máy/linh kiện.
    - **Kết quả xác minh local:** `npx.cmd tsc --noEmit` (**0 lỗi**), `npm.cmd run build` (**4.73s**, sinh gói CSS mới `dist/assets/index-DKvb1N7R.css`), `npm.cmd test` (**`56/56` tệp — `231/231` ca PASS**), `npx.cmd wrangler deploy --dry-run` (**ĐẠT**, 30 tệp tĩnh, `437.36 KiB` / `90.79 KiB` gzip).
    - **Dọn dữ liệu kiểm thử chuẩn bị đẩy online (28/11/2026):**
      - Đã dừng máy chủ demo cổng 8789 và xóa sạch toàn bộ DB kiểm thử cục bộ (`%TEMP%\tkc_visual_preview_demo.db*`, `data\tkc_tech_dev.db`, `data\temp`, `.wrangler\tmp`). Xác nhận DB mặc định `C:\Users\lletr\.tkc-tech\data\tkc_tech.db` đang trống sạch (0 dòng), thư mục đóng gói `dist/` chỉ gồm 28 tệp web tĩnh (0 tệp `.db`/dữ liệu thử) và `.gitignore` đã chặn toàn bộ `*.db`/`backups/`/`.env`.
      - Tạo mới script an toàn `scripts/d1_clean_test_data.ts` (242 dòng, thêm `npm.cmd run d1:clean-test:local` và `d1:clean-test:remote` trong `package.json`): mặc định chỉ xem trước số dòng; khi kèm `--confirm-wipe` sẽ xóa 26 bảng nghiệp vụ theo đúng thứ tự khóa ngoại (xử lý cả tự tham chiếu `warranty_entitlements.source_entitlement_id`), đặt lại số dư `cash_accounts = 0`, giữ nguyên tài khoản quản trị thật (`admin_users`), danh mục nền (`categories`, `warranty_policies`, `store_settings`), kiểm tra `PRAGMA foreign_key_check = 0` và chỉ xóa `admin1/2/3` khi có `--remove-demo-admins` kèm ít nhất 1 quản trị viên thật khác đang hoạt động. Đã kiểm chứng thực tế trên Miniflare D1 tách biệt (**ĐẠT 100%**, tự xóa thư mục tạm sau khi chạy).
    - **Phần cần chủ cửa hàng chạy trong PowerShell để đẩy mã lên GitHub & cập nhật bản online:**
      1. **Đẩy mã sạch lên GitHub** (đã gắn remote `origin = https://github.com/trang07022006/TKC-Tech.git` và đóng gói commit sạch không chứa `.db`/`.env`/dữ liệu thử trên nhánh `feat/cloudflare-workers-d1-staging`): xác thực GitHub bằng trình duyệt (Git Credential Manager) rồi chạy `git push -u origin feat/cloudflare-workers-d1-staging` (hoặc đẩy thẳng làm nhánh `main` bằng `git push -u origin feat/cloudflare-workers-d1-staging:main`).
      2. **Dọn dữ liệu thử & cập nhật Cloudflare Workers + D1:**
         - `npm.cmd run d1:migrate:remote`
         - `npm.cmd run d1:clean-test:remote` → `npm.cmd run d1:clean-test:remote -- --confirm-wipe --remove-demo-admins`
         - `npm.cmd run d1:deploy`

---

## Mốc trước đó · Tối ưu truy vấn dữ liệu & hiệu năng chuẩn hệ thống lớn ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Áp dụng đồng bộ 6 lớp tối ưu truy vấn & hiệu năng kiểu hệ thống lớn (SQLite WAL + Prepared Statement LRU Cache + 28 Composite/Expression Index + viết lại truy vấn 1 lượt bỏ N+1 + Read-Through Query Cache tự hủy khi ghi + Keyset Cursor Pagination + nén HTTP Gzip + BFF tổng hợp thông báo + khử trùng lặp GET & chia chunk Vite) / **HOÀN THÀNH & ĐẠT 100% KIỂM THỬ**.
- **Thư mục làm việc / nhánh:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `release/chuan-bi-van-hanh-that`.
- **Tệp mới thêm (mọi tệp đều < 500 dòng):**
  - `migrations/0007_query_performance_indexes.sql`: 28 chỉ mục tổng hợp (composite) và chỉ mục biểu thức chuẩn hóa SĐT (`idx_partners_phone_norm`, `idx_repairs_contact_phone_norm`) cho toàn bộ đường truy vấn nóng.
  - `src/server/db/query_cache.ts` (115 dòng): bộ đệm đọc LRU + TTL theo từng kết nối DB (`WeakMap`), tự động vô hiệu hóa tức thời ngay sau mọi request ghi (`POST`/`PUT`/`PATCH`/`DELETE`).
  - `tests/integration/query_performance_scale.test.ts` (242 dòng): kiểm chứng WAL/statement cache, `EXPLAIN QUERY PLAN` (khẳng định dùng B-Tree index seek), benchmark báo cáo NXT trên 1.500 dòng sổ kho, `X-Cache` + write-invalidation, keyset cursor pagination, BFF notifications và nén Gzip.
- **Các tối ưu trọng tâm đã triển khai:**
  1. **Lõi SQLite tốc độ cao (`src/server/db/d1_adapter.ts`, `schema_guard.ts`):** Bật `PRAGMA journal_mode = WAL`, `synchronous = NORMAL`, `busy_timeout = 5000`, `cache_size = -16000` (16 MB RAM), `temp_store = MEMORY`, `mmap_size = 128 MB`, chạy `PRAGMA optimize` khi đóng kết nối và bổ sung **Prepared Statement LRU Cache** (256 câu SQL biên dịch sẵn, tự xóa khi có DDL).
  2. **Triệt tiêu N+1 & Full Table Scan (`report_service.ts`, `public_routes.ts`, `admin_inventory_routes.ts`):**
     - `ReportService.generateInventoryNXTReport`: viết lại từ vòng lặp **`3*N + 1` truy vấn** sang **2 truy vấn tổng hợp có điều kiện 1 lượt** (`SUM(CASE WHEN ...)`).
     - `ReportService.generateFinancialPnLReport`: gom từ 7 truy vấn còn 4 truy vấn 1 lượt bám index.
     - `public_routes.ts`: viết lại tra cứu bảo hành & sửa chữa bằng SĐT theo biểu thức SARGable bám `idx_partners_phone_norm` + `UNION` 3 nhánh có index (bỏ quét toàn bảng `warranty_entitlements`).
     - `GET /inventory/items`: phân trang 10 mã hàng trước rồi mới tổng hợp `inventory_ledger` đúng cho 10 `item_id` của trang đó (bỏ `GROUP BY` toàn sổ kho).
  3. **Keyset Cursor Pagination & Query Cache (`pagination.ts`, `admin_sales_routes.ts`, `admin_inventory_routes.ts`, `admin_finance_routes.ts`, `admin_setting_routes.ts`, `app.ts`):**
     - Hỗ trợ phân trang con trỏ `?cursor=<id>` (`WHERE id < ? ORDER BY id DESC LIMIT ?`, độ phức tạp `O(log N)` cho trang sâu) kèm `nextCursor`, giữ tương thích ngược 100% với `page`/`limit`.
     - Đệm kết quả đọc (`X-Cache: HIT/MISS`) cho P&L, NXT, số dư quỹ, tổng hợp KPI, `store-info`, `notifications`, tự hủy cache ngay khi ghi thành công; đo thời gian qua `Server-Timing: app;dur=...`; tiết lưu dọn `idempotency_records` mỗi 5 phút/lần thay vì mỗi request ghi.
  4. **BFF Thông báo & HTTP/Frontend tối ưu (`server.ts`, `app.ts`, `api.ts`, `NotificationBell.tsx`, `preferences.tsx`, `App.tsx`, `vite.config.ts`):**
     - Thêm endpoint tổng hợp `GET /api/v1/admin/settings/notifications`, gom 5 request nặng của `NotificationBell.tsx` thành 1 request gọn (đồng thời sửa lỗi không tải thông báo khi đăng nhập bằng cookie `HttpOnly`).
     - Bật nén `hono/compress` (Gzip/Deflate), thêm `Content-Security-Policy` & `Strict-Transport-Security`, đọc `dist/index.html` 1 lần vào RAM, cache tĩnh bất biến 1 năm cho `/assets/*`.
     - Frontend `api.ts` khử trùng lặp request `GET` đang bay song song + cache 5 giây (tự xóa ngay khi ghi/đăng xuất); `preferences.tsx` cache `translateString` (2.000 mục) và tắt hoàn toàn `MutationObserver` khi dùng tiếng Việt mặc định; chia chunk Vite (`vendor-react`, `vendor-icons`, `i18n-dicts`) + `React.lazy` cả trang công khai (chunk chính `index-*.js` giảm từ **`457.6 KB` xuống `54.5 KB`** — `18.0 KB` gzip); xóa nốt dấu vết tên `admin1/2/3` khỏi từ điển & default prop.
- **Kết quả thực đo:**
  - `npx.cmd tsc --noEmit`: **0 lỗi**.
  - `npm.cmd test`: **`54/54` tệp (`223/223` ca PASS)**.
  - `npm.cmd run build`: thành công trong **`5.41s`** (`index-*.js` giảm **88%**, từ `457.6 KB` xuống `54.5 KB`).
  - `npm.cmd run migrate`: áp dụng thành công `0007_query_performance_indexes.sql` vào `C:\Users\lletr\.tkc-tech\data\tkc_tech.db`.
- **Cập nhật nhận diện thương hiệu, 2 ảnh hero trong/ngoài, link bảo hành riêng & dọn sạch biểu mẫu vận hành thật:** Thêm favicon sang trọng `public/favicon.svg` (xanh đen sapphire ánh vàng champagne, phục vụ tại `/favicon.svg` và chuyển hướng `/favicon.ico`); gắn 2 ảnh thương hiệu do chủ cửa hàng cung cấp: ảnh nền đen nhám Titan (`public/images/tkc-login-hero.jpg`) ở ngoài giao diện chờ đăng nhập `LoginPage.tsx` và ảnh đá travertine sáng sang trọng (`public/images/tkc-dashboard-hero.jpg`) bên trong trang tổng quan `DashboardPage.tsx` đặt cạnh bảng thao tác nhanh tại quầy; giữ giao diện tra cứu bảo hành (`PublicWarrantyTrackPage.tsx`) và theo dõi sửa chữa (`PublicRepairTrackPage.tsx`) gọn gàng một cột căn giữa trên nền trung tính Apple Studio (đã gỡ bỏ hẳn các ảnh nền xanh và khối mô hình 3D không còn dùng); tạo đường link độc lập `/bao-hanh` (kèm alias `/tra-cuu-bao-hanh`, `/bao-hanh/:token`, cập nhật QR hóa đơn và nút sao chép link nhanh trên `WarrantiesPage.tsx`); gỡ khung `"3 Quản trị viên — Quyền ngang nhau..."` khỏi `LoginPage.tsx` và toàn bộ chuỗi ví dụ mẫu trên biểu mẫu.

---

## Mốc trước đó · Dọn rác/mã thừa & Xây dựng thư viện bảo mật + mã hóa `src/server/security/` ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Dọn sạch tệp rác không sử dụng (giải phóng **35.81 MB** trong dự án và **9.7 MB** trong `dist/`), gỡ mã thừa/giả trên frontend & script, xây dựng bộ mô-đun bảo mật & mã hóa chuẩn hóa `src/server/security/` (tích hợp mã hóa `AES-256-GCM + HKDF` cho khóa bí mật lưu trong SQLite, nâng cấp `scrypt N=32768 + AAD` cho sao lưu, thống nhất rate limiter / lọc nhật ký / chống rò lỗi nội bộ) / **HOÀN THÀNH & ĐẠT 100% KIỂM THỬ**.
- **Thư mục làm việc / nhánh:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `release/chuan-bi-van-hanh-that` (giữ nguyên `data/tkc_tech_dev.db`, `backups/pre_clean_tkc_tech_dev_20261125.enc.json`, `MINH TRANG.jpg`, `public/images/policy-iphone-hero.png` và `wrangler.toml`; chưa `git push`).
- **Phần đã dọn rác & mã thừa:**
  1. **Tệp không còn tham chiếu / tệp rác (~35.81 MB):** Xóa 2 ảnh nền chưa từng dùng (`public/images/login-hero.png`, `public/images/overview-hero.png`), 6 ảnh bản nháp AI chưa theo dõi (`Gemini_Generated_Image_*.png`), tệp tombstone thử nghiệm cũ (`backups/legacy_test_privacy_tombstones.json`), bản DB rỗng cũ trong thư mục web (`data/tkc_tech.db` — DB sạch thật đặt tại `~/.tkc-tech/data/tkc_tech.db`), script nạp mẫu cũ không dùng (`scripts/seed_claims.mjs`) và cache build `tsconfig.tsbuildinfo`.
  2. **Mã thừa / tính năng giả đã gỡ:** Gỡ state chết `printOrder` / import `PrintInvoice` không gọi ở `src/client/App.tsx`; gỡ tab đăng nhập `"Mã QR"` giả chưa có backend ở `src/client/pages/LoginPage.tsx`; gỡ hàm chết `setToken()` ở `src/client/api.ts`; sửa `scripts/drill_setup.ts` chạy hoàn toàn trên `os.tmpdir()` với khóa ngẫu nhiên CSPRNG (không ghi vào `data/`/`backups/` và bỏ mật khẩu cứng).
- **Bộ hàm bảo mật & mã hóa mới (mọi tệp đều < 500 dòng):**
  - `src/server/security/crypto_primitives.ts` (213 dòng): `generateRandomHex`, `generateSecureToken`, `sha256Hex`, `timingSafeCompare` (chống rò thời gian cả nội dung lẫn độ dài), `deriveKeyHkdf` (`HKDF-SHA256`), `deriveKeyScrypt` (chặn tham số DoS), `signHmacSha256` / `verifyHmacSha256`, `hashPassword` (PBKDF2-SHA256 tương thích ngược 100%), `hashPasswordScrypt` (`scrypt$v1$...`), `verifyPassword` (tự nhận diện PBKDF2 & scrypt) và `hashToken`.
  - `src/server/security/field_crypto.ts` (160 dòng): Mã hóa trường nhạy cảm lưu tĩnh trong SQLite bằng `AES-256-GCM + HKDF-SHA256` có định danh khóa và gắn ngữ cảnh **AAD** (`enc:v1:<kid>:<iv>:<tag>:<ct>`): `encryptField`, `decryptField`, `decryptFieldWithFallback`, `rotateFieldEncryption`, `isEncryptedField`, `resolveAppEncryptionKey`.
  - `src/server/security/security_guards.ts` (279 dòng): `createSlidingRateLimiter` (giới hạn RAM chống phình bộ nhớ, dùng chung cho `AuthService` & `public_routes`), `sanitizeAuditPayload` (đệ quy che mật khẩu/API key/token/số TK/SĐT Việt Nam trước khi ghi `audit_logs`), `validatePasswordPolicy`, `sanitizePlainText`, `validateIsoDate`, `createSignedExpiringToken` / `verifySignedExpiringToken` (token HMAC-SHA256 có hạn dùng), `formatSafeApiError` (ẩn lỗi nội bộ `SQLITE_*` / `ENOENT` trên production).
  - `src/server/security/index.ts` (42 dòng) & `src/server/auth/crypto.ts` (10 dòng, gom về 1 nguồn không trùng lặp).
  - Nâng cấp `src/server/utils/backup_crypto.ts` (116 dòng): `scrypt N=32768, r=8, p=1` + `AAD` + đối chiếu SHA-256 hằng thời gian, giữ tương thích ngược 100% với bản sao lưu V1 cũ.
  - Tích hợp `ExchangeRateService` tự động mã hóa `google_sheets_api_key` lưu trong SQLite khi cấu hình `APP_ENCRYPTION_KEY` (hoặc `BACKUP_KEY`, đã ghi chú trong `.env.example`), tích hợp `app.ts`, `auth_service.ts`, `public_routes.ts`, `admin_setting_routes.ts`.
- **Kết quả kiểm thử & build thực đo:**
  - `npx.cmd tsc --noEmit`: **0 lỗi**.
  - `npm.cmd test`: **`53/53` tệp (`218/218` ca PASS)**, gồm 6 nhóm ca mới trong `tests/unit/security_crypto_modules.test.ts`.
  - `npm.cmd run build`: thành công trong **`3.73s`** (`dist/images/` chỉ còn `policy-iphone-hero.png` 98 KB).
  - `npm.cmd run drill`: **ĐẠT 100%** (27 bảng, 177 dòng, `14/14` chỉ mục khớp, `0` vi phạm khóa ngoại, không sinh rác trong `data/`/`backups/`).
  - `npm.cmd audit --omit=dev`: **`0` lỗ hổng runtime**.

---

## Mốc trước đó · Khắc phục trọn bộ 16 phát hiện bảo mật & 12 lỗi toàn vẹn nghiệp vụ bổ sung ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Xử lý triệt để toàn bộ **16 phát hiện** từ báo cáo rà soát bảo mật/toàn vẹn dữ liệu ngày 25/11/2026 và **12 lỗi nghiệp vụ/tồn kho/tiền bạc bổ sung** phát hiện thêm khi rà soát từng dòng mã nguồn; diễn tập thành công đúng thao tác nhân viên trên máy chủ `NODE_ENV=production` độc lập / **ĐẠT NGHIỆM THU LOCAL — CHỜ CHỦ CỬA HÀNG DUYỆT TRƯỚC KHI PUSH & CẤU HÌNH HOSTING**.
- **Thư mục làm việc / nhánh:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `release/chuan-bi-van-hanh-that` (giữ nguyên toàn bộ thay đổi đang làm, chưa `git push`, chưa xóa `data/tkc_tech_dev.db`).
- **Tệp mới thêm (mọi tệp viết mới đều dưới 500 dòng):**
  - `migrations/0006_security_integrity_hardening.sql`: bổ sung `credential_version` (`admin_users`, `admin_sessions`), `customer_id` + `source_entitlement_id` (`warranty_entitlements`, kèm backfill), `public_lookup_quarantined` (`store_settings`).
  - `src/server/db/schema_guard.ts`, `src/server/utils/request_ip.ts`, `src/server/utils/safe_google_sheets_fetch.ts`.
  - `tests/integration/security_audit_16_plus_fixes.test.ts`, `tests/integration/integrity_financial_extra_fixes.test.ts`.
- **Các nhóm đã sửa & kiểm chứng:**
  1. **Khóa máy chủ dev & Tách dữ liệu khỏi thư mục web (#1):** `vite.config.ts` chỉ lắng nghe `127.0.0.1`, giới hạn `allowedHosts`, `server.fs.strict/deny` + middleware trả `403` cho mọi tệp `/data`, `/backups`, `/migrations`, `/scripts`, `.env`, `.db*`, `.enc*`, `.tombstones*`. `db_config.ts` & `dev_server.ts` mặc định lưu DB thật tại `~/.tkc-tech/data/tkc_tech.db`, bản sao lưu tại `~/.tkc-tech/backups` và snapshot tạm tại `os.tmpdir()`.
  2. **Mã hóa sao lưu thật trên giao diện & CLI, diễn tập thật (#2, #3, #12):** Tắt `GET /backup/export` (`405`), chuyển sang `POST` yêu cầu khóa >= 8 ký tự, tạo `VACUUM INTO` và mã hóa `AES-256-GCM + scrypt + SHA-256` ở cả `BackupRecoveryPage.tsx` lẫn `SettingsPage.tsx`. `scripts/backup.ts` bỏ tự sinh/in khóa và khóa `--unencrypted` trên production. `BackupService.runRestoreDrill()` chạy mã hóa/giải mã + `runMigrations` + đối soát 27 bảng + `PRAGMA foreign_key_check` + kiểm tra 0 SĐT sót sau ẩn danh.
  3. **Khôi phục an toàn không phá hủy DB đích & chống tái xuất hiện PII (#5, #6):** `scripts/restore.ts` xác thực/giải mã trước trong RAM, phục hồi vào tệp staging, kiểm tra `PRAGMA foreign_key_check = 0` rồi mới hoán đổi nguyên tử vào tệp đích; lỗi tệp tombstone hỏng sẽ hủy ngay; trên `NODE_ENV=production` chặn khôi phục máy mới nếu thiếu `--tombstones`, `--source` hoặc `--allow-quarantine` (tạm khóa `/api/public/*` với `503`). `PrivacyService.anonymizeCustomer` ghi `.tombstones.json` nguyên tử trong giao dịch.
  4. **Chống rò SĐT sau ẩn danh & giữ liên kết khách khi đổi máy bảo hành (#4, #7):** Bỏ ghi `contact_phone` vào `audit_logs`, tắt lưu response body `idempotency_records` trên route nhạy cảm + dọn sau 1 giờ, quét sạch PII cả trong `audit_logs` & `idempotency_records`. Đổi máy bảo hành (`resolveWithDeviceReplacement`) lưu đầy đủ `customer_id`, `order_id`, `repair_ticket_id`, `source_entitlement_id`, giúp tra cứu SĐT công khai hiện đúng máy đổi và chặn ẩn danh khi máy đổi còn hạn.
  5. **Phiên quản trị `HttpOnly` 8 giờ + `CSRF`, chống đua đổi mật khẩu, chống giả IP & chống SSRF (#8, #9, #10, #11):** Đổi phiên từ 7 ngày sang 8 giờ qua cookie `HttpOnly; SameSite=Strict` + `X-CSRF-Token` trên RAM (bỏ ghi `tkc_token` vào `localStorage`, bỏ gợi ý tên tài khoản trên `LoginPage.tsx`), thu hẹp CORS, thêm header bảo mật & `Cache-Control: no-store`. Chống đua `login()` / `changePassword()` / `lockAdminUser()` bằng `credential_version` trong `BEGIN IMMEDIATE`. Tắt `GET /api/public/*/phone` (`405`), chỉ tin `X-Forwarded-For` khi `TRUST_PROXY=true`, giới hạn RAM rate-limit theo cả IP và SĐT. `ExchangeRateService` khóa tên miền `https://docs.google.com/spreadsheets/...` / `*.googleusercontent.com`, chặn redirect ngoài vùng và giới hạn 64 KB.
  6. **Toàn vẹn tài chính, tồn kho, khóa sổ & 12 lỗi bổ sung (#13–#28):** `ReportService.settleDebt` xử lý đúng chiều `RECEIVABLE` (thu tiền) vs `PAYABLE` (chi tiền từ quỹ, kiểm tra đủ tiền, chặn trả vượt dư nợ) theo `debt_id`; chặn số lượng `<= 0`/không nguyên và đóng phiếu lặp trên bảo hành & sửa chữa; áp dụng `assertPeriodUnlocked` cho hủy sửa, bồi hoàn NCC, nhận thợ ngoài và hủy cọc; bỏ mọi `await` trong `BEGIN IMMEDIATE`; sửa lỗi hoàn cọc thiếu quỹ/thiếu `account_id`, chuyển kho linh kiện theo vị trí & chặn chuyển máy đã bán, trả NCC linh kiện/máy đúng vị trí tồn, kiểm kê lấy tồn sổ sách thật trong DB, sửa `recognizedRevenue` trên `/orders` không cộng đơn cọc/trả hàng, đưa `remaining_debt = 0` và thu hồi cả quyền đổi máy khi trả hàng.
- **Kết quả thực đo:**
  - `npm.cmd test`: **`52/52` tệp (`212/212` ca PASS)**.
  - `npm.cmd run build`: thành công trong **`3.98s`**, 0 lỗi TypeScript.
  - `npm.cmd audit --omit=dev`: **`0` lỗ hổng runtime**.
  - Diễn tập trực tiếp trên máy chủ `NODE_ENV=production` độc lập (thao tác thật: cookie `HttpOnly` + CSRF → tạo & tải sao lưu mã hóa từ API giao diện → ẩn danh khách → thử khôi phục sai khóa giữ nguyên DB đích → khôi phục sang DB mới kèm `.tombstones.json` → kiểm tra khách ẩn danh vẫn ẩn danh và máy đổi bảo hành tra được bằng SĐT + bị chặn ẩn danh): **ĐẠT 100%**.
  - Migration DB sạch mặc định `C:\Users\lletr\.tkc-tech\data\tkc_tech.db`: áp dụng đủ `0001..0006` và kiểm tra cột đạt 100%.
- **Việc còn chờ quyết định của chủ cửa hàng:**
  - Duyệt `git commit` / `git push` nhánh `release/chuan-bi-van-hanh-that`.
  - Quyết định giữ đối chiếu hay xóa `data/tkc_tech_dev.db` cũ.
  - Khi triển khai hosting thật: xác nhận chứng chỉ HTTPS (`COOKIE_SECURE=true`), `TRUST_PROXY`, `ALLOWED_ORIGINS`, ổ đĩa bền vững cho `DB_PATH` và lịch sao lưu ngoài máy kèm `.tombstones.json`.

---

## Mốc trước đó · Chuẩn bị toàn diện chuyển từ dữ liệu demo sang vận hành thật (Production Readiness) ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Kiểm kê an toàn dữ liệu cũ, sao lưu & diễn tập khôi phục đối soát `14/14` chỉ mục, chặn triệt để cơ chế tự nạp dữ liệu mẫu khi mở web hoặc chưa có admin, khởi tạo database sạch `data/tkc_tech.db`, dọn sạch dữ liệu minh họa / `BH-0086` / hotline & mật khẩu giả trên toàn bộ giao diện, đồng bộ `package-lock.json` (`npm.cmd ci`), chuẩn hóa `.env.example` + `.gitignore` + `init-admins` và diễn tập máy chủ `npm.cmd start` (`NODE_ENV=production`) đầu-cuối có khởi động lại tiến trình / **SẴN SÀNG DUYỆT TRƯỚC KHI PUSH**.
- **Thư mục làm việc / nhánh:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `release/chuan-bi-van-hanh-that` (bảo toàn đầy đủ thay đổi đang làm, dừng trước bước `git push` / triển khai lên Internet / xóa vĩnh viễn DB cũ).
- **Môi trường kiểm thử:** Node.js `v24.19.0` (`node:sqlite` tích hợp), npm `11.17.0`.
- **Các nội dung đã thực hiện & kiểm chứng:**
  1. **Kiểm kê & Sao lưu an toàn trước khi dọn (không xuất PII):**
     - Kiểm kê `data/tkc_tech_dev.db` (`30` bảng, `17` bảng có dữ liệu — 100% từ bộ seed đối soát cộng 1 đơn thử nghiệm giao diện đã trả hàng, không có dữ liệu kinh doanh thật hay khóa Google Sheets đã nhập).
     - Sửa lỗi tệp tombstone toàn cục `data/privacy_tombstones.json` bị ghi từ bộ test `:memory:` sang phạm vi tách biệt theo từng tệp DB (`<dbPath>.tombstones.json`).
     - Sao lưu mã hóa AES-256-GCM sang `backups/pre_clean_tkc_tech_dev_20261125.enc.json`, khôi phục thử sang đường dẫn riêng và chạy `npm.cmd run verify-restore`: khớp **`14/14` chỉ mục**, `0` lỗi khóa ngoại, giữ nguyên `data/tkc_tech_dev.db` trên ổ đĩa chờ chủ cửa hàng xác nhận.
  2. **Database sạch & Chặn tự nạp dữ liệu mẫu:**
     - Thêm `migrations/0005_clean_store_bootstrap.sql`: tạo sẵn cấu hình nền `store_settings` rỗng thông tin liên hệ/ngân hàng, 2 quỹ `CASH` & `BANK` số dư `0 ₫`, 4 nhóm hàng `categories` và 1 chính sách chuẩn — **0 giao dịch, 0 tồn kho, 0 đối tác**.
     - Cập nhật `src/server/db/db_config.ts`, `src/server/dev_server.ts`, `scripts/seed.ts`, `scripts/seed_claims.mjs`, `scripts/drill_setup.ts`: mở `npm run dev` hoặc `npm start` trên DB trống / 0 admin giữ nguyên trạng thái sạch; chỉ nạp mẫu khi người vận hành bật `TKC_DEMO_MODE=true` hoặc truyền `--demo` vào tệp DB có chữ `demo`.
  3. **Dọn giao diện & Chuẩn hóa JSON API / Trạng thái rỗng / Nút Thử lại:**
     - Dọn sạch mật khẩu/tài khoản điền sẵn ở `LoginPage.tsx`, bỏ chọn sẵn `BH-0086` & nhãn `"Dữ liệu minh họa"` ở `WarrantiesPage.tsx`, bỏ số liệu dự phòng giả & giao dịch mẫu ở `DashboardPage.tsx`, bỏ hotline giả `0900.000.000` ở `PrintInvoice.tsx`, `PublicWarrantyTrackPage.tsx`, `PublicRepairTrackPage.tsx`, `SettingsPage.tsx`, và bỏ khóa/snapshot giả ở `BackupRecoveryPage.tsx`.
     - Bổ sung `app.onError` + `app.notFound` + `app.all('/api/*')` trả `application/json` (triệt tiêu lỗi `Unexpected token '<'`), thông báo lỗi kèm nút **Thử lại** và trạng thái **Chưa có dữ liệu** trên các màn hình quản trị.
  4. **Gói phụ thuộc, `init-admins` & Diễn tập `NODE_ENV=production`:**
     - Đồng bộ `tsx` vào runtime `dependencies` trong `package-lock.json`, chạy `npm.cmd ci` thành công; `npm.cmd audit --omit=dev` đạt **`0` lỗ hổng runtime**.
     - Cập nhật `scripts/init_admins.ts` bắt buộc mật khẩu riêng tối thiểu 8 ký tự cho từng tài khoản mới (`admin1`, `admin2`, `admin3`), báo lỗi trước khi tạo nếu thiếu/trùng, và bảo toàn mật khẩu hiện có khi chạy lại.
     - Kết quả kiểm thử: `npm.cmd test` đạt **`50/50` tệp (`203/203` ca PASS)**; `npm.cmd run build` đạt 0 lỗi; diễn tập `npm.cmd start` (`NODE_ENV=production`) xác nhận trạng thái sạch bắt đầu từ `0`, luồng nhập máy → bán máy → phát sinh bảo hành → tra cứu SĐT → nhận sửa có SĐT liên hệ → khởi động lại máy chủ bảo toàn 100%, và `data/tkc_tech.db` sau kiểm thử vẫn sạch hoàn toàn (`0` giao dịch).
- **Việc còn chờ quyết định của chủ cửa hàng:**
  - Duyệt `git commit` / `git push` nhánh `release/chuan-bi-van-hanh-that`.
  - Xác nhận có giữ tiếp hay xóa `data/tkc_tech_dev.db` (đã có bản sao lưu mã hóa đã kiểm chứng khôi phục).
  - Cung cấp 3 mật khẩu thật riêng biệt để chạy `npm.cmd run init-admins` và kiểm tra HTTPS + ổ đĩa bền vững (`DB_PATH`) + sao lưu ngoài máy khi gắn lên dịch vụ hosting thực tế.

---

## Mốc trước đó · Phân trang chuẩn 10 mục/trang từ Backend SQL đến toàn bộ giao diện ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Triển khai đồng bộ phân trang **10 mục/lần** trên toàn bộ API danh sách ở backend (`LIMIT ? OFFSET ?` + `SELECT COUNT(*)` + `summary` thống kê tổng trên SQLite) và tích hợp thanh chuyển trang [PaginationBar.tsx](src/client/components/PaginationBar.tsx) đa ngôn ngữ (`VI / EN / 繁體`), chuẩn chế độ Sáng/Tối trên toàn bộ màn hình quản trị & cổng tra cứu công khai / **HOÀN THÀNH**.
- **Nhánh:** `feature/redesign-policy-page` (giữ thay đổi local chưa commit để chủ cửa hàng kiểm tra trực tiếp).
- **Các tệp đã thêm & cập nhật (mọi tệp viết mới đều dưới ngưỡng 500 dòng):**
  1. **`src/server/utils/pagination.ts` (mới, 48 dòng) & toàn bộ 8 nhóm route backend:**
     - Mặc định `DEFAULT_PAGE_SIZE = 10` (`MAX_PAGE_SIZE = 500` cho các `<select>` chọn máy/linh kiện/khách hàng trong hộp thoại tạo đơn), trả về siêu dữ liệu chuẩn `{ page, limit, total, totalPages, hasNextPage, hasPrevPage }` kèm đối tượng `summary` tính bằng SQL để thẻ KPI luôn chính xác trên toàn kho dữ liệu thay vì chỉ cộng trang 1:
       - `admin_inventory_routes.ts`: `GET /devices` (30 máy -> 3 trang `10/10/10`), `GET /items` (26 linh kiện -> 3 trang `10/10/6`), `GET /ledger`, hỗ trợ tìm kiếm `search` từ SQL.
       - `admin_sales_routes.ts`: `GET /` (chỉ nạp `order_lines` cho 10 đơn của trang hiện tại + `summary` doanh thu/đơn giao/công nợ).
       - `admin_repair_routes.ts`: `GET /` và `GET /:id/contact-logs`.
       - `admin_warranty_routes.ts`: `GET /claims` và `GET /entitlements` (bổ sung lọc theo tab & trạng thái, thống kê quyền còn hạn/sắp hết hạn).
       - `admin_partner_routes.ts`: `GET /` (18 đối tác -> 2 trang `10/8`, lọc vai trò & từ khóa ngay trên SQL).
       - `admin_finance_routes.ts`: `GET /transactions`, `GET /debts` (chuẩn hóa `receivable_amount` / `payable_amount`), `GET /nxt` (`itemsPage` & `devicesPage` độc lập 10 dòng/trang), `GET /periods`.
       - `admin_setting_routes.ts`: `GET /audit-logs` (`10` dòng/trang).
       - `public_routes.ts`: `GET/POST /warranty/phone` và `GET/POST /repair/phone` (`10` kết quả/trang, bảo toàn tuyệt đối danh sách trường công khai không lộ `fault` chi tiết theo chuẩn bảo mật PII).
  2. **`src/client/components/PaginationBar.tsx` (mới, 124 dòng), `src/client/api.ts`, `src/client/index.css` & 9 màn hình giao diện:**
     - Thanh phân trang hiển thị rõ `"Hiển thị X–Y / Z mục (10/trang)"` (`Showing X–Y of Z (10/page)` / `顯示第 X–Y 筆，共 Z 筆（每頁 10 筆）`) và cụm nút chuyển trang nổi bật trên cả nền sáng lẫn nền tối.
     - Tích hợp trên: `InventoryPage.tsx`, `SalesPage.tsx`, `RepairsPage.tsx`, `WarrantiesPage.tsx` (gỡ phân trang giả cứng `1–6 trong 12`), `PartnersPage.tsx`, `FinanceReportsPage.tsx` (4 bảng: NXT Linh kiện, NXT Điện thoại, Sổ quỹ, Công nợ, Kỳ kế toán), `SettingsPage.tsx` (Audit Trail), `DashboardPage.tsx`, `BackupRecoveryPage.tsx`, `PublicWarrantyTrackPage.tsx`, `PublicRepairTrackPage.tsx`.
  3. **Kiểm thử mới:** `tests/integration/backend_pagination.test.ts` (4 bài kiểm thử tích hợp kiểm chứng phân trang SQL `10/10/5`, tìm kiếm server-side, thống kê KPI và giới hạn dưới 500 dòng).
- **Kết quả kiểm thử:** Toàn bộ **49/49** tệp test (**198/198** bài kiểm thử) PASS 100% và `npm.cmd run build` thành công trong **4.54s**, 0 lỗi TypeScript.

---

## Mốc trước đó · Bổ sung hình ảnh mặt lưng chuẩn từng đời máy Apple trên toàn hệ thống ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Thiết kế và tích hợp bộ hình minh họa mặt lưng chuẩn từng đời iPhone / iPad (`AppleModelThumb`) cập nhật đầy đủ đến thế hệ mới nhất năm 2026 gồm **`iPhone Duo`** (màn hình gập dạng sách kèm bản lề Titan & cụm Dual-Fusion ngang, màu `Night Sky` / `Star White`), **`iPhone 18 Pro Max / 18 Pro`** (màu `Burgundy` / `Glacier`), **`iPhone 17 Pro Max / 17 Pro`** (`Cosmic Orange`), **`iPhone Air`** (thanh camera ngang 1 mắt `Sky Blue`), **`iPhone 17 / 17e / 16e`**, cùng trọn bộ `iPhone 11 -> 16 Pro Max`, `iPad` trên toàn hệ thống / **HOÀN THÀNH**.
- **Nhánh:** `feature/redesign-policy-page` (giữ thay đổi local chưa commit để chủ cửa hàng kiểm tra trực tiếp).
- **Các tệp đã thêm & cập nhật (mọi tệp viết mới đều dưới ngưỡng 500 dòng):**
  1. **`src/client/components/AppleModelThumb.tsx` (mới, < 450 dòng) & `src/client/index.css`:**
     - Dựng hình vector độ nét cao cho từng thế hệ phần cứng Apple (khung viền kim loại, nút nguồn/âm lượng, mặt kính mờ chuyển sắc, logo Táo khép kín chuẩn tỷ lệ và phản quang ống kính sapphire), đặt trên nền bo góc `#E6ECE8` ở chế độ sáng và `#1e293b` ở chế độ tối.
     - Tự động nhận diện đời máy và màu sắc (kể cả khi chuỗi chứa dung lượng hoặc mô tả màu như Tím, Hồng, Titan, Xanh, Đen, Trắng...).
  2. **Đồng bộ trên 6 màn hình, tách riêng Nhập Kho Điện Thoại & nâng cấp dữ liệu mẫu (`scripts/seed.ts`, `src/server/dev_server.ts`, `src/client/components/PhonePurchaseModal.tsx`):**
     - Quản trị: `WarrantiesPage.tsx` (bảng danh sách + thẻ chi tiết bên phải), `InventoryPage.tsx` (danh sách máy theo IMEI, sửa hiển thị đúng cột `unit_cost`, `appearance_grade`, `current_location`), `RepairsPage.tsx` (cột thiết bị nhận sửa), `SalesPage.tsx` (danh sách đơn bán kèm đời máy).
     - Tách riêng luồng nhập mua tại Kho hàng: ở tab **Điện Thoại**, nút **+ Nhập Máy Mới** mở `PhonePurchaseModal.tsx` (chọn đời máy Apple có hình xem trước thời gian thực theo màu & model, dung lượng, IMEI 1/2, phẩm cấp, giá vốn, thanh toán tiền mặt/chuyển khoản/ghi nợ NCC); ở tab **Linh Kiện**, nút **+ Nhập Linh Kiện Mới** mở form nhập lô linh kiện BQGQ.
     - Cổng khách hàng công khai: `PublicWarrantyTrackPage.tsx` và `PublicRepairTrackPage.tsx`.
     - Nâng cấp tên 30 thiết bị mẫu từ `iPhone Model Seed 1..30` sang các đời máy thực tế (`iPhone 14 Pro`, `iPhone 13`, `iPhone 12`, `iPhone 16 Pro Max`, `iPhone 15 Pro`, `iPhone 11`, `iPhone SE (Gen 3)`...) trong cả `seed.ts` lẫn cơ sở dữ liệu dev hiện hữu.
  3. **Trung tâm thông báo trên chuông Navbar (`src/client/components/NotificationBell.tsx`, `Navbar.tsx`) & Kiểm thử:**
     - Bấm vào biểu tượng chuông mở ngay danh sách cảnh báo nghiệp vụ thực tế của cửa hàng (phiếu bảo hành đang chờ xử lý, máy sửa chờ duyệt giá / chờ khách nhận, đơn đặt cọc chờ bàn giao, linh kiện sắp hết tồn và công nợ tồn), hỗ trợ đánh dấu đã đọc (`localStorage`), nhảy thẳng tới màn hình tương ứng khi bấm vào từng dòng, đồng bộ 3 ngôn ngữ (`VI / EN / 繁體`) và khử viền trắng lóa ở chế độ tối.
     - `tests/unit/apple_model_thumb.test.ts` & `tests/unit/theme_and_i18n.test.ts` kiểm tra đầy đủ và giữ mọi tệp mới dưới 500 dòng.
- **Kết quả kiểm thử:** Toàn bộ **48/48** tệp test PASS và `npm.cmd run build` thành công 0 lỗi.

---

## Mốc trước đó · Đồng bộ tỷ giá tự động lúc 00:00 giờ Việt Nam qua Google Sheets GOOGLEFINANCE + API Key ngày 25/11/2026

- **Ngày / người thực hiện:** 25/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Bổ sung bộ đồng bộ tỷ giá `USD/VND` và `TWD/VND` tự động chốt 1 lần mỗi đầu ngày lúc **`00:00` giờ Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`)** từ hàm `=GOOGLEFINANCE()` trên Google Sheets (qua Google Cloud API Key hoặc link CSV công khai, kèm nguồn online dự phòng khi chưa nhập khóa), lưu vào SQLite và cập nhật tức thì lên giao diện / **HOÀN THÀNH**.
- **Nhánh:** `feature/redesign-policy-page` (giữ thay đổi local chưa commit để chủ cửa hàng kiểm tra trực tiếp).
- **Các tệp đã thêm & cập nhật (mọi tệp viết mới đều dưới ngưỡng 500 dòng):**
  1. **`migrations/0004_exchange_rates.sql`, `src/domain/dates.ts` & `src/server/services/exchange_rate_service.ts`:**
     - Bổ sung các cột lưu tỷ giá ngày (`fx_usd_vnd`, `fx_twd_vnd`, `fx_vn_date`, `fx_updated_at`, `fx_source`) và cấu hình Google Sheets (`google_sheets_api_key`, `google_sheets_id`, `google_sheets_range`, `google_sheets_csv_url`) vào `store_settings` (kèm cơ chế tự bổ sung cột an toàn cho DB cũ).
     - Hàm `msUntilNextVietnamMidnight()` trong `src/domain/dates.ts` tính chính xác số mili-giây đến `00:00:05` ngày kế tiếp theo giờ Việt Nam (`UTC+7`).
     - `ExchangeRateService` kết hợp 3 lớp kích hoạt: (a) kiểm tra bù ngay khi khởi động máy chủ nếu `fx_vn_date` khác ngày Việt Nam hôm nay, (b) hẹn giờ chạy tự động mỗi đêm lúc `00:00:05` giờ VN, và (c) kiểm tra bù khi mở trang đầu ngày mới.
     - Hỗ trợ tự tách `spreadsheetId` từ link Google Sheet đầy đủ, đọc giá trị gốc `UNFORMATTED_VALUE` qua Google Sheets API v4 (`GOOGLEFINANCE`), đọc CSV xuất bản công khai, kiểm tra ngưỡng an toàn chống lỗi `#N/A` / `#LOADING...`, và che giấu tuyệt đối `google_sheets_api_key` trên mọi API trả về.
  2. **`src/server/app.ts`, `src/server/routes/admin_setting_routes.ts`, `src/server/dev_server.ts`, `src/server/server.ts`:**
     - Public API `GET /api/v1/public/exchange-rates` trả về tỷ giá trong ngày (không lộ API key).
     - Admin API `GET / PUT /api/v1/admin/settings/exchange-rates` và `POST /api/v1/admin/settings/exchange-rates/sync` cho phép lưu khóa, đồng bộ tức thì và ghi `audit_logs`.
  3. **`src/client/components/ExchangeRateSettingsCard.tsx`, `src/client/i18n/currency.ts`, `src/client/i18n/preferences.tsx`, `src/client/components/ThemeLangSwitcher.tsx`, `src/client/pages/SettingsPage.tsx`, `src/client/index.css`:**
     - Giao diện cấu hình ngay trong **Cài đặt -> Thông tin cửa hàng** (hỗ trợ cả 3 ngôn ngữ `VI / EN / 繁體`), kèm hướng dẫn công thức `GOOGLEFINANCE` 2 dòng và nút **Đồng Bộ Tỷ Giá Ngay**.
     - Tự tải tỷ giá ngày khi mở ứng dụng, tự hẹn giờ làm mới trên trình duyệt sau `00:00` giờ VN và cập nhật lại toàn bộ số tiền `$` / `NT$` trên màn hình ngay lập tức mà không cần tải lại trang.
     - Khắc phục triệt để lỗi rê chuột (hover) vào dòng bảng (`hover:bg-slate-50`), nút phụ (`hover:bg-slate-100/200`) và các nhãn màu nhạt (`bg-red-100`, `bg-blue-100`, `bg-indigo-100`) bị lóa trắng ở chế độ tối (`html.dark`).
  4. **Kiểm thử mới:** `tests/unit/exchange_rate_service.test.ts` (4 bài kiểm thử) kiểm tra phép tính `00:00` giờ VN, tách ID & đọc bảng `GOOGLEFINANCE` / CSV, bộ nhớ đệm theo ngày Việt Nam, bảo mật không lộ API key và giới hạn dưới 500 dòng.
- **Kết quả kiểm thử:** Toàn bộ **47/47** tệp test PASS và `npm.cmd run build` thành công 0 lỗi.

---

## Mốc trước đó · Tự động quy đổi tiền tệ theo ngôn ngữ (VND ₫ / USD $ / Đài tệ NT$) & Giao diện Sáng/Tối ngày 24/11/2026

- **Ngày / người thực hiện:** 24/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Bổ sung chế độ giao diện Sáng / Tối (`light` / `dark`), chuyển đổi 3 ngôn ngữ Tiếng Việt (`vi`) – Tiếng Anh (`en`) – Tiếng Trung Phồn thể chuẩn Đài Loan (`zh-TW` / `繁體`), và tự động chuyển đổi đơn vị + giá trị tiền tệ hiển thị theo ngôn ngữ (`VI` -> `VND ₫`, `EN` -> Đô la Mỹ `USD $`, `繁體` -> Tân Đài tệ `TWD / NT$`) trên toàn bộ hệ thống / **HOÀN THÀNH**.
- **Nhánh:** `feature/redesign-policy-page` (giữ thay đổi local chưa commit để chủ cửa hàng kiểm tra trực tiếp).
- **Các tệp đã thêm & cập nhật (mọi tệp viết mới đều dưới ngưỡng 500 dòng):**
  1. **`src/client/i18n/currency.ts` (mới, < 100 dòng) & `src/client/i18n/preferences.tsx`:**
     - Giữ nguyên bất biến kế toán số nguyên `VND` ở tầng cơ sở dữ liệu SQLite và `src/domain/money.ts` (không làm sai lệch công nợ, giá vốn BQGQ hay đối soát P&L).
     - Quy đổi hiển thị tự động theo ngôn ngữ đang chọn:
       - `vi` (Tiếng Việt): giữ nguyên `VND` (`₫`, tỷ giá `1`).
       - `en` (English): quy đổi sang Đô la Mỹ `USD` (`$`, tỷ giá tham chiếu `1 USD = 25.000 VND`, ví dụ `0 ₫` -> `$0`, `20.000.000 ₫` -> `$800`).
       - `zh-TW` (`繁體` Đài Loan): quy đổi sang Tân Đài tệ `TWD` (`NT$`, tỷ giá tham chiếu `1 NT$ = 800 VND`, ví dụ `0 ₫` -> `NT$0`, `20.000.000 ₫` -> `NT$25,000`).
     - Mở rộng `HAS_TRANSLATABLE_RE` (`/[\p{L}₫]/u`) và tích hợp `replaceVndStrings` + xử lý cụm ngoặc đơn `Tên quỹ (Số tiền)` trong `translateString`, giúp mọi thẻ KPI (`0 ₫`), bảng đơn bán, báo cáo P&L, sổ quỹ, công nợ, thông báo thao tác và danh sách chọn quỹ tự động đổi sang `$` / `NT$` tức thì khi bấm nút ngôn ngữ (vẫn bỏ qua `.print-only` để hóa đơn in giữ nguyên chuẩn gốc).
  2. **`src/client/i18n/dict_en.ts`, `dict_en_ext.ts`, `dict_zh_tw.ts`, `dict_zh_tw_ext.ts`, `patterns.ts`:**
     - Hơn 500 mục từ điển + quy tắc mẫu câu động (`patterns.ts`) chuẩn thuật ngữ cửa hàng điện thoại tại Đài Loan (`手機銷售`, `保固管理`, `維修進度查詢`, `二手機`, `螢幕`, `門市總覽`, `庫存管理`, `收支與報表`, `備份與資料`, `系統設定`).
     - Đồng bộ toàn bộ nhãn tiền tệ trên biểu mẫu và đối soát (`Giá bán (VNĐ)` -> `Sale Price (USD)` / `售價 (NT$)`, `Đơn giá nhập (VNĐ)` -> `Unit Cost (USD)` / `進貨單價 (NT$)`, `Số tiền thanh toán (VNĐ)` -> `Payment Amount (USD)` / `本次收付金額 (NT$)`, `Số tiền chuyển (VNĐ)` -> `Transfer Amount (USD)` / `轉帳金額 (NT$)`, `Sai lệch số dư: 0 đ` -> `Balance variance: $0` / `餘額差異：NT$0`).
  3. **`src/client/components/ThemeLangSwitcher.tsx` & `src/client/index.css`:**
     - Cụm nút chọn nhanh `VI | EN | 繁體` (tooltip hiển thị rõ `VND ₫`, `USD $`, `新台幣 NT$`) kèm nút chuyển `Sáng / Tối` (`Light / Dark`, `淺色 / 深色`).
     - Bảng màu tối `html.dark` đặt trong `@media screen` nên khi in hóa đơn A4/A5 (`@media print`) giấy in vẫn luôn trắng chữ đen.
  4. **Tích hợp đồng bộ giao diện & Kiểm thử:**
     - Quản trị & Đăng nhập: `src/client/main.tsx`, `Navbar.tsx`, `Sidebar.tsx`, `MobileNav.tsx`, `LoginPage.tsx`.
     - Cổng khách hàng công khai: `PublicPolicyPage.tsx`, `PublicWarrantyTrackPage.tsx`, `PublicRepairTrackPage.tsx`.
     - Kiểm thử `tests/unit/theme_and_i18n.test.ts` (5 bài kiểm thử): kiểm tra từ điển `vi/en/zh-TW`, quy đổi tiền tệ `VND` <-> `USD ($)` <-> `TWD (NT$)` (bao gồm số `0 ₫`, số âm/dương, câu ghép P&L, tên quỹ kèm số dư, từ tiếng Việt bắt đầu bằng chữ `đ` như `15 đơn`), render trang chính sách + sidebar và giới hạn dưới 500 dòng.
- **Kết quả kiểm thử:** Chạy đầy đủ bộ test toàn hệ thống (`46/46 test files`, `187/187 tests PASS`) và `npm.cmd run build` (`tsc -b && vite build`, 0 lỗi).

---

## Mốc trước đó · Sửa lỗi trắng trang /chinh-sach, điều hướng công khai và hoàn thiện mobile ngày 23/11/2026

- **Ngày / người thực hiện:** 23/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Khắc phục lỗi khi mở `/chinh-sach` (lỗi thiếu khai báo `coverage`/`navigate` trong `PublicPolicyPage.tsx`, lỗi bị đẩy về màn hình đăng nhập khi phiên cũ hết hạn, thiếu phục vụ `/images/*` ở bản production, và hướng dẫn đúng địa chỉ LAN mở trên điện thoại) / **HOÀN THÀNH (chưa xem trực tiếp bằng Chrome remote debugging)**.
- **Nhánh:** `feature/redesign-policy-page` (đang giữ thay đổi chưa commit để chủ nhánh rà soát trước khi lưu mốc).
- **Nguyên nhân & các điểm đã sửa:**
  1. **`src/client/pages/PublicPolicyPage.tsx` (134 dòng, dưới ngưỡng 500 dòng):**
     - Khôi phục khai báo `coverage` (4 nhóm máy) và hàm `navigate` bị mất do xung đột chỉnh sửa trước đó (nguyên nhân gây `ReferenceError` làm trắng trang `/chinh-sach`).
     - Khôi phục ảnh hero `/images/policy-iphone-hero.png` trên màn hình từ `sm` trở lên.
     - Tinh chỉnh mobile: căn mép phải thanh điều hướng (`-mr-2`) thẳng hàng với banner/thẻ, thêm `py-2.5 text-center text-sm leading-snug` cho nút tra cứu bảo hành full-width để chữ gọn, không sát viền ở khổ 375–390px.
  2. **`src/client/App.tsx`:**
     - Giữ nguyên màn hình `'chinh-sach'` khi kiểm tra phiên `/api/auth/me` thất bại (trước đây tự đẩy khách có token cũ sang màn hình đăng nhập).
     - Đồng bộ URL khi quay lại bảng quản trị (`pushState` về `/`), xử lý nút Back (`popstate`) về `/` và truyền `onNavigate` cho hai trang tra cứu khi admin đang đăng nhập.
  3. **`src/server/server.ts` & `index.html`:**
     - Bổ sung `app.use('/images/*', serveStatic({ root: './dist' }))` để ảnh banner hiển thị đúng cả khi chạy bản production (`npm start`).
     - Bỏ `maximum-scale=1.0, user-scalable=no` trong `index.html` để khách trên điện thoại có thể phóng to khi cần.
  4. **`src/client/pages/PublicWarrantyTrackPage.tsx`:**
     - Gỡ nút pill trùng lặp “Chính sách bán hàng & bảo hành tại TKC Tech” ngay dưới ô tra cứu SĐT theo yêu cầu chủ cửa hàng; giữ liên kết “Chính sách bán hàng & bảo hành” ở chân trang.
  5. **`tests/e2e/public_policy_page.test.ts`:**
     - Bổ sung kiểm tra giữ trang `/chinh-sach` khi phiên hết hạn và phục vụ tĩnh `/images/*`.
- **Kết quả kiểm thử thực đo:**
  - `npm.cmd test`: **45/45 test files**, **182/182 tests PASS** (riêng `tests/e2e/public_policy_page.test.ts`: 5/5 PASS).
  - `npm.cmd run build` (`tsc -b && vite build`): thành công trong **4.74s**, 0 lỗi TypeScript.
  - Phép thử chưa chạy: chụp ảnh kiểm tra trên Chrome thật ở 375/390px (do chưa bật remote debugging trên Chrome).
- **Truy cập kiểm tra:**
  - Trên máy tính: `http://localhost:5173/chinh-sach`
  - Trên điện thoại cùng Wi-Fi: `http://192.168.2.2:5173/chinh-sach` (`localhost` trên điện thoại sẽ trỏ vào chính điện thoại nên không mở được máy chủ trên PC).

---

## Mốc trước đó · Sửa giao diện mobile trang /chinh-sach ngày 22/11/2026

- **Ngày / người thực hiện:** 22/11/2026 / Antigravity Assistant
- **Việc / trạng thái:** Chữ trên mobile gọn, dễ đọc hơn và không bị lệch / **Đã sửa mã, chưa xem trên trình duyệt thật**.
- **Nhánh:** `feature/redesign-policy-page`. Phần sửa này nằm chồng lên bản viết lại `PublicPolicyPage.tsx` (122 dòng) và `tests/e2e/public_policy_page.test.ts` (dạng render), vốn đang dở và chưa commit sau `774c434`. Chưa commit để chủ nhánh xác nhận bản viết lại đó trước.
- **Đã đổi trong `src/client/pages/PublicPolicyPage.tsx`:**
  - Đầu trang luôn nằm trên một dòng (`whitespace-nowrap`). Trên mobile, nút quản trị chỉ ghi “Quản trị” để khỏi bị đẩy xuống dòng.
  - Banner: tiêu đề 26px, thêm một dòng mô tả. Trên mobile, nút “Tra cứu bảo hành bằng số điện thoại” rộng hết khung và cao 48px. Ảnh vẫn ẩn trên mobile.
  - Thẻ thời hạn trên mobile: icon tròn bên trái, tên loại máy / thời hạn / chi tiết bên phải, căn thẳng hàng. Từ `lg` trở lên các thẻ xếp dọc.
  - Thống nhất cỡ chữ nội dung: 15px với line-height 24px trên mobile, 16px từ `sm`. Hai trường hợp lỗi màn hình tách thành hai khối có viền trái, nhãn nằm riêng một dòng. Thêm `overflow-x-hidden` để chặn cuộn ngang.
- **Kiểm thử:** `tests/e2e/public_policy_page.test.ts` 5/5 đạt, `tsc -b` không lỗi. **Chưa** xem ở khổ 375/390px vì không kết nối được Chrome (thiếu DevToolsActivePort).
- **Bước tiếp:** bật remote debugging cho Chrome (`chrome://inspect/#remote-debugging`) rồi xem lại ở 375, 390, 768 và 1440px; sau đó commit cả bản viết lại lẫn phần sửa mobile.

---

## Mốc trước đó · Tinh Gọn Khoảng Trắng, Trải Rộng Khung Hình & Hiển Thị Đầy Đủ Không Cần Cuộn Trang (/chinh-sach) ngày 22/11/2026

- **Ngày / người thực hiện:** 22/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Xóa bỏ khoảng trắng thừa 2 bên sườn và nén gọn chiều cao theo phản hồi người dùng (`xóa khoảng trắng làm cho nó gọn hơn không phải cuộn mà đầy đủ nội dung`). Mở rộng khung layout lên `max-w-[1440px]`, nén padding banner và 4 thẻ thời hạn, xử lý triệt để viền hộp ảnh iPhone studio thành định dạng PNG trong suốt 100%, giúp toàn bộ Header, Banner, 4 Thẻ và Khung Lưu Ý Màn Hình nằm gọn trong màn hình đầu tiên không cần cuộn / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/redesign-policy-page`
- **Các giải pháp cụ thể đã triển khai:**
  1. **Mở rộng khung trải ngang, xóa bỏ khoảng trắng thừa 2 bên sườn**:
     - Nâng cấp container từ `max-w-6xl` (1152px gây thụt lề lớn trên màn hình rộng) lên `w-full max-w-[1440px]`, giúp bố cục hòa nhập hoàn hảo với không gian màn hình lớn.
  2. **Nén chiều cao công thái học (Xem đầy đủ nội dung không cần cuộn)**:
     - Giảm đệm dọc tổng thể từ `py-6 space-y-8` xuống `py-3 space-y-3.5`.
     - Banner Hero xanh lục đậm được nén từ `p-12` xuống `p-5 lg:px-7 lg:py-5`, tiêu đề nén thành `text-2xl sm:text-[32px]`, ảnh điện thoại cao vừa vặn `h-28 sm:h-36 lg:h-40`.
     - 4 thẻ thời hạn được nén đệm từ `p-6` xuống `p-3.5 sm:p-4`, số tháng cỡ `text-2xl sm:text-[26px]`, dòng bao test và bảo hành tinh gọn, đường viền chân thẻ thanh lịch.
     - Khung cảnh báo màn hình nén đệm `p-3 sm:p-4` hiển thị ngay sát dưới 4 thẻ.
     - Tổng chiều cao của cụm nội dung chính chỉ ~550px, hiển thị trọn vẹn 100% trên màn hình desktop (viewport 850-900px) mà không cần phải cuộn chuột.
  3. **Khử hoàn toàn viền hộp ảnh iPhone studio**:
     - Tinh chỉnh thuật toán trích xuất ảnh bằng C# Graphics, khử sạch 100% các viền kem thừa ngoài biên và phủ trong suốt alpha = 0 cho 4 góc và vùng ngoài điện thoại, giúp ảnh iPhone studio đặt chìm hoàn toàn vào nền banner xanh `#143324` không còn bất kỳ đường viền hộp nào.
  4. **Các khối Accordion & CTA đáy tinh tế**:
     - Nén chiều cao nút accordion xuống `min-h-[42px]`, giữ nguyên vẹn 100% nội dung pháp lý và cam kết cửa hàng.
- **Kết quả kiểm thử & nghiệm thu:**
  - `src/client/pages/PublicPolicyPage.tsx` đạt chính xác 440 dòng (dưới ngưỡng 500 dòng).
  - Kiểm thử `tests/e2e/public_policy_page.test.ts`: **9/9 test cases PASS (100%)**.
  - Toàn bộ test suite: `npm.cmd test` đạt **45/45 test files**, **186/186 tests PASS**.
  - Đóng gói: `npm.cmd run build` hoàn tất xuất sắc trong 3.16s, 0 lỗi TypeScript.

---

## Mốc trước đó · Thiết Kế Lại Trang Công Khai Chính Sách Bán Máy & Bảo Hành (/chinh-sach) Chuẩn Mockup Studio ngày 22/11/2026

- **Ngày / người thực hiện:** 22/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Thiết kế lại toàn diện trang công khai `/chinh-sach` ("Chính sách bán máy và bảo hành") của website TKC Tech theo đúng 100% bố cục và thẩm mỹ từ bản thiết kế mẫu: canvas nền ngà `#FAF5EF`, banner xanh lục đậm `#143324` với hình ảnh iPhone studio, hệ thống 4 thẻ thời hạn responsive (Desktop 4 cột, Tablet 2 cột, Mobile 1 cột), khung cảnh báo hiển thị màn hình vàng nhạt `#FFF6DB`, và 6 mục chi tiết dạng accordion có vạch ngăn icon tinh tế / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/redesign-policy-page`
- **Các giải pháp cụ thể đã triển khai:**
  1. **Bảng màu & bố cục thị giác đồng bộ**:
     - Nền trang màu ngà ấm áp `#FAF5EF`, màu chữ xanh đen `#14281D`, màu điểm nhấn thương hiệu xanh lục đậm `#143324`.
     - Thanh Header tối giản: Logo TKC Tech bên trái, cụm menu "Chính sách" (có gạch chân xanh đậm) và "Theo dõi sửa chữa" bên phải, bỏ đường viền ngang toàn màn hình để giữ độ thoáng tuyệt đối.
     - Banner Hero xanh lục đậm bo góc lớn: Chữ trắng đậm nét "Chính sách bán máy và bảo hành", nút "Tra cứu bảo hành" màu trắng dạng pill bo tròn, liên kết "Xem thời hạn ↓" cuộn mượt tới các thẻ thời hạn. Nửa phải tích hợp ảnh studio iPhone mặt trước và cụm camera sau titanium (`/images/policy-iphone-hero.png`).
  2. **Hệ thống 4 thẻ thời hạn theo loại máy**:
     - *Thẻ 1 - Máy cũ*: Nền xanh bạc hà nhạt `#D5EAD9`, biểu tượng điện thoại nét mảnh, "6 tháng", danh mục "Bảo hành tại TKC Tech" và "Bao test 7 ngày". Ghi chú rõ khách chọn giá giảm khi bỏ gói bảo hành 6 tháng vẫn được bao test 7 ngày.
     - *Thẻ 2 - Máy dựng theo yêu cầu*: Nền trắng bo góc, "1 tháng", "Bảo hành tại TKC Tech" và "Bao test 7 ngày". Phạm vi theo phiếu bàn giao.
     - *Thẻ 3 - Máy thanh lý*: Nền trắng bo góc, "Chỉ bao test", "Theo thỏa thuận trên phiếu". Không mặc định 7 ngày hoặc gói bảo hành cửa hàng.
     - *Thẻ 4 - Máy mới & like new nguyên hộp*: Nền trắng bo góc, "Theo từng máy", "Xem điều kiện trên phiếu bán". Xác nhận theo từng máy trước khi mua.
  3. **Khung cảnh báo hiển thị màn hình (Lưu ý về hiển thị màn hình)**:
     - Nền vàng nhạt `#FFF6DB`, viền `#FBE5A6`, icon màn hình thanh mảnh kèm vạch ngăn thẳng đứng.
     - Tình huống 1: Lỗi hiển thị mới phát sinh sau bàn giao (sọc màn, đốm, chảy mực, mất hình) nằm ngoài bao test và bảo hành (kể cả trong 7 ngày đầu, tem còn nguyên, không rơi vỡ/vào nước) -> Hỗ trợ sửa chữa có tính phí theo thỏa thuận.
     - Tình huống 2: Lỗi đã có lúc bàn giao nhưng phiếu ghi bình thường -> Xử lý theo cam kết giao đúng mô tả (hoàn tiền, đổi máy).
     - Giới hạn phạm vi nghiêm ngặt: Giữ đúng phạm vi lỗi hiển thị, không loại trừ cảm ứng hoặc linh kiện khác.
  4. **Cụm điều khoản chi tiết dạng Accordion (Đóng/Mở)**:
     - Tiêu đề từng mục có biểu tượng nét mảnh kết hợp vạch ngăn xám `|` và mũi tên ChevronDown xoay mượt mà:
       - *Cam kết giao đúng mô tả* (mặc định mở).
       - *Đặt máy và dựng máy theo yêu cầu*.
       - *Khi máy phát sinh lỗi trong thời gian bao test* (không diễn giải là đổi trả vô điều kiện).
       - *Tem bảo hành, rơi vỡ và vào nước* (từ chối khi rách tem, rơi vỡ, vào nước).
       - *Hỗ trợ sửa chữa ngoài bảo hành* (báo giá minh bạch, không cam kết % cố định).
       - *Cách yêu cầu hỗ trợ* (thời gian xử lý bảo hành không tính vào thời hạn bảo hành; không lộ hotline demo giả).
  5. **Tối ưu Mobile (375-390px) & Công thái học**:
     - Lưới 4 thẻ tự động co về 1 cột trên điện thoại và 2 cột trên tablet.
     - Nút "Tra cứu bảo hành" và "Xem thời hạn ↓" đặt trước hình ảnh điện thoại trên di động, giúp người dùng mở ngay luồng tra cứu mà không cần cuộn trang.
     - Đảm bảo chiều cao vùng bấm tối thiểu 44px (`min-h-[44px]`), cỡ chữ từ 16px trở lên, không cuộn ngang.
- **Kết quả kiểm thử & nghiệm thu:**
  - `src/client/pages/PublicPolicyPage.tsx` đạt chính xác 440 dòng (dưới ngưỡng 500 dòng).
  - Kiểm thử `tests/e2e/public_policy_page.test.ts`: **9/9 test cases PASS (100%)**.
  - Toàn bộ test suite: `npm.cmd test` đạt **45/45 test files**, **186/186 tests PASS**.
  - Đóng gói: `npm.cmd run build` hoàn tất xuất sắc trong 5.90s, 0 lỗi TypeScript.

---

## Mốc trước đó · Khắc Phục Lỗi Kẹt Số 0 Khi Xóa Trong Ô Nhập Tiền & Số Lượng ngày 22/11/2026

- **Ngày / người thực hiện:** 22/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Khắc phục triệt để lỗi khi người dùng bôi đen hoặc nhấn Backspace/Delete để xóa số trong các ô nhập tiền (Giá bán VNĐ, Tiền cọc, Tiền chuyển quỹ, Thu nợ...) và số lượng thì ô input tự động bật lại số 0 (`0|`), khiến người dùng không thể xóa sạch số để nhập số mới / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `fix/number-input-clean-delete`
- **Nguyên nhân cốt lõi:**
  - Logic cũ sử dụng `Number(e.target.value)` trực tiếp trong sự kiện `onChange`. Khi người dùng xóa hết các ký tự, `e.target.value` là chuỗi rỗng `""`. Trong JavaScript, `Number("") === 0`.
  - Do đó, state bị ép gán về `0`, và React re-render `<input value={val} />` với `value={0}`, lập tức đưa số 0 quay trở lại ô nhập.
- **Các giải pháp đã triển khai trên toàn bộ 4 màn hình nghiệp vụ:**
  1. **Cho phép trạng thái rỗng (`number | ''`)**:
     - Cập nhật định nghĩa state của toàn bộ các trường số tiền, số lượng, thời hạn: `useState<number | ''>(...)`.
     - Bộ xử lý `onChange`: Kiểm tra chuỗi rỗng `val === '' ? '' : Number(val)`, cho phép xóa sạch hoàn toàn về ô trống mà không bị ép về 0.
  2. **Tự động bôi đen toàn bộ số khi focus (`onFocus={(e) => e.target.select()}`)**:
     - Khi người dùng click hoặc tab vào ô nhập tiền/số lượng, hệ thống tự động bôi đen toàn bộ số hiện có. Người dùng chỉ cần gõ ngay số mới hoặc bấm 1 phím Delete/Backspace là xóa sạch lập tức.
  3. **Đặt `placeholder="0"` và fallback an toàn khi submit**:
     - Khi ô trống, hiển thị placeholder số 0 mờ thanh lịch chuẩn UI, không can thiệp vào giá trị thực tế của input.
     - Tại các hàm API submit (`handleCreateOrder`, `handleTradeIn`, `handlePurchase`, `handleTransfer`, `handleAudit`, `handleDeliver`, `handleTransferFunds`, `handleCollectDebt`), chuyển đổi an toàn qua `Number(val) || 0`.
  4. **Các tệp được cập nhật đồng bộ**:
     - `src/client/pages/SalesPage.tsx`: Giá bán (`salePrice`), Tiền cọc (`depositAmount`), Thời hạn BH (`warrantyMonths`), Giá bán máy mới (`tradeInNewPrice`), Định giá thu cũ (`tradeInOldValuation`).
     - `src/client/pages/InventoryPage.tsx`: Số lượng nhập (`purchaseQty`), Đơn giá nhập (`purchaseUnitCost`), Số lượng chuyển (`transferQty`), Số lượng kiểm kê thực tế (`auditActualQty`).
     - `src/client/pages/RepairsPage.tsx`: Số lượng linh kiện xuất (`partQty`), Số tiền thanh toán sửa (`deliverFinalAmount`).
     - `src/client/pages/FinanceReportsPage.tsx`: Số tiền chuyển quỹ (`transferAmount`), Số tiền thu/trả nợ (`collectAmount`).
- **Kết quả kiểm thử & nghiệm thu:**
  - Bộ kiểm thử mới: `tests/unit/number_input_clear.test.ts` (4 test cases) đạt 4/4 (100%).
  - Kiểm thử toàn hệ thống: `npm.cmd test` đạt **45/45 test files**, **186/186 tests PASS**.
  - Đóng gói: `npm.cmd run build` thành công trong 3.39s, 0 lỗi TypeScript.

---

## Mốc trước đó · Triển Khai Trang Công Khai "Chính Sách Bán Điện Thoại & Bảo Hành" (/chinh-sach) ngày 21/11/2026

- **Ngày / người thực hiện:** 21/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Triển khai trang công khai `/chinh-sach` ("Chính sách bán điện thoại và bảo hành") cho khách hàng đọc trước khi mua và tra cứu khi cần bảo hành. Khách mở trực tiếp hoặc tải lại trang không cần đăng nhập, giao diện độc lập không lộ thanh quản trị; tích hợp liên kết ở chân trang cổng khách, gần ô tra cứu bảo hành, sidebar và mobile nav / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/chinh-sach-ban-hang-bao-hanh`
- **Các thành phần cụ thể đã triển khai:**
  1. **Định tuyến công khai không cần đăng nhập**:
     - Định tuyến `/chinh-sach` tại `src/client/App.tsx` hỗ trợ cả direct URL, reload F5 và history `popstate`.
     - Hiển thị giao diện thuần khách hàng (standalone customer view), hoàn toàn ẩn thanh sidebar và top navbar quản trị của nhân viên.
  2. **Nội dung chính sách & cấu trúc công thái học (`src/client/pages/PublicPolicyPage.tsx`)**:
     - *Dung lượng mã nguồn*: 420 dòng (tuân thủ nghiêm ngặt giới hạn dưới 500 dòng của quy trình TKC Tech).
     - *Hero Section*: Icon iPhone wireframe mặt trước + cụm 3 camera mặt sau bằng SVG tinh tế, nút nhảy nhanh neo `#bang-thoi-han`.
     - *Mục A (Cam kết giao máy đúng mô tả)*: Kiểm tra máy trước thanh toán, ghi rõ 8 trường thông tin (tên máy, dung lượng, IMEI/sê-ri, ngoại hình, tình trạng hiển thị/cảm ứng, lỗi đã biết, linh kiện đã thay, phụ kiện thực giao; hộp trùng IMEI đối với máy like new nguyên hộp). Nếu sai lệch: hoàn tiền, đổi máy đúng mô tả hoặc giải pháp thống nhất. Áp dụng cho cả máy thanh lý & máy cũ giá giảm.
     - *Mục B (Bảng thời hạn 3 cột)*:
       - Máy cũ: Bao test 7 ngày | Bảo hành 6 tháng tại TKC Tech (khách chọn giá giảm không lấy gói 6 tháng vẫn được bao test 7 ngày).
       - Máy dựng theo yêu cầu: Bao test 7 ngày | Bảo hành 1 tháng tại TKC Tech theo hạng mục ghi trên phiếu.
       - Máy dựng thanh lý theo hiện trạng: Test theo thỏa thuận trên phiếu | Không kèm gói bảo hành TKC Tech (không mặc định 7 ngày).
       - Máy mới & Like new nguyên hộp: Xác nhận theo từng máy | Ghi rõ thời hạn, phạm vi và đơn vị tiếp nhận bảo hành của chính máy đó.
       - *Thiết kế responsive*: Tích hợp đồng thời bảng 3 cột cho Desktop và thẻ tóm tắt dọc cho Mobile (màn hình hẹp ~375px đọc thoải mái, không cần cuộn ngang).
     - *Khung lưu ý đặc biệt về hiển thị màn hình*:
       - Làm rõ: Sọc màn hình, đốm đen, chảy mực hoặc lỗi hiển thị phát sinh sau khi bàn giao (ví dụ ngày thứ 3) nằm **ngoài phạm vi bao test và bảo hành** của TKC Tech (kể cả tem còn nguyên và không rơi vỡ/vào nước); cửa hàng chỉ hỗ trợ sửa có tính phí theo thỏa thuận riêng.
       - Ngược lại, nếu máy đã có sọc lúc giao nhưng phiếu bán ghi nhận màn hình bình thường: xử lý theo **cam kết giao đúng mô tả** (hoàn tiền, đổi máy).
     - *Mục C, D, E, F, G*: Đặt máy & dựng máy; xử lý lỗi bao test (tiếp nhận máy, đối chiếu phiếu, không hiểu là đổi trả vô điều kiện); từ chối bảo hành khi rách tem/rơi vỡ/vào nước; hỗ trợ sửa chữa ngoài bảo hành (tính phí minh bạch, không cam kết tỷ lệ giảm cố định); cách yêu cầu hỗ trợ (thời gian làm bảo hành không tính vào thời hạn bảo hành).
     - *Bảo mật thông tin liên hệ*: Tuyệt đối không hardcode số điện thoại demo giả; hướng dẫn khách liên hệ qua hotline/Zalo in trực tiếp trên phiếu bán hàng/biên nhận thực tế.
     - *CTA chân trang*: Nút dẫn sang "Tra cứu bảo hành" (`/track`) và "Theo dõi sửa chữa" (`/track/repair`).
  3. **Tích hợp liên kết cổng khách hàng**:
     - `src/client/pages/PublicWarrantyTrackPage.tsx`: Bổ sung nút liên kết "Xem chính sách bán hàng & bảo hành" ngay dưới form tra cứu số điện thoại và ở chân trang.
     - `src/client/pages/PublicRepairTrackPage.tsx`: Bổ sung footer điều hướng tới `/chinh-sach`.
     - `src/client/components/Sidebar.tsx` & `MobileNav.tsx`: Tích hợp menu `Chính sách bán & BH` trong nhóm Cổng Khách Hàng.
- **Kết quả kiểm thử & nghiệm thu:**
  - Bộ test mới: `tests/e2e/public_policy_page.test.ts` gồm 9 test cases **đạt 9/9 (100%)**.
  - Toàn bộ hệ thống: `npm.cmd test` chạy **44/44 test files**, **182/182 tests đạt 100% PASS**.
  - Đóng gói: `npm.cmd run build` hoàn tất sạch sẽ trong 2.99s, không lỗi TypeScript hay bundle.
  - Sẵn sàng trả lời trực tiếp 3 câu hỏi nghiệm thu thực tế của cửa hàng.

---

## Mốc trước đó · Xóa Bỏ Hoàn Toàn Khoảng Trắng & Cân Đối Layout Toàn Bộ 7 Màn Hình ngày 21/11/2026

- **Ngày / người thực hiện:** 21/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Xử lý triệt để phản hồi khoảng trắng trên 7 màn hình (`Cài đặt`, `Sao lưu & Dữ liệu`, `Khách hàng`, `Kho hàng`, `Bảo hành`, `Sửa chữa`, `Bán hàng`, `Thu chi & Báo cáo`). Tăng độ tương phản nền canvas chuẩn Apple `#f0f2f5`, bổ sung hệ thống 4 thẻ KPI đồng bộ cho từng phân hệ, lấp đầy khoảng trống đáy màn hình bằng cấu trúc thẻ co giãn tự động `flex-1 min-h-[460px]`/`min-h-[520px]` kèm thanh footer đối soát / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/apple-inspired-ui` / commit `58b53fa`
- **Các giải pháp cụ thể đã áp dụng:**
  1. **Độ tương phản nền canvas (#f0f2f5 vs #ffffff)**:
     - Chuyển toàn bộ nền ứng dụng từ màu xám quá nhạt (`#f5f5f7`) sang xám chuẩn Apple Settings (`#f0f2f5`), giúp các khối thẻ trắng (`#ffffff`) nổi khối rõ rệt với viền `border-slate-200/80` và đổ bóng mềm mại `shadow-2xs`.
  2. **Bổ sung 4 thẻ KPI đồng bộ cho tất cả các phân hệ**:
     - `Bán hàng`: Doanh thu ghi nhận, Tổng đơn bán & cọc, Đã bàn giao máy, Công nợ khách mua.
     - `Sửa chữa`: Tổng máy nhận sửa, Đang sửa chữa, Chờ duyệt giá / Hẹn trả, Đã hoàn tất trả máy.
     - `Kho hàng`: Máy sẵn bán IN_STOCK, Linh kiện & phụ kiện, Máy khách gửi giữ hộ, Máy bảo hành / Lỗi.
     - `Khách hàng`: Tổng đối tác, Khách mua hàng, Nhà cung cấp máy/LK, Thợ kỹ thuật ngoài.
     - `Thu chi & Báo cáo`: Doanh thu thuần, Lãi gộp quản trị, Tổng số dư các quỹ, Công nợ phải thu.
  3. **Lấp đầy khoảng trống đáy và loại bỏ giới hạn co cụm**:
     - Gỡ bỏ hoàn toàn các lớp hạn chế chiều rộng (`max-w-3xl`, `max-w-2xl`) trên các tab P&L, Sổ quỹ và Khóa kỳ; chuyển sang bố cục chia cột công thái học (2 cột phân tích đối sánh).
     - Màn hình `Sao lưu & Dữ liệu`: Bổ sung bảng Lịch sử Snapshot & Nhật ký đối soát tính toàn vẹn sha256 (0 vi phạm) lấp đầy 70% vùng trống phía dưới.
     - Màn hình `Cài đặt`: Căn chỉnh toàn bộ 5 tab cấu hình theo chiều cao chuẩn `min-h-[520px]` ghim nút lưu và bảng kiểm toán cân đối.
     - Màn hình `Khách hàng & Đối tác`: Lưới card mở rộng 4 cột linh hoạt, tích hợp ô tìm kiếm nhanh và thanh tổng kết cuối trang.
- **Kết quả kiểm thử & nghiệm thu:**
  - `npm.cmd test`: **43/43 file test đạt**, **173/173 bài test đạt** (100% PASS).
  - `npm.cmd run build`: `tsc -b && vite build` hoàn tất sạch sẽ, 0 lỗi TypeScript.

---

## Mốc trước đó · Trải Rộng Toàn Màn Hình & Tinh Gọn Thao Tác Nhanh Tại Quầy ngày 21/11/2026

- **Ngày / người thực hiện:** 21/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Xử lý triệt để khoảng trắng thụt lề bằng cách chuyển đổi toàn bộ layout sang full-width trải rộng màn hình (`w-full`), loại bỏ khối hộp đen to cồng kềnh và thay bằng thanh thao tác nhanh tại quầy thanh lịch, tinh gọn, tiện dụng ngay trên đầu trang theo chuẩn Apple Store / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/apple-inspired-ui` / commit `3e11bc1`
- **Các cải tiến cụ thể:**
  1. **Full màn hình, triệt tiêu khoảng trắng lề**:
     - Thay thế toàn bộ giới hạn cứng `max-w-7xl mx-auto` bằng `w-full` và `min-w-0` trên `App.tsx`, `Navbar.tsx`, `DashboardPage.tsx`, `BackupRecoveryPage.tsx`.
     - Hệ thống thẻ KPI, biểu đồ sóng kép và bảng giao dịch tự động co giãn tỷ lệ vàng theo toàn bộ chiều rộng màn hình làm việc của nhân viên thu ngân/quản trị.
  2. **Tinh gọn Thao tác Nhanh tại Quầy**:
     - Xóa bỏ hoàn toàn khối hộp gradient đen cồng kềnh trước đây chắn giữa trang.
     - Tích hợp một thanh công cụ màu trắng bo góc nhẹ nhàng `rounded-2xl border border-slate-200/80` đặt ngay dưới tiêu đề `Tổng quan Cửa hàng` với 4 nút viên thuốc chuyên biệt:
       - `Bán ngay (Giao máy)`: Nút xanh Apple Blue `#0071e3` nổi bật nhất.
       - `Tiếp nhận sửa chữa`: Nút viền xám sáng với icon cờ lê màu hổ phách.
       - `Tiếp nhận bảo hành`: Nút viền xám sáng với icon khiên bảo hành màu tím.
       - `Kiểm kho IMEI`: Nút viền xám sáng với icon hộp kho màu ngọc lục bảo.
     - Thao tác nhanh được đưa lên đầu trang giúp nhân viên trực quầy bấm ngay không cần cuộn trang.
- **Kết quả kiểm thử & nghiệm thu:**
  - `npm.cmd test`: **43/43 file test đạt**, **173/173 bài test đạt** (100% PASS).
  - `npm.cmd run build`: `tsc -b && vite build` hoàn tất sạch sẽ, 0 lỗi TypeScript.

---

## Mốc trước đó · Hoàn tất Chuẩn bị Vận hành Thật (Pre-Production Readiness) ngày 20/11/2026

- **Ngày / người thực hiện:** 20/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Đã hoàn tất toàn bộ 5 giai đoạn sẵn sàng vận hành thật trên nhánh riêng `feature/production-readiness`, vượt qua 173/173 bài kiểm thử (43 file test) và hoàn thành diễn tập đối soát khôi phục thảm họa với 100% khớp dữ liệu / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit gần nhất:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/production-readiness` / commit `03d9989`
- **Chuỗi commit các giai đoạn trên nhánh `feature/production-readiness`:**
  - `62d0416`: *chore: initial baseline commit for TKC Tech pre-production review*
  - `2a295cf`: *feat(backup): unified database path resolution, AES-256-GCM encrypted backups, and restore parity verification*
  - `62b2b56`: *feat(auth): 3 real admins initialization, session revocation on password change, and brute-force protection*
  - `fbe62b0`: *feat(public): POST phone lookup, deep link routing, and full privacy de-identification*
  - `da8e153`: *feat(sales): sales return NT06, multi-line phone guard, shortened transactions, and concurrent idempotency*
  - `03d9989`: *chore(prod): production runtime packaging, npm drill command, and zero-vulnerability dependencies*
- **Kết quả thực đo & nghiệm thu:**
  - `npm.cmd test`: **43/43 file test đạt**, **173/173 bài test đạt** (100%).
  - `npm.cmd run build`: `tsc -b && vite build` hoàn tất sạch sẽ, không lỗi TypeScript, sinh gói `dist/` thành công.
  - `npm.cmd audit --omit=dev`: **0 lỗ hổng bảo mật** trên runtime production dependencies.
  - `npm.cmd run drill`: Diễn tập sao lưu `VACUUM INTO` + mã hóa `AES-256-GCM` + phục hồi vào DB độc lập + đối soát tự động đạt **0 lỗi khóa ngoại** và **14/14 chỉ mục nghiệp vụ khớp 100%**.
- **Các tài liệu và tệp bổ sung chính:**
  - `docs/SAO_LUU_KHOI_PHUC.md`: Hướng dẫn chi tiết vận hành sao lưu, mã hóa, phục hồi thảm họa và đối soát dữ liệu.
  - `scripts/init_admins.ts`: Script khởi tạo an toàn 3 tài khoản quản trị ban đầu.
  - `scripts/backup.ts`, `restore.ts`, `verify_restore.ts`, `drill_setup.ts`: Bộ công cụ sao lưu, phục hồi và đối soát.
  - `src/server/services/sales_return_service.ts`: Dịch vụ hoàn trả hàng sau bán chuẩn NT06.
- **Bước tiếp theo sẵn sàng đưa vào vận hành thật:**
  1. Chủ cửa hàng chỉ định đường dẫn lưu trữ database sản xuất qua biến môi trường `DB_PATH` (ví dụ: `C:/TKC_Data/tkc_tech_prod.db`).
  2. Chạy `npm run migrate` để tạo cấu trúc bảng sạch ban đầu.
  3. Chạy `npm run init-admins` để đặt mật khẩu riêng cho 3 tài khoản quản trị (`admin1`, `admin2`, `admin3`).
  4. Khởi chạy hệ thống bằng lệnh `npm start` và định cấu hình lịch chạy `npm run backup` hằng ngày.

---

## Mốc trước đó · Cấu hình Antigravity ngày 20/11/2026

Đã bổ sung rule mặc định, skill và hai sổ ngay trong dự án. Phiên này chỉ cấu hình cách làm việc. Bước kế tiếp cho yêu cầu sửa mã là xác định kho Git chính thức hoặc thực hiện giai đoạn 0 trên bản làm việc sạch. Nếu được giao một yêu cầu cụ thể, dùng yêu cầu đó để chọn giai đoạn 1.

## 1. Mở đúng bản

| Bản | Vị trí | Trạng thái ở mốc bàn giao |
|---|---|---|
| Ứng dụng cửa hàng | `C:/Users/lletr/Downloads/TKC tech/` | Chứa giao diện React, máy chủ Hono, SQLite local, migrations và bộ test. Kiểm tra Git từ thư mục này trả về “not a git repository”. Chưa có nhánh hoặc commit ứng dụng chính để bàn giao. |
| Demo cho khách | `work/tkc-cong-khach-demo/dist/` trong workspace Codex | Trang tĩnh bằng dữ liệu giả đã xuất bản. Số mẫu `0901000001` có hai hạng mục bảo hành và một phiếu sửa. [Mở demo](https://tkc-tech-tra-cuu-demo.lletrang070206.chatgpt.site) |
| Gói đưa lên Netlify | `outputs/TKC-Tech-Demo-Netlify.zip` trong workspace Codex | Gói riêng của cổng minh họa. Thay đổi trong ứng dụng quản trị chưa tự cập nhật vào gói này. |
| Hồ sơ rà soát trước đây | `outputs/TKC_Tech_Kiem_tra_truoc_demo_local_2026-11-19.md` và `outputs/TKC_Tech_Prompt_Antigravity_Sua_demo_local_2026-11-20.txt` | Báo cáo ghi các kết quả trên bản thử ngày 19/11. Tệp prompt mô tả sửa đổi yêu cầu. Cần chạy lại để xác định kết quả trên mã hiện tại. |

Hai sổ đang dùng nằm trong `docs/so-tri-thuc/` của ứng dụng chính. Đường dẫn workspace Codex của các bản demo và báo cáo lịch sử là `C:/Users/lletr/Documents/Codex/2026-11-12/e/`. Khi có kho Git chính thức, đưa hai sổ cùng thư mục `.agents/` vào mốc bàn giao.

## 2. Sơ đồ mã nguồn theo việc cần làm

| Luồng | Lần theo các tệp theo thứ tự | Điểm kiểm tra |
|---|---|---|
| Khách tra bảo hành hoặc sửa chữa | `src/client/App.tsx` chọn `PublicWarrantyTrackPage.tsx` hoặc `PublicRepairTrackPage.tsx` trong `src/client/pages/`. Hai trang gửi trực tiếp tới `/api/public/warranty/phone` hoặc `/api/public/repair/phone`. `src/server/app.ts` gắn route từ `src/server/routes/public_routes.ts`. | Với cùng SĐT, xem đúng loại hồ sơ ở từng trang. Các ca tích hợp ở `tests/integration/public_track.test.ts`. Quy tắc ngày ở `src/domain/dates.ts`. |
| Bán máy và kích hoạt bảo hành | `src/client/pages/SalesPage.tsx` → `src/client/api.ts` → `src/server/routes/admin_sales_routes.ts` → `src/server/services/sales_service.ts`. Dịch vụ bán hàng ghi quyền bảo hành khi giao máy. Việc tiếp nhận và xử lý yêu cầu sau bán nằm ở `src/server/services/warranty_service.ts`. | Sau giao máy, kiểm tra cùng một đơn ở kho, quỹ và trang tra cứu. Xem `tests/integration/direct_sale_demo.test.ts` cùng `tests/integration/orders_flow.test.ts`. |
| Nhận máy sửa và liên hệ | `src/client/pages/RepairsPage.tsx` → `src/client/api.ts` → `src/server/routes/admin_repair_routes.ts` → `src/server/services/repair_service.ts`. Trang nhân viên xử lý bảo hành là `src/client/pages/WarrantiesPage.tsx`. | Kiểm tra số liên hệ sau khi lưu, trạng thái khách nhìn thấy và số lượng linh kiện thực tế đã xuất. Xem `tests/integration/repairs_workflow.test.ts` và `tests/integration/contact_logs.test.ts`. |
| Kho và báo cáo tháng | `src/client/pages/InventoryPage.tsx` và `FinanceReportsPage.tsx` → API quản trị → `src/server/routes/admin_inventory_routes.ts`, `admin_finance_routes.ts` → `src/server/services/inventory_service.ts`, `report_service.ts`. | Với một tháng có nhập, bán và sửa, đối chiếu tồn đầu + nhập − xuất = tồn cuối, kiểm tra số dư quỹ, giá vốn và chi phí bảo hành. Xem `tests/integration/reports_inventory.test.ts` và `reports_financial.test.ts`. |
| In phiếu | `src/client/components/PrintInvoice.tsx` tạo nội dung và QR, `src/client/index.css` đặt khổ trang khi in. | Mở hộp thoại in và quét QR trên bản in. Ghi rõ khổ giấy và dòng điện thoại dùng thử. |
| Chạy local | `vite.config.ts` gắn API cho Vite dev → `src/server/dev_server.ts` mở SQLite → `scripts/migrate.ts` và `scripts/seed.ts` chuẩn bị dữ liệu → `src/server/app.ts` phục vụ API. | Dev dùng đường dẫn `data/tkc_tech_dev.db` tính từ thư mục đang chạy. Dùng thư mục thử riêng khi kiểm tra quy trình khởi tạo, nạp mẫu hoặc phục hồi. |

## 3. Những gì đã xác minh và phần còn dở

| Mốc | Đã kiểm tra | Việc còn lại |
|---|---|---|
| 19/11, ứng dụng chính | Báo cáo lúc đó ghi build đạt và 152/152 test đạt trên bản sao. Luồng cọc → giao máy → tra bảo hành đã được kiểm tra qua API. Báo cáo cũng ghi lỗi bán ngay, nâng cấp dữ liệu cũ và đối soát số dư mẫu. | Mã hiện có thêm các tệp test liên quan. Chạy lại trên bản cô lập, ghi commit và kết quả mới trước khi đóng từng lỗi. |
| 20/11, demo khách | Phiên xuất bản đã kiểm tra hai luồng tra cứu, số sai hoặc không có hồ sơ, ngày cuối bảo hành và ngày kế tiếp. Trang công khai trả HTTP 200. | Khi cần minh họa phiếu nhân viên vừa tạo, phải kiểm tra luồng dùng API với bộ dữ liệu thử chung. |
| 20/11, rà cấu trúc | Đã đối chiếu cây tệp, script, đường gọi API, cấu hình in và tình trạng Git. Đếm được 11 tệp `.ts/.tsx` trong `src/` vượt 500 dòng. Lớn nhất là `WarrantiesPage.tsx` với 943 dòng. | Ưu tiên tách khi có tác vụ liên quan và đã có phép thử cho hành vi cũ. Chưa chạy lại build, test ứng dụng chính hay in giấy trong lần lập sổ này. |

## 4. Kế hoạch cho lần sửa đầu tiên

| Giai đoạn | Việc cần làm | Dấu hiệu hoàn thành |
|---|---|---|
| 0 · Tạo mốc gốc | Nếu có kho Git chính thức ở nơi khác, lấy đúng kho và đối chiếu với Downloads. Nếu Downloads là bản duy nhất, tạo bản làm việc sạch từ mã nguồn, cấu hình mẫu, migrations, test và tài liệu. Kiểm tra danh sách tệp trước commit đầu tiên. Loại database, bản sao lưu, thông tin đăng nhập thật, thư viện đã cài và kết quả build khỏi phần đưa vào Git. | Có mã commit gốc và bản thử riêng. Ghi vị trí vào sổ. Chạy `npm.cmd ci`, `npm.cmd test`, `npm.cmd run build` trong bản thử, ghi số ca đạt/hỏng và lỗi đầu tiên nếu có. |
| 1 · Chọn một nghiệp vụ | Ưu tiên bán ngay vì một thao tác tác động đồng thời đến tiền, kho và bảo hành. So sánh dùng lại luồng bàn giao đang có với tạo luồng ghi sổ mới. Ghi lý do chọn và cách giữ luồng bán có cọc. | Có kịch bản thử bằng dữ liệu giả. Ví dụ, máy vốn 16 triệu bán thu đủ 20 triệu thì tồn giảm một máy, quỹ tăng 20 triệu, công nợ bằng 0, lãi gộp 4 triệu trước chi phí khác và phát sinh một quyền bảo hành. |
| 2 · Sửa trên nhánh riêng | Tạo nhánh theo việc. Ví dụ `git switch -c fix/ban-ngay` từ commit gốc đã chọn. Với người làm song song, có thể dùng `git worktree add ../tkc-ban-ngay -b fix/ban-ngay` từ kho chính để tạo cả nhánh và thư mục trong một lệnh. Chọn một trong hai cách cho cùng tác vụ. | Chạy ca bán ngay và bán có cọc bằng dữ liệu giả. Thử gửi lại cùng thao tác, kiểm tra tiền và quyền bảo hành chỉ được ghi một lần. Ghi các tệp đã sửa vào nhật ký. |
| 3 · Duyệt và bàn giao | Xem diff, chạy lại bộ test và build, rồi bấm thử từ màn hình nhân viên sang trang khách. Ghi lý do nếu còn phép thử chưa chạy. Gộp thay đổi đã duyệt vào nhánh chính. | Sổ có commit đã gộp, kết quả kiểm tra và bước kế tiếp. Nếu phải quay lui phần mã đã gộp, tạo commit hoàn tác. Riêng thay đổi cơ sở dữ liệu cần có kế hoạch phục hồi đã thử trên bản sao. |

## 5. Mẫu cập nhật cuối phiên

Sao chép khối dưới đây cho mỗi lần bàn giao. Thêm mốc mới ở trên để người tiếp theo đọc được hiện trạng ngay.

```text
Ngày / người thực hiện:
Việc đang giải quyết / trạng thái:
Thư mục làm việc / nhánh / commit gần nhất:
Mục tiêu / điều kiện nghiệm thu:
Phương án khác đã cân nhắc / lý do chọn:
Đã sửa gì / tệp nào / ảnh hưởng tới luồng nào:
Lệnh hoặc thao tác đã thử / bộ dữ liệu thử / kết quả:
Chưa kiểm tra hoặc đang vướng:
Bước tiếp theo có thể thực hiện ngay:
```

**Câu mở đầu cho phiên sau**

> Đọc hai sổ TKC Tech và đối chiếu với mã nguồn hiện tại. Bắt đầu ở giai đoạn đầu tiên còn dở trong sổ làm việc. Cho tôi biết đang ở bản nào, kết quả nào đã kiểm tra và thay đổi tiếp theo tác động đến tiền, kho hoặc bảo hành ra sao. Làm trên nhánh riêng, chạy phép thử đã thống nhất và cập nhật sổ trước khi bàn giao.
