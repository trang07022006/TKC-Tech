# TKC Tech — Hệ Thống Quản Lý Bán Điện Thoại, Sửa Chữa và Bảo Hành

Ứng dụng web quản trị và tra cứu khách hàng cho cửa hàng **TKC Tech** (Điện thoại • Sửa chữa • Bảo hành), quản lý tồn kho theo từng chiếc (IMEI/Serial) và linh kiện (bình quân gia quyền), bán hàng/đặt cọc/thu cũ đổi mới, sửa chữa, bảo hành điện tử, thu chi công nợ và khóa kỳ kế toán. Hỗ trợ chạy **Cloudflare Workers Free + D1 Free** (một địa chỉ HTTPS duy nhất phục vụ giao diện `dist/` + API `/api/*`) và vẫn giữ đầy đủ chế độ **Node.js + SQLite local**.

- **Phiên bản môi trường đã kiểm thử:** Node.js `v24.19.0` (`node:sqlite` tích hợp sẵn), npm `11.17.0`, Wrangler `4.168.0`.
- **Đa ngôn ngữ & tiền tệ:** Tiếng Việt / English / 繁體中文; `VND (₫)` / `USD ($)` / `TWD (NT$)` tự động đồng bộ tỷ giá lúc `00:00` giờ Việt Nam.

---

## 0. Triển Khai Bản Thử Lên Cloudflare Workers Free + D1 Free (PowerShell)

> [!IMPORTANT]
> Chỉ sử dụng gói miễn phí (`Workers Free` + `D1 Free`, tên miền mặc định `*.workers.dev`). Môi trường staging dùng database riêng `tkc-tech-staging-db` và **chỉ nhập dữ liệu giả** — không tải database, bản sao lưu hay tài khoản thật lên staging.

### Khôi phục tài khoản quản trị

Trong thư mục dự án, người quản lý Cloudflare đã đăng nhập Wrangler có thể cấp mã cho một tài khoản đang hoạt động. Thay `TEN_DANG_NHAP` bằng đúng tên đăng nhập của người cần hỗ trợ.

```powershell
npx.cmd tsx scripts/issue_recovery.ts --remote TEN_DANG_NHAP
```

Dùng `--local` cho Wrangler local hoặc `--node` cho máy chủ Node. Chạy các migration tương ứng trước khi cấp mã lần đầu. Sau khi xác nhận danh tính người nhận, chuyển mã qua kênh riêng. Người nhận chọn **Quên mật khẩu?**, nhập tên đăng nhập, mã và mật khẩu mới. Mã có hiệu lực 15 phút, dùng một lần. Cấp mã mới sẽ thay thế mã trước. Đặt lại mật khẩu thành công sẽ thu hồi các phiên đăng nhập cũ.

### A. Chạy & kiểm thử bản Workers + D1 trên máy cá nhân (Wrangler local)
```powershell
# 1. Cài đặt gói và build giao diện sạch vào dist/ (chỉ gồm tài nguyên web tĩnh)
npm.cmd ci
npm.cmd run build

# 2. Áp dụng migration D1 sạch (migrations_d1/0001..0002) vào D1 cục bộ
npm.cmd run d1:migrate:local

# 3. Khởi tạo 3 tài khoản quản trị riêng biệt cho môi trường thử (chạy lại không ghi đè mật khẩu)
$env:ADMIN1_PASSWORD = "<MAT_KHAU_THU_ADMIN_1>"
$env:ADMIN2_PASSWORD = "<MAT_KHAU_THU_ADMIN_2>"
$env:ADMIN3_PASSWORD = "<MAT_KHAU_THU_ADMIN_3>"
npm.cmd run d1:init-admins:local
Remove-Item Env:ADMIN1_PASSWORD, Env:ADMIN2_PASSWORD, Env:ADMIN3_PASSWORD -ErrorAction SilentlyContinue

# 4. Chạy Worker + Static Assets + D1 cục bộ tại http://127.0.0.1:8788
npx.cmd wrangler dev --local --port 8788

# 5. Kiểm tra đóng gói deploy dry-run (không tải lên mạng)
npm.cmd run d1:dry-run
```

### B. Đưa bản thử staging lên Internet (`*.workers.dev` — Gói Miễn Phí)
```powershell
# 1. Đăng nhập tài khoản Cloudflare trên trình duyệt (không gửi mật khẩu/token vào chat)
npx.cmd wrangler login
npx.cmd wrangler whoami

# 2. Tạo database D1 staging riêng (Free) rồi dán database_id nhận được vào wrangler.toml
npx.cmd wrangler d1 create tkc-tech-staging-db

# 3. Áp dụng migration D1 lên database staging từ xa
npm.cmd run d1:migrate:remote

# 4. Khởi tạo 3 tài khoản quản trị staging riêng biệt (an toàn, chạy lại không ghi đè)
$env:ADMIN1_PASSWORD = "<MAT_KHAU_STAGING_1>"
$env:ADMIN2_PASSWORD = "<MAT_KHAU_STAGING_2>"
$env:ADMIN3_PASSWORD = "<MAT_KHAU_STAGING_3>"
npm.cmd run d1:init-admins:remote
Remove-Item Env:ADMIN1_PASSWORD, Env:ADMIN2_PASSWORD, Env:ADMIN3_PASSWORD -ErrorAction SilentlyContinue

# 5. (Khuyến nghị) Đặt khóa mã hóa bí mật phía máy chủ trên Cloudflare Worker
npx.cmd wrangler secret put APP_ENCRYPTION_KEY

# 6. Build và triển khai bản thử lên workers.dev
npm.cmd run d1:deploy
```

### C. Kiểm thử khôi phục tệp sao lưu mã hóa sang D1 thử độc lập & đối chiếu 14 chỉ mục
```powershell
# Khôi phục tệp .enc.json tải từ mục Sao lưu của Worker vào một D1 local độc lập và đối soát 14/14 chỉ mục + FK = 0
npm.cmd run d1:verify-restore -- --in "C:\DuongDan\tkc_tech_backup.enc.json" --key "<KHOA_MA_HOA>" --local
```

---

## 1. Quy Trình Khởi Chạy Vận Hành Local (Node.js + SQLite — Windows PowerShell)

> [!IMPORTANT]
> Khi triển khai lên Internet hoặc máy chủ cửa hàng, đặt `DB_PATH` trỏ tới **ổ đĩa lưu trữ lâu dài nằm ngoài thư mục mã nguồn** để không bị mất dữ liệu khi cập nhật phiên bản mới.

### Bước 1: Cài đặt đúng gói theo `package-lock.json` và đóng gói giao diện
```powershell
npm.cmd ci
npm.cmd run build
```

### Bước 2: Khởi tạo cấu trúc database sạch (0 giao dịch mẫu)
```powershell
# Đặt đường dẫn database thật tách khỏi thư mục code (ví dụ D:\tkc_data\tkc_tech.db hoặc data\tkc_tech.db khi chạy local)
$env:DB_PATH = "C:\TKC_Data\tkc_tech.db"
npm.cmd run migrate -- --db $env:DB_PATH
```

### Bước 3: Tạo 3 tài khoản quản trị viên bình quyền (`admin1`, `admin2`, `admin3`)
Mỗi quản trị viên bắt buộc có mật khẩu riêng tối thiểu 8 ký tự (lấy từ nơi lưu bí mật của chủ cửa hàng). Nếu thiếu mật khẩu cho tài khoản mới hoặc trùng mật khẩu, lệnh sẽ báo lỗi và dừng trước khi tạo; khi chạy lại trên database đã có tài khoản, mật khẩu hiện có được giữ nguyên:
```powershell
$env:DB_PATH = "C:\TKC_Data\tkc_tech.db"
$env:ADMIN1_PASSWORD = "<MAT_KHAU_RIENG_ADMIN_1>"
$env:ADMIN2_PASSWORD = "<MAT_KHAU_RIENG_ADMIN_2>"
$env:ADMIN3_PASSWORD = "<MAT_KHAU_RIENG_ADMIN_3>"
npm.cmd run init-admins -- --db $env:DB_PATH

# Xóa biến mật khẩu khỏi phiên PowerShell sau khi khởi tạo xong
Remove-Item Env:ADMIN1_PASSWORD, Env:ADMIN2_PASSWORD, Env:ADMIN3_PASSWORD -ErrorAction SilentlyContinue
```

### Bước 4: Chạy máy chủ Production (phục vụ chung Giao diện `dist/` + API `/api/*`)
```powershell
$env:NODE_ENV = "production"
$env:PORT = "8787"
$env:DB_PATH = "C:\TKC_Data\tkc_tech.db"
npm.cmd start
```
- Kiểm tra sức khỏe hệ thống: `http://localhost:8787/api/health`
- Cổng quản trị & khách hàng: `http://localhost:8787`
- Chính sách bán hàng & bảo hành: `http://localhost:8787/chinh-sach`
- Khách hàng tra cứu bảo hành / sửa chữa bằng SĐT: `http://localhost:8787/track/warranty` và `http://localhost:8787/track/repair`

---

## 2. Sao Lưu Mã Hóa AES-256-GCM, Khôi Phục & Đối Soát (PowerShell)

```powershell
# 1. Sao lưu nguyên tử (VACUUM INTO + mã hóa AES-256-GCM + SHA-256)
$env:BACKUP_KEY = "<KHOA_MA_HOA_SAO_LUU_BI_MAT>"
npm.cmd run backup -- --db "C:\TKC_Data\tkc_tech.db" --out "C:\TKC_Backups\tkc_backup_$(Get-Date -Format 'yyyyMMdd_HHmm').enc.json"

# 2. Diễn tập khôi phục sang một đường dẫn độc lập (tự động từ chối ghi đè nếu đích đã có dữ liệu)
npm.cmd run restore -- --in "C:\TKC_Backups\tkc_backup_YYYYMMDD_HHMM.enc.json" --target "C:\TKC_Backups\verify_restored.db"

# 3. Đối soát tự động 14 chỉ mục tài chính, tồn kho, bảo hành và trạng thái ẩn danh PII
npm.cmd run verify-restore -- --source "C:\TKC_Data\tkc_tech.db" --target "C:\TKC_Backups\verify_restored.db"

Remove-Item Env:BACKUP_KEY -ErrorAction SilentlyContinue
```

---

## 3. Chế Độ Phát Triển & Chế Độ Demo Cô Lập

- **Mở môi trường phát triển sạch (chỉ lắng nghe nội bộ `127.0.0.1`, chặn mọi truy cập tệp DB/backup/env và không tự nạp dữ liệu mẫu):**
  ```powershell
  npm.cmd run dev
  ```
  Mặc định `dev` và `start` lưu database tại `~/.tkc-tech/data/tkc_tech.db` (hoặc `DB_PATH` chỉ định — luôn tách khỏi thư mục mã nguồn) và **giữ nguyên trạng thái sạch** kể cả khi database trống hoặc chưa có admin.

- **Chỉ nạp dữ liệu mẫu khi chủ động chọn chế độ Demo vào file `*demo*.db` riêng:**
  ```powershell
  npm.cmd run seed -- --demo --db "$HOME\.tkc-tech\data\tkc_tech_demo.db"
  $env:TKC_DEMO_MODE = "true"
  $env:DB_PATH = "$HOME\.tkc-tech\data\tkc_tech_demo.db"
  npm.cmd run dev
  ```

- **Chạy kiểm thử tự động toàn hệ thống (`55` tệp test / `229` ca kiểm thử):**
  ```powershell
  npm.cmd test
  ```

---

## 4. Cấu Trúc Thư Mục Chính

```text
├── src/
│   ├── client/          # React 19, Tailwind CSS v4, đa ngôn ngữ VI/EN/繁體, phân trang 10 mục/trang
│   ├── server/          # Hono async AppDatabase (Cloudflare D1 + node:sqlite local, cookie HttpOnly + CSRF)
│   ├── worker/          # Entry point Cloudflare Workers (Static Assets dist/ + /api/* D1 backend)
│   └── domain/          # Quy tắc tiền tệ VND, chuẩn hóa ngày giờ Asia/Ho_Chi_Minh, giá vốn
├── migrations/          # 0001..0008 SQLite schema local & cấu hình nền cửa hàng sạch
├── migrations_d1/       # 0001_tkc_clean.sql + 0002_worker_d1_runtime.sql dành riêng cho Cloudflare D1
├── scripts/             # migrate, init_admins, d1_init_admins, backup, restore, verify_restore, d1_restore_verify, drill_setup, seed (--demo)
├── docs/                # Sổ quyết định, sổ làm việc, quy trình sao lưu khôi phục, biên bản nghiệm thu
└── tests/               # 55 tệp kiểm thử đơn vị, tích hợp, bảo mật, Cloudflare D1 và giao diện (229 ca kiểm thử)
```
