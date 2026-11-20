# TKC Tech - Danh Sách Các Điểm Cần Chốt Trước Khi Vận Hành Thật (CAN_CHOT.md)

Tài liệu này ghi nhận toàn bộ các quyết định chính sách, thông tin pháp lý và thông số vận hành còn thiếu cần chủ cửa hàng **TKC Tech** xác nhận trước khi đưa hệ thống vào sử dụng thực tế.

> [!IMPORTANT]
> **Quy tắc an toàn dữ liệu:**
> Toàn bộ các giá trị đang dùng trong quá trình phát triển và kiểm thử đều mang nhãn **`CHỈ DÙNG KIỂM THỬ`**. Hệ thống cài đặt cờ chặn (`is_production_ready = false`); mọi chức năng vận hành thật phụ thuộc vào các quyết định dưới đây sẽ bị chặn cho đến khi có cấu hình chính thức từ chủ cửa hàng.

---

## 1. Bảng Các Điểm Cần Chốt

| STT | Vấn Đề Cần Quyết Định | Giá Trị Đang Dùng Kiểm Thử | Tác Động Nghiệp Vụ Khi Dùng Thật | Đề Xuất Của Kỹ Sư | Trạng Thái |
|---|---|---|---|---|---|
| 1 | **Thời hạn bảo hành máy cũ / máy mới** | Máy mới: 12 tháng<br>Máy cũ 99%: 6 tháng<br>Máy cũ 95%: 3 tháng | Ảnh hưởng trực tiếp đến cam kết với khách hàng, chi phí dự phòng rủi ro và ngày hết hạn bảo hành | Chờ chủ cửa hàng cung cấp bảng chính sách bảo hành chính thức cho từng phân loại | ⏳ Chờ chốt |
| 2 | **Thời hạn bảo hành linh kiện & dịch vụ sửa chữa** | Thay màn hình: 3 tháng<br>Thay pin: 6 tháng<br>Sửa trên main: 1 tháng | Xác định quyền bảo hành sau khi bàn giao máy sửa và tỷ lệ bảo hành dịch vụ | Phân loại rõ: linh kiện zin/bóc máy vs linh kiện linh kiện linh kiện linh kiện linh kiện linh kiện bên thứ ba | ⏳ Chờ chốt |
| 3 | **Phí kiểm tra khi khách không đồng ý sửa** | 0 đồng (miễn phí) hoặc 50.000 đ nếu tháo máy phức tạp | Nguồn thu bù đắp chi phí công thợ kiểm tra khi khách từ chối báo giá (TH13) | Áp dụng miễn phí kiểm tra cho các lỗi cơ bản; chỉ thu phí nếu tháo máy kiểm tra chuyên sâu | ⏳ Chờ chốt |
| 4 | **Chính sách hoàn tiền khi bảo hành không khắc phục được** | Hoàn 100% nếu trong 7 ngày đầu; trừ khấu hao 10-20%/tháng nếu quá 30 ngày | Trực tiếp ảnh hưởng dòng tiền quỹ và chi phí tổn thất bảo hành (TH22) | Cần ban hành công thức tính khấu hao theo số ngày sử dụng cụ thể | ⏳ Chờ chốt |
| 5 | **Thời gian lưu trữ dữ liệu cá nhân khách hàng** | 365 ngày sau khi quyền bảo hành cuối cùng kết thúc | Căn cứ pháp lý để đưa khách hàng vào danh sách đề xuất xóa/khử nhận dạng (Mục 15, TH31) | Tối thiểu 1 năm sau khi kết thúc mọi nghĩa vụ bảo hành và công nợ để đối soát | ⏳ Chờ chốt |
| 6 | **Thời hạn lưu máy khách bỏ quên trước khi xử lý** | 90 ngày kể từ ngày liên hệ nhắc nhận máy lần cuối | Tránh rủi ro pháp lý về chiếm giữ tài sản khách hàng trái phép (TH16) | Gửi tối thiểu 3 thông báo nhắc nhở qua Zalo/SĐT; sau 90 ngày lập biên bản lưu kho riêng, không tự ý bán | ⏳ Chờ chốt |
| 7 | **Quy chế xử lý thuế và hóa đơn** | Hạch toán quản trị nội bộ không thuế (VAT = 0%) | Báo cáo tài chính hiện tại là báo cáo quản trị nội bộ, không thay thế hóa đơn điện tử hay kê khai thuế | Xác định cửa hàng nộp thuế theo hình thức hộ kinh doanh khoán hay kê khai | ⏳ Chờ chốt |
| 8 | **Thông tin cửa hàng chính thức** | Tên: TKC Tech<br>Địa chỉ: [Cần địa chỉ thật]<br>Hotline: [Cần SĐT thật]<br>STK ngân hàng: [Cần STK đối soát] | Hiển thị trên đầu hóa đơn bán hàng, phiếu tiếp nhận sửa chữa, phiếu bảo hành và mẫu tin nhắn Zalo | Chủ cửa hàng cung cấp số hotline Zalo và tài khoản ngân hàng chính thức dùng nhận tiền chuyển khoản | ⏳ Chờ chốt |
| 9 | **Tên miền website chính thức** | Dự kiến tên miền giá rẻ đuôi `.io.vn` (ví dụ `tkctech.io.vn`) | Định danh cổng tra cứu công khai cho khách hàng quét mã QR | Kiểm tra tính khả dụng của tên miền trước khi mua; chưa mua hay trỏ DNS khi chưa có chỉ đạo | ⏳ Chờ chốt |
| 10 | **Ba tài khoản quản trị thực tế** | admin1, admin2, admin3 (mật khẩu test) | Bảo mật hệ thống khi vận hành chính thức | Cung cấp danh tính và email/SĐT bảo mật của 3 người quản trị để kích hoạt tài khoản thật độc lập | ⏳ Chờ chốt |

---

## 2. Cơ Chế Chặn Kích Hoạt Tự Động (Guard Mechanism)

Trong mã nguồn hệ thống (`src/domain/config/guard.ts`):
- Biến môi trường `APP_ENV = 'production'` sẽ tự động kích hoạt hàm kiểm tra `validateProductionReadiness()`.
- Nếu phát hiện bất kỳ trường cấu hình nào trong danh sách trên còn mang giá trị cờ `CHỈ DÙNG KIỂM THỬ` hoặc để trống, hệ thống sẽ:
  1. Ghi log cảnh báo nghiêm trọng (CRITICAL ERROR).
  2. Chặn các nghiệp vụ tài chính thật và chặn phát hành phiếu bảo hành chính thức.
  3. Hiển thị thông báo trên màn hình Cài đặt yêu cầu 3 quản trị viên hoàn tất cấu hình đã chốt.

