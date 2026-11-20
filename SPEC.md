# TKC Tech - Đặc Tả Kỹ Thuật và Yêu Cầu Triển Khai (SPEC.md)

Tài liệu này cụ thể hóa các yêu cầu kỹ thuật, kiến trúc, quy tắc bất biến, mô hình dữ liệu và kế hoạch kiểm thử cho hệ thống phần mềm quản lý cửa hàng **TKC Tech** (Điện thoại • Sửa chữa • Bảo hành), dựa trên tài liệu nghiệp vụ gốc `docs/QUY_TRINH.md` (chuyển đổi từ `c:\Users\lletr\Documents\Codex\2026-11-12\e\outputs\TKC_Tech_Dac_ta_website_va_quy_trinh_van_hanh.docx`) và chỉ dẫn kỹ thuật trong bản yêu cầu phát triển.

---

## 1. Mục Tiêu và Phạm Vi Sản Phẩm

- **Loại hình ứng dụng:** Web application dùng được cho một cửa hàng nhỏ chuyên bán điện thoại, sửa chữa và bảo hành; tích hợp quản lý kho (nhập xuất tồn theo chiếc và theo số lượng), tài chính (thu chi, quỹ tiền mặt, ngân hàng), công nợ (phải thu, phải trả, cọc/ứng trước) và báo cáo lợi nhuận quản trị.
- **Thứ tự ưu tiên:** Đúng nghiệp vụ và bảo vệ dữ liệu > Dễ sử dụng > Tốc độ > Hình thức.
- **Nguyên tắc phát triển:** Không dùng dữ liệu cứng để giả lập chức năng đã xong; phát triển theo từng giai đoạn có kiểm thử tự động trên cơ sở dữ liệu thật; môi trường test độc lập hoàn toàn với production; mọi quyết định chưa chốt từ phía cửa hàng phải có nhãn cảnh báo và chặn kích hoạt trên dữ liệu thật.

---

## 2. Những Điều Đã Chốt (Quyết Định Nền Tảng)

1. **Thương hiệu & Quy mô:**
   - Thương hiệu: **TKC Tech**, dòng phụ: *"Điện thoại • Sửa chữa • Bảo hành"*.
   - Quy mô phiên bản đầu: 01 cửa hàng vật lý, hỗ trợ nhiều vị trí giữ hàng (tại quầy, trong kho, gửi thợ ngoài, gửi hãng/nhà cung cấp). Chưa làm đa chi nhánh.
2. **Quản trị người dùng:**
   - Đúng **3 tài khoản quản trị riêng biệt**, **quyền nghiệp vụ ngang nhau**.
   - Không có phân cấp Chủ/Nhân viên/Super Admin. Cả 3 người dùng đều có quyền xem giá vốn, xem lợi nhuận, lập và duyệt giao dịch, hoàn tiền, kiểm kê, chốt/mở kỳ, cấu hình hệ thống.
   - Không bắt buộc 2 người phê duyệt một nghiệp vụ, nhưng luôn yêu cầu người thực hiện tự xác nhận (confirm) ở các bước quan trọng (hủy đơn, hoàn tiền, chốt kỳ, mở kỳ).
   - Không được phép vô hiệu hóa hoặc xóa tài khoản quản trị hoạt động cuối cùng.
3. **Khách hàng & Tra cứu công khai:**
   - Khách hàng không cần đăng ký tài khoản.
   - Tra cứu bảo hành và tiến độ sửa chữa bằng **mã tra cứu bí mật ngẫu nhiên** (hoặc mã QR tương ứng).
   - **Tra cứu bảo hành bằng số điện thoại:** Cho phép khách hàng tra cứu thông tin bảo hành các thiết bị đã mua hoặc sửa chữa bằng số điện thoại đã đăng ký. Hệ thống áp dụng kiểm soát chặt chẽ: chỉ trả về thông tin bảo hành thiết yếu (thiết bị, hạng mục, ngày bắt đầu, ngày hết hạn, trạng thái), tuyệt đối không trả về họ tên đầy đủ, IMEI đầy đủ, ghi chú nội bộ hay dữ liệu tài chính. Đồng thời áp dụng giới hạn lượt tra cứu (rate limiting) để chống dò quét số điện thoại. Mã QR / mã bí mật vẫn là phương thức tra cứu bổ sung.
   - API tra cứu chỉ trả dữ liệu theo whitelist (mô tả máy tóm tắt, ngày hẹn, tiến độ, báo giá đã duyệt, điều khoản bảo hành áp dụng); không trả giá vốn, lợi nhuận, ghi chú nội bộ, thông tin cá nhân khách khác.
4. **Ngôn ngữ, Tiền tệ & Múi giờ:**
   - Ngôn ngữ giao diện: Tiếng Việt.
   - Tiền tệ: VND, lưu trữ dưới dạng số nguyên (integer đồng), định dạng hiển thị phân tách hàng nghìn (ví dụ: `15.000.000 đ`).
   - Múi giờ chuẩn: `Asia/Ho_Chi_Minh` (UTC+7). Mọi mốc thời gian kinh doanh, ranh giới ngày (00:00 - 23:59), ranh giới tháng đều tính theo giờ Việt Nam.
5. **Giao tiếp khách hàng:**
   - Không tích hợp SMS tự động hoặc Zalo API tự động.
   - Hệ thống hỗ trợ tính năng **soạn mẫu thông báo** (nhận máy, báo giá, hoàn tất, nhắc nhận...) -> Người dùng bấm sao chép -> Tự dán gửi qua Zalo cá nhân -> Bấm xác nhận "Đã liên hệ" hoặc "Chưa liên hệ được" để ghi nhật ký.
6. **Xử lý dữ liệu cá nhân (Privacy):**
   - Hỗ trợ xem xét và xóa/khử nhận dạng thông tin cá nhân khách hàng khi hết mục đích lưu trữ.
   - Việc xóa phải kiểm tra toàn diện mọi ràng buộc (máy khác còn hạn bảo hành, sửa chữa dở dang, công nợ/cọc chưa tất toán, máy đang giữ hộ).
   - Xóa thông tin cá nhân không làm mất số liệu kinh doanh lịch sử (doanh thu, giá vốn, số lượng).

---

## 3. Kiến Trúc Kỹ Thuật

- **Frontend:** React 19 / TypeScript, Vite, Tailwind CSS, Lucide Icons. Mobile-first (navigation thanh dưới trên di động, thanh bên trên desktop), hỗ trợ in hóa đơn/phiếu hẹn khổ A4 / A5.
- **Backend API:** Cloudflare Workers (TypeScript) sử dụng Hono framework (nhẹ, hỗ trợ edge runtime, middleware auth, session, CORS, input validation bằng Zod).
- **Cơ sở dữ liệu:** Cloudflare D1 (SQLite engine tại edge). Quản lý cấu trúc bằng versioned SQL migrations (`migrations/0001_initial_schema.sql`, ...).
- **Giao dịch nguyên tử (Atomic Transactions):** Sử dụng `D1Database.batch([stmt1, stmt2, ...])` kết hợp kiểm tra điều kiện SQL (Optimistic Concurrency Control với cột `version`, điều kiện số lượng `available_qty >= ?`). Nếu một câu lệnh không ảnh hưởng dòng nào theo điều kiện hoặc có lỗi SQL, toàn bộ batch rollback an toàn.
- **Môi trường kiểm thử:**
  - Unit tests: Vitest cho domain logic thuần (tính giá vốn bình quân, công thức lợi nhuận, kiểm tra ngày/năm nhuận, whitelist tra cứu).
  - Integration tests: Vitest + SQLite (in-memory hoặc file test cục bộ tương thích D1) kiểm thử đầy đủ các lệnh nghiệp vụ, tranh chấp đồng thời, idempotency, batch migrations, chốt kỳ, khôi phục dữ liệu.
  - End-to-end / API tests: Kiểm thử luồng HTTP qua Hono test client.

---

## 4. Hai Mươi Bất Biến Nghiệp Vụ Bắt Buộc (Invariants)

1. **Chứng từ nguồn:** Mỗi biến động kho, tiền, nợ, chi phí đều phải có chứng từ nguồn (`voucher_type`, `voucher_id`) và người thực hiện (`created_by_user_id`). Tổng số báo cáo luôn mở được chi tiết từng chứng từ.
2. **Phân tách thuộc tính:** Quyền sở hữu (cửa hàng / khách / thợ), nơi giữ (kho quầy / kho tủ / thợ ngoài / đối tác), tình trạng chất lượng (mới / 99% / lỗi), tình trạng giữ hàng, trạng thái công việc, trạng thái thanh toán và quyền bảo hành là các trường/bảng độc lập. Không gộp vào một enum `status`.
3. **Tài sản khách hàng:** Máy khách gửi sửa/bảo hành, phụ kiện khách gửi kèm, linh kiện tháo từ máy khách không bao giờ tự biến thành tài sản thuộc sở hữu cửa hàng. Tuyệt đối không cộng vào giá trị tồn kho của cửa hàng.
4. **Bảo toàn lịch sử:** Phiếu nháp không tác động số liệu kho/tiền. Phiếu đã xác nhận khi cần điều chỉnh phải dùng phiếu điều chỉnh/sự kiện liên kết có dấu vết; không đổi ngược về nháp và không xóa cứng bản ghi đã xác nhận.
5. **Đối chiếu tồn kho:** Bảng tồn kho tổng hợp (nếu có) phải luôn đối chiếu khớp 100% từ sổ biến động kho (`inventory_ledger`). Không tồn tại API nào cho phép sửa trực tiếp số tồn kho mà không qua phiếu biến động.
6. **Không xuất vượt / không bán trùng:** Không xuất kho vượt số lượng khả dụng (`available_qty`), không giữ hàng vượt số lượng có thể phân bổ, và không bao giờ bán/giữ cùng một chiếc máy (mã nội bộ thiết bị) cho hai giao dịch đang hiệu lực cùng lúc.
7. **Chốt giá vốn theo sự kiện:** Giá vốn và các điều khoản giao dịch được chốt cố định tại thời điểm xác nhận sự kiện. Thay đổi giá niêm yết danh mục hoặc chính sách sau này không làm thay đổi lịch sử giá vốn của giao dịch đã hoàn tất.
8. **Chống hạch toán kép chi phí:** Mỗi khoản chi phí chỉ đi vào kết quả kinh doanh một lần duy nhất. Chi phí đã vốn hóa vào máy (sửa chữa trước khi bán) không được tính lại vào chi phí hoạt động. Linh kiện đã xuất cho phiếu sửa chữa dở dang không được tính đồng thời là tồn kho linh kiện và vốn dở dang.
9. **Phân loại dòng tiền đúng bản chất:** Tiền thu không đồng nghĩa với doanh thu; tiền chi không đồng nghĩa với chi phí. Thu cọc, thu nợ, trả nợ nhà cung cấp, chuyển tiền nội bộ giữa các quỹ, góp vốn/rút vốn phải được định danh đúng loại dòng tiền.
10. **Tồn đầu kỳ là số mở sổ:** Tồn kho và công nợ đầu kỳ là số dư mở sổ ban đầu, không hạch toán vào doanh thu hay chi phí của kỳ triển khai hiện tại.
11. **Giao dịch nguyên tử toàn diện:** Từng lệnh nghiệp vụ và các bản ghi phụ thuộc (kho, tiền, nợ, log) trong cùng database phải cùng commit thành công hoặc rollback toàn bộ. API chỉ trả mã 200/201 sau khi commit đã hoàn tất.
12. **Idempotency & Chống gửi lặp:** Gửi lại cùng một yêu cầu (cùng `idempotency_key` và cùng hash nội dung) trả lại kết quả của lần trước; gửi cùng key nhưng khác nội dung phải báo lỗi xung đột (409 Conflict). Hai người gửi yêu cầu khác nhau không được vượt ràng buộc kho/tài sản.
13. **Theo dõi máy chưa trả:** Máy sửa không được nhưng khách chưa đến nhận vẫn phải nằm trong danh sách đang giữ hộ. Gửi máy sang thợ ngoài chỉ thay đổi nơi giữ, không đồng nghĩa với đã trả máy cho khách.
14. **Chi phí bảo hành minh bạch:** Xử lý bảo hành miễn phí cho khách vẫn phát sinh chi phí linh kiện/công thợ (doanh thu = 0 nhưng chi phí bảo hành > 0). Xuất máy đổi bảo hành không tự ghi nhận doanh thu bán mới.
15. **Không hủy quyền khi đang xử lý:** Lượt bảo hành đã được tiếp nhận hợp lệ trước khi hết hạn không bị mất quyền bảo hành chỉ vì quá trình xử lý kéo dài qua ngày hết hạn. Không xóa hồ sơ đang trong quy trình xử lý.
16. **Tách biệt hành động liên hệ:** Sao chép nội dung tin nhắn không chứng minh đã gửi; bấm đã liên hệ không chứng minh khách đã đồng ý báo giá; sửa xong máy không chứng minh khách đã nhận máy.
17. **Khóa kỳ bất biến:** Kỳ kế toán/quản trị đã chốt khóa (`status = 'LOCKED'`) không bị ghi thêm giao dịch ngược ngày, không bị sửa ngày và không tính lại giá vốn. Mở lại kỳ phải ghi rõ lý do, lưu vết người mở, và hiển thị rõ ảnh hưởng tới các kỳ tiếp theo.
18. **Bảo vệ dữ liệu cá nhân hợp lệ:** Xóa hoặc khử nhận dạng thông tin cá nhân khách hàng không xóa bỏ số liệu kinh doanh bắt buộc phải giữ (doanh thu, số tiền, ngày giao dịch, mã thiết bị). Log hệ thống không lưu lại ảnh chụp thông tin cá nhân vừa xóa.
19. **Bình đẳng tài khoản & Phòng tự khóa:** Cả 3 tài khoản quản trị có quyền bình đẳng; không thể vô hiệu hóa tài khoản quản trị đang hoạt động cuối cùng. Nhật ký hệ thống (`audit_logs`) là bất biến (append-only), không có API sửa hay xóa qua giao diện thông thường.
20. **Không cam kết ảo về an toàn dữ liệu:** Hệ thống phải có cơ chế sao lưu tự động/định kỳ và kiểm thử khôi phục thành công trên môi trường mới tách biệt trước khi đưa vào vận hành thật.

---

## 5. Danh Mục Bảng Cơ Sở Dữ Liệu Tối Thiểu

1. `admin_users`: 3 tài khoản quản trị (username, password_hash, full_name, status, created_at...).
2. `admin_sessions`: Phiên đăng nhập (session_token_hash, user_id, expires_at, revoked_at, ip, user_agent).
3. `store_settings`: Cấu hình cửa hàng (store_name, address, hotline, operating_hours, policy_version, active_flags...).
4. `audit_logs`: Nhật ký kiểm tra bất biến (user_id, action, entity_type, entity_id, old_values, new_values, ip, timestamp).
5. `idempotency_records`: Khóa chống lặp (key, scope, user_id, request_hash, response_code, response_body, created_at).
6. `partners`: Khách hàng, nhà cung cấp, thợ ngoài, người bán máy cũ (code, name, phone, address, notes, is_customer, is_supplier, is_contractor, is_anonymized...).
7. `categories`: Danh mục nhóm sản phẩm (điện thoại, linh kiện, phụ kiện, dịch vụ).
8. `models`: Dòng máy (brand, model_name).
9. `items`: Danh mục hàng hóa/linh kiện/phụ kiện/dịch vụ theo số lượng (item_code, name, category_id, model_id, unit, quality_grade, min_stock, standard_price...).
10. `devices`: Hồ sơ từng chiếc điện thoại theo mã nội bộ (device_code [UNIQUE], brand, model_name, imei1, imei2, serial, color, capacity, appearance_grade, ownership ['STORE','CUSTOMER','CONTRACTOR'], current_location ['STORE','COUNTER','CONTRACTOR','SUPPLIER','RETURNED'], status ['IN_STOCK','RESERVED','SOLD','UNDER_REPAIR','WARRANTY_HOLD','RETURNED_TO_CUSTOMER'], unit_cost, notes).
11. `inventory_vouchers`: Phiếu kho (voucher_code, voucher_type ['IN_PURCHASE','IN_CUSTOMER_RETURN','IN_UNUSED_PART','IN_OPENING','OUT_SALE','OUT_REPAIR','OUT_WARRANTY','OUT_SUPPLIER_RETURN','OUT_DAMAGED','ADJUST_STOCK','TRANSFER_LOCATION'], status ['DRAFT','CONFIRMED','CANCELLED'], voucher_date, partner_id, created_by, confirmed_by, notes).
12. `inventory_voucher_lines`: Dòng phiếu kho (voucher_id, item_id, device_id, from_location, to_location, quantity, unit_price, line_total, notes).
13. `inventory_ledger`: Sổ biến động kho chi tiết (voucher_id, voucher_line_id, record_date, item_id, device_id, location, change_qty, change_cost_amount, resulting_qty, ownership, quality_grade).
14. `orders`: Đơn bán hàng / đổi trả (order_code, partner_id, order_type ['SALE','RETURN','EXCHANGE','TRADE_IN'], status ['DRAFT','DEPOSITED','PAID','DELIVERED','CANCELLED','RETURNED'], order_date, delivery_date, subtotal, discount_amount, total_amount, paid_amount, remaining_debt, created_by).
15. `order_lines`: Dòng đơn bán (order_id, line_type ['DEVICE','ACCESSORY','PART','GIFT','TRADE_IN_PURCHASE'], device_id, item_id, quantity, unit_price, discount, line_total, cost_price, warranty_months).
16. `repair_tickets`: Phiếu tiếp nhận sửa chữa (ticket_code, customer_id, device_id, customer_reported_fault, received_condition, accessories_received, agreed_check_fee, promise_date, status ['RECEIVED','CHECKING','WAITING_QUOTE_APPROVAL','WAITING_PARTS','REPAIRING','SENT_OUT','CHECKING_RESULT','WAITING_CUSTOMER_PICKUP','DELIVERED','CANCELLED_CANNOT_REPAIR'], tracking_code_hash, created_by).
17. `repair_quotes`: Báo giá sửa chữa theo phiên bản (ticket_id, version, quote_date, items_detail_json, estimated_fee, warranty_terms, status ['DRAFT','SENT','APPROVED','REJECTED'], approved_at, approval_channel ['CALL','ZALO','COUNTER'], approved_by_user_id).
18. `repair_parts_used`: Linh kiện đã xuất cho phiếu sửa (ticket_id, item_id, quantity, unit_cost, total_cost, is_returned, returned_condition).
19. `repair_contractor_dispatches`: Giao việc thợ ngoài (ticket_id, contractor_id, dispatch_date, expected_return_date, actual_return_date, estimated_fee, actual_fee, result_notes, status).
20. `warranty_policies`: Mẫu chính sách bảo hành có phiên bản (policy_name, version, terms_text, is_active).
21. `warranty_entitlements`: Quyền bảo hành của từng máy/hạng mục (entitlement_code, order_id, repair_ticket_id, device_id, item_id, component_name, policy_id, start_date, original_end_date, current_end_date, status ['ACTIVE','SUSPENDED','EXTENDED','REPLACED','EXPIRED','REVOKED'], tracking_code_hash).
22. `warranty_claims`: Từng lượt tiếp nhận bảo hành (claim_code, entitlement_id, device_id, claim_date, received_date, reported_fault, verified_fault, resolution_type ['REPAIR','REPLACE_PART','REPLACE_DEVICE','REFUND','REJECTED'], resolution_cost, supplier_reimbursement_status, status ['CHECKING','PROCESSING','WAITING_CUSTOMER','COMPLETED','REJECTED'], closed_date).
23. `cash_accounts`: Sổ quỹ tiền mặt và tài khoản ngân hàng (account_code, account_name, account_type ['CASH','BANK'], current_balance).
24. `cash_transactions`: Khoản thu chi thực tế (tx_code, tx_type ['IN_SALE','IN_REPAIR','IN_DEBT_COLLECTION','IN_DEPOSIT','IN_CAPITAL','OUT_PURCHASE','OUT_REPAIR_PARTS','OUT_CONTRACTOR','OUT_OPERATING','OUT_REFUND','OUT_WITHDRAWAL','TRANSFER_INTERNAL'], account_id, partner_id, voucher_ref_type, voucher_ref_id, amount, tx_date, status ['RECONCILED','UNRECONCILED'], notes, created_by).
25. `debt_records`: Sổ chi tiết công nợ phải thu / phải trả (partner_id, tx_date, debt_type ['RECEIVABLE','PAYABLE'], ref_type, ref_id, original_amount, paid_amount, remaining_amount, due_date).
26. `contact_logs`: Nhật ký liên hệ thủ công (partner_id, ticket_id, channel ['ZALO','PHONE','DIRECT'], contact_type ['INTAKE','QUOTE','READY','REMINDER'], contact_result ['CONNECTED','UNREACHABLE','DECLINED'], notes, contacted_by, created_at).
27. `customer_access_tokens`: Mã tra cứu khách hàng (token_hash, scope_type ['REPAIR','WARRANTY'], scope_id, is_revoked, expires_at, created_at).
28. `accounting_periods`: Kỳ quản trị và chốt tháng (period_name [YYYY-MM], start_date, end_date, status ['OPEN','LOCKING','LOCKED'], locked_by, locked_at, report_snapshot_json, notes).

---

## 6. Ma Trận Tình Huống Cần Xử Lý (TH01 - TH34)

| Mã | Tình Huống Nghiệp Vụ | Yêu Cầu Xử Lý Kỹ Thuật |
|---|---|---|
| TH01 | Nhập máy chưa có IMEI hoặc chưa đọc được | Tạo mã nội bộ `device_code` để theo dõi; cập nhật IMEI sau khi bật được nguồn; không dùng IMEI làm khóa chính |
| TH02 | Máy hai SIM có hai IMEI | Lưu `imei1` và `imei2` cùng số serial trong một hồ sơ máy; tìm kiếm hỗ trợ tra cả hai số |
| TH03 | Nhập hàng về trước, chứng từ hoặc chi phí về sau | Nhập kho với giá tạm tính/giá thỏa thuận; khi có chi phí phát sinh, lập phiếu điều chỉnh giá trị vốn máy |
| TH04 | Hàng mua bị lỗi cần trả lại nhà cung cấp | Lập phiếu trả hàng NCC; giảm số lượng kho; ghi nhận khoản phải thu hoàn tiền từ NCC hoặc trừ công nợ |
| TH05 | Gửi máy đi bảo hành đầu vào tại nhà cung cấp | Chuyển vị trí giữ máy sang NCC; không giảm giá trị tài sản cửa hàng; theo dõi ngày hẹn trả máy |
| TH06 | Hai người cùng bán hoặc đặt giữ một chiếc máy | Áp dụng Optimistic Locking với `version`; giao dịch thứ hai thất bại báo lỗi xung đột; không ghi dở tiền/kho |
| TH07 | Khách đặt cọc giữ máy rồi đổi ý hủy | Hủy giữ máy, hoàn lại khả dụng; ghi nhận khoản cọc hoàn lại hoặc giữ lại theo thỏa thuận trong phiếu cọc |
| TH08 | Khách đổi máy trong thời hạn cho phép | Lập giao dịch đổi hàng: nhập lại máy cũ (đánh giá lại tình trạng/giá vốn), xuất máy mới, tính chênh lệch thanh toán |
| TH09 | Thu cũ đổi mới (Trade-in) | Tạo hai giao dịch song song: nhập mua máy cũ theo giá thỏa thuận và bán máy mới; cấn trừ thanh toán minh bạch |
| TH10 | Khách trả lại một phần đơn hàng | Chỉ hoàn nhập dòng hàng khách trả; tính lại giá trị đơn, công nợ và hoàn tiền tương ứng |
| TH11 | Khách mang máy đến sửa nhưng không nhớ mật khẩu | Ghi nhận máy chưa mở khóa được; kiểm tra các chức năng bên ngoài; yêu cầu khách mở khóa khi nhận lại hoặc đồng ý chạy lại phần mềm |
| TH12 | Đang sửa phát hiện thêm lỗi phát sinh | Tạo phiên bản báo giá mới (`version + 1`); tạm dừng phần việc phát sinh đến khi khách chấp thuận qua điện thoại/Zalo |
| TH13 | Khách không đồng ý báo giá sau khi đã kiểm tra | Chuyển trạng thái phiếu sang "Không sửa"; thu phí kiểm tra nếu có thỏa thuận trước; trả lại nguyên trạng máy và phụ kiện |
| TH14 | Sửa không thành công | Ghi nhận lý do thất bại; hoàn trả linh kiện chưa dùng về kho; giữ nguyên chi phí đã tiêu hao vào báo cáo; trả máy cho khách |
| TH15 | Linh kiện xuất ra nhưng không dùng hết | Lập phiếu hoàn nhập linh kiện về kho đúng tình trạng (hàng tốt hoặc hàng lỗi); cập nhật lại chi phí thực tế của phiếu sửa |
| TH16 | Khách để máy quá lâu không đến nhận | Lưu vết các lần liên hệ nhắc nhở qua Zalo/điện thoại; máy vẫn nằm trong danh mục tài sản giữ hộ; không tự ý thanh lý |
| TH17 | Khách làm mất phiếu tiếp nhận hoặc mã tra cứu | Xác minh thông tin số điện thoại/chứng minh nhân dân; thu hồi mã cũ và phát hành mã tra cứu mới có lưu nhật ký |
| TH18 | Máy còn bảo hành nhưng phát hiện lỗi do người dùng | Lập biên bản từ chối bảo hành miễn phí có kèm ảnh hiện trạng; chuyển sang luồng báo giá sửa chữa dịch vụ có phí nếu khách đồng ý |
| TH19 | Lỗi lúc xuất hiện lúc không (chập chờn) | Nhận máy kiểm tra theo dõi trong khoảng thời gian thỏa thuận; ghi rõ các điều kiện đã thử nghiệm; thông báo tiến độ trung thực |
| TH20 | Nhà sản xuất đổi máy mới cho trường hợp bảo hành | Thu hồi quyền bảo hành của máy cũ; tạo hồ sơ máy mới và chuyển tiếp quyền bảo hành tương ứng theo quy tắc |
| TH21 | Thay linh kiện bảo hành | Xuất linh kiện bảo hành với giá vốn thực tế; ghi nhận chi phí bảo hành; gia hạn hoặc giữ nguyên thời hạn bảo hành cho linh kiện mới theo quy định |
| TH22 | Khách yêu cầu hoàn tiền vì sửa nhiều lần không được | Lập phiếu hoàn tiền bảo hành; ghi nhận chi phí bồi hoàn; thu hồi máy nếu có thỏa thuận và đóng quyền bảo hành |
| TH23 | Cùng một model nhưng có nhiều mức chất lượng khác nhau | Đặt mã quản lý riêng biệt cho từng mức chất lượng (ví dụ Mới, 99%, 95%); không gộp chung số lượng |
| TH24 | Kiểm kê phát hiện thừa hoặc thiếu so với sổ | Lập biên bản kiểm kê ghi rõ số đếm thực tế; tạo phiếu điều chỉnh tăng/giảm kho có giải trình nguyên nhân |
| TH25 | Chuyển hàng giữa các vị trí trong cửa hàng | Lập phiếu chuyển vị trí; giảm số lượng tại vị trí xuất, tăng số lượng tại vị trí nhận; tổng tồn toàn cửa hàng không đổi |
| TH26 | Một khách hàng vừa là người mua vừa là nhà cung cấp | Tạo một hồ sơ đối tác duy nhất với cả hai vai trò; theo dõi sổ công nợ phải thu và phải trả riêng biệt; cấn trừ chỉ khi có xác nhận |
| TH27 | Khách trả tiền nhiều lần cho một đơn hàng | Cho phép tạo nhiều phiếu thu liên kết với một đơn hàng; tự động tính và hiển thị số tiền còn thiếu |
| TH28 | Chuyển khoản ngân hàng nhưng tiền chưa về tài khoản | Ghi nhận giao dịch ở trạng thái "Chưa đối soát"; chỉ ghi tăng số dư quỹ khi đã đối chiếu biến động số dư thực tế |
| TH29 | Phát sinh chi phí hoạt động chung của cửa hàng | Lập phiếu chi hoạt động (tiền điện, mặt bằng, văn phòng phẩm); hạch toán trực tiếp vào báo cáo kết quả kinh doanh |
| TH30 | Điều chỉnh số liệu sau khi đã khóa kỳ tháng | Bắt buộc phải có lý do điều chỉnh; thực hiện qua quy trình mở lại kỳ có kiểm soát hoặc ghi nhận vào kỳ hiện tại |
| TH31 | Khách hàng yêu cầu xóa thông tin cá nhân | Kiểm tra các điều kiện ràng buộc; nếu đủ điều kiện, thực hiện khử nhận dạng tên/SĐT trong khi vẫn giữ nguyên số liệu giao dịch |
| TH32 | Khôi phục dữ liệu từ bản sao lưu cũ | Áp dụng lại danh sách các yêu cầu xóa dữ liệu cá nhân đã thực hiện trước đó lên bản vừa khôi phục |
| TH33 | Mất kết nối mạng khi đang thao tác | Hiển thị cảnh báo mất mạng rõ ràng; lưu tạm bản nháp cục bộ trên trình duyệt; không tự ý gửi lặp giao dịch tài chính khi có mạng lại |
| TH34 | Xuất báo cáo ra tệp để kiểm tra độc lập | Cung cấp chức năng xuất dữ liệu ra file Excel/CSV chuẩn; bảo vệ chống tấn công CSV injection; giữ nguyên định dạng số và ngày |

---

## 7. Tiêu Chí Nghiệm Thu (NT01 - NT26)

| Mã | Ca Nghiệm Thu | Kết Quả Cần Đạt |
|---|---|---|
| NT01 | Khởi tạo ban đầu với ba tài khoản | Đăng nhập thành công với 3 tài khoản quản trị; quyền hạn như nhau; đổi mật khẩu thành công |
| NT02 | Nhập dữ liệu đầu kỳ từ file | Nhập danh sách tồn kho và công nợ ban đầu thành công; không làm sai lệch số dư tiền |
| NT03 | Nhập lô máy mới có phân bổ chi phí | Giá vốn từng chiếc máy được tính đúng bao gồm cả chi phí vận chuyển phân bổ |
| NT04 | Tạo đơn bán hàng có nhận cọc trước | Tiền cọc được trừ vào tổng thanh toán khi giao máy; doanh thu ghi nhận đúng thời điểm giao |
| NT05 | Bán hàng kết hợp tiền mặt và chuyển khoản | Ghi nhận đúng số tiền vào hai sổ quỹ khác nhau; đơn hàng chuyển trạng thái hoàn tất |
| NT06 | Xử lý trả hàng trong hạn quy định | Nhập lại máy vào kho kiểm tra; hoàn tiền cho khách; giảm trừ doanh thu và giá vốn chính xác |
| NT07 | Thu cũ đổi mới trong một giao dịch | Bán máy mới và mua máy cũ được ghi nhận đầy đủ; số tiền thu thực tế khớp với chênh lệch |
| NT08 | Tiếp nhận sửa chữa và in phiếu biên nhận | Tạo phiếu sửa thành công; in phiếu khổ A4/A5 rõ ràng có mã tra cứu và điều khoản biên nhận |
| NT09 | Lập và duyệt báo giá sửa chữa | Tạo báo giá; ghi nhận khách duyệt qua Zalo; hệ thống cho phép xuất linh kiện theo báo giá |
| NT10 | Xuất linh kiện và ghi nhận công thợ ngoài | Tồn kho linh kiện giảm; phát sinh chi phí thợ ngoài gắn đúng với mã phiếu sửa chữa |
| NT11 | Bàn giao máy sửa và thanh toán | Thu tiền sửa chữa; ghi nhận doanh thu dịch vụ; tự động kích hoạt quyền bảo hành sửa chữa |
| NT12 | Xử lý phiếu sửa chữa không thành công | Trả máy lại cho khách; chi phí linh kiện hỏng ghi vào chi phí; không ghi nhận doanh thu dịch vụ |
| NT13 | Tiếp nhận và xử lý bảo hành miễn phí | Ghi nhận lượt bảo hành; xuất linh kiện thay thế với doanh thu bằng 0; chi phí tính vào chi phí bảo hành |
| NT14 | Đổi máy mới theo chính sách bảo hành | Xuất máy đổi từ kho; thu hồi máy cũ; quyền bảo hành được chuyển tiếp sang máy mới |
| NT15 | Khách hàng tra cứu bảo hành qua mã | Nhập đúng mã hiển thị đúng thông tin máy và thời hạn; nhập sai mã bị chặn sau số lần quy định |
| NT16 | Khách hàng theo dõi tiến độ sửa chữa | Trang tra cứu hiển thị đúng trạng thái hiện tại, báo giá đã duyệt và ngày hẹn trả máy |
| NT17 | Sao chép mẫu tin nhắn gửi cho khách | Nội dung mẫu điền đúng tên khách, mã phiếu và liên kết tra cứu; thao tác sao chép thuận tiện |
| NT18 | Thực hiện kiểm kê kho định kỳ | Nhập số lượng đếm thực tế; hệ thống tính đúng số chênh lệch và tạo phiếu điều chỉnh khi duyệt |
| NT19 | Lập báo cáo nhập xuất tồn tháng | Bảng NXT hiển thị đầy đủ số đầu, các loại nhập, các loại xuất và số cuối kỳ; số liệu đối chiếu khớp |
| NT20 | Lập báo cáo kết quả kinh doanh tháng | Doanh thu thuần, giá vốn, lãi gộp và chi phí phản ánh đúng thực tế theo đúng công thức quy định |
| NT21 | Thực hiện quy trình chốt tháng | Khóa kỳ thành công; hệ thống chặn mọi thao tác thêm/sửa/xóa giao dịch có ngày trong kỳ đã khóa |
| NT22 | Mở lại kỳ tháng đã chốt | Yêu cầu nhập lý do; ghi nhận nhật ký; cảnh báo ảnh hưởng tới số dư đầu kỳ của tháng sau |
| NT23 | Xử lý yêu cầu xóa thông tin khách hàng | Khử nhận dạng thông tin cá nhân khách thành công; lịch sử giao dịch và doanh số vẫn được bảo toàn |
| NT24 | Tạo bản sao lưu toàn bộ hệ thống | Xuất bản sao lưu dữ liệu đầy đủ cấu trúc và nội dung; không làm gián đoạn hoạt động của web |
| NT25 | Phục hồi hệ thống từ bản sao lưu | Dựng lại hệ thống trên môi trường thử nghiệm từ file sao lưu; đối chiếu số liệu khớp hoàn toàn |
| NT26 | Thao tác trên thiết bị di động | Giao diện hiển thị tốt trên màn hình nhỏ; các nút bấm dễ thao tác; không bị vỡ layout hay lỗi cuộn |

---

## 8. Danh Sách 42 Ca Kiểm Thử Chuyên Sâu (KT01 - KT42)

- **KT01:** Ba tài khoản cùng quyền; audit log ghi đúng người; khóa tài khoản thu hồi session; chặn khóa admin hoạt động cuối cùng.
- **KT02:** Khách / người chưa đăng nhập bị chặn mọi API admin (kể cả export, file, backup).
- **KT03:** Nhập đầu kỳ rồi nhập lại: phát hiện trùng; tồn và nợ không tăng hai lần, không tạo doanh thu.
- **KT04:** Nhận mua nhiều đợt, thiếu/lỗi: tăng đúng phần nhận và đúng sở hữu/khả dụng; trả NCC và hoàn tiền đối chiếu được.
- **KT05:** Pin: Đầu 20 + Nhập 30 - Bán 5 - Sửa có phí 12 - Bảo hành 3 = Cuối 30; trị giá và từng nguồn xuất đối chiếu riêng.
- **KT06:** Bán 3 trong 10 máy: Doanh thu 18tr, Vốn 15tr, Lãi gộp 3tr, Tồn vốn 35tr, Còn thu 6tr khi mới thu 12tr.
- **KT07:** Bình quân: 10 viên vốn 1tr + 10 viên vốn 1,2tr; xuất 3 viên ghi vốn 330k; ca bình quân lẻ và bảo toàn tổng vốn.
- **KT08:** Đặt cọc / giữ rồi giao hoặc hủy: không thu tiền hai lần, chưa giao chưa ghi doanh thu, giải phóng/hoàn tiền đúng.
- **KT09:** Hai quản trị tranh cùng một chiếc máy: đúng 1 người thành công, bên thất bại không ghi dở tiền/đơn/kho.
- **KT10:** Hai người cùng lấy linh kiện cuối: không âm khả dụng/tồn, không trừ nửa nghiệp vụ.
- **KT11:** Cùng idempotency key gửi lặp sau mất mạng: trả kết quả cũ; cùng key khác payload báo lỗi 409 Conflict.
- **KT12:** Lỗi SQL giữa nghiệp vụ hoặc điều kiện không trúng dòng: rollback sạch sẽ, không ghi đơn/tiền/kho/nợ dở.
- **KT13:** Hai người sửa cùng phiên bản phiếu: Optimistic locking báo xung đột (409) và tải mới; không mất thay đổi.
- **KT14:** Trả một dòng trong đơn: chỉ đảo phần liên quan, vốn tính theo gốc; hàng cần kiểm tra không bán lại ngay.
- **KT15:** Thu cũ đổi mới: hai giao dịch song song, giá trị đầy đủ, tiền bù trừ/phải thu/phải trả chính xác.
- **KT16:** Sửa chữa linh kiện + thợ ngoài: xuất kho 1 lần, nghĩa vụ thợ ngoài ghi nhận đúng; gửi đi không đóng phiếu khách.
- **KT17:** Chi phí vượt phạm vi báo giá: phần vượt bị chặn; chỉ được làm sau khi khách đồng ý đúng phiên bản mới.
- **KT18:** Sửa thất bại: chi phí tiêu hao vẫn còn, chưa dùng trả đúng vốn/tình trạng, phần hỏng không về hàng tốt.
- **KT19:** Sửa qua tháng: vốn dở dang/cọc chuyển tiếp, không ghi doanh thu chỉ vì nhận tiền cọc hoặc đã sửa xong máy.
- **KT20:** Một máy có 2 hạng mục khác hạn bảo hành: trang khách hiển thị đúng từng quyền và điều khoản.
- **KT21:** Yêu cầu bảo hành sát hạn, nhận/xử lý khác ngày, ngày cuối tháng và năm nhuận: tính toán chính xác theo giờ VN.
- **KT22:** Thay linh kiện / đổi máy bảo hành: liên kết cũ/mới, thời hạn tương ứng, chi phí và kho đúng, không có doanh thu giả.
- **KT23:** Lỗi tái diễn và bảo hành nhiều lượt: đếm đúng số lượt/thiết bị, cảnh báo và theo dõi phương án xử lý.
- **KT24:** Nhà cung cấp bồi hoàn: yêu cầu chưa được chấp thuận không coi là đã thu; không hạch toán tăng lợi nhuận 2 lần.
- **KT25:** Kiểm kê chênh 1: phải có biên bản/điều chỉnh; chuyển vị trí có 2 đầu và tổng toàn cửa hàng không tăng giả.
- **KT26:** Phân loại dòng tiền: thu nợ, trả nợ, chuyển quỹ, góp/rút vốn, cọc, hoàn chưa chi; tiền/nợ/kết quả tách biệt.
- **KT27:** Giá nhập/danh mục đổi sau bán: giá vốn cũ không đổi âm thầm; chi phí bổ sung và mở kỳ hiện tác động rõ ràng.
- **KT28:** Chốt kỳ đua với xác nhận giao dịch: không lách khóa kỳ; báo cáo chốt và số cuối kỳ nhất quán.
- **KT29:** Mở lại tháng trước: cần lý do, giữ phiên bản, kiểm tra cảnh báo ảnh hưởng số đầu kỳ sau.
- **KT30:** Tra cứu mã bí mật: mã sai bị rate limit; mã thu hồi hết dùng; không dò bằng SĐT/IMEI; không rò rỉ dữ liệu qua JSON/log.
- **KT31:** In/gửi lại QR: không giả vờ lấy mã gốc từ hash; không vô hiệu hóa mã ngoài ý muốn khi in lại.
- **KT32:** Soạn mẫu không tự ghi đã liên hệ; đã liên hệ không tự duyệt báo giá; nhật ký hiển thị đúng người/kênh/giờ.
- **KT33:** Khách nhiều máy: một máy hết hạn không làm xóa thông tin cần cho máy khác; giao dịch mới phát sinh ngăn xóa sai.
- **KT34:** Xử lý dữ liệu riêng tư không làm mất tổng kinh doanh; xét ảnh/ghi chú/token/audit; restore không hồi sinh dữ liệu bị hạn chế.
- **KT35:** Phục hồi sang môi trường mới: toàn bộ số đối chiếu và tệp khớp 100%; môi trường hiện tại không bị phá vỡ.
- **KT36:** Lỗi mạng sau commit, quota hết, tác vụ phụ lỗi: không báo thành công sai hoặc nhân đôi nghiệp vụ.
- **KT37:** Mốc 23:59/00:00 giờ Việt Nam, cuối tháng và năm nhuận: lọc kỳ và ngày bảo hành nhất quán.
- **KT38:** CSV/Excel có ký tự công thức (`=`, `+`, `-`, `@`) và định danh có số 0 ở đầu: không thực thi công thức, không mất số 0.
- **KT39:** Máy khách bỏ lâu, không sửa nhưng chưa trả, đang gửi ngoài: còn trong danh sách giữ hộ và không vào tài sản cửa hàng.
- **KT40:** Restore/export hoặc import tệp khi không có quyền: bị chặn 401/403 ở server; không chỉ ẩn nút trên giao diện.
- **KT41:** Ngưỡng lưu dữ liệu/chính sách bảo hành chưa chốt: không áp dụng giá trị thử nghiệm lên hồ sơ thật (có cờ chặn).
- **KT42:** Màn hình di động (360-390px) và desktop, bàn phím, lỗi/trống, phiếu A4/A5: đọc rõ ràng, không lộ giá vốn trên phiếu khách.

