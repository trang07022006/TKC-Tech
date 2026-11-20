# TKC Tech - Đặc Tả Website và Quy Trình Vận Hành

> **Nguồn tài liệu gốc:** c:\Users\lletr\Documents\Codex\2026-11-12\e\outputs\TKC_Tech_Dac_ta_website_va_quy_trinh_van_hanh.docx

> **Chuyển đổi:** Tự động bảo toàn cấu trúc 21 mục chính, 22 bảng, 34 tình huống TH01-TH34, 26 ca nghiệm thu NT01-NT26.

---

# TKC Tech

> **Đặc tả yêu cầu và quy trình vận hành website cửa hàng điện thoại**

Phiên bản 1.0 • Ngày 14 tháng 11 năm 2026

Dành cho ba người quản trị TKC Tech và người xây dựng hệ thống

Tài liệu xác định cách website TKC Tech quản lý bán điện thoại, sửa chữa, bảo hành, kho hàng và thu chi. Mục tiêu là giúp ba người làm việc trên cùng dữ liệu, kiểm tra được nguồn gốc từng biến động và đối chiếu được tồn kho, tiền, công nợ, lợi nhuận vào cuối tháng.

Các lựa chọn đã chốt gồm tên TKC Tech, ba tài khoản quản trị ngang quyền, khu khách hàng tra cứu bằng mã hoặc QR và thông báo soạn sẵn để gửi Zalo thủ công. Hạ tầng ưu tiên gói miễn phí trong hạn mức; tên miền ưu tiên chi phí đăng ký và gia hạn thấp. Website cần được kiểm thử và có khả năng khôi phục dữ liệu trước khi sử dụng chính thức.

Tài liệu phân biệt yêu cầu đã chốt, phương án đề xuất cho bản đầu và thông số cửa hàng cần quyết định trước khi vận hành. Các số liệu minh họa không phải dữ liệu thật của cửa hàng. Báo cáo lời lãi trong tài liệu phục vụ quản trị nội bộ; cách xử lý thuế và chứng từ cần được xác định phù hợp với hoạt động thực tế.

## Mục lục

- 1 Phạm vi và quyết định sản phẩm	3
- 2 Cấu trúc website và ba tài khoản quản trị	3
- 3 Dữ liệu và cách nhận diện thiết bị	4
- 4 Khởi tạo và nhập dữ liệu đầu kỳ	6
- 5 Quy trình nhập hàng và làm việc với nhà cung cấp	6
- 6 Quy trình bán hàng và đổi trả	7
- 7 Quy trình tiếp nhận và sửa chữa	8
- 8 Quyền bảo hành và từng lần xử lý bảo hành	10
- 9 Quản lý tồn kho và phương pháp giá vốn	12
- 10 Thu chi thanh toán và công nợ	14
- 11 Báo cáo kho hằng tháng	15
- 12 Báo cáo bán hàng sửa chữa bảo hành và tài chính	16
- 13 Chốt ngày và chốt tháng	18
- 14 Tra cứu của khách và thông báo tiết kiệm chi phí	19
- 15 Lưu giữ xóa thông tin và sao lưu	20
- 16 Yêu cầu kỹ thuật và ngân sách vận hành	21
- 17 Ma trận tình huống cần xử lý	22
- 18 Kiểm thử và tiêu chí nghiệm thu	24
- 19 Thông tin cần chuẩn bị và kế hoạch triển khai	25
- 20 Biểu mẫu và dữ liệu xuất cần có	26
- 21 Nguồn tham khảo và các điểm cần xác nhận	27

## 1 Phạm vi và quyết định sản phẩm


### 1 1 Những yêu cầu đã chốt


| Nội dung | Quyết định |
| --- | --- |
| Tên hiển thị | TKC Tech |
| Mô hình | Bán điện thoại, sửa chữa và bảo hành |
| Người vận hành | Ba người dùng ba tài khoản riêng, quyền quản trị ngang nhau |
| Dữ liệu | Một hệ thống chung; các giao dịch được liên kết với nhau |
| Khách hàng | Tra cứu bảo hành và tiến độ sửa chữa bằng mã hoặc QR |
| Thông báo | Website tạo nội dung, nhân viên sao chép gửi Zalo và tự xác nhận đã liên hệ |
| Chi phí | Ưu tiên hosting và cơ sở dữ liệu miễn phí trong hạn mức; tên miền rẻ |
| Dữ liệu khách | Có nhu cầu xóa thông tin không còn cần thiết sau bảo hành; phải xét các hồ sơ liên quan trước khi xóa |


### 1 2 Phương án cho phiên bản đầu

Phạm vi mặc định là một cửa hàng, một hệ thống kho có nhiều trạng thái và vị trí giữ hàng. Thiết kế dữ liệu cho phép mở rộng nhưng giao diện ban đầu không cần quản lý nhiều chi nhánh. Chưa có giỏ hàng, thanh toán trực tuyến, ứng dụng di động riêng, SMS trả phí hoặc gửi Zalo tự động.

Các chức năng cốt lõi phải hoạt động trọn quy trình: nhập hàng, bán hàng, tiếp nhận sửa, sử dụng linh kiện, tiếp nhận bảo hành, đổi trả, ghi nhận thu chi, theo dõi công nợ, kiểm kê và chốt tháng. Các phiếu gửi thợ ngoài, thu cũ đổi mới và cho mượn máy được dùng khi có phát sinh; không bắt buộc nhân viên đi qua các bước này ở mọi giao dịch.

Website dùng tiếng Việt, tiền Việt Nam và giờ Việt Nam. Ngày giờ giao dịch phải nhất quán giữa các tài khoản. Số tiền lưu và tổng hợp theo đồng; quy tắc làm tròn phải thống nhất khi phân bổ giảm giá hoặc chi phí nhập.


### 1 3 Kết quả cần đạt

- Tra được một chiếc máy từ lúc nhập, bán, sửa hoặc bảo hành đến tình trạng hiện tại.
- Phân biệt được hàng cửa hàng sở hữu với máy khách gửi và hàng của bên khác.
- Tồn kho có thể đối chiếu bằng phiếu phát sinh; không sửa trực tiếp số tồn mà mất lịch sử.
- Giá vốn và giá bán của giao dịch cũ không bị thay đổi bởi bảng giá mới.
- Ba người có thể thao tác đồng thời mà không bán trùng máy, thu trùng tiền hoặc xuất vượt tồn.
- Báo cáo phân biệt doanh thu, lợi nhuận, tiền thực thu và công nợ.
- Có thể xuất dữ liệu, sao lưu, phục hồi và chuyển sang hạ tầng khác khi cần.

## 2 Cấu trúc website và ba tài khoản quản trị


### 2 1 Mười một màn hình chính

Số màn hình dưới đây là cách tổ chức giao diện. Mỗi màn hình có thể có tab, biểu mẫu hoặc trang chi tiết. Các thao tác tạo phiếu không cần trở thành mục menu riêng.


| Màn hình | Người dùng | Chức năng |
| --- | --- | --- |
| Tra cứu bảo hành | Khách | Nhập mã hoặc quét QR, xem phạm vi và thời hạn |
| Theo dõi sửa chữa | Khách | Xem tiến độ, báo giá được công bố, ngày hẹn và kết quả |
| Đăng nhập | Quản trị | Đăng nhập, đổi mật khẩu và khôi phục tài khoản |
| Tổng quan | Quản trị | Việc cần xử lý, chỉ số trong kỳ và cảnh báo |
| Kho hàng | Quản trị | Điện thoại, linh kiện, phụ kiện, nhập xuất và kiểm kê |
| Bán hàng | Quản trị | Đơn bán, đặt cọc, giao hàng, đổi trả |
| Sửa chữa | Quản trị | Tiếp nhận, báo giá, kỹ thuật, gửi ngoài và bàn giao |
| Bảo hành | Quản trị | Quyền bảo hành và các lần tiếp nhận xử lý |
| Khách hàng và đối tác | Quản trị | Khách, nhà cung cấp, thợ ngoài, lịch sử liên quan |
| Thu chi và báo cáo | Quản trị | Tiền, công nợ, kho tháng, lời lãi và chốt tháng |
| Cài đặt và tài khoản | Quản trị | Chính sách, ba tài khoản, danh mục, sao lưu và nhật ký |


### 2 2 Nguyên tắc quyền ngang nhau

Cả ba tài khoản được xem giá vốn, lợi nhuận và dữ liệu khách; được tạo và điều chỉnh giao dịch, hoàn tiền, kiểm kê, chốt và mở lại kỳ, xuất dữ liệu và quản lý cài đặt. Không đặt một người làm cấp phê duyệt cao hơn hai người còn lại. Khi nghiệp vụ yêu cầu người duyệt, bất kỳ quản trị viên nào cũng có thể thực hiện; không mặc định bắt buộc một người thứ hai duyệt.

Quyền ngang nhau không có nghĩa sử dụng chung mật khẩu. Mỗi người có danh tính riêng để ghi nhận người thực hiện. Mật khẩu được đặt qua cơ chế kích hoạt hoặc khôi phục; không hiển thị mật khẩu của người khác. Không cho khóa hoặc vô hiệu hóa tài khoản quản trị hoạt động cuối cùng. Tài khoản nghỉ sử dụng có thể bị khóa nhưng lịch sử giao dịch của người đó được giữ.

Các thao tác quan trọng phải ghi nhật ký: sửa giá vốn, giảm giá, hoàn tiền, điều chỉnh tồn, mở lại kỳ, thay đổi bảo hành, xóa thông tin khách và thay đổi tài khoản. Nhật ký thể hiện giá trị trước và sau, thời gian, người thao tác và lý do. Không cho sửa hoặc xóa nhật ký qua giao diện nghiệp vụ thông thường.


### 2 3 Cách sử dụng hằng ngày

Trang tổng quan ưu tiên bốn tác vụ: nhập hàng, bán hàng, nhận máy sửa và nhận bảo hành. Có tìm kiếm nhanh theo mã phiếu, IMEI, tên máy và thông tin liên hệ trong khu quản trị. Kết quả tìm kiếm phải giúp phân biệt nhiều máy hoặc nhiều phiếu của cùng một khách.

Giao diện dùng được trên điện thoại và máy tính; các bảng có bộ lọc, phân trang và xuất dữ liệu theo quyền. Phiếu cần in phải có bố cục rõ ràng, tên TKC Tech, mã phiếu, thời điểm và nội dung cần khách xác nhận.


## 3 Dữ liệu và cách nhận diện thiết bị


### 3 1 Hồ sơ điện thoại

Mỗi chiếc máy có một mã nội bộ bất biến. IMEI và serial là thông tin nhận diện bổ sung, không dùng số điện thoại của khách làm khóa dữ liệu. Với máy hai SIM, lưu được nhiều IMEI trong cùng một hồ sơ. Nếu chưa đọc được IMEI do máy hỏng, vẫn tạo phiếu theo mã nội bộ và bổ sung sau khi kiểm tra.


| Trường | Yêu cầu |
| --- | --- |
| Mã máy | Duy nhất, hệ thống tạo, giữ xuyên suốt vòng đời |
| Thông tin máy | Hãng, model, dung lượng, màu, mới hoặc đã qua sử dụng |
| Nhận diện | IMEI chính, IMEI phụ, serial nếu có; phát hiện trùng |
| Tình trạng | Ngoại hình, pin, chức năng, lỗi đã biết và kết quả kiểm tra |
| Quyền sở hữu | Cửa hàng, khách hoặc bên khác |
| Vị trí | Tại quầy, kho, kỹ thuật, thợ ngoài, nhà cung cấp hoặc khách mượn |
| Nguồn gốc | Phiếu nhập, nhà cung cấp/người bán, ngày nhận |
| Giá trị | Giá nhập, chi phí được phân bổ, chi phí sửa trước bán, giá vốn |
| Tình trạng bán | Chờ kiểm tra, sẵn bán, đã giữ, đã bán, thu hồi hoặc ngừng dùng |
| Hồ sơ liên kết | Đơn bán, phiếu sửa, bảo hành, đổi trả, chuyển vị trí |

Nếu thay bo mạch làm đổi IMEI, lưu IMEI cũ và mới với lý do, thời điểm và phiếu xử lý. Không xóa dấu vết nhận diện cũ. Một chiếc máy quay lại để sửa không được tạo thành một máy khác chỉ vì có thêm phiếu.


### 3 2 Linh kiện và phụ kiện

Mỗi mã hàng cần xác định tên, model tương thích, loại/chất lượng, đơn vị, mức tồn tối thiểu và phương pháp giá vốn. Hai loại màn hình có chất lượng hoặc giá trị khác nhau cần mã riêng. Có thể lưu lô nhập và nguồn hàng để truy lại lô lỗi. Linh kiện có serial riêng có thể theo dõi thêm theo chiếc.

Số tồn được tính từ các phiếu đã xác nhận. Không cho nhập số âm vào số lượng thực nhận hoặc thực xuất. Hàng lỗi, hàng chờ kiểm tra và hàng sẵn dùng được theo dõi riêng. Hàng của khách gửi kèm được ghi trên phiếu tiếp nhận, không tự tạo tồn của cửa hàng.


### 3 3 Khách hàng và đối tác

Khách được cấp mã nội bộ riêng; chỉ thu thập thông tin cần cho giao dịch và liên hệ. Số điện thoại có thể dùng tìm kiếm nhưng không đảm bảo mỗi số chỉ thuộc một người. Chức năng gộp khách trùng cần xem trước các hồ sơ liên quan và có lịch sử thao tác.

Nhà cung cấp và thợ ngoài lưu thông tin liên hệ, điều kiện thanh toán, số dư công nợ và các phiếu liên quan. Một đối tác có thể vừa bán hàng vừa sửa thuê. Tiền ứng trước và tiền đang nợ phải tách để tránh bù trừ nhầm.


### 3 4 Quy tắc chung của phiếu

Mọi phiếu có mã duy nhất, loại phiếu, trạng thái, thời điểm tạo, thời điểm có hiệu lực, người lập và các liên kết. Mã hiển thị như PN000123 hoặc SC000456 là ví dụ; quy tắc chính thức cần ổn định và không tái sử dụng mã đã hủy.

Ngày tạo, ngày nhập kho, ngày giao máy và ngày thu tiền có thể khác nhau. Báo cáo sử dụng đúng loại ngày tương ứng. Phiếu được bổ sung muộn phải giữ cả ngày nghiệp vụ và thời gian nhập hệ thống để kiểm tra; không âm thầm sửa số liệu kỳ đã khóa.


## 4 Khởi tạo và nhập dữ liệu đầu kỳ


### 4 1 Chuẩn bị trước ngày chuyển sang web

1. Chọn một thời điểm bắt đầu rõ ràng, dùng giờ Việt Nam.

2. Kiểm đếm điện thoại theo từng mã/IMEI; đếm linh kiện theo mã và trạng thái.

3. Lập danh sách máy khách đang gửi, máy đang gửi thợ ngoài và các lần bảo hành chưa xong.

4. Đối chiếu tiền mặt, tài khoản ngân hàng, công nợ và tiền cọc.

5. Chuẩn bị bảng dữ liệu đầu kỳ và kiểm tra trùng mã, sai giá, thiếu số lượng.

6. Nhập thử trên dữ liệu thử nghiệm, xem tổng và sửa lỗi trước khi xác nhận.

7. Xác nhận đầu kỳ, lưu bản sao và bắt đầu ghi nhận giao dịch mới.


### 4 2 Quy tắc nhập dữ liệu

Tồn đầu kỳ là dữ liệu mở sổ, không được ghi thành doanh thu hoặc mua hàng mới của tháng. Công nợ đầu kỳ liên kết với đối tác và có diễn giải; không tạo thêm doanh thu chỉ để tạo số nợ. Máy đã bán trước ngày dùng web nhưng còn bảo hành được nhập như hồ sơ bảo hành kế thừa và không tăng tồn kho.

Mỗi lần nhập hàng loạt phải có màn hình xem trước tổng số dòng hợp lệ, dòng trùng và dòng lỗi. Lần nhập lại cùng một tệp phải phát hiện nguy cơ tạo trùng. Tên cột, đơn vị tiền, ngày tháng và định dạng IMEI phải rõ; IMEI cần được giữ như chuỗi để không mất số đầu hoặc đổi sang dạng số khoa học.


### 4 3 Phiếu đang làm dở

Phiếu sửa đang làm được nhập với trạng thái hiện tại, số tiền cọc và chi phí đã có. Linh kiện đã lấy khỏi kho trước ngày chuyển đổi không được trừ thêm lần nữa. Phải phân định rõ số vốn đang nằm trong linh kiện dở dang và số còn nằm trong kho để báo cáo đầu kỳ không cộng trùng.


## 5 Quy trình nhập hàng và làm việc với nhà cung cấp


### 5 1 Từ đặt hàng đến nhập kho

Luồng chuẩn là lập dự kiến nhập, nhận hàng, kiểm tra, xác nhận thực nhập, cập nhật kho và ghi thanh toán. Phiếu nháp hoặc đơn đặt hàng chưa làm tăng tồn. Một đơn có thể nhận nhiều đợt; mỗi đợt ghi số thực nhận, phần thiếu và lịch hẹn còn lại.

Người nhận kiểm tra thông tin hàng, số lượng, IMEI, chất lượng và mức giá. Hàng không đạt chuyển chờ xử lý. Chỉ hàng đạt và đã xác nhận mới có thể đưa vào số sẵn bán hoặc sẵn dùng. Khi xác nhận, hệ thống lưu giá và chi phí đã phân bổ cho từng mặt hàng.


| Thông tin phiếu nhập | Nội dung |
| --- | --- |
| Đối tác và chứng từ | Nhà cung cấp, số chứng từ bên bán, ngày hàng tới |
| Hàng nhận | Mã hàng/máy, số lượng, IMEI, tình trạng, vị trí |
| Giá trị | Đơn giá, giảm giá, vận chuyển và chi phí được phân bổ |
| Công nợ | Tổng phải trả, đã trả, còn nợ và hạn thanh toán |
| Bảo hành đầu vào | Phạm vi, thời hạn, cách liên hệ và bằng chứng liên quan |
| Kiểm nhận | Người kiểm, kết quả, thiếu/lỗi và hướng xử lý |


### 5 2 Tính giá vốn đầu vào

Giá vốn phải phản ánh giá mua sau giảm giá và các chi phí nhập được phân bổ theo quy tắc đã chọn. Cần lưu phương pháp phân bổ để lần sau làm nhất quán. Khi có thuế, cửa hàng xác định với kế toán khoản nào được đưa vào giá vốn; phần mềm phải hỗ trợ cấu hình và không tự giả định mọi thuế đều là chi phí.

Với máy cũ cần sửa trước khi bán, chi phí linh kiện và sửa ngoài có thể gắn vào máy để theo dõi vốn thực tế. Chi phí này không được tính lại thành một khoản chi phí hoạt động khác. Nếu bổ sung chi phí sau khi máy đã bán hoặc sau khi kỳ đã khóa, tạo điều chỉnh có lịch sử và xem tác động tới báo cáo trước khi xác nhận.


### 5 3 Trả hàng và bảo hành nhà cung cấp

Phiếu trả phải liên kết phiếu nhập, ghi số lượng/IMEI, tình trạng, giá trị được chấp nhận và kết quả tài chính. Có thể giảm công nợ, chờ hoàn tiền, nhận tiền hoặc đổi hàng. Không mặc định đã nhận tiền ngay khi gửi hàng trả.

Gửi hàng thuộc cửa hàng đi bảo hành nhà cung cấp thường là thay đổi vị trí và trạng thái, không tự làm mất quyền sở hữu hoặc phát sinh chi phí bằng toàn bộ giá vốn. Khi đối tác quyết định nhận trả, đổi hoặc hoàn tiền mới thực hiện nghiệp vụ tương ứng. Máy của khách được gửi tiếp cho nhà cung cấp vẫn là tài sản khách và cần giữ chuỗi bàn giao.

Các trường hợp cần hỗ trợ gồm giao thiếu, giao nhầm model, sai IMEI, hàng lỗi ngay khi nhận, trả một phần, thay thế một phần, hoàn tiền chậm và tranh chấp giá. Mỗi trường hợp có trạng thái đang xử lý và người phụ trách để không biến mất khỏi danh sách việc cần làm.


## 6 Quy trình bán hàng và đổi trả


### 6 1 Lập đơn và bàn giao

1. Chọn đúng chiếc máy hoặc mã hàng đang có thể bán.

2. Ghi khách hàng, giá bán, giảm giá, phụ kiện đi kèm và chính sách bảo hành.

3. Xác nhận số tiền phải trả, tiền cọc, tiền nhận và khoản còn nợ nếu được chấp nhận.

4. Kiểm tra lại máy, IMEI và nội dung bàn giao với khách.

5. Xác nhận bàn giao để ghi xuất kho, doanh thu và giá vốn theo quy tắc báo cáo.

6. Tạo hồ sơ bảo hành cho sản phẩm được bảo hành và cung cấp phiếu/QR.

Trong báo cáo quản trị bản đầu, đề xuất ghi nhận bán hàng khi hoàn thành bàn giao. Ngày thu tiền được theo dõi độc lập. Quy tắc áp dụng cho chứng từ kế toán chính thức cần thống nhất với người phụ trách kế toán.


### 6 2 Đặt cọc và thanh toán nhiều lần

Đặt cọc có thể giữ một máy cho khách nhưng không tự ghi doanh thu. Số sẵn bán giảm vì đã giữ; tổng hàng thuộc cửa hàng vẫn còn. Đơn giữ hàng có thời hạn xử lý, người phụ trách và lựa chọn gia hạn hoặc giải phóng hàng.

Mỗi lần thu tiền lưu số tiền, thời gian, phương thức, tài khoản/quỹ và tham chiếu. Đơn có thể dùng tiền mặt và chuyển khoản cùng lúc. Chuyển khoản chỉ được xác nhận đã thu sau khi đối chiếu phù hợp; ảnh chụp khách gửi không tự làm hệ thống coi tiền đã vào tài khoản.

Số tiền nhận vượt khoản phải trả cần được xử lý thành khoản hoàn hoặc tiền ứng trước theo xác nhận, không cộng vào doanh thu. Khi dùng tiền cọc thanh toán đơn, chuyển liên kết khoản cọc sang khoản thanh toán, không ghi thêm một lần thu tiền.


### 6 3 Hủy đơn và hàng trả lại

Đơn chưa bàn giao được hủy bằng việc giải phóng giữ hàng và giải quyết tiền cọc theo thỏa thuận. Đơn đã bàn giao sử dụng phiếu trả/đổi liên kết, không đổi trạng thái thành nháp để xóa dấu vết bán hàng.

Phiếu trả ghi từng dòng hàng, số lượng/IMEI, lý do, tình trạng nhận lại, khoản hoàn, khoản bù công nợ và phương thức hoàn. Hàng tốt chỉ sẵn bán lại sau kiểm tra. Hàng hỏng chuyển chờ xử lý và được đánh giá giảm giá trị/chi phí phù hợp. Phần hoàn giá vốn phải dựa vào giao dịch gốc; tổn thất của hàng trả được ghi riêng.


### 6 4 Đổi máy và thu cũ đổi mới

Đổi hàng thương mại cần ghi rõ phần hàng trả, đơn mới và chênh lệch. Đổi máy trong bảo hành dùng quy trình bảo hành để không ghi một khoản doanh thu giả bằng giá máy thay thế. Máy thu hồi được kiểm tra và xác định giá trị phù hợp trước khi đưa vào hàng cửa hàng.

Thu cũ đổi mới gồm giao dịch mua lại máy cũ và bán máy mới. Giá thu máy cũ và giá bán máy mới được lưu riêng. Dòng tiền có thể chỉ là số chênh lệch nhưng doanh thu, giá vốn và tài sản nhận vào phải thể hiện đầy đủ.


### 6 5 Trường hợp phát sinh khác

- Bán theo bộ phải ghi rõ các món trong bộ, giá vốn và cách phân bổ giá/giảm giá.
- Hàng tặng kèm vẫn xuất kho và có giá vốn, không biến mất khỏi thống kê.
- Trả một phần đơn chỉ đảo phần liên quan; các sản phẩm còn lại giữ nguyên lịch sử.
- Nếu có giao hàng, tách đang giao, giao thành công và giao thất bại. Không ghi tiền COD đã thu khi bên giao chưa đối soát.
- Khách đổi số điện thoại chỉ cập nhật liên hệ; các đơn và bảo hành vẫn liên kết với mã khách/máy ban đầu.

## 7 Quy trình tiếp nhận và sửa chữa


### 7 1 Tiếp nhận máy

Phiếu nhận máy là bằng chứng về máy và phụ kiện cửa hàng đang giữ. Người nhận ghi đủ tình trạng ban đầu, lỗi khách mô tả, những chức năng chưa kiểm tra được và hạn hẹn. Chụp ảnh chọn lọc khi có vết nứt, móp, dấu hiệu vào nước hoặc phụ kiện cần đối chiếu; tránh chụp nội dung riêng tư trên máy.


| Nhóm thông tin | Nội dung cần lưu |
| --- | --- |
| Khách và phiếu | Mã khách, liên hệ, mã phiếu, ngày nhận, người nhận |
| Thiết bị | Mã máy, model, IMEI/serial, ngoại hình, khả năng bật máy |
| Bàn giao | SIM/thẻ nhớ/phụ kiện đi kèm, tình trạng và xác nhận |
| Yêu cầu | Lỗi báo, mong muốn của khách, giới hạn công việc |
| Thỏa thuận | Phí kiểm tra nếu có, hẹn trả, cách liên hệ và việc cần khách duyệt |
| Kỹ thuật | Kết quả chẩn đoán, hạng mục đề xuất, người thực hiện |
| Tài chính | Báo giá, cọc, chi phí thực tế, đã thu và còn nợ |
| Kết quả | Cách sửa, kiểm tra sau sửa, ngày giao và bảo hành |

Hạn chế thu thập mật khẩu mở máy. Nếu công việc cần mở khóa hoặc thao tác có nguy cơ mất dữ liệu, ghi nhận sự đồng ý phù hợp và phương án thực hiện; không đưa mật khẩu hoặc nội dung riêng tư vào ghi chú công khai hay phiếu in cho người khác.


### 7 2 Trạng thái và điều kiện chuyển bước


| Trạng thái | Điều kiện hoặc hành động tiếp theo |
| --- | --- |
| Mới tiếp nhận | Đã có máy, hiện trạng và người nhận |
| Đang kiểm tra | Giao người chẩn đoán, ghi kết quả |
| Chờ khách duyệt | Có báo giá và nội dung cần xác nhận |
| Chờ linh kiện | Khách đã đồng ý; ghi món đang thiếu và ngày dự kiến |
| Đang sửa | Có người làm, cập nhật công việc và linh kiện sử dụng |
| Gửi thợ ngoài | Có phiếu bàn giao, nơi giữ, giá dự kiến và ngày hẹn |
| Chờ kiểm tra kết quả | Đã thực hiện sửa, cần thử chức năng |
| Chờ khách nhận | Kết quả đạt, đã có số tiền cuối cùng và thông báo |
| Đã bàn giao | Ghi người nhận lại, thời điểm, tiền/nợ và bảo hành |
| Không sửa hoặc không sửa được | Lưu lý do, chi phí, thỏa thuận và việc trả máy |

Trạng thái kết quả không thay thế trạng thái giữ máy. Phiếu không sửa được nhưng máy chưa trả vẫn phải nằm trong danh sách máy đang giữ.


### 7 3 Báo giá và xác nhận của khách

Báo giá có các hạng mục, giá, thời gian dự kiến và phạm vi bảo hành. Mỗi lần thay đổi tạo phiên bản để biết khách đã đồng ý với mức nào. Nhân viên có thể ghi xác nhận qua điện thoại/Zalo với thời gian và người ghi nhận; việc nhấn sao chép thông báo không được coi là khách đã đồng ý.

Nếu phát sinh thêm lỗi hoặc chi phí, dừng hạng mục vượt phạm vi đã duyệt cho tới khi có xác nhận mới. Nếu khách từ chối, thực hiện phần đã thỏa thuận hoặc trả máy; chỉ thu khoản đã được thỏa thuận hợp lệ.


### 7 4 Linh kiện và chi phí sửa

Linh kiện dự kiến trong báo giá chưa trừ kho. Khi lấy dùng, lập phiếu xuất liên kết phiếu sửa và chốt giá vốn. Có thể giữ linh kiện trước khi thực xuất để tránh người khác dùng mất. Linh kiện chưa dùng được nhập trả sau kiểm tra; linh kiện đã dùng/hỏng được xử lý đúng trạng thái.

Chi phí gồm linh kiện, công trực tiếp được theo dõi, sửa ngoài, vận chuyển và khoản phát sinh liên quan. Không tính lặp tiền công vừa ở phiếu sửa vừa trong chi phí chung. Linh kiện tháo từ máy khách được ghi nhận và trả hoặc xử lý theo thỏa thuận; không tự nhận làm tài sản cửa hàng.


### 7 5 Gửi thợ ngoài và hoàn tất

Phiếu gửi ngoài phải thể hiện máy/phụ kiện giao, người giao nhận, tình trạng, nội dung nhờ sửa, phí, ngày hẹn và ngày nhận về. Việc gửi đi không phải đã bàn giao cho khách và không được đóng phiếu sửa. Đối chiếu máy và kết quả khi nhận lại, sau đó mới chuyển sang bước kiểm tra/bàn giao.

Khi trả khách, lưu kiểm tra sau sửa, số tiền chốt, khoản đã thu/còn nợ và xác nhận bàn giao. Đề xuất ghi nhận doanh thu quản trị tại thời điểm dịch vụ được nghiệm thu/bàn giao theo thỏa thuận. Máy đã sửa xong nhưng chưa được nghiệm thu giữ ở danh sách dở dang hoặc chờ nhận theo quy tắc đã chọn; ngày thu tiền vẫn riêng.

Nếu sửa không thành công, phần linh kiện/chi phí đã tiêu hao vẫn phải xử lý, không hoàn ngược mọi thứ như chưa có công việc. Máy bị mất, hư hại thêm hoặc phát sinh tranh chấp tạo hồ sơ sự cố để theo dõi xử lý và khoản bồi hoàn nếu có. Không tự thu phí lưu kho hoặc tự thanh lý máy khách bỏ lâu khi chưa có căn cứ phù hợp.


## 8 Quyền bảo hành và từng lần xử lý bảo hành


### 8 1 Phân biệt ba lớp thông tin

Hệ thống lưu riêng chính sách bảo hành, quyền bảo hành của từng giao dịch và từng lần khách yêu cầu xử lý. Chính sách là mẫu áp dụng; quyền bảo hành là cam kết cụ thể với sản phẩm/hạng mục đã giao; lần tiếp nhận là hồ sơ công việc phát sinh khi khách quay lại.

Thay đổi mẫu chính sách chỉ áp dụng cho giao dịch mới, trừ khi có quyết định điều chỉnh hợp lệ được lưu lại. Không được làm ngày hết hạn của các phiếu cũ thay đổi âm thầm khi sửa cài đặt chung.


| Loại hồ sơ | Nội dung |
| --- | --- |
| Chính sách | Tên, phiên bản, nhóm hàng, phạm vi, thời hạn, cách thực hiện, điều kiện áp dụng |
| Quyền bảo hành | Máy/hạng mục, giao dịch gốc, ngày bắt đầu, thời hạn, các lần điều chỉnh, ngày hết hạn hiện tại |
| Lần tiếp nhận | Lỗi phản ánh, thời điểm tiếp nhận, kết quả kiểm tra, cách xử lý, chi phí, hẹn trả và kết quả |


### 8 2 Các loại bảo hành cần hỗ trợ


| Loại | Nội dung cần xác định trước khi dùng |
| --- | --- |
| Máy mới bán ra | Sản phẩm/bộ phận nào được bảo hành, đơn vị thực hiện, cách tiếp nhận |
| Máy cũ bán ra | Tình trạng đã công bố, phạm vi cam kết, từng bộ phận và thời hạn |
| Linh kiện thay cho khách | Loại linh kiện, serial/lô nếu có, lỗi thuộc phạm vi và thời hạn |
| Công sửa chữa | Hạng mục đã làm, lỗi liên quan và cách xác định công việc bảo hành |
| Phụ kiện bán lẻ | Mặt hàng có bảo hành, cách nhận diện và điều kiện |
| Bảo hành đầu vào | Quyền cửa hàng đối với nhà cung cấp; độc lập với cam kết cho khách |

Ví dụ minh họa: cùng một máy có thể có bảo hành màn hình và pin với hai thời hạn khác nhau. Các thời hạn 1, 3, 6 hoặc 12 tháng chỉ được dùng sau khi TKC Tech xác nhận chính sách; tài liệu không mặc định một con số cho tất cả sản phẩm.


### 8 3 Hồ sơ quyền bảo hành

- Mã bảo hành, mã tra cứu khó đoán và liên kết tới máy/hạng mục.
- Đơn bán hoặc phiếu sửa gốc; chính sách và phiên bản đã áp dụng.
- Ngày bắt đầu, thời lượng, ngày hết hạn gốc và ngày hết hạn hiện tại.
- Lịch sử thời gian thực hiện bảo hành, gia hạn, thay linh kiện hoặc đổi máy.
- Nội dung được bảo hành, điều kiện, hình thức tiếp nhận và thông tin khách cần biết.
- Trạng thái còn hiệu lực, hết hạn, được thay thế bởi hồ sơ mới hoặc kết thúc có lý do.
Ngày hết hạn cần hiển thị rõ đến ngày nào theo giờ Việt Nam. Nếu dùng thời hạn theo tháng, phải có quy tắc cho ngày cuối tháng và năm nhuận. Hệ thống lưu ngày thực tế để khách không phải tự tính. Thời lượng và quy tắc làm tròn ngày cần được kiểm tra bằng dữ liệu mẫu trước khi phát hành.


### 8 4 Quy trình một lần tiếp nhận

1. Tra giao dịch và xác minh máy/hạng mục; khi mất phiếu, tìm bằng dữ liệu nội bộ và bằng chứng phù hợp.

2. Ghi thời điểm khách yêu cầu, thời điểm nhận máy, lỗi báo, hiện trạng và phụ kiện.

3. Kiểm tra hạn và phạm vi; đánh dấu đang kiểm tra nếu chưa đủ căn cứ.

4. Thông báo kết luận và phương án. Phần có phí ngoài bảo hành cần được đồng ý riêng.

5. Thực hiện sửa, thay linh kiện, gửi ngoài, đổi máy hoặc hoàn tiền theo phương án.

6. Ghi xuất nhập kho, chi phí, trách nhiệm đối tác và các khoản bồi hoàn liên quan.

7. Kiểm tra kết quả, bàn giao, cập nhật thời hạn, cung cấp phiếu và đóng lần xử lý.

Đề xuất các trạng thái công việc là mới tiếp nhận, đang kiểm tra, chờ phương án, đang xử lý, gửi đối tác, chờ kiểm tra kết quả, chờ trả và đã hoàn tất. Kết luận không thuộc phạm vi bảo hành vẫn là một kết quả có lý do, không được xóa hồ sơ tiếp nhận.


### 8 5 Quy tắc thời hạn và phương án khắc phục

Điều 30 Luật Bảo vệ quyền lợi người tiêu dùng quy định thời gian thực hiện bảo hành không tính vào thời hạn; thay linh kiện hoặc đổi sản phẩm mới làm tính lại thời hạn tương ứng. Nếu không khắc phục được trong thời gian thực hiện bảo hành, hoặc bảo hành từ ba lần trở lên trong thời hạn mà vẫn còn lỗi, cần xử lý đổi hoặc thu hồi hoàn tiền theo quy định. Cửa hàng chịu chi phí sửa và vận chuyển; việc thuê bên khác thực hiện không loại trừ trách nhiệm. Nguồn [1].

Phần mềm phải ghi được thời gian thực hiện, số lần xử lý, linh kiện/sản phẩm thay thế và căn cứ tính ngày mới. Khi cần sản phẩm dùng tạm hoặc cách giải quyết khác trong lúc chờ, lưu phương án đã thỏa thuận. Chính sách triển khai cụ thể phải được rà soát với giao dịch thực tế và quy định áp dụng, không cấu hình điều khoản loại bỏ quyền bắt buộc của khách.

Yêu cầu được tiếp nhận trong hạn không bị tự chuyển thành có phí chỉ vì quá trình kiểm tra kéo dài qua ngày hết hạn. Với thông tin ngày yêu cầu và ngày giao máy khác nhau, nhân viên xem bằng chứng và đưa ra kết luận có ghi nhận, thay vì chỉ dựa vào đồng hồ hệ thống.


### 8 6 Chi phí bảo hành và kho

Lượt bảo hành miễn phí có thể có doanh thu bằng không nhưng vẫn có giá vốn linh kiện, tiền công trực tiếp, sửa ngoài và vận chuyển. Mỗi khoản gắn với lần xử lý và máy gốc để theo dõi chi phí theo kỳ cũng như tổng chi phí suốt vòng đời máy.

Máy khách mang tới bảo hành là tài sản khách. Chỉ khi có giao dịch thu hồi/chuyển quyền sở hữu phù hợp mới ghi vào hàng cửa hàng. Khi đổi máy, máy mới được xuất đúng mục đích và máy nhận lại được kiểm tra, định giá; không tự nhập máy lỗi với giá vốn đầy đủ của máy mới.

Khoản nhà cung cấp/thợ ngoài bồi hoàn được phân biệt thành đã xác nhận, còn phải thu và đã nhận. Chỉ khi có căn cứ phù hợp mới ghi nhận giảm chi phí hoặc khoản thu liên quan theo quy tắc kế toán được chọn; không làm giảm chi phí ngay khi mới gửi yêu cầu.


### 8 7 Tình huống đặc biệt của bảo hành


| Tình huống | Xử lý yêu cầu |
| --- | --- |
| Một máy có nhiều hạn bảo hành | Đánh giá đúng bộ phận/hạng mục đang có vấn đề |
| Khách mất phiếu hoặc QR | Tìm giao dịch và xác minh, không chỉ dựa vào việc có tờ giấy |
| Đến sát ngày hết hạn | Lưu thời điểm yêu cầu và nhận máy, không từ chối tự động theo ngày xử lý |
| Vừa có lỗi bảo hành vừa có lỗi khác | Tách hạng mục miễn phí và có phí, ghi đồng ý của khách |
| Lỗi tái diễn | Liên kết lỗi trước, đếm lượt và cảnh báo người xử lý |
| Không tái hiện được lỗi | Ghi phương pháp kiểm tra, kết quả và hướng theo dõi |
| Không xác định được điều kiện | Giữ trạng thái kiểm tra; không tự kết luận loại trừ |
| Thay linh kiện hoặc đổi máy | Lưu nhận diện cũ/mới và tính thời hạn tương ứng |
| Khách muốn hoàn tiền | Lập hồ sơ phương án, thu hồi nếu có và ghi nghĩa vụ hoàn/tiền đã hoàn |
| Gửi hãng hoặc nhà cung cấp | Theo dõi bàn giao, ngày hẹn và trách nhiệm của TKC Tech |
| Khách bán máy cho người khác | Xử lý theo chính sách áp dụng; bảo vệ thông tin chủ cũ |
| Máy đang có tranh chấp | Khóa việc xóa dữ liệu liên quan và lưu chứng cứ cần thiết |


## 9 Quản lý tồn kho và phương pháp giá vốn


### 9 1 Ba góc nhìn về tồn

Tồn sở hữu cho biết cửa hàng có bao nhiêu hàng dù hàng đang ở đâu. Tồn tại địa điểm cho biết đang giữ bao nhiêu hàng vật lý, có thể bao gồm tài sản khách. Tồn khả dụng cho biết số hàng tốt chưa bị giữ và có thể bán/dùng ngay. Ba con số này không được trộn lẫn.

Đề xuất công thức cho hàng tốt: số khả dụng bằng số hàng tốt tại vị trí được phép sử dụng trừ số đã giữ. Hàng gửi bên ngoài hoặc chờ kiểm tra chỉ trở thành khả dụng sau khi hoàn thành bước tương ứng. Số giữ không được vượt số có thể phân bổ.


### 9 2 Các loại biến động


| Biến động | Ảnh hưởng chính | Phiếu liên kết |
| --- | --- | --- |
| Nhập mua đã nhận | Tăng hàng sở hữu và vị trí nhận | Phiếu nhập |
| Khách trả hàng đã nhận | Tăng hàng cửa hàng theo tình trạng | Phiếu trả và đơn gốc |
| Trả linh kiện chưa dùng | Tăng lại kho phù hợp | Phiếu trả từ công việc |
| Xuất bán đã bàn giao | Giảm hàng sở hữu | Đơn bán |
| Xuất dùng sửa có phí | Giảm kho linh kiện, chuyển chi phí vào công việc | Phiếu sửa |
| Xuất dùng bảo hành | Giảm kho, ghi chi phí bảo hành theo quy tắc | Lần bảo hành |
| Trả nhà cung cấp đã chấp nhận | Giảm hàng, điều chỉnh quyền thu/nợ | Phiếu trả nhà cung cấp |
| Chuyển vị trí | Giảm nơi đi, tăng nơi đến; tổng sở hữu không đổi | Phiếu chuyển |
| Gửi bảo hành đầu vào | Theo dõi nơi giữ, chưa tự giảm tổng sở hữu | Phiếu gửi đối tác |
| Hỏng hoặc mất được duyệt | Giảm/điều chỉnh giá trị theo kết luận | Phiếu xử lý tổn thất |
| Chênh lệch kiểm kê | Điều chỉnh có lý do và căn cứ | Biên bản kiểm kê |

Với linh kiện đã xuất vào phiếu sửa dở dang, giá trị không còn ở kho linh kiện nhưng được theo dõi trong chi phí dở dang. Khi hoàn tất, hủy hoặc sửa thất bại, phải phân loại đúng phần này trước khi đóng phiếu.


### 9 3 Giá vốn theo từng máy

Mỗi chiếc máy mang giá vốn riêng. Máy cùng model nhưng giá nhập khác nhau vẫn cho kết quả lời lãi khác nhau. Giá vốn gồm các thành phần được chấp nhận theo cấu hình cửa hàng. Khi bán, lưu một bản chốt giá vốn trên giao dịch; thay đổi giá bán tham khảo hoặc nhập máy mới không làm đổi bản chốt đó.


### 9 4 Giá vốn linh kiện bình quân

Phương án đề xuất cho các linh kiện cùng mã là bình quân sau mỗi lần nhập. Ví dụ đang có 10 viên pin với tổng vốn 1.000.000 đồng, nhập thêm 10 viên với tổng vốn 1.200.000 đồng thì giá bình quân mới là 110.000 đồng/viên. Xuất 3 viên sau lần nhập này ghi giá vốn 330.000 đồng.

Các lần xuất trước đó giữ nguyên giá vốn. Nhập trả linh kiện phải tham chiếu lần xuất gốc và có quy tắc phục hồi giá trị để không làm sai tổng vốn. Trường hợp điều chỉnh ngược ngày vào một kỳ còn mở cần tính lại có kiểm soát; kỳ đã khóa xử lý bằng cơ chế điều chỉnh, không âm thầm chạy lại lịch sử.


### 9 5 Kiểm kê

Phiếu kiểm kê ghi thời điểm, phạm vi, số hệ thống, số đếm thực tế, chênh lệch, lý do và người xác nhận. Nếu vẫn phát sinh giao dịch trong lúc đếm, phải có mốc đối chiếu và điều chỉnh các chuyển động sau mốc. Với cửa hàng nhỏ, có thể chọn kiểm kê ngoài giờ và tạm dừng ghi giao dịch trong thời gian đếm.

Chênh lệch không được tự chuyển thành nhập mua hoặc bán hàng. Hàng tìm thấy, mất, hỏng và nhầm mã được xử lý bằng loại điều chỉnh phù hợp. Sau khi duyệt, hệ thống tạo phiếu biến động và lưu số trước/sau; người kiểm kê không sửa trực tiếp cột tổng tồn.


## 10 Thu chi thanh toán và công nợ


### 10 1 Các sổ theo dõi


| Sổ | Mục đích |
| --- | --- |
| Tiền mặt | Số dư đầu, từng khoản thu chi, số dư cuối và đối chiếu thực tế |
| Ngân hàng | Các giao dịch thực nhận/thực chi theo tài khoản |
| Phải thu khách | Số phải thu của đơn/dịch vụ đã phát sinh và số đã thanh toán |
| Phải trả đối tác | Nợ nhà cung cấp, thợ ngoài và các khoản được chấp nhận |
| Cọc và ứng trước | Khách cọc, tiền trả trước cho đối tác, khoản chưa phân bổ |
| Hoàn tiền và bồi hoàn | Nghĩa vụ đã xác nhận, đã chi/nhận và phần còn lại |

Mỗi khoản thu hoặc chi có ngày, số tiền, phương thức, đối tượng, nội dung và chứng từ tham chiếu. Các khoản chưa xác nhận không được cộng vào số tiền thực có. Có thể phân bổ một lần thu cho nhiều đơn và một đơn được thanh toán nhiều lần; tổng phân bổ phải bằng số đã dùng, phần chưa dùng được theo dõi riêng.


### 10 2 Phân biệt tiền và lợi nhuận

Thu tiền nợ cũ làm tăng tiền và giảm công nợ, không tạo lại doanh thu. Trả nợ nhà cung cấp làm giảm tiền và giảm phải trả, không tự tạo thêm giá vốn hàng bán. Tiền khách cọc là khoản ứng trước cho đến khi được xử lý. Chuyển giữa quỹ và ngân hàng của cửa hàng không tạo doanh thu/chi phí.

Tiền chủ góp, rút hoặc vay/trả nợ được phân loại riêng theo thực tế. Không coi mọi khoản tiền ra là chi phí hoạt động. Các khoản thuế phải tách theo cách kế toán áp dụng; báo cáo quản trị không tự thay thế kê khai và hóa đơn điện tử.


### 10 3 Lãi gộp và lợi nhuận quản trị

Doanh thu thuần quản trị là doanh thu được ghi nhận sau giảm giá, điều chỉnh và hàng trả. Giá vốn bán máy/phụ kiện lấy từ giao dịch xuất; chi phí trực tiếp sửa chữa lấy từ công việc được ghi nhận trong kỳ theo quy tắc đã chốt.

Lãi gộp bằng doanh thu thuần trừ giá vốn hàng bán và chi phí trực tiếp của dịch vụ tương ứng. Lợi nhuận quản trị trước thuế bằng lãi gộp trừ chi phí bảo hành, chi phí hoạt động và các tổn thất liên quan, cộng các khoản thu/điều chỉnh được phân loại phù hợp. Chi phí phải có nhóm rõ để không bị trừ hai lần.

Chi phí bảo hành tháng sau được ghi trong kỳ phát sinh theo quy tắc áp dụng và liên kết về máy gốc. Báo cáo theo kỳ và báo cáo hiệu quả suốt vòng đời máy là hai góc nhìn khác nhau, không được âm thầm sửa lại tháng đã khóa chỉ để hiển thị chi phí mới.


### 10 4 Ví dụ đối chiếu

Nhập 10 máy với giá vốn 5.000.000 đồng/chiếc, bán và bàn giao 3 máy với giá 6.000.000 đồng/chiếc. Giả sử chưa có chi phí khác và điều chỉnh, doanh thu là 18.000.000 đồng, giá vốn đã bán 15.000.000 đồng, lãi gộp 3.000.000 đồng và hàng còn lại 7 chiếc có vốn 35.000.000 đồng.

Nếu khách mới trả 12.000.000 đồng, phải thu còn 6.000.000 đồng. Nếu cửa hàng chưa trả đủ tiền nhập, khoản phải trả nhà cung cấp còn được theo dõi riêng. Ví dụ này không giả định số tiền trong quỹ bằng lợi nhuận và không bao gồm cách tính thuế cụ thể.

Một phiếu sửa thu 800.000 đồng, dùng linh kiện vốn 350.000 đồng và sửa ngoài 150.000 đồng có lãi gộp minh họa 300.000 đồng trước các chi phí khác. Nếu phần sửa ngoài đã nằm trong nhóm chi phí trực tiếp, không tiếp tục trừ nó lần nữa ở chi phí hoạt động chung.


## 11 Báo cáo kho hằng tháng


### 11 1 Bộ lọc và nguyên tắc kỳ

Báo cáo chọn tháng/năm hoặc khoảng ngày, theo giờ Việt Nam, và lọc nhóm hàng, model, mã linh kiện, IMEI, vị trí, tình trạng, đối tác. Có chế độ xem tổng sở hữu toàn cửa hàng và xem từng địa điểm; tiêu đề báo cáo phải ghi rõ phạm vi.

Tồn đầu tháng lấy từ số đã xác định ở cuối tháng trước. Biến động sử dụng ngày nghiệp vụ có hiệu lực; phiếu nháp không tính. Báo cáo chưa chốt ghi trạng thái đang cập nhật. Báo cáo đã chốt có mã phiên bản và thời điểm để ba người cùng đối chiếu một bộ số.


### 11 2 Bảng nhập xuất tồn

Mỗi dòng thể hiện một mã hàng hoặc một chiếc máy tùy chế độ xem. Các cột tối thiểu như sau.


| Nhóm cột | Các số liệu |
| --- | --- |
| Nhận diện | Mã hàng/máy, tên, nhóm, đơn vị, IMEI khi áp dụng |
| Tồn đầu | Số lượng và giá trị vốn đầu kỳ |
| Nhập mua | Số lượng và giá trị thực nhận |
| Nhập khác | Khách trả, linh kiện trả từ công việc, các nhập hợp lệ khác |
| Xuất bán | Số lượng và giá vốn đã bàn giao |
| Xuất sửa có phí | Linh kiện dùng vào phiếu sửa |
| Xuất bảo hành | Linh kiện/máy phục vụ bảo hành |
| Xuất trả | Hàng trả nhà cung cấp |
| Xuất khác | Hỏng, mất, tặng hoặc mục đích được ghi nhận |
| Điều chỉnh | Số lượng và giá trị tăng/giảm do kiểm kê hoặc điều chỉnh hợp lệ |
| Tồn cuối | Số lượng và giá trị vốn cuối kỳ |
| Khả dụng | Số sẵn bán/dùng, số đã giữ, số lỗi/chờ kiểm tra |

Tồn cuối bằng tồn đầu cộng các nhập tăng sở hữu, trừ các xuất giảm sở hữu và cộng/trừ điều chỉnh. Với báo cáo kho linh kiện, xuất vào công việc làm giảm tồn linh kiện; phần chi phí dở dang nằm ở báo cáo riêng. Chuyển nội bộ có thể hiện cột vào/ra theo vị trí nhưng phải triệt tiêu khi xem toàn cửa hàng.

Giá trị tồn được tính theo giá vốn, không theo giá bán dự kiến. Không cộng số lượng chiếc máy, viên pin và bộ cáp thành một chỉ số tổng số lượng có ý nghĩa kinh doanh; báo cáo tổng hợp theo nhóm và đơn vị phù hợp, còn tổng giá trị tiền có thể cộng.


### 11 3 Các bảng bổ sung của báo cáo tháng


| Bảng | Nội dung và mục đích |
| --- | --- |
| Chi tiết từng IMEI | Nguồn, vốn, ngày nhập, số ngày tồn, trạng thái, vị trí, đơn bán nếu có |
| Hàng tồn lâu | Nhóm tuổi tồn như 0 đến 30, 31 đến 60, 61 đến 90 và trên 90 ngày; ngưỡng cấu hình |
| Sắp hết hàng | Tồn khả dụng so với mức tối thiểu, hàng đang đặt và dự kiến nhận |
| Hàng lỗi hoặc chờ xử lý | Số lượng, vốn, nguyên nhân, người phụ trách, thời gian chờ |
| Hàng gửi bên ngoài | Đối tác, mã/IMEI, ngày giao, ngày hẹn, số ngày quá hẹn |
| Kiểm kê | Số sổ, số thực tế, chênh lệch, giá trị, lý do và phiếu điều chỉnh |
| Chất lượng nhà cung cấp | Lượng nhập, lỗi phát hiện, trả hàng, bảo hành đầu vào và bồi hoàn |
| Chi phí dở dang | Linh kiện và chi phí đã gắn vào các công việc chưa được ghi nhận hoàn tất |
| Máy khách đang giữ | Máy, phụ kiện, vị trí, ngày nhận, hẹn trả; không cộng vào giá trị tài sản cửa hàng |


### 11 4 Ví dụ bảng lượng linh kiện

Giả sử một mã pin có tồn đầu 20 viên, nhập mua 30 viên, bán lẻ 5 viên, dùng sửa có phí 12 viên và dùng bảo hành 3 viên. Không có phát sinh khác thì tồn cuối là 30 viên. Nếu kiểm kê chỉ có 29 viên, hệ thống phải hiển thị chênh lệch 1 viên và lập hồ sơ kiểm tra; không tự sửa tồn thành 29 mà không có lý do.

Mọi tổng số cần mở được danh sách phiếu tạo nên số đó. Người dùng có thể đi từ tổng xuất bảo hành trong tháng tới từng lần bảo hành và phiếu xuất linh kiện tương ứng. Xuất Excel/CSV phải giữ đơn vị, bộ lọc, kỳ và thời điểm xuất để người đọc không nhầm phiên bản.


## 12 Báo cáo bán hàng sửa chữa bảo hành và tài chính


### 12 1 Tổng quan điều hành

Trang tổng quan hiển thị doanh thu, lãi gộp, lợi nhuận quản trị, tiền đã thu, nợ khách và giá trị tồn trong kỳ đã chọn. Mỗi chỉ số có định nghĩa và phạm vi để tránh hiểu tiền thu hôm nay là doanh thu hôm nay. Các ô việc cần làm gồm máy chờ duyệt giá, quá hẹn, chờ khách nhận, hàng sắp hết và khoản nợ tới hạn.


### 12 2 Báo cáo bán hàng


| Chỉ tiêu | Cách hiểu |
| --- | --- |
| Số đơn và số máy bán | Đơn/máy đã đạt mốc ghi nhận; tách phần trả lại |
| Doanh thu trước điều chỉnh | Giá trị bán theo các giao dịch được ghi nhận |
| Giảm giá và trả hàng | Hiển thị riêng để giải thích doanh thu thuần |
| Doanh thu thuần | Doanh thu sau các điều chỉnh tương ứng |
| Giá vốn và lãi gộp | Dựa trên vốn chốt ở giao dịch, không dùng giá nhập hiện tại |
| Tỷ suất lãi gộp | Lãi gộp chia doanh thu thuần; doanh thu bằng không thì để không áp dụng |
| Phân tích | Theo model, nhóm hàng, nguồn hàng, người lập và khoảng thời gian |
| Đơn dưới giá vốn | Danh sách và lý do, phục vụ kiểm tra |


### 12 3 Báo cáo sửa chữa

Theo dõi số máy nhận mới, số đang làm, đã bàn giao, khách từ chối, không sửa được, quá hẹn và chờ nhận lâu. Báo cáo tài chính tách doanh thu sửa, giá vốn linh kiện, công trực tiếp, chi phí thợ ngoài, chi phí khác và lãi gộp. Xem được thời gian xử lý trung bình, số việc theo người thực hiện và kết quả gửi ngoài.

Mẫu số của tỷ lệ phải được ghi rõ. Ví dụ tỷ lệ sửa thành công theo các phiếu đã kết thúc trong kỳ khác với tỷ lệ của nhóm máy tiếp nhận trong kỳ; không trộn hai nhóm này. Phiếu chỉ được bàn giao sau ngày cuối tháng không tự chuyển vào doanh thu tháng trước vì đã thu cọc.


### 12 4 Báo cáo bảo hành

Báo cáo gồm số quyền bảo hành đang hiệu lực, số sắp hết hạn, số lượt tiếp nhận, số thiết bị có phát sinh, lượt đang xử lý, lượt quá hẹn, lỗi tái diễn, linh kiện thay, máy đổi, hoàn tiền và chi phí. Phân tích theo model, linh kiện, nhà cung cấp và người xử lý để tìm nhóm hàng có vấn đề.

Số lượt bảo hành và số máy bảo hành phải tách vì một máy có thể quay lại nhiều lần. Khi tính tỷ lệ phát sinh bảo hành, phải xác định nhóm máy bán nào, khoảng thời gian quan sát và mẫu số. Tổng chi phí theo máy bao gồm các kỳ trước để đánh giá vòng đời; chi phí theo tháng chỉ lấy khoản thuộc kỳ đó.


### 12 5 Báo cáo thu chi và công nợ

Thu chi thể hiện số dư đầu, dòng tiền trong kỳ và số dư cuối theo từng quỹ/tài khoản. Có danh sách chưa đối soát, khoản thu chi chưa gắn giao dịch, tiền cọc chưa sử dụng và hoàn tiền chưa thực hiện. Bảng công nợ ghi số dư đầu, phát sinh tăng/giảm, đã thanh toán và số dư cuối theo đối tượng, kèm ngày đến hạn.

Các khoản nợ quá hạn có thể chia nhóm 1 đến 30, 31 đến 60 và trên 60 ngày; ngưỡng được cấu hình. Nhóm tuổi nợ tính từ ngày đến hạn, không mặc định từ ngày tạo khách. Một đối tác vừa mua vừa bán vẫn cần nhìn riêng phải thu và phải trả trước khi quyết định bù trừ.


### 12 6 Bảng kết quả kinh doanh tháng


| Dòng báo cáo | Thành phần |
| --- | --- |
| Doanh thu thuần | Máy, phụ kiện, sửa chữa sau giảm giá/trả hàng |
| Giá vốn và chi phí trực tiếp | Máy/phụ kiện bán, linh kiện sửa, công trực tiếp, thợ ngoài |
| Lãi gộp | Doanh thu thuần trừ nhóm vốn và chi phí trực tiếp |
| Chi phí bảo hành | Linh kiện, đổi máy theo cách xử lý giá trị, sửa ngoài, vận chuyển |
| Chi phí hoạt động | Thuê mặt bằng, điện, mạng, lương chưa phân bổ vào việc, các chi phí được ghi nhận |
| Tổn thất và điều chỉnh khác | Hàng mất/hỏng, điều chỉnh có căn cứ, thu bồi hoàn được ghi nhận |
| Lợi nhuận quản trị trước thuế | Kết quả sau các nhóm trên, ghi rõ khoản còn ước tính nếu có |

Chi phí chưa có đủ căn cứ hoặc chưa xác định số tiền phải được liệt kê để người đọc biết báo cáo còn thiếu gì. Cửa hàng chốt cách ghi nhận và phân bổ chi phí cùng kế toán; phần mềm không tự đoán số tiền để làm báo cáo trông hoàn chỉnh.


## 13 Chốt ngày và chốt tháng


### 13 1 Đối chiếu cuối ngày

Cuối ngày, kiểm tra đơn đã giao nhưng thiếu thanh toán hoặc công nợ, các khoản chuyển khoản chưa đối chiếu, tiền mặt thực tế và phiếu sửa/bảo hành cần bàn giao cho ca sau. Ghi nhận việc còn dang dở, hẹn khách và vị trí máy để ba người không hiểu nhầm trách nhiệm.

Đối chiếu ngày không bắt buộc khóa mọi hoạt động. Hệ thống cần hỗ trợ ghi mốc kiểm tra và chênh lệch; sai lệch tiền được điều tra, không tự tạo khoản doanh thu để cân quỹ.


### 13 2 Các bước chốt tháng

1. Chọn tháng, kiểm tra toàn bộ phiếu nháp và các chứng từ có ngày thuộc tháng.

2. Đối chiếu nhập xuất, đơn trả, hàng gửi đối tác và các biến động chưa đủ liên kết.

3. Kiểm kê vật lý, giải thích và duyệt điều chỉnh.

4. Đối chiếu tiền mặt, ngân hàng, cọc, ứng trước, phải thu và phải trả.

5. Kiểm tra giá vốn, chi phí sửa dở dang, bảo hành, chi phí hoạt động và khoản còn thiếu.

6. Xem thử bộ báo cáo tháng, kiểm tra các tổng và danh sách ngoại lệ.

7. Một quản trị viên xác nhận chốt, lưu người/thời điểm và khóa ghi thay đổi vào kỳ.

8. Xuất bộ báo cáo, sao lưu và dùng số cuối kỳ làm đầu kỳ tiếp theo.


### 13 3 Điều kiện và ngoại lệ

Chốt tháng không ép các phiếu đang sửa phải hoàn tất. Máy đang giữ, công nợ và phần dở dang được chuyển tiếp có đối chiếu. Nếu tồn âm, giá vốn thiếu hoặc mất liên kết quan trọng thì phải sửa trước khi chốt; các khoản đang chờ xác định cần được xử lý hoặc ghi nhận rõ theo quy tắc đã duyệt.

Cả ba quản trị viên đều có thể chốt hoặc mở lại kỳ. Mở lại phải ghi lý do, người thực hiện và tạo phiên bản báo cáo mới. Bản cũ được lưu để đối chiếu. Nếu sửa nghiệp vụ của tháng trước ảnh hưởng số dư đầu các tháng sau, hệ thống phải tính và hiển thị các kỳ bị ảnh hưởng trước khi chốt lại.


### 13 4 Bộ báo cáo lưu mỗi tháng

- Bảng nhập xuất tồn theo số lượng và giá trị, chi tiết IMEI khi cần.
- Kết quả kiểm kê và danh sách điều chỉnh.
- Báo cáo bán hàng, sửa chữa và chi phí bảo hành.
- Bảng thu chi từng quỹ/tài khoản và công nợ đối tác.
- Kết quả kinh doanh quản trị và danh sách việc/chứng từ còn chuyển tiếp.
- Thông tin người chốt, thời điểm, phiên bản và bản sao lưu liên quan.

## 14 Tra cứu của khách và thông báo tiết kiệm chi phí


### 14 1 Tra cứu bằng mã hoặc QR

Khách nhận mã/QR trên phiếu hoặc đường dẫn cửa hàng gửi. Mã tra cứu phải khó đoán và khác với số phiếu tăng dần nội bộ. Chỉ có IMEI hoặc số điện thoại không được đủ để xem toàn bộ lịch sử riêng tư của khách. Với thông tin nhạy cảm hơn, có thể yêu cầu xác minh bổ sung theo thiết kế được kiểm thử.

Trang khách hiển thị tên TKC Tech, thiết bị ở mức cần thiết, hạng mục bảo hành, ngày hiệu lực/hết hạn, chính sách áp dụng, tiến độ đang xử lý và thông tin liên hệ. Giá vốn, tiền lời, nhận xét nội bộ, công nợ đối tác và hồ sơ khách khác không được gửi xuống trình duyệt khách.

Nếu mất hoặc lộ mã, nhân viên có thể cấp lại mã và thu hồi mã cũ sau xác minh. Không tìm thấy phiếu thì hướng dẫn liên hệ cửa hàng; thông báo không tiết lộ một số điện thoại/IMEI có tồn tại trong dữ liệu hay không. Phiếu hết hạn có thể hiển thị trạng thái phù hợp trong thời gian lưu hồ sơ, không biến thành lỗi hệ thống.


### 14 2 Phương án thông báo đã chọn

Website không tự gửi SMS hoặc Zalo trả phí trong bản đầu. Khi có sự kiện, hệ thống tạo nội dung cho nhân viên đọc và sao chép. Nhân viên mở Zalo, chọn đúng khách, gửi thủ công rồi đánh dấu đã liên hệ. Việc sao chép không chứng minh tin đã gửi, khách đã nhận hoặc khách đã đồng ý.

Luồng khi sửa xong: chuyển chờ khách nhận, xem nội dung gợi ý, sao chép, gửi Zalo, ghi đã liên hệ, chờ khách tới, bàn giao và hoàn tất phiếu. Nếu không liên hệ được, ghi lần thử, kênh, kết quả và ngày cần liên hệ lại.


| Sự kiện | Nội dung cần có |
| --- | --- |
| Đã nhận máy | Tên cửa hàng, mã phiếu, ngày hẹn dự kiến, link tra cứu |
| Cần duyệt báo giá | Mã phiếu, hạng mục, tổng giá, cách phản hồi |
| Thay đổi hẹn | Mã phiếu, hẹn mới, thông tin giải thích phù hợp |
| Sửa hoặc bảo hành xong | Mã phiếu, mời nhận máy, giờ làm việc và link |
| Cần bổ sung thông tin | Mã phiếu, thông tin cần xác nhận, kênh liên hệ |

Mẫu thông báo hoàn tất: TKC Tech thông báo phiếu sửa [Mã phiếu] đã hoàn tất. Anh chị có thể đến nhận máy trong [Giờ làm việc]. Tra cứu tại [Đường dẫn]. Cảm ơn anh chị.

Mẫu xin duyệt: TKC Tech gửi báo giá cho phiếu [Mã phiếu], gồm [Hạng mục], tổng [Số tiền]. Anh chị vui lòng xác nhận trước khi cửa hàng thực hiện. Dự kiến trả máy [Ngày hẹn].

Các mẫu trên là nội dung điền tự động, không chứa mật khẩu, giá vốn, địa chỉ riêng hoặc toàn bộ lịch sử của khách. Ghi nhận liên hệ cần có người thực hiện, thời gian, kênh và kết quả. Để giảm nhắn trùng, màn hình hiển thị lần liên hệ gần nhất của cả ba tài khoản.


## 15 Lưu giữ xóa thông tin và sao lưu


### 15 1 Chỉ thu thập dữ liệu cần thiết

Thông tin liên hệ phục vụ nhận máy, giao dịch và chăm sóc bảo hành. Cửa hàng cần công bố mục đích, phạm vi và thời gian lưu phù hợp trước khi thu thập. Dữ liệu lấy từ thiết bị khách, mật khẩu, ảnh cá nhân và nội dung tin nhắn không thuộc bộ dữ liệu mặc định của hệ thống.

Thông tin khách được tách khỏi số liệu giao dịch để có thể xử lý quyền riêng tư mà vẫn giữ được báo cáo cần thiết. Việc xóa/khử nhận dạng phải tính đến tệp đính kèm, ghi chú, bản xuất và bản sao lưu, không chỉ một cột tên khách. Yêu cầu về bảo vệ dữ liệu cần đối chiếu Luật Bảo vệ dữ liệu cá nhân và văn bản áp dụng, đặc biệt khi chọn nhà cung cấp xử lý dữ liệu. Nguồn [2].


### 15 2 Kiểm tra điều kiện trước khi xóa


| Điều kiện | Kiểm tra cần thực hiện |
| --- | --- |
| Bảo hành | Còn quyền bảo hành nào liên quan tới khách hoặc thiết bị không |
| Công việc | Có phiếu sửa/bảo hành chưa kết thúc hoặc máy chưa trả không |
| Tiền | Có công nợ, cọc, tiền hoàn hoặc bồi hoàn chưa xử lý không |
| Khiếu nại | Có vụ việc cần giữ thông tin, bằng chứng không |
| Chứng từ | Có dữ liệu phải lưu theo nghĩa vụ chứng từ/kế toán không |
| Tệp và liên kết | Có ảnh, ghi chú, bản xuất hoặc mã tra cứu cần xử lý không |

Không tự áp dụng mốc hết bảo hành cộng 30 ngày để xóa mọi khách. Thời hạn lưu phải được chốt theo từng mục đích và điều kiện liên quan. Một khách có thể có nhiều thiết bị và thời hạn khác nhau. Chứng từ kế toán có thời hạn lưu riêng theo loại; cần xác định cùng kế toán trước khi bật xóa tự động. Nguồn [3].


### 15 3 Luồng xử lý dữ liệu hết nhu cầu

Phiên bản đầu tạo danh sách hồ sơ đủ điều kiện dự kiến. Quản trị viên xem tác động, chọn dữ liệu được xóa/khử nhận dạng và xác nhận lý do. Hệ thống thực hiện đúng phạm vi, thu hồi mã truy cập khi cần, lưu bản ghi thao tác tối thiểu phù hợp và giữ số liệu kinh doanh cần thiết.

Nếu hồ sơ chưa thể xử lý, ghi lý do và ngày xem lại thay vì giữ vô thời hạn mà không biết mục đích. Chính sách phải nêu cách tiếp nhận yêu cầu của khách và xử lý dữ liệu trong các bản sao lưu. Khi phục hồi từ bản sao cũ, cần áp dụng lại danh sách xóa/hạn chế đã có hiệu lực để không vô tình đưa dữ liệu đã xử lý trở lại dùng thường xuyên.


### 15 4 Sao lưu và khôi phục

Đề xuất mục tiêu ban đầu là sao lưu dữ liệu ít nhất hằng ngày, kiểm tra trạng thái sao lưu và tạo thêm bản trước các lần nhập dữ liệu lớn/chuyển đổi hệ thống. Cần chọn lịch giữ bản phù hợp với dung lượng, nhu cầu khôi phục và chính sách dữ liệu. Bản sao có thông tin khách phải được bảo vệ và chỉ người được cấp quyền mới tải được.

Xuất Excel phục vụ kiểm tra nghiệp vụ không thay thế bản sao đầy đủ. Bản sao cần phục hồi được dữ liệu liên kết, cấu hình và các tệp cần thiết. Tài khoản, khóa bí mật và hướng dẫn khôi phục được quản lý riêng phù hợp; không ghi khóa bí mật vào tài liệu công khai hoặc mã nguồn.

Trước khi vận hành, phải thử khôi phục trên môi trường tách biệt và đối chiếu số máy, số phiếu, tổng tồn, công nợ, tiền và cấu hình. Mục tiêu mất dữ liệu tối đa và thời gian khôi phục là cam kết cần chốt với phương án hạ tầng; chưa được coi là bảo đảm chỉ vì có nút sao lưu.


## 16 Yêu cầu kỹ thuật và ngân sách vận hành


### 16 1 Kiến trúc đề xuất

Website gồm giao diện khách, giao diện quản trị, phần xử lý phía máy chủ và cơ sở dữ liệu chung. Dữ liệu dùng thật được lưu tập trung để ba người nhìn cùng trạng thái. Lưu trữ trên trình duyệt chỉ phù hợp cho bản nháp hoặc bản thử; không dùng làm nguồn dữ liệu chính của cửa hàng.

Cloudflare Workers và D1 là phương án hạ tầng được đề xuất để bắt đầu trong hạn mức miễn phí. Đây là lựa chọn kiến trúc, chưa có nghĩa tài khoản đã được tạo hoặc hệ thống đã được triển khai. Người xây dựng phải kiểm chứng chức năng đăng nhập, giao dịch đồng thời, hiệu năng và sao lưu trên hạ tầng đã chọn trước khi đưa dữ liệu thật lên.

Khu khách có thể truy cập công khai theo phạm vi dữ liệu được cho phép; khu quản trị phải xác thực cả khi đọc lẫn ghi. Che nút trên giao diện không thay thế kiểm soát truy cập phía máy chủ. Tệp chứa dữ liệu khách cần được phục vụ theo quyền, không để đường dẫn công khai dễ liệt kê.


### 16 2 Yêu cầu bảo mật và toàn vẹn

- Mật khẩu được xử lý bằng cơ chế xác thực đã được kiểm chứng, không lưu dạng đọc được.
- Có giới hạn thử đăng nhập/tra cứu, phiên đăng nhập hợp lý và khả năng thu hồi phiên.
- Mã bí mật để kết nối hạ tầng được lưu ở nơi quản lý bí mật, không đưa vào mã chạy trong trình duyệt.
- Kiểm tra dữ liệu đầu vào, quyền truy cập từng hồ sơ và các tệp tải lên.
- Lệnh bán, xuất kho hoặc thu tiền phải có cơ chế chống gửi lặp và kiểm tra phiên bản dữ liệu.
- Nếu một giao dịch thất bại, không để lại tình trạng tiền đã ghi nhưng phiếu chưa ghi hoặc kho trừ một nửa.
- Xuất tệp phải phòng dữ liệu bị hiểu thành lệnh/công thức ngoài ý muốn khi mở bằng ứng dụng bảng tính.
- Không ghi dữ liệu nhạy cảm không cần thiết vào nhật ký kỹ thuật.

### 16 3 Sử dụng đồng thời và mất mạng

Nếu hai người cùng chọn một máy, chỉ một giao dịch được hoàn tất; người còn lại nhận thông báo và cập nhật dữ liệu mới. Nếu cùng sửa một phiếu, hệ thống phải cảnh báo phiên bản đã đổi để tránh ghi đè phần việc của người khác. Các giao dịch nhập xuất và thanh toán cần kiểm tra lại điều kiện ngay lúc xác nhận, không chỉ lúc mở biểu mẫu.

Khi mất mạng, bản nháp có thể được giữ để nhập tiếp nhưng không được báo đã hoàn tất giao dịch. Sau khi mạng trở lại, thực hiện gửi lại có kiểm soát để không tạo đơn/thu tiền trùng. Ngày giờ và thời điểm chốt được xác định nhất quán từ hệ thống.


### 16 4 Dung lượng và hiệu năng

Dữ liệu chữ/số được ưu tiên; ảnh chỉ lưu khi có mục đích đối chiếu. Cần nén ảnh, giới hạn loại và dung lượng tệp, có lịch xử lý tệp hết nhu cầu. Các bảng lớn dùng phân trang, bộ lọc và tìm kiếm phù hợp. Báo cáo tháng được tối ưu để không phải tải toàn bộ lịch sử về trình duyệt mỗi lần mở.

Tại thời điểm tham khảo 12/11/2026, Workers Free có hạn mức 100.000 yêu cầu mỗi ngày; D1 Free giới hạn 500 MB mỗi cơ sở dữ liệu và có giới hạn đọc/ghi. Một người truy cập có thể tạo nhiều yêu cầu. Hạn mức dịch vụ có thể thay đổi và hết hạn mức có thể gây gián đoạn; phải đo mức dùng thực tế. Nguồn [4] và [5].


### 16 5 Ngân sách và quyền sở hữu


| Khoản | Phương án dự kiến | Giới hạn cần hiểu |
| --- | --- | --- |
| Tên miền | Ưu tiên đuôi io.vn, tên cụ thể cần kiểm tra còn trống | Chưa mua; giá tùy thời điểm và nhà đăng ký |
| Hosting và dữ liệu | Gói miễn phí trong hạn mức | Không cam kết miễn phí vô hạn hay không gián đoạn |
| Thông báo khách | Sao chép và gửi Zalo thủ công | Không có phí SMS tự động; vẫn cần kết nối mạng |
| Tệp ảnh và sao lưu | Giới hạn dung lượng và chọn chỗ lưu phù hợp | Có thể phát sinh chi phí nếu vượt hạn mức dịch vụ |
| Phát triển và bảo trì | Xác định riêng theo cách thực hiện | Không nằm trong dự toán tiền tên miền |

Giá io.vn tham khảo từ TENTEN ngày 12/11/2026 là 40.800 đồng năm đầu và 41.600 đồng mỗi năm gia hạn theo bảng giá đã kiểm tra. Khoảng 50.000 đồng/năm chỉ là dự toán cho tên miền trong điều kiện hạ tầng vẫn miễn phí, chưa gồm công lập trình/bảo trì và dịch vụ bổ sung. Cần kiểm tra giá cuối cùng trước khi thanh toán. Nguồn [6].

Tên miền và hosting phải nằm trong tài khoản cửa hàng kiểm soát. Người đứng tên đăng ký, email khôi phục và việc giữ khóa khôi phục cần được chỉ định. Vai trò đứng tên nhà cung cấp không làm thay đổi quyền ngang nhau của ba tài khoản nghiệp vụ trong website. Lưu hướng dẫn gia hạn, xuất dữ liệu và chuyển hệ thống khi cần.


## 17 Ma trận tình huống cần xử lý

Bảng này dùng khi thiết kế và kiểm thử. Mỗi trường hợp phải có kết quả rõ về hồ sơ, kho và tiền, thay vì chỉ đổi một nhãn trạng thái.


| Mã | Tình huống | Kết quả yêu cầu |
| --- | --- | --- |
| TH01 | Nhập lại tệp đầu kỳ | Phát hiện trùng, không tăng tồn/nợ lần hai |
| TH02 | IMEI trùng hoặc sai | Cảnh báo, xác minh hồ sơ cũ; không tạo máy bán trùng |
| TH03 | Nhà cung cấp giao thiếu | Chỉ nhập thực nhận, phần thiếu tiếp tục theo dõi |
| TH04 | Hàng nhập lỗi | Chuyển chờ xử lý, chưa tăng khả dụng |
| TH05 | Trả một phần lô hàng | Giảm đúng hàng/giá trị, cập nhật nợ hoặc chờ hoàn |
| TH06 | Khách cọc rồi hủy | Giải phóng giữ hàng, xử lý cọc có lịch sử |
| TH07 | Hai người bán một máy | Chỉ một giao dịch hoàn tất |
| TH08 | Bấm thu tiền hai lần | Chỉ ghi một khoản theo cùng yêu cầu |
| TH09 | Đơn bán còn nợ | Ghi doanh thu theo mốc đã chọn và phải thu độc lập |
| TH10 | Khách trả một món trong đơn | Điều chỉnh đúng dòng, không hủy cả đơn |
| TH11 | Máy trả lại bị lỗi | Kiểm tra và đánh giá, không đưa ngay vào hàng tốt |
| TH12 | Thu cũ đổi mới | Hai giao dịch và phần tiền bù trừ đối chiếu được |
| TH13 | Khách không duyệt giá sửa | Dừng công việc chưa duyệt, xử lý phí đã thỏa thuận |
| TH14 | Chi phí sửa phát sinh thêm | Lưu báo giá mới và xác nhận trước khi làm phần mới |
| TH15 | Linh kiện lấy ra không dùng | Trả đúng số, trạng thái và giá trị theo phiếu gốc |
| TH16 | Sửa không được | Giữ chi phí thực tế, ghi kết quả và trả máy |
| TH17 | Thợ ngoài giữ máy quá hẹn | Cảnh báo, giữ đúng vị trí và hồ sơ bàn giao |
| TH18 | Khách chưa lấy máy | Máy vẫn trong danh sách đang giữ, không tự sở hữu |
| TH19 | Bảo hành tiếp nhận trong hạn | Không tự từ chối do ngày xử lý vượt hạn |
| TH20 | Hết hạn nhưng đang xử lý | Không xóa hồ sơ hoặc đóng lượt xử lý tự động |
| TH21 | Bảo hành lặp nhiều lần | Liên kết lỗi, đếm lượt, cảnh báo phương án cần xem |
| TH22 | Đổi máy bảo hành | Không tạo doanh thu giả; liên kết máy cũ và mới |
| TH23 | Nhà cung cấp chưa bồi hoàn | Có khoản đang chờ, không coi đã nhận tiền |
| TH24 | Một khách có nhiều máy | Chỉ xét hồ sơ đủ điều kiện, không xóa cả khách theo một máy |
| TH25 | Khách dùng số điện thoại mới | Sửa liên hệ có lịch sử, không mất liên kết cũ |
| TH26 | Máy đổi chủ | Bảo vệ thông tin người cũ, xác minh quyền theo chính sách |
| TH27 | Kiểm kê thiếu hàng | Có biên bản và điều chỉnh; không tạo đơn bán giả |
| TH28 | Chi phí được nhập muộn | Xem tác động kỳ và điều chỉnh có dấu vết |
| TH29 | Kỳ đã khóa cần sửa | Mở lại/điều chỉnh có lý do, báo cáo có phiên bản |
| TH30 | Mất mạng sau khi bấm lưu | Xác định trạng thái và thử lại không tạo trùng |
| TH31 | Tài khoản bị khóa | Thu hồi quyền/phiên, vẫn giữ lịch sử đã thực hiện |
| TH32 | Mã tra cứu bị lộ | Thu hồi và cấp lại, không làm mất phiếu nghiệp vụ |
| TH33 | Khôi phục bản sao cũ | Đối chiếu số liệu, áp dụng lại xử lý quyền riêng tư cần thiết |
| TH34 | Hết hạn mức hạ tầng | Báo lỗi rõ, không mất/nhân đôi giao dịch; có phương án xử lý |


## 18 Kiểm thử và tiêu chí nghiệm thu


### 18 1 Nguyên tắc kiểm thử

Sử dụng dữ liệu giả riêng cho kiểm thử. Có bộ dữ liệu đầu vào và kết quả kỳ vọng để kiểm chứng từng phép tính. Kiểm thử nghiệp vụ phải bao gồm cả màn hình, dữ liệu phía máy chủ và báo cáo; chỉ thấy thông báo thành công trên giao diện là chưa đủ.

Ba người cần thử thao tác cùng lúc trên các thiết bị khác nhau. Kiểm tra cả màn hình điện thoại, máy tính, phiếu in và tệp xuất. Sau các thử nghiệm hủy/đổi/trả, tổng kho và tiền phải quay về giá trị giải thích được bằng các phiếu đã tạo.


### 18 2 Các ca nghiệm thu tối thiểu


| Mã | Ca thử | Điều kiện đạt |
| --- | --- | --- |
| NT01 | Ba tài khoản đăng nhập | Cả ba có cùng quyền nghiệp vụ, nhật ký phân biệt đúng người |
| NT02 | Khách thử mở dữ liệu admin | Không xem hoặc sửa được dữ liệu quản trị |
| NT03 | Nhập đầu kỳ rồi nhập lại | Không tạo trùng máy, tồn hoặc công nợ |
| NT04 | Nhập máy và linh kiện | Tồn, giá vốn, vị trí và nợ đúng sau xác nhận |
| NT05 | Nhập nhiều đợt | Tồn chỉ tăng phần thực nhận, số còn chờ đúng |
| NT06 | Cọc rồi bàn giao | Tiền cọc không thu lại, xuất kho và bảo hành đúng mốc |
| NT07 | Bán cùng một máy đồng thời | Chỉ một đơn được ghi nhận thành công |
| NT08 | Thu nhiều lần và hoàn tiền | Tổng thu, hoàn, nợ và quỹ đối chiếu đúng |
| NT09 | Trả một phần đơn | Doanh thu, vốn, kho, nợ chỉ đổi phần liên quan |
| NT10 | Thu cũ đổi mới | Giá mua cũ, giá bán mới và tiền bù trừ đúng |
| NT11 | Sửa với linh kiện và thợ ngoài | Kho giảm một lần; chi phí và nợ đúng |
| NT12 | Hủy sửa sau khi xuất linh kiện | Phần trả/đã dùng/hỏng được phân loại đúng |
| NT13 | Sửa chưa bàn giao qua tháng | Dở dang và tiền cọc không bị ghi nhận sai |
| NT14 | Hai hạng mục bảo hành khác hạn | Tra cứu đúng từng phạm vi và ngày hết hạn |
| NT15 | Bảo hành sát ngày hết hạn | Giữ thời điểm tiếp nhận và quyền xử lý phù hợp |
| NT16 | Thay linh kiện hoặc đổi máy | Liên kết lịch sử, thời hạn và biến động kho đúng |
| NT17 | Bảo hành nhiều lần | Đếm lượt và cảnh báo, không mất lịch sử lỗi |
| NT18 | Kiểm kê lệch | Có lý do, người duyệt và phiếu điều chỉnh |
| NT19 | Chốt tháng và mở lại | Khóa ngăn sửa tùy ý, phiên bản báo cáo được giữ |
| NT20 | Sửa giá nhập sau khi bán | Không âm thầm thay lãi gộp của đơn cũ |
| NT21 | Sao chép thông báo | Không tự đánh dấu đã gửi hoặc khách đã đồng ý |
| NT22 | Xóa dữ liệu khách có phiếu khác còn mở | Bị ngăn hoặc giới hạn đúng phạm vi |
| NT23 | Mất mạng và gửi lại | Không nhân đôi phiếu, khoản thu hoặc xuất kho |
| NT24 | Khôi phục dữ liệu | Tổng tồn, tiền, công nợ, phiếu và cấu hình khớp bản sao |
| NT25 | Ngày cuối tháng/năm nhuận | Hạn bảo hành và bộ lọc kỳ hoạt động theo quy tắc |
| NT26 | Tệp xuất và phiếu in | Đọc rõ, đủ kỳ/bộ lọc, không lộ dữ liệu không được phép |


### 18 3 Điều kiện đưa vào sử dụng

Các lỗi sai tồn, sai tiền, sai giá vốn, lộ thông tin hoặc mất dữ liệu phải được xử lý trước khi nhập dữ liệu thật. Các vấn đề giao diện ít ảnh hưởng được ghi vào danh sách cải tiến nhưng không được che khuất thông tin quan trọng. Phải có ít nhất một lần khôi phục thành công và một lần đối chiếu bộ báo cáo tháng bằng dữ liệu kiểm thử.

Tốc độ phản hồi mục tiêu cần được đo trên thiết bị và kết nối thực tế với lượng dữ liệu dự kiến. Người xây dựng ghi kết quả, lỗi còn lại và giới hạn đang có; không coi gói miễn phí là lời hứa về mức phục vụ chưa được kiểm chứng.


## 19 Thông tin cần chuẩn bị và kế hoạch triển khai


### 19 1 Thông tin cửa hàng cần cung cấp


| Nhóm | Dữ liệu cần chuẩn bị | Trạng thái |
| --- | --- | --- |
| Thương hiệu | TKC Tech | Đã chốt |
| Liên hệ | Điện thoại, Zalo, địa chỉ, giờ làm việc | Cần cung cấp |
| Tài khoản | Tên ba người, tên đăng nhập và phương án khôi phục | Cần cung cấp; quyền ngang nhau đã chốt |
| Bảo hành | Thời hạn và phạm vi theo máy mới/cũ, pin, màn hình, công sửa, phụ kiện | Cần chốt |
| Thanh toán | Quỹ/tài khoản, cách ghi cọc/nợ, người đối chiếu | Cần chốt |
| Giá vốn | Xác nhận vốn theo từng máy và bình quân linh kiện | Phương án đề xuất |
| Kho | Danh mục, số lượng, IMEI, tình trạng và giá vốn đầu kỳ | Cần chuẩn bị |
| Công việc cũ | Máy đang sửa/bảo hành, đang gửi ngoài, cọc và chi phí | Cần chuẩn bị nếu có |
| Công nợ | Phải thu, phải trả và ứng trước đầu kỳ | Cần chuẩn bị nếu có |
| Dữ liệu khách | Thời gian lưu, cơ chế xử lý yêu cầu và điều kiện xóa | Cần chốt |
| Hạ tầng | Tài khoản hosting, tên miền cụ thể, người giữ khôi phục | Cần thiết lập |
| Thiết kế | Logo, màu nhận diện và mẫu phiếu nếu có | Có thể dùng tên chữ trước |

Không cần gửi mật khẩu của ba người trong cuộc trò chuyện hoặc bảng dữ liệu. Mỗi người đặt mật khẩu riêng khi kích hoạt theo phương án xác thực được triển khai.


### 19 2 Các giai đoạn đề xuất

Giai đoạn một dựng giao diện và dữ liệu giả để ba người thử cách nhập, tìm phiếu, nhận máy và xem báo cáo. Giai đoạn hai hoàn thiện xử lý phía máy chủ, kho, thanh toán, bảo hành và các tình huống điều chỉnh. Giai đoạn ba kiểm thử đồng thời, quyền truy cập, tính toán và khôi phục. Giai đoạn bốn thiết lập tên miền, nhập số dư đầu kỳ đã đối chiếu và chuyển sang sử dụng thật.

Mỗi giai đoạn có kết quả xem được và danh sách lỗi. Thời gian thực hiện được ước tính sau khi biết dữ liệu đầu vào, quy mô chức năng và người triển khai; tài liệu này không đưa ra cam kết tiến độ hoặc báo giá lập trình khi chưa có các căn cứ đó.


### 19 3 Cách chuyển sang vận hành

Chọn ngày bắt đầu, lưu bản dữ liệu cũ và xác nhận tồn/công nợ. Nhập một lần bộ đầu kỳ, kiểm tra tổng, rồi dùng web làm nguồn giao dịch chính từ mốc đã chọn. Nếu có đối chiếu với sổ cũ trong giai đoạn đầu, phải quy định nơi nào là nguồn chính để không nhập cùng giao dịch hai lần.

Sau ngày đầu, đối chiếu quỹ, đơn và tồn biến động. Sau kỳ chốt đầu tiên, rà các trường hợp thực tế chưa phù hợp và điều chỉnh có phiên bản. Giữ dữ liệu kiểm thử tách khỏi dữ liệu thật; không đưa tên hoặc thông tin khách thật vào môi trường thử khi không cần thiết.


## 20 Biểu mẫu và dữ liệu xuất cần có


### 20 1 Các phiếu sử dụng tại cửa hàng


| Biểu mẫu | Nội dung bắt buộc của bản đầu |
| --- | --- |
| Phiếu nhập | Đối tác, hàng/IMEI, số thực nhận, giá, tổng và người nhận |
| Phiếu bán và bàn giao | Khách, hàng/IMEI, giá, giảm giá, tiền/nợ, bảo hành, thời điểm giao |
| Phiếu nhận sửa | Hiện trạng, lỗi báo, phụ kiện, thỏa thuận, cọc, hẹn trả, người nhận |
| Báo giá sửa | Hạng mục, giá, phiên bản, hẹn, bảo hành và xác nhận |
| Phiếu bàn giao sửa | Kết quả, hạng mục đã làm, thanh toán/nợ, bảo hành và người nhận lại |
| Phiếu bảo hành | Giao dịch gốc, phạm vi, thời gian, mã tra cứu/QR và liên hệ |
| Phiếu tiếp nhận bảo hành | Lỗi, hiện trạng, ngày nhận, thời gian xử lý dự kiến và kết quả |
| Phiếu gửi đối tác | Máy/hàng, phụ kiện, nơi nhận, nội dung công việc, phí và hẹn |
| Phiếu trả hoặc đổi | Giao dịch gốc, món trả/đổi, tình trạng, tiền điều chỉnh và lý do |
| Phiếu thu hoặc chi | Số tiền, đối tượng, quỹ/tài khoản, nội dung và tham chiếu |
| Biên bản kiểm kê | Số sổ, số thực, chênh lệch, nguyên nhân và xác nhận |

Các bản in có mã để đối chiếu với hồ sơ trên web. Thông tin liên hệ thật chỉ được điền sau khi TKC Tech cung cấp. Phiếu nội bộ/bảo hành không được tự gắn nhãn là hóa đơn điện tử hợp lệ nếu chưa có tích hợp và quy trình tương ứng.


### 20 2 Tệp nhập đầu kỳ

Tệp máy gồm mã máy, hãng/model, cấu hình, IMEI/serial, tình trạng, vị trí, ngày nhập và giá vốn. Tệp linh kiện gồm mã, tên, loại/chất lượng, đơn vị, số lượng, tổng giá trị vốn, trạng thái và mức tồn tối thiểu. Tệp công nợ gồm mã đối tác, loại khoản, số dư, hạn thanh toán và diễn giải nguồn gốc.

Hồ sơ bảo hành kế thừa cần giao dịch nguồn, ngày bàn giao, máy/hạng mục, thời hạn, điều chỉnh đã có và thông tin liên hệ cần thiết. Phiếu đang sửa cần chi phí/cọc đã có, linh kiện đã xuất trước mốc chuyển đổi và người đang giữ máy để không tính trùng.


### 20 3 Tệp xuất và bàn giao hệ thống

Người xây dựng cần bàn giao mã nguồn hoặc phương án truy cập mã nguồn theo thỏa thuận, cấu trúc dữ liệu, hướng dẫn triển khai, cấu hình không chứa bí mật, hướng dẫn sao lưu/khôi phục và danh sách dịch vụ đang dùng. TKC Tech cần có khả năng xuất dữ liệu ở định dạng phổ biến để đối chiếu và chuyển đổi.

Bộ xuất tháng gồm các bảng được nêu trong mục 11 đến 13. Mỗi tệp ghi ngày xuất, kỳ, bộ lọc, phiên bản chốt và người xuất. Dữ liệu giao cho bên ngoài cần được giảm thông tin cá nhân theo mục đích; nhật ký tải dữ liệu được lưu trong hệ thống.


## 21 Nguồn tham khảo và các điểm cần xác nhận

Nguồn được kiểm tra trong quá trình lập yêu cầu. Giá và hạn mức là thông tin tham khảo tại ngày 12/11/2026, cần kiểm tra lại trước khi mua hoặc triển khai. Các đoạn quy định chỉ nêu những điểm liên quan trực tiếp đến thiết kế; khi ban hành chính sách chính thức, cửa hàng cần rà soát toàn bộ trường hợp áp dụng.

[1] Quốc hội, Luật Bảo vệ quyền lợi người tiêu dùng số 19/2023/QH15, đặc biệt Điều 30 về bảo hành. Văn bản trên Công báo Chính phủ.

[2] Quốc hội, Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15. Thông tin và văn bản của Chính phủ.

[3] Bộ Tài chính, hướng dẫn lưu trữ tài liệu kế toán theo từng loại tài liệu. Hỏi đáp về lưu trữ tài liệu kế toán.

[4] Cloudflare, giá và hạn mức Workers. Workers pricing.

[5] Cloudflare, giá và giới hạn D1. D1 limits và D1 pricing.

[6] TENTEN, bảng giá tên miền với phí đăng ký và gia hạn. Bảng giá tên miền.

Trước khi bắt đầu dùng thật, cần xác nhận xong chính sách bảo hành từng nhóm hàng, mốc ghi nhận doanh thu quản trị, phương pháp giá vốn, thời gian lưu dữ liệu, danh sách tài khoản, đầu kỳ và cách phục hồi khi có sự cố. Những mục này được cấu hình và nghiệm thu dựa trên quyết định thực tế của TKC Tech.
