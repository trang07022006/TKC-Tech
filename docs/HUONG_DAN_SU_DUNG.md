# TKC Tech - Hướng Dẫn Vận Hành Dành Cho Ba Quản Trị Viên (HUONG_DAN_SU_DUNG.md)

Tài liệu này hướng dẫn chi tiết quy trình vận hành hằng ngày trên hệ thống website quản lý **TKC Tech** dành cho 3 quản trị viên có quyền nghiệp vụ ngang nhau.

---

## 1. Nguyên Tắc Vận Hành Chung

1. **Ba tài khoản độc lập - Quyền hạn ngang nhau:**
   - Mỗi quản trị viên đăng nhập bằng tài khoản và mật khẩu riêng. Tuyệt đối không dùng chung tài khoản.
   - Mọi thao tác tạo đơn, xuất kho, thu tiền, sửa chữa, bảo hành hay chốt kỳ đều ghi lại rõ danh tính người thực hiện trong nhật ký kiểm tra (`Audit Log`).
2. **Quy tắc xác nhận thao tác quan trọng:**
   - Không cần người thứ hai phê duyệt, nhưng hệ thống luôn yêu cầu chính người thao tác phải đọc kỹ và bấm nút **"Xác nhận thực hiện"** đối với các hành động: hủy phiếu đã ghi nhận, hoàn tiền, xuất kho điều chỉnh và chốt khóa kỳ tháng.
3. **Mã tra cứu và Tra cứu bảo hành của khách hàng:**
   - Khách hàng có thể tra cứu thời hạn bảo hành thuận tiện bằng **Số điện thoại** đã đăng ký khi mua hoặc sửa máy.
   - Khi in phiếu tiếp nhận hoặc hóa đơn, hệ thống cũng cung cấp phương thức bổ sung bằng **mã tra cứu ngẫu nhiên** và mã QR tương ứng.
   - Dữ liệu tra cứu công khai được bảo vệ chặt chẽ: chỉ hiển thị thông tin bảo hành thiết yếu (thiết bị, hạng mục, thời hạn, trạng thái); tuyệt đối không hiển thị họ tên đầy đủ, IMEI đầy đủ, ghi chú nội bộ hay dữ liệu tài chính. Đồng thời hệ thống tự động giới hạn lượt tra cứu để chống dò số điện thoại.

---

## 2. Quy Trình Vận Hành Hằng Ngày

### 2.1. Đầu Ngày
- Quản trị viên vào màn hình **Tổng quan (Dashboard)**:
  - Xem danh sách việc cần làm: phiếu sửa chữa đang chờ báo giá, phiếu sửa đã xong đang chờ khách đến lấy, hàng hóa sắp hết dưới mức tồn an toàn.
  - Kiểm tra các phiếu tiếp nhận bảo hành gần đến ngày hẹn trả máy.

### 2.2. Nhập Hàng và Quản Lý Kho
- **Nhập máy điện thoại:**
  - Vào màn hình **Kho hàng** -> Chọn **Nhập hàng**.
  - Nhập thông tin nhà cung cấp, ngày nhập, số tiền mua và chi phí vận chuyển phân bổ (nếu có).
  - Khai báo từng chiếc máy: Dòng máy, màu sắc, dung lượng, tình trạng ngoại hình, IMEI 1, IMEI 2 (nếu có). Hệ thống tự sinh `Mã máy nội bộ` bất biến.
- **Nhập linh kiện & phụ kiện:**
  - Nhập số lượng và đơn giá mua. Hệ thống tự động tính lại giá vốn bình quân liên hoàn.

### 2.3. Bán Hàng và Đổi Trả
- **Bán máy / phụ kiện:**
  - Vào màn hình **Bán hàng** -> Chọn **Tạo đơn hàng**.
  - Chọn máy có sẵn trong kho (chỉ hiển thị máy khả dụng `IN_STOCK`).
  - Nhập thông tin khách hàng, số tiền thanh toán (Tiền mặt / Chuyển khoản ngân hàng / Nhận cọc trước).
  - Bấm **Hoàn tất và In phiếu**: Giao máy cho khách, in hóa đơn A4/A5 kèm mã QR bảo hành.
- **Thu cũ đổi mới (Trade-in):**
  - Trong giao diện Bán hàng, chọn tùy chọn **"Thu cũ đổi mới"**.
  - Khai báo thông tin máy cũ thu vào và số tiền thỏa thuận -> Hệ thống tự động cấn trừ vào số tiền khách cần trả cho máy mới.

### 2.4. Tiếp Nhận và Sửa Chữa
- **Tiếp nhận máy:**
  - Vào màn hình **Sửa chữa** -> Chọn **Tiếp nhận máy mới**.
  - Nhập mô tả lỗi khách báo, hiện trạng máy (trầy xước, nứt kính...), phụ kiện gửi kèm (SIM, ốp lưng, sạc...).
  - In **Phiếu tiếp nhận sửa chữa** giao cho khách.
- **Báo giá & Xác nhận qua Zalo:**
  - Kỹ thuật kiểm tra máy -> Tạo báo giá (phiên bản 1).
  - Bấm nút **"Soạn mẫu Zalo"** -> Hệ thống hiển thị nội dung mẫu chuẩn -> Bấm **Sao chép** -> Dán gửi cho khách qua Zalo cá nhân.
  - Khi khách đồng ý, bấm nút **"Khách đã duyệt báo giá"** (chọn kênh duyệt: Gọi điện / Zalo / Tại quầy) -> Lúc này hệ thống mới cho phép xuất linh kiện sửa chữa.
- **Bàn giao máy:**
  - Sau khi sửa và kiểm tra hoàn tất, chuyển trạng thái sang "Chờ khách nhận".
  - Khi khách đến nhận: Bấm **Bàn giao & Thu tiền** -> Kích hoạt quyền bảo hành sửa chữa.

### 2.5. Bảo Hành
- **Tiếp nhận bảo hành:**
  - Quét mã QR trên phiếu cũ hoặc nhập mã máy/mã bảo hành.
  - Hệ thống kiểm tra thời hạn còn lại và điều khoản bảo hành.
  - Nếu đủ điều kiện: Tiếp nhận xử lý miễn phí. Xuất linh kiện bảo hành với giá bán 0đ (chi phí tính vào chi phí bảo hành cửa hàng).

### 2.6. Cuối Ngày và Chốt Tháng
- **Kiểm tra cuối ngày:**
  - Đối chiếu số tiền mặt trong két với số dư sổ quỹ tiền mặt trên hệ thống.
  - Kiểm tra các giao dịch chuyển khoản ngân hàng đã đối soát với thông báo số dư ngân hàng.
- **Chốt tháng (Ngày cuối cùng của tháng):**
  - Vào màn hình **Thu chi & Báo cáo** -> Chọn **Chốt kỳ tháng**.
  - Thực hiện kiểm kê kho thực tế -> Nhập biên bản kiểm kê nếu có chênh lệch.
  - Bấm **"Khóa kỳ tháng"**: Hệ thống tạo bản chụp báo cáo kết quả kinh doanh và bảng nhập xuất tồn. Kỳ đã khóa sẽ không thể sửa chữa dữ liệu trừ khi thực hiện quy trình mở lại có lý do.

