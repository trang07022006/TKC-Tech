# TKC Tech - Biên Bản Nghiệm Thu Kỹ Thuật (NGHIEM_THU.md)

**Ngày cập nhật:** 18/11/2026  
**Phạm vi đánh giá:** Toàn bộ mã nguồn backend, hợp đồng client/API (`src/client/api.ts`), cơ sở dữ liệu SQLite/D1 migrations, kịch bản CLI vận hành và bộ kiểm thử tự động trong kho mã nguồn.

---

## 1. Tóm Tắt Trung Thực Kết Quả Xác Minh Tự Động

### A. Phần Đã Kiểm Chứng Tự Động (Đạt 100% Trong Môi Trường Kiểm Thử)
- **Biên dịch TypeScript + Vite (`npm run build`):** Đạt sạch (`tsc -b && vite build`), 0 lỗi kiểu dữ liệu, xuất gói sản phẩm vào `dist/`.
- **Bộ kiểm thử tự động (`npm test` — Vitest v2.1.9 trên Node 24 + SQLite in-memory):** **38/38 test files đạt, 152/152 ca kiểm thử đạt**, bao gồm:
  - **14/14 ca hồi quy gốc R01–R14** ([review_regressions_original.test.ts](file:///c:/Users/lletr/Downloads/TKC%20tech/tests/integration/review_regressions_original.test.ts)) giữ đúng ý nghĩa gốc: API bán hàng, chặn âm kho linh kiện, thu cũ đổi mới đúng giá vốn/bảo hành, chặn bán lại máy đã bán, chặn cọc lùi kỳ khóa, thu nợ đồng bộ đơn & `current_balance`, chặn ẩn danh khi còn cọc/bảo hành sửa, hoàn linh kiện từng phần nhiều lần, hoàn linh kiện trừ chi phí P&L, khôi phục backup cũ không hồi sinh PII đã xóa sau đó, trả token bảo hành sau bàn giao sửa, NXT gồm điện thoại, chặn trùng IMEI chéo khe 1/2.
  - **14/14 ca hợp đồng Client API thực tế & bất biến tiền (`N01–N13`, `F01`, `F10`, `F11`)** ([client_contracts_e2e.test.ts](file:///c:/Users/lletr/Downloads/TKC%20tech/tests/integration/client_contracts_e2e.test.ts)): gọi trực tiếp các hàm trong `src/client/api.ts` vào Hono thực và SQLite thực, xác minh bỏ tự đăng nhập/admin giả, logout thu hồi session trên server, đồng nhất payload tạo đơn bán/nhập kho/xuất linh kiện sửa/kiểm kê/mở kỳ/cấu hình cửa hàng, lưu SĐT liên hệ riêng trên phiếu sửa & bảo hành, số dư quỹ có chiều thu/chi bảo toàn tổng, chuyển khoản sửa chữa vào đúng tài khoản ngân hàng, doanh thu không biến mất sau khi thu hết nợ, chống ghi trùng bằng `Idempotency-Key` (và 409 khi lệch payload), ngoại lệ đồng hồ bảo hành (chưa đến ngày hiệu lực, trạng thái tạm dừng `SUSPENDED`, tra QR/token hồ sơ hết hạn đồng nhất với tra SĐT), và lưu ghi chú xử lý bảo hành có audit log.
  - **28/28 ca nghiệm thu HTTP Backend (`BA01–BA28`)** và **6/6 ca nối luồng nghiệp vụ (`frontend_api_wiring.test.ts`)**.
- **Runtime & công cụ vận hành:** Đã bổ sung máy chủ độc lập (`src/server/server.ts`, lệnh `npm start`), các script CLI thực thi được (`scripts/migrate.ts`, `scripts/backup.ts`, `scripts/restore.ts`), đặc tả OpenAPI 3.1.1 (`docs/openapi.yaml`) và cấu hình mẫu Cloudflare (`wrangler.toml`).

### B. Phần Chưa Nghiệm Thu Trong Đợt Này (Cần Xác Minh Bổ Sung Trước Khi Đưa Vào Vận Hành Thật)
- **Kiểm thử trình duyệt thực tế (Real Browser E2E):** Chưa thực hiện thao tác click/nhập form trực tiếp qua trình duyệt thật trên desktop và điện thoại 360–390px. *(Lưu ý: tệp `tests/e2e/responsive_ui.test.ts` chỉ kiểm tra tĩnh mã nguồn/CSS, không thay thế kiểm thử trình duyệt thật).*
- **In phiếu A4/A5 và quét mã QR thực tế:** Chưa kiểm thử in trên máy in vật lý và quét QR bằng camera điện thoại.
- **Triển khai môi trường thử nghiệm (Staging) trên hạ tầng đích (Cloudflare Workers + D1):** Chưa triển khai lên Cloudflare (theo nguyên tắc không tự tạo dịch vụ đám mây hoặc triển khai công khai khi chưa có chỉ đạo).
- **Đánh giá bảo mật độc lập & Kiểm thử tải:** Các bảng đối chiếu OWASP ASVS / WCAG trong `docs/BACKEND_GAP_MATRIX.md` là tự đánh giá theo mã nguồn, chưa phải chứng nhận kiểm định độc lập.
- **Chính sách vận hành thực tế:** 10 mục trong `docs/CAN_CHOT.md` vẫn đang chờ chủ cửa hàng chốt.

---

## 2. Trạng Thái Theo Nhóm Vấn Đề Rà Soát 18/11/2026 (F01 – F12)

| Mã | Hạng Mục | Trạng Thái Sau Sửa | Bằng Chứng Kiểm Thử |
|---|---|---|---|
| **F01** | Bỏ tự đăng nhập & admin giả; logout thu hồi session trên server | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N01 + F01`), `src/client/api.ts`, `src/client/App.tsx`, `LoginPage.tsx` |
| **F02** | Sửa 5 lỗi build TypeScript & 2 lời gọi hàm runtime không tồn tại | ✅ Đã sửa & kiểm thử | `npm run build` đạt 0 lỗi; `client_contracts_e2e.test.ts` (`N11`) |
| **F03** | Doanh thu không bị loại khỏi P&L khi đơn chuyển sang `PAID` | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N08`), `report_service.ts` |
| **F04** | Chiều thu/chi quỹ, bảo toàn tổng khi chuyển nội bộ, đồng bộ `current_balance`, chuyển khoản sửa đúng TK ngân hàng | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N07`, `N12`), `review_regressions_original.test.ts` (`R06`) |
| **F05** | Đồng nhất hợp đồng client/API (đơn bán, nhập kho, xuất linh kiện, NXT, chọn kỳ ngày, mở kỳ, cài đặt cửa hàng, backup) | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N02`, `N03`, `N06`, `N09`, `N13`), `frontend_api_wiring.test.ts` |
| **F06** | Lưu SĐT liên hệ & thông tin tiếp nhận riêng trên phiếu sửa & bảo hành, không ghi đè khách gốc | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N04`, `N05`) |
| **F07** | Xử lý `Idempotency-Key` thực tế trên middleware HTTP (trả kết quả cũ khi retry, 409 khi lệch payload) | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N10`), `src/server/app.ts` |
| **F08** | Chặn ẩn danh khi còn cọc / bảo hành sửa; khôi phục backup cũ không làm sống lại PII đã xóa | ✅ Đã sửa & kiểm thử | `review_regressions_original.test.ts` (`R07`, `R08`, `R11`) |
| **F09** | Hoàn linh kiện từng phần nhiều lần, giảm chi phí sửa trong P&L, chặn trùng IMEI chéo khe 1/2 | ✅ Đã sửa & kiểm thử | `review_regressions_original.test.ts` (`R09`, `R10`, `R14`), `repairs_cost.test.ts` |
| **F10** | Đếm ngày BH xét ngày bắt đầu, phân biệt `SUSPENDED`, tra QR hồ sơ hết hạn đồng nhất tra SĐT, trả token BH sửa | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`F10`), `review_regressions_original.test.ts` (`R12`) |
| **F11** | Lưu thật ghi chú xử lý bảo hành qua `PATCH /api/v1/admin/warranties/claims/:id` có audit log | ✅ Đã sửa & kiểm thử | `client_contracts_e2e.test.ts` (`N05 + F11`), `WarrantiesPage.tsx` |
| **F12** | Bổ sung standalone server, CLI `migrate/backup/restore`, `wrangler.toml`, `openapi.yaml` và chuẩn hóa hồ sơ nghiệm thu trung thực | ✅ Đã bổ sung; chờ kiểm thử staging/browser | `src/server/server.ts`, `scripts/migrate.ts`, `scripts/backup.ts`, `scripts/restore.ts`, `docs/openapi.yaml` |

---

## 3. Điều Kiện Bắt Buộc Trước Khi Đưa Vào Vận Hành Thật

1. Chốt toàn bộ 10 mục chính sách kinh doanh và pháp lý trong `docs/CAN_CHOT.md`.
2. Thực hiện kiểm thử thao tác trình duyệt thực tế (desktop + di động 360–390px) và in thử biểu mẫu A4/A5 + quét mã QR.
3. Triển khai môi trường staging sạch (chạy `npm run migrate`, không chạy dữ liệu mẫu), diễn tập `npm run backup` và `npm run restore`.
4. Khởi tạo 3 tài khoản quản trị thật với mật khẩu riêng mạnh và đối chiếu số dư mở sổ thực tế.
