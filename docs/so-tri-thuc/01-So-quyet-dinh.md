# TKC Tech | Sổ quyết định

Ngày lập 20/11/2026. Dùng sổ này khi một thay đổi có thể ảnh hưởng đến cách cửa hàng bán hàng, giữ máy, bảo hành, in phiếu hoặc quản lý mã nguồn. [Sổ làm việc](02-So-lam-viec.md) ghi lần gần nhất từng việc được kiểm tra.

## 1. Những điều chủ cửa hàng đã chọn

| Mã | Quyết định | Dùng gì để nghiệm thu |
|---|---|---|
| KD-01 | TKC Tech bán điện thoại và nhận sửa chữa. Cần quản lý cả máy của cửa hàng lẫn máy khách gửi. | Nhận máy sửa lập được phiếu và tra được tiến độ. Máy khách gửi không làm tăng số máy sẵn sàng bán. |
| KD-02 | Ba người quản trị có ba tài khoản riêng, quyền nghiệp vụ ngang nhau. | Cả ba làm được cùng một nghiệp vụ. Khi xem lại phiếu, xác định được ai thực hiện. |
| KD-03 | Số điện thoại là cách khách tra bảo hành và sửa chữa. Cửa hàng cần số liên hệ trên phiếu tiếp nhận. | Dùng số đã đăng ký tìm được các phiếu tương ứng. Nhân viên đọc lại được số liên hệ đã xác nhận lúc nhận máy. Thử cả khách gửi hai thiết bị và số chưa có hồ sơ. |
| KD-04 | Khách mua máy cần biết bảo hành bắt đầu khi nào và còn bao lâu. | Phiếu hiển thị ngày bắt đầu, ngày hết hạn và số ngày còn lại cho từng hạng mục. Khi bán có cọc và giao máy sau, kiểm tra ngày bắt đầu theo mốc bàn giao đã ghi trong quy trình bán. Thử ngày cuối còn hiệu lực và ngày kế tiếp. |
| KD-05 | Ưu tiên chi phí thấp, khách tự tra qua web, cửa hàng không dùng SMS trả phí cho luồng này. | Khách mở được cổng tra cứu từ điện thoại. Việc tiếp nhận hay tra cứu không phụ thuộc vào thao tác mua lượt SMS. |
| KD-06 | Chủ cửa hàng muốn xóa thông tin liên hệ khi hết nhu cầu bảo hành. Điều kiện và lịch thực hiện cho dữ liệu thật còn chờ chốt. | Trước khi bật tự động, chốt cách xử lý khách có nhiều máy, máy còn sửa, công nợ hoặc khiếu nại chưa xong. Xác minh việc xử lý thông tin cá nhân vẫn giữ được số liệu đối soát kho và thu chi. |
| KD-07 | Quy trình sao lưu nhất quán & phục hồi dữ liệu thảm họa (Disaster Recovery). | Sử dụng SQLite `VACUUM INTO` tạo snapshot điểm-thời-gian nguyên tử. Mã hóa AES-256-GCM với xác thực toàn vẹn SHA-256. Có script `verify_restore` tự động đối soát 100% dữ liệu và bảo vệ ghi đè DB đích. |
| KD-08 | Quản trị 3 tài khoản sản xuất an toàn (admin1, admin2, admin3 ngang quyền). | Khởi tạo qua script `init_admins.ts` an toàn. Chặn tuyệt đối seed đè dữ liệu mẫu trên production (`NODE_ENV=production` hoặc file DB đã có dữ liệu). Thu hồi toàn bộ session khi đổi mật khẩu. Khóa 15 phút khi sai mật khẩu 5 lần. |
| KD-09 | Bảo vệ thông tin cổng công khai & khử nhận dạng PII toàn diện (KT34, NT23). | Cổng tra cứu bảo hành và sửa chữa chỉ nhận qua HTTP POST (không lộ SĐT qua GET/query URL). Dữ liệu trả về chỉ gồm tóm tắt tiến độ/thời hạn, ẩn tên, ẩn IMEI, ẩn ghi chú nội bộ và mã lỗi. Khử nhận dạng làm sạch toàn bộ bảng liên quan và lưu bia mộ vĩnh viễn (`privacy_audit_log`). |
| KD-10 | Quản lý bán hàng chuẩn IMEI & Quy trình trả hàng NT06 đảo ngược toàn vẹn. | Mỗi đơn bán điện thoại quản lý theo số IMEI duy nhất (số lượng xuất = 1, từ chối đơn gộp nhiều máy). Nghiệp vụ trả hàng NT06 hoàn trả tiền quỹ, nhập kho máy với chi phí tương ứng, trừ ngược giá vốn COGS trong báo cáo P&L, xóa nợ phải thu và thu hồi quyền bảo hành/token tra cứu. |

## 2. Quy trình kỹ thuật mặc định của Antigravity cho TKC Tech

| Việc | Quy tắc làm việc | Cách người tiếp theo kiểm tra |
|---|---|---|
| Làm việc với Git | Mỗi thay đổi có một nhánh riêng từ mốc ổn định. Lưu mốc công việc, xem phần thay đổi, chạy kiểm thử rồi mới gộp vào nhánh chính. Khi hai người hoặc hai phiên sửa song song, mỗi phiên dùng một thư mục làm việc Git riêng và một cơ sở dữ liệu thử riêng. | Sổ làm việc ghi tên nhánh, mã commit và kết quả kiểm thử. Nếu có kho dùng chung, liên kết yêu cầu gộp mã (pull request). |
| Tệp tối đa 500 dòng | Với mã nguồn viết tay tạo mới, giữ mỗi tệp tối đa 500 dòng theo ngưỡng đã nêu. Khi sửa một tệp cũ đang vượt ngưỡng, lập phương án tách theo trách nhiệm, đo lại số dòng và kiểm tra luồng cũ. Phạm vi đề xuất gồm mã ứng dụng và kiểm thử viết tay. | Ví dụ, tách biểu mẫu tiếp nhận khỏi trang danh sách bảo hành. Giữ nguyên trang mà nhân viên dùng để mở biểu mẫu. Tệp tự sinh và tệp khóa thư viện được quản lý bằng công cụ tạo ra chúng. |
| Tái sử dụng (DRY) | Trước khi viết thêm công thức hoặc công cụ, tìm nơi đã làm cùng việc và đọc cách gọi. Một quy tắc nghiệp vụ có một nơi chịu trách nhiệm tính kết quả. | Nếu sửa cách tính hạn bảo hành, kiểm tra nơi cấp quyền, API tra cứu và giao diện hiển thị. Nếu hai hạng mục có chính sách khác nhau, ghi điều kiện khác nhau trước khi dùng chung hàm. |
| Phản biện trước khi sửa | Với quyết định có phương án khác đáng cân nhắc, ghi mục tiêu, ít nhất một cách khác, chi phí vận hành, ảnh hưởng dữ liệu và lý do chọn. Ghi điều gì có thể làm mình đổi quyết định. | Với demo cho khách, trang tĩnh có thể trình diễn ngay với hồ sơ mẫu. Khi khách cần theo dõi phiếu nhân viên vừa tạo, chọn phương án có API và dữ liệu dùng chung. |
| Lập kế hoạch | Mỗi giai đoạn ghi một kết quả nhân viên hoặc khách nhìn thấy được, các phần bị ảnh hưởng và phép thử. Dành thời gian phân tích theo mức độ rủi ro. | Sửa nhãn in có thể gói trong một thay đổi nhỏ. Đổi ngày bắt đầu bảo hành cần xét đơn cọc, bàn giao, đổi trả và hồ sơ cũ trước khi sửa. |
| Bàn giao | Sau mỗi mốc, cập nhật sổ làm việc trong cùng nhánh với thay đổi. Ghi cả phép thử chưa chạy và bước tiếp theo có thể thực hiện ngay. | Người mới mở đúng nhánh, xác định được phần đang dở và chạy lại được phép thử bằng dữ liệu giả. Mật khẩu, mã phiên và dữ liệu khách thật để ngoài sổ và lịch sử Git. |

## 3. Những điểm cần chủ cửa hàng chốt

| Chủ đề | Bằng chứng hoặc câu hỏi cần giải quyết | Khi nào ghi thành quyết định |
|---|---|---|
| Khổ in và chất lượng phiếu | Màn hình hóa đơn ghi A4/A5, còn quy tắc in đang đặt A4 dọc. Cửa hàng thực dùng máy nào, in A4, A5 hay giấy cuộn? | Chọn một phiếu thật sự cần dùng. In bằng máy của cửa hàng, kiểm tra dấu tiếng Việt, số tiền, số liên hệ, ngắt trang và quét QR. Ghi khổ giấy, chiều giấy và kết quả của bản in đã duyệt. |
| Hạn bảo hành | Số tháng có thể khác giữa thân máy, pin thay và công sửa. Cần chốt theo từng hạng mục, gồm cả mốc bắt đầu sau sửa và sau đổi máy. | Có bảng chính sách được chủ cửa hàng duyệt kèm ví dụ ngày đầu, ngày cuối và một trường hợp cuối tháng. |
| Kết quả tra bằng SĐT | Chốt khách được xem trường nào khi một số liên hệ có nhiều thiết bị hoặc dùng chung trong gia đình. | Chủ cửa hàng duyệt một màn hình bằng dữ liệu giả. Phiếu công khai chỉ hiển thị những trường cần thiết cho việc tra cứu. |
| Nơi chạy hệ thống thật | Chốt khi cần nhân viên cập nhật và khách thấy cùng dữ liệu. Xác định máy chủ API, lưu trữ, chi phí và cách phục hồi từ bản sao lưu. | Tạo phiếu từ tài khoản nhân viên trên môi trường thử, tra từ điện thoại khác rồi phục hồi được dữ liệu mẫu. |

## 4. Cách sửa một quyết định

Khi chính sách thay đổi, thêm một dòng có mã, ngày hiệu lực, lý do, người chốt, mã quyết định cũ được thay thế và cách xử lý hồ sơ đã phát hành. Ví dụ, đổi kỳ bảo hành pin từ 3 lên 6 tháng cần ghi ngày áp dụng và phiếu nào được hưởng kỳ mới. Giữ lịch sử để sau này giải thích được vì sao hai phiếu có ngày hết hạn khác nhau.

Trong dự án gốc, `docs/QUYET_DINH.md` là tài liệu kiến trúc đã có, `docs/CAN_CHOT.md` là danh sách chính sách đang cân nhắc. Hai tài liệu nằm tại [quyết định kiến trúc](../QUYET_DINH.md) và [chính sách chờ chốt](../CAN_CHOT.md).
