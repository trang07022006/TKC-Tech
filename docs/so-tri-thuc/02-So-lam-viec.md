# TKC Tech | Sổ làm việc và bàn giao

Mốc bàn giao 21/11/2026. Đọc [sổ quyết định](01-So-quyet-dinh.md) trước khi thay đổi quy trình cửa hàng. Các đường dẫn mã nguồn dưới đây tính từ thư mục ứng dụng chính.

## Mốc mới nhất · Chuẩn Hóa Giao Diện 100% Nghiệp Vụ Cửa Hàng & Dọn Sạch Mẫu SaaS ngày 21/11/2026

- **Ngày / người thực hiện:** 21/11/2026 / Antigravity Assistant
- **Việc đang giải quyết / trạng thái:** Dọn sạch toàn bộ các màn hình và menu tiếng Anh Cloud/SaaS giả định không liên quan đến cửa hàng (`Workflows`, `QR Studio`, `Infrastructure`, `Privacy & API`), tổ chức lại hệ thống điều hướng và bảng điều khiển tổng quan 100% Tiếng Việt phục vụ nghiệp vụ bán điện thoại, sửa chữa và bảo hành TKC Tech theo chuẩn phong cách thẩm mỹ Apple Store / **HOÀN THÀNH**.
- **Thư mục làm việc / nhánh / commit:** `C:/Users/lletr/Downloads/TKC tech/` / nhánh `feature/apple-inspired-ui` / commit `94821be`
- **Các thay đổi cụ thể:**
  1. `Sidebar.tsx`: Loại bỏ triệt để các mục SaaS tiếng Anh. Menu chính đưa 9 phân hệ nghiệp vụ cửa hàng lên vị trí điều hướng hàng đầu: **Tổng quan**, **Bán hàng**, **Sửa chữa**, **Bảo hành**, **Kho hàng**, **Khách hàng**, **Thu chi & Báo cáo**, **Sao lưu & Dữ liệu**, **Cài đặt**. Giữ khối **Cổng Khách Hàng** (Tra cứu bảo hành, Theo dõi sửa chữa qua SĐT). Phong cách chuẩn Apple với bo góc `rounded-2xl`, chấm tròn xanh indicator `#0071e3`.
  2. `DashboardPage.tsx`: Chuyển đổi toàn diện từ các chỉ số cloud trừu tượng sang số liệu thực tế cửa hàng:
     - 4 thẻ KPI chỉ số: **Doanh thu bán máy** (và lãi gộp thực tế), **Điện thoại sẵn bán** (số máy IMEI `IN_STOCK`), **Máy đang sửa chữa** (phiếu tiếp nhận đang xử lý), **Bảo hành đang tiếp nhận** (hồ sơ đối soát IMEI).
     - Biểu đồ sóng đôi gradient Apple: **Dòng tiền & Hoạt động trong ngày** (08:00 - 20:00 phân biệt bán máy và dịch vụ sửa chữa).
     - Biểu đồ donut: **Cơ cấu Quỹ & Tài sản** (Quỹ tiền mặt, Tài khoản ngân hàng MB Bank, Hàng tồn kho).
     - Thanh ribbon thao tác nhanh: **Bán ngay (Giao máy)**, **Tiếp nhận sửa chữa**, **Tiếp nhận bảo hành**, **Kiểm kho IMEI**.
     - Bảng **Giao dịch & Chứng từ gần nhất**: Danh sách đơn bán máy, phiếu sửa chữa, bảo hành thật từ API với các pill trạng thái đa sắc.
  3. `Navbar.tsx`: Chuẩn hóa thanh tìm kiếm tiếng Việt (`Tìm theo tổng quan, SĐT, IMEI... ⌘K`), trạng thái hệ thống `🟢 Hệ thống sẵn sàng`, và thông tin trực ca của 3 quản trị viên (`QT1`/`QT2`/`QT3`).
  4. `LoginPage.tsx`: Việt hóa hoàn toàn ngôn ngữ ("TKC Tech Quản Trị", "Tài khoản mật khẩu" / "Mã QR", "Đăng nhập vào hệ thống"), bảo toàn tác phẩm nghệ thuật 3D crystal glass ring và cơ chế chuyển đổi 3 tài khoản quản trị ngang quyền.
  5. `MobileNav.tsx`: Dọn sạch danh sách mở rộng, chỉ giữ các phân hệ nghiệp vụ cửa hàng.
  6. Xóa bỏ hoàn toàn 4 tệp thừa: `WorkflowsPage.tsx`, `QRStudioPage.tsx`, `InfrastructurePage.tsx`, `PrivacyAndApiPage.tsx`.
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
