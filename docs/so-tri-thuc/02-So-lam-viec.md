# TKC Tech | Sổ làm việc và bàn giao

Mốc bàn giao 22/11/2026. Đọc [sổ quyết định](01-So-quyet-dinh.md) trước khi thay đổi quy trình cửa hàng. Các đường dẫn mã nguồn dưới đây tính từ thư mục ứng dụng chính.

## Mốc mới nhất · Tinh Gọn Khoảng Trắng, Trải Rộng Khung Hình & Hiển Thị Đầy Đủ Không Cần Cuộn Trang (/chinh-sach) ngày 22/11/2026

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
