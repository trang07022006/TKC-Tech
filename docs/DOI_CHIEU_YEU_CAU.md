# TKC Tech - Bảng Đối Chiếu Yêu Cầu và Kiểm Thử (DOI_CHIEU_YEU_CAU.md)

Tài liệu này ánh xạ chi tiết từng mục trong tài liệu nghiệp vụ Word gốc (`docs/QUY_TRINH.md`), 34 tình huống (TH01–TH34), 26 ca nghiệm thu (NT01–NT26), 42 ca kiểm thử chuyên sâu (KT01–KT42), 14 điểm khắc phục (R01–R14), và 28 ca nghiệm thu backend (BA01–BA28) sang tính năng, cấu trúc dữ liệu/API, ca kiểm thử tự động và trạng thái thực hiện.

---

## 1. Ánh Xạ 21 Mục Nghiệp Vụ Word Gốc

| Mục Word | Tên Mục Nghiệp Vụ | Tính Năng Phần Mềm | Mô Hình Dữ Liệu / API Phục Vụ | Ca Kiểm Thử Tương Ứng | Trạng Thái |
|---|---|---|---|---|---|
| **Mục 1** | Phạm vi và quyết định sản phẩm | Đơn cửa hàng, 3 admin quyền ngang nhau, nhận diện thiết bị, tra cứu số điện thoại & mã bí mật | `admin_users`, `store_settings`, `devices`, `customer_access_tokens` | KT01, KT02, NT01, NT15, BA01–BA05 | ✅ Hoàn thành & Đạt |
| **Mục 2** | Cấu trúc website và 3 tài khoản quản trị | 11 màn hình chính, session/audit, không phân cấp chủ/thợ, xác nhận bảo mật | `/api/auth/*`, `admin_sessions`, `audit_logs` | KT01, KT02, NT01, KT42, BA01–BA06 | ✅ Hoàn thành & Đạt |
| **Mục 3** | Dữ liệu và nhận diện thiết bị | Mã nội bộ `device_code`, nhiều IMEI, đối tác đa vai trò, phiếu có version | `devices`, `items`, `partners`, `models` | KT01, KT09, KT13, TH01, TH02, BA07 | ✅ Hoàn thành & Đạt |
| **Mục 4** | Khởi tạo và nhập dữ liệu đầu kỳ | Nhập tồn máy, linh kiện, tiền, nợ, máy khách dở dang; chống trùng lặp | `/api/v1/admin/opening-balance/*`, `inventory_vouchers`, `debt_records` | KT03, NT02, TH01, TH23 | ✅ Hoàn thành & Đạt |
| **Mục 5** | Nhập hàng và nhà cung cấp | Nhập nhiều đợt, kiểm nhận, phân bổ chi phí, trả hàng NCC, bảo hành đầu vào | `/api/v1/admin/purchases/*`, `inventory_vouchers`, `inventory_ledger` | KT04, NT03, TH03, TH04, TH05, BA08 | ✅ Hoàn thành & Đạt |
| **Mục 6** | Bán hàng và đổi trả | Giữ/cọc, giao máy, trả hàng 1 phần, đổi hàng, thu cũ đổi mới, in hóa đơn | `/api/v1/admin/orders/*`, `orders`, `order_lines`, `cash_transactions` | KT06, KT08, KT14, KT15, NT04–NT07, BA09–BA11 | ✅ Hoàn thành & Đạt |
| **Mục 7** | Tiếp nhận và sửa chữa | Phiếu nhận máy, giữ hộ, báo giá phiên bản, duyệt Zalo, xuất/trả linh kiện, thợ ngoài, bàn giao | `/api/v1/admin/repairs/*`, `repair_tickets`, `repair_quotes`, `repair_parts_used` | KT16, KT17, KT18, KT19, NT08–NT12, BA12–BA15 | ✅ Hoàn thành & Đạt |
| **Mục 8** | Quyền bảo hành và xử lý bảo hành | Chính sách phiên bản, quyền theo máy/hạng mục, lượt xử lý, đổi máy/hoàn tiền, chi phí BH | `/api/v1/admin/warranties/*`, `warranty_policies`, `warranty_entitlements`, `warranty_claims` | KT20, KT21, KT22, KT23, KT24, NT13–NT14, BA16–BA18 | ✅ Hoàn thành & Đạt |
| **Mục 9** | Quản lý kho và giá vốn | 3 góc nhìn tồn (sở hữu/vị trí/khả dụng), giá vốn theo chiếc (máy), bình quân liên hoàn (linh kiện), kiểm kê | `/api/v1/admin/inventory/*`, `inventory_ledger`, `inventory_voucher_lines` | KT05, KT07, KT25, KT27, NT18, BA19–BA20 | ✅ Hoàn thành & Đạt |
| **Mục 10** | Thu chi thanh toán và công nợ | Quỹ tiền mặt/ngân hàng, phân bổ phiếu thu, cọc/nợ/hoàn, chuyển nội bộ, góp/rút vốn | `/api/v1/admin/cash/*`, `/api/v1/admin/debts/*`, `cash_transactions`, `debt_records` | KT26, NT05, TH26, TH27, TH28, TH29, BA21–BA22 | ✅ Hoàn thành & Đạt |
| **Mục 11** | Báo cáo kho hằng tháng | Bảng NXT đầy đủ cột, chi tiết IMEI, tuổi tồn, sắp hết, hàng lỗi, máy khách giữ hộ | `/api/v1/admin/reports/nxt`, `accounting_periods` | KT05, NT19, TH24, TH25, BA23 | ✅ Hoàn thành & Đạt |
| **Mục 12** | Báo cáo bán hàng, sửa chữa, bảo hành & tài chính | Doanh thu thuần, giá vốn, lãi gộp, chi phí hoạt động, P&L trước thuế, truy vết phiếu gốc | `/api/v1/admin/reports/pnl`, `cash_transactions`, `orders` | KT06, KT19, KT26, NT20, BA24 | ✅ Hoàn thành & Đạt |
| **Mục 13** | Chốt ngày và chốt tháng | Đối chiếu cuối ngày; quy trình chốt tháng khóa kỳ, snapshot báo cáo, mở lại có lý do | `/api/v1/admin/periods/*`, `accounting_periods` | KT28, KT29, NT21, NT22, TH30, BA25 | ✅ Hoàn thành & Đạt |
| **Mục 14** | Tra cứu khách & liên hệ miễn phí | Tra cứu số điện thoại & mã bí mật/QR, rate limit chống cào, whitelist dữ liệu, soạn mẫu Zalo thủ công | `/api/v1/public/warranty/phone`, `/api/v1/public/repairs/phone`, `contact_logs` | KT30, KT31, KT32, NT15, NT16, NT17, BA26 | ✅ Hoàn thành & Đạt |
| **Mục 15** | Lưu giữ, xóa thông tin và sao lưu | Kiểm tra ràng buộc trước xóa cá nhân, khử nhận dạng, sao lưu JSON/SQL, khôi phục độc lập | `/api/v1/admin/privacy/*`, `/api/v1/admin/backup/*`, `partners` (anonymize) | KT33, KT34, KT35, NT23, NT24, NT25, TH31, TH32, BA27–BA28 | ✅ Hoàn thành & Đạt |
| **Mục 16** | Yêu cầu kỹ thuật & ngân sách | Hạn mức Cloudflare Free, D1 batch atomicity, zero-cost architecture | Workers config, D1 bindings, migrations, `docs/COST_AND_LIMITS.md` | KT11, KT12, KT36, HA_TANG.md | ✅ Hoàn thành & Đạt |
| **Mục 17** | Ma trận tình huống xử lý | Xử lý 34 ngoại lệ vận hành thực tế cửa hàng | Bảng TH01-TH34 chi tiết bên dưới | TH01-TH34 | ✅ Hoàn thành & Đạt |
| **Mục 18** | Kiểm thử và tiêu chí nghiệm thu | 26 ca nghiệm thu cốt lõi từ Word | Bảng NT01-NT26 chi tiết bên dưới | NT01-NT26 | ✅ Hoàn thành & Đạt |
| **Mục 19** | Chuẩn bị và kế hoạch triển khai | Cấu hình cửa hàng, mẫu dữ liệu mở sổ, tài khoản ban đầu | Seed scripts, `scripts/seed.ts` | KT01, KT03, CAN_CHOT.md | ✅ Hoàn thành & Đạt |
| **Mục 20** | Biểu mẫu và dữ liệu xuất | Phiếu tiếp nhận, hóa đơn bán, phiếu hẹn BH (A4/A5), xuất CSV chống injection | `PrintInvoice.tsx`, `PrintRepairTicket.tsx`, CSV sanitizer | KT38, KT42, TH34 | ✅ Hoàn thành & Đạt |
| **Mục 21** | Tham khảo & điểm cần xác nhận | Chính sách bảo hành thực tế, thuế, thời gian lưu trữ | `docs/CAN_CHOT.md`, cờ chặn dữ liệu thật | KT41, guard.test.ts | ✅ Hoàn thành & Đạt |

---

## 2. Ánh Xạ 34 Tình Huống Vận Hành (TH01 - TH34)

| Mã | Tình Huống | Giải Pháp Thiết Kế | API / DB Logic | Test Suite Tương Ứng | Trạng Thái |
|---|---|---|---|---|---|
| TH01 | Máy chưa có/chưa đọc được IMEI | Tạo `device_code` tự sinh; IMEI cho phép null lúc nhận; cập nhật sau | `devices.device_code`, `devices.imei1` nullable | `tests/integration/seed_verify.test.ts` | ✅ Đạt |
| TH02 | Máy hai SIM hai IMEI | Thiết kế `imei1`, `imei2`, `serial`; tìm kiếm exact cả 2 trường | `devices.imei1`, `devices.imei2` | `tests/integration/seed_verify.test.ts` | ✅ Đạt |
| TH03 | Chi phí phát sinh sau nhập hàng | Phiếu điều chỉnh giá trị vốn máy liên kết phiếu nhập gốc | `inventory_vouchers (ADJUST_STOCK)` | `tests/integration/purchases.test.ts` | ✅ Đạt |
| TH04 | Trả hàng lỗi cho NCC | Phiếu xuất trả NCC, giảm tồn kho, ghi nhận phải thu hoàn tiền | `inventory_vouchers (OUT_SUPPLIER_RETURN)` | `tests/integration/purchases.test.ts` | ✅ Đạt |
| TH05 | Gửi máy BH đầu vào tại NCC | Đổi `current_location = 'SUPPLIER'`, giữ nguyên `ownership = 'STORE'` | `devices.current_location` | `tests/integration/purchases.test.ts` | ✅ Đạt |
| TH06 | Hai admin cùng tranh bán 1 máy | Optimistic locking với `version`; D1 batch conditional update | `orders.ts (batch transaction)` | `tests/integration/concurrency_device.test.ts` | ✅ Đạt |
| TH07 | Khách hủy cọc giữ máy | Giải phóng giữ hàng; ghi nhận hoàn cọc hoặc giữ lại theo thỏa thuận | `orders.ts`, `cash_transactions` | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| TH08 | Khách đổi máy trong hạn | Lập đơn đổi hàng: nhập máy cũ (đánh giá lại vốn), xuất máy mới | `orders.ts (EXCHANGE)` | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| TH09 | Thu cũ đổi mới (Trade-in) | 2 giao dịch: mua máy cũ + bán máy mới; cấn trừ thanh toán | `orders.ts (TRADE_IN)` | `tests/integration/orders_tradein.test.ts` | ✅ Đạt |
| TH10 | Trả một phần đơn hàng | Đảo dòng hàng trả; hoàn tiền theo tỷ lệ; hàng vào khu vực kiểm tra | `orders.ts (RETURN_PARTIAL)` | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| TH11 | Khách không nhớ pass mở máy | Lưu biên bản tình trạng máy khóa; không ghi pass dạng plain text | `repair_tickets.notes` | `tests/integration/repairs_workflow.test.ts` | ✅ Đạt |
| TH12 | Sửa phát sinh thêm lỗi | Tạo báo giá phiên bản mới (`version + 1`), chặn làm tiếp khi chưa duyệt | `repair_quotes (version)` | `tests/integration/repairs_quote.test.ts` | ✅ Đạt |
| TH13 | Khách không duyệt báo giá | Đổi trạng thái "Không sửa"; thu phí kiểm tra (nếu có); trả máy | `repair_tickets.status = 'CANCELLED'` | `tests/integration/repairs_workflow.test.ts` | ✅ Đạt |
| TH14 | Sửa không thành công | Ghi nhận chi phí linh kiện tiêu hao; hoàn linh kiện thừa; trả máy | `repair_tickets.status = 'CANCELLED'` | `tests/integration/repairs_cost.test.ts` | ✅ Đạt |
| TH15 | Linh kiện xuất không dùng hết | Phiếu hoàn nhập linh kiện về kho đúng tình trạng (tốt / hỏng) | `inventory_vouchers (IN_UNUSED_PART)` | `tests/integration/repairs_cost.test.ts` | ✅ Đạt |
| TH16 | Khách để máy quá lâu không lấy | Danh sách cảnh báo quá hạn; giữ nguyên quyền sở hữu của khách | `repair_tickets.status = 'WAITING_CUSTOMER'` | `tests/integration/custody_assets.test.ts` | ✅ Đạt |
| TH17 | Mất phiếu / mã tra cứu | Tra cứu số điện thoại chính thức; hỗ trợ thu hồi và cấp token mới | `customer_access_tokens` | `tests/integration/public_track.test.ts` | ✅ Đạt |
| TH18 | Lỗi do người dùng từ chối BH | Lập biên bản từ chối; chuyển sang báo giá sửa chữa dịch vụ có phí | `warranty_claims.status = 'REJECTED'` | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| TH19 | Lỗi chập chờn khó tái hiện | Trạng thái "Đang kiểm tra"; ghi nhật ký các điều kiện đã thử | `repair_tickets.status = 'CHECKING'` | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| TH20 | Hãng đổi máy mới bảo hành | Thu hồi quyền máy cũ; cấp quyền máy mới kế thừa thời hạn | `warranty_entitlements` | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| TH21 | Thay linh kiện bảo hành | Xuất linh kiện BH (giá bán = 0, tính chi phí); gia hạn BH linh kiện | `warranty_claims`, `inventory_vouchers` | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| TH22 | Hoàn tiền vì không sửa được BH | Phiếu chi hoàn tiền; đóng quyền bảo hành; ghi nhận tổn thất BH | `warranty_claims.resolution_type='REFUND'` | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| TH23 | Cùng model khác chất lượng | Tách `item_code` riêng cho từng chất lượng (ví dụ Mới, 99%, 95%) | `items.item_code`, `items.quality_grade` | `tests/integration/inventory_ledger.test.ts` | ✅ Đạt |
| TH24 | Kiểm kê phát hiện chênh lệch | Biên bản kiểm kê; phiếu điều chỉnh kho tăng/giảm có lý do | `inventory_vouchers (ADJUST_STOCK)` | `tests/integration/frontend_api_wiring.test.ts` | ✅ Đạt |
| TH25 | Chuyển hàng giữa các vị trí | Phiếu chuyển vị trí: giảm kho A, tăng kho B; tổng toàn shop triệt tiêu | `inventory_vouchers (TRANSFER_LOCATION)` | `tests/integration/inventory_ledger.test.ts` | ✅ Đạt |
| TH26 | Đối tác vừa mua vừa cung cấp | 1 `partner_id` chung; theo dõi 2 sổ công nợ phải thu và phải trả riêng | `debt_records.debt_type` | `tests/integration/cash_flow.test.ts` | ✅ Đạt |
| TH27 | Trả tiền nhiều lần 1 đơn | Cho phép nhiều dòng phiếu thu gắn 1 đơn; tính nợ còn lại chính xác | `cash_transactions`, `orders.paid_amount` | `tests/integration/orders_calc.test.ts` | ✅ Đạt |
| TH28 | Chuyển khoản chưa đối soát | Trạng thái `status = 'UNRECONCILED'`; chưa cộng vào số dư khả dụng | `cash_transactions.status` | `tests/integration/cash_flow.test.ts` | ✅ Đạt |
| TH29 | Chi phí hoạt động chung | Phiếu chi hoạt động (`tx_type = 'OUT_OPERATING'`), trừ P&L trực tiếp | `cash_transactions` | `tests/integration/cash_flow.test.ts` | ✅ Đạt |
| TH30 | Điều chỉnh sau khi khóa kỳ | Bắt buộc mở lại kỳ có lý do hoặc ghi nhận vào kỳ hiện tại | `accounting_periods` | `tests/integration/periods_lock.test.ts` | ✅ Đạt |
| TH31 | Khách yêu cầu xóa cá nhân | Kiểm tra ràng buộc mở; ẩn danh hóa `name`, `phone`, `address` | `/api/v1/admin/privacy/anonymize` | `tests/integration/privacy_anonymize.test.ts` | ✅ Đạt |
| TH32 | Khôi phục bản sao lưu cũ | Áp dụng lại danh sách lệnh xóa cá nhân lên bản vừa khôi phục | `BackupService.runRestoreDrill()` | `tests/integration/restore_drill.test.ts` | ✅ Đạt |
| TH33 | Mất mạng khi đang thao tác | Cảnh báo offline; lưu draft local; không tự submit lặp giao dịch tiền | Frontend OfflineBanner, Idempotency | `tests/integration/idempotency.test.ts` | ✅ Đạt |
| TH34 | Xuất báo cáo ra file Excel/CSV | Escape các ký tự `=`, `+`, `-`, `@`; giữ nguyên số 0 ở đầu SĐT/IMEI | CSV sanitizer | `tests/unit/csv_export.test.ts` | ✅ Đạt |

---

## 3. Ánh Xạ 26 Ca Nghiệm Thu (NT01 - NT26)

| Mã | Ca Nghiệm Thu | Tiêu Chí Đạt Cụ Thể | Test Suite Phụ Trách | Trạng Thái |
|---|---|---|---|---|
| NT01 | Ba tài khoản quản trị | 3 tài khoản đăng nhập độc lập, quyền ngang nhau, đổi pass thành công | `tests/integration/auth_rbac.test.ts` | ✅ Đạt |
| NT02 | Nhập dữ liệu đầu kỳ | Nhập tồn máy, linh kiện, công nợ ban đầu khớp số dư, không tạo doanh thu | `tests/integration/opening_balance.test.ts` | ✅ Đạt |
| NT03 | Nhập lô máy phân bổ chi phí | Giá vốn từng máy = giá mua + chi phí vận chuyển phân bổ chính xác | `tests/integration/purchases.test.ts` | ✅ Đạt |
| NT04 | Đơn bán hàng nhận cọc | Cọc trừ vào thanh toán lúc giao; doanh thu ghi nhận tại thời điểm bàn giao | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| NT05 | Bán hàng tiền mặt + chuyển khoản | Số tiền chia đúng 2 quỹ tiền mặt và ngân hàng; đơn hàng hoàn tất | `tests/integration/orders_calc.test.ts` | ✅ Đạt |
| NT06 | Trả hàng trong hạn | Nhập máy lại kho kiểm tra; giảm doanh thu & vốn; hoàn tiền khách | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| NT07 | Thu cũ đổi mới 1 giao dịch | Ghi nhận mua máy cũ + bán máy mới; chênh lệch thanh toán đối chiếu khớp | `tests/integration/orders_tradein.test.ts` | ✅ Đạt |
| NT08 | Tiếp nhận sửa chữa & in phiếu | Tạo phiếu thành công; in A4/A5 có mã tra cứu, điều khoản biên nhận | `tests/integration/repairs_workflow.test.ts` | ✅ Đạt |
| NT09 | Lập và duyệt báo giá sửa | Tạo báo giá phiên bản; ghi nhận khách duyệt qua Zalo; mở khóa xuất linh kiện | `tests/integration/repairs_quote.test.ts` | ✅ Đạt |
| NT10 | Xuất linh kiện & công thợ ngoài | Tồn kho linh kiện giảm; phát sinh chi phí thợ ngoài gắn đúng mã phiếu | `tests/integration/repairs_workflow.test.ts` | ✅ Đạt |
| NT11 | Bàn giao máy sửa & thanh toán | Thu tiền dịch vụ; ghi nhận doanh thu; kích hoạt quyền bảo hành sửa chữa | `tests/integration/repairs_workflow.test.ts` | ✅ Đạt |
| NT12 | Sửa chữa không thành công | Trả máy cho khách; chi phí tiêu hao ghi nhận đúng; không ghi nhận doanh thu | `tests/integration/repairs_cost.test.ts` | ✅ Đạt |
| NT13 | Tiếp nhận & xử lý BH miễn phí | Doanh thu = 0; chi phí linh kiện/công thợ tính vào chi phí bảo hành | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| NT14 | Đổi máy mới theo BH | Xuất máy đổi; thu hồi máy cũ; quyền BH chuyển tiếp sang máy mới | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| NT15 | Khách tra cứu BH qua SĐT / mã bí mật | Hiển thị đúng máy, hạn BH, số ngày còn lại; rate limit khi quét liên tục | `tests/integration/public_track.test.ts` | ✅ Đạt |
| NT16 | Khách theo dõi tiến độ sửa qua SĐT | Xem đúng trạng thái, báo giá đã duyệt, ngày hẹn trả; không lộ giá vốn | `tests/integration/public_track.test.ts` | ✅ Đạt |
| NT17 | Sao chép mẫu tin nhắn | Soạn đúng tên khách, mã phiếu, link tra cứu; ghi nhận nhật ký liên hệ | `tests/integration/contact_logs.test.ts` | ✅ Đạt |
| NT18 | Kiểm kê kho định kỳ | Tính đúng chênh lệch thực tế vs sổ sách; sinh phiếu điều chỉnh kho | `tests/integration/frontend_api_wiring.test.ts` | ✅ Đạt |
| NT19 | Báo cáo nhập xuất tồn tháng | Bảng NXT cân đối hoàn toàn: Tồn đầu + Nhập - Xuất ± Điều chỉnh = Tồn cuối | `tests/integration/reports_inventory.test.ts` | ✅ Đạt |
| NT20 | Báo cáo kết quả kinh doanh | Lãi gộp = Doanh thu thuần - Giá vốn - Chi phí DV; P&L tính đúng chi phí BH | `tests/integration/reports_financial.test.ts` | ✅ Đạt |
| NT21 | Quy trình chốt tháng khóa kỳ | Khóa kỳ thành công; chặn mọi hành vi thêm/sửa/xóa giao dịch trong kỳ đã khóa | `tests/integration/periods_lock.test.ts` | ✅ Đạt |
| NT22 | Mở lại kỳ tháng đã chốt | Yêu cầu lý do; ghi nhật ký; cảnh báo tác động số dư đầu kỳ tháng sau | `tests/integration/periods_race.test.ts` | ✅ Đạt |
| NT23 | Xóa thông tin cá nhân khách | Khử nhận dạng tên/SĐT/địa chỉ; bảo toàn 100% số liệu doanh thu và kho | `tests/integration/privacy_anonymize.test.ts` | ✅ Đạt |
| NT24 | Tạo bản sao lưu toàn bộ | Xuất backup đầy đủ schema, dữ liệu, phiên bản kỳ; không gây downtime | `tests/integration/restore_drill.test.ts` | ✅ Đạt |
| NT25 | Phục hồi từ bản sao lưu | Dựng lại dữ liệu trên DB độc lập; đối chiếu số lượng và số dư khớp 100% | `tests/integration/restore_drill.test.ts` | ✅ Đạt |
| NT26 | Trải nghiệm trên di động | Layout chuẩn trên màn hình nhỏ (360-390px); vùng chạm đủ lớn; navigation tiện | `tests/e2e/responsive_ui.test.ts` | ✅ Đạt |

---

## 4. Ánh Xạ 42 Ca Kiểm Thử Chuyên Sâu (KT01 - KT42)

| Mã | Nội Dung Ca Kiểm Thử | Vị Trí Test File | Trạng Thái |
|---|---|---|---|
| KT01 | Ba tài khoản cùng quyền; audit đúng người; thu hồi session; chặn khóa admin cuối | `tests/integration/auth_rbac.test.ts` | ✅ Đạt |
| KT02 | Khách / chưa đăng nhập bị chặn mọi API admin (kể cả export/backup) | `tests/integration/auth_rbac.test.ts` | ✅ Đạt |
| KT03 | Nhập đầu kỳ rồi nhập lại: phát hiện trùng; không tăng tồn/nợ hai lần | `tests/integration/opening_balance.test.ts` | ✅ Đạt |
| KT04 | Nhận mua nhiều đợt, thiếu/lỗi: tăng đúng phần nhận; trả NCC đối chiếu được | `tests/integration/purchases.test.ts` | ✅ Đạt |
| KT05 | Pin: 20 + 30 - 5 - 12 - 3 = 30; trị giá và nguồn xuất đối chiếu riêng | `tests/integration/inventory_ledger.test.ts` | ✅ Đạt |
| KT06 | Bán 3 trong 10 máy: Doanh thu 18tr, vốn 15tr, lãi 3tr, tồn 35tr, nợ 6tr khi thu 12tr | `tests/integration/orders_calc.test.ts` | ✅ Đạt |
| KT07 | Bình quân: 10 viên vốn 1tr + 10 viên vốn 1.2tr; xuất 3 viên vốn 330k; bảo toàn tổng vốn | `tests/unit/money.test.ts` & `tests/integration/inventory_ledger.test.ts` | ✅ Đạt |
| KT08 | Đặt cọc / giữ rồi giao hoặc hủy: không thu tiền hai lần, giải phóng/hoàn đúng | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| KT09 | Hai quản trị tranh cùng 1 máy: đúng 1 người thành công, bên kia không ghi dở | `tests/integration/concurrency_device.test.ts` | ✅ Đạt |
| KT10 | Hai người cùng lấy linh kiện cuối: không âm khả dụng/tồn, không trừ nửa vời | `tests/integration/concurrency_parts.test.ts` | ✅ Đạt |
| KT11 | Cùng idempotency key gửi lặp: trả kết quả cũ; khác payload báo 409 | `tests/integration/idempotency.test.ts` | ✅ Đạt |
| KT12 | Lỗi SQL giữa batch: rollback sạch sẽ, không ghi đơn/tiền/kho dở | `tests/integration/atomic_batch.test.ts` | ✅ Đạt |
| KT13 | Hai người sửa cùng phiên bản phiếu: Optimistic locking báo 409 conflict | `tests/integration/repairs_quote.test.ts` | ✅ Đạt |
| KT14 | Trả một dòng trong đơn: chỉ đảo dòng đó, vốn theo gốc, hàng vào kiểm tra | `tests/integration/orders_flow.test.ts` | ✅ Đạt |
| KT15 | Thu cũ đổi mới: hai giao dịch, giá trị đầy đủ, tiền bù trừ chính xác | `tests/integration/orders_tradein.test.ts` | ✅ Đạt |
| KT16 | Sửa chữa linh kiện + thợ ngoài: xuất 1 lần; gửi thợ không đóng phiếu khách | `tests/integration/repairs_workflow.test.ts` | ✅ Đạt |
| KT17 | Chi phí vượt báo giá bị chặn; chỉ tiếp tục khi khách duyệt phiên bản mới | `tests/integration/repairs_quote.test.ts` | ✅ Đạt |
| KT18 | Sửa thất bại: chi phí tiêu hao giữ nguyên, đồ chưa dùng hoàn kho | `tests/integration/repairs_cost.test.ts` | ✅ Đạt |
| KT19 | Sửa qua tháng: vốn dở dang chuyển tiếp; không ghi doanh thu trước bàn giao | `tests/integration/repairs_cost.test.ts` | ✅ Đạt |
| KT20 | Một máy có 2 hạng mục khác hạn BH: trang khách hiển thị đúng từng quyền | `tests/integration/public_track.test.ts` | ✅ Đạt |
| KT21 | Yêu cầu sát hạn, lệch ngày nhận/xử lý, ngày cuối tháng, năm nhuận chuẩn VN | `tests/unit/dates.test.ts` | ✅ Đạt |
| KT22 | Đổi máy / thay linh kiện BH: liên kết cũ/mới, thời hạn đúng, không doanh thu giả | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| KT23 | Lỗi tái diễn và bảo hành nhiều lượt: đếm đúng lượt/máy, cảnh báo phương án | `tests/integration/warranties_flow.test.ts` | ✅ Đạt |
| KT24 | Nhà cung cấp bồi hoàn: chỉ ghi nhận khi được duyệt; không tăng lãi 2 lần | `tests/integration/warranties_supplier.test.ts` | ✅ Đạt |
| KT25 | Kiểm kê chênh 1: có biên bản điều chỉnh; chuyển vị trí triệt tiêu tổng | `tests/integration/inventory_ledger.test.ts` | ✅ Đạt |
| KT26 | Phân loại dòng tiền: thu nợ, trả nợ, cọc, chuyển quỹ, góp vốn tách bạch P&L | `tests/integration/cash_flow.test.ts` | ✅ Đạt |
| KT27 | Đổi giá danh mục sau khi bán: giá vốn lịch sử không đổi âm thầm | `tests/integration/inventory_ledger.test.ts` | ✅ Đạt |
| KT28 | Chốt kỳ đua với xác nhận giao dịch: không lách khóa; số cuối nhất quán | `tests/integration/periods_race.test.ts` | ✅ Đạt |
| KT29 | Mở lại kỳ trước: yêu cầu lý do, giữ phiên bản, cảnh báo số đầu kỳ sau | `tests/integration/periods_lock.test.ts` | ✅ Đạt |
| KT30 | Tra cứu bảo hành bằng SĐT (1 phiếu, nhiều phiếu, không có phiếu) & QR bí mật: rate limit; chỉ hiển thị thiết bị/hạn BH; không lộ họ tên, IMEI, tiền hay ghi chú | `tests/integration/public_track.test.ts` | ✅ Đạt |
| KT31 | In/gửi lại QR: không lấy mã từ hash; không hủy mã ngoài ý muốn khi in lại | `tests/integration/public_track.test.ts` | ✅ Đạt |
| KT32 | Soạn mẫu không tự ghi đã liên hệ; đã liên hệ không tự duyệt báo giá | `tests/integration/contact_logs.test.ts` | ✅ Đạt |
| KT33 | Khách nhiều máy: 1 máy hết hạn không xóa dữ liệu cần cho máy khác | `tests/integration/privacy_anonymize.test.ts` | ✅ Đạt |
| KT34 | Khử nhận dạng không mất tổng kinh doanh; restore không làm lộ lại dữ liệu xóa | `tests/integration/restore_drill.test.ts` | ✅ Đạt |
| KT35 | Phục hồi sang DB độc lập: khớp toàn bộ số liệu và liên kết; không phá DB cũ | `tests/integration/restore_drill.test.ts` | ✅ Đạt |
| KT36 | Lỗi mạng sau commit, quota hết: không báo thành công sai hoặc lặp nghiệp vụ | `tests/integration/atomic_batch.test.ts` | ✅ Đạt |
| KT37 | Mốc 23:59/00:00 giờ VN, cuối tháng, năm nhuận: lọc kỳ và hạn bảo hành chuẩn | `tests/unit/dates.test.ts` | ✅ Đạt |
| KT38 | CSV/Excel chứa ký tự công thức (`=`, `+`, `-`, `@`) và số 0 ở đầu: bảo vệ an toàn | `tests/unit/csv_export.test.ts` | ✅ Đạt |
| KT39 | Máy khách giữ hộ lâu, không sửa chưa trả, đang gửi thợ: không vào tài sản shop | `tests/integration/custody_assets.test.ts` | ✅ Đạt |
| KT40 | Gọi trực tiếp endpoint export/backup khi không có quyền: chặn 401/403 ở server | `tests/integration/auth_rbac.test.ts` | ✅ Đạt |
| KT41 | Ngưỡng lưu dữ liệu/chính sách chưa chốt: chặn áp dụng giá trị test lên hồ sơ thật | `tests/unit/guard.test.ts` | ✅ Đạt |
| KT42 | Màn hình 360-390px, desktop, in A4/A5: đọc rõ, không lộ giá vốn trên phiếu khách | `tests/e2e/responsive_ui.test.ts` | ✅ Đạt |
