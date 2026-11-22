import React, { useState } from 'react';
import {
  Smartphone,
  Settings,
  Tag,
  Package,
  Monitor,
  Handshake,
  Clock,
  ShieldAlert,
  CheckCircle2,
  ChevronDown,
  Search,
  Wrench,
  PhoneCall,
} from 'lucide-react';

interface PublicPolicyPageProps {
  onNavigate?: (screenId: string) => void;
  isAdminViewing?: boolean;
}

export const PublicPolicyPage: React.FC<PublicPolicyPageProps> = ({ onNavigate, isAdminViewing }) => {
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    'cam-ket': true,
  });

  const toggleSection = (id: string) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const scrollToTimeframes = () => {
    const el = document.getElementById('thoi-han') || document.getElementById('bang-thoi-han');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleGoToWarrantyLookup = () => {
    if (onNavigate) onNavigate('track-warranty');
    else window.location.href = '/track';
  };

  const handleGoToRepairTracking = () => {
    if (onNavigate) onNavigate('track-repair');
    else window.location.href = '/track/repair';
  };

  return (
    <div className="min-h-screen bg-[#FAF5EF] text-[#14281D] antialiased selection:bg-[#D5EAD9]">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 space-y-3 sm:space-y-3.5">
        {/* Admin preview banner */}
        {isAdminViewing && onNavigate && (
          <div className="bg-white/95 border border-stone-200/90 px-3.5 py-1.5 rounded-xl flex items-center justify-between text-xs shadow-2xs">
            <span className="text-stone-500 font-medium">Đang xem trước giao diện công khai cho khách</span>
            <button
              onClick={() => onNavigate('dashboard')}
              className="px-2.5 py-1 bg-[#14281D] text-white text-[11px] font-bold rounded-full hover:bg-black cursor-pointer transition min-h-[26px]"
            >
              Về bảng quản trị
            </button>
          </div>
        )}

        {/* Top Navbar */}
        <header className="flex items-center justify-between py-1 sm:py-1.5">
          <span className="text-xl sm:text-2xl font-black text-[#14281D] tracking-tight">
            TKC Tech
          </span>
          <nav className="flex items-center space-x-5 sm:space-x-7 text-xs sm:text-sm font-medium">
            <button
              onClick={scrollToTimeframes}
              className="text-[#143324] font-bold border-b-2 border-[#143324] pb-0.5 cursor-pointer min-h-[36px] flex items-center"
            >
              Chính sách
            </button>
            <button
              onClick={handleGoToRepairTracking}
              className="text-[#14281D]/80 hover:text-[#143324] transition cursor-pointer min-h-[36px] flex items-center"
            >
              Theo dõi sửa chữa
            </button>
          </nav>
        </header>

        {/* Hero Green Studio Banner */}
        <div className="bg-[#143324] rounded-2xl p-4 sm:p-5 lg:px-7 lg:py-5 text-white relative overflow-hidden shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-center">
            <div className="lg:col-span-7 space-y-2 sm:space-y-2.5 z-10">
              <h1 className="text-2xl sm:text-3xl lg:text-[32px] font-black text-white tracking-tight leading-tight">
                Chính sách bán máy<br className="hidden sm:inline" /> và bảo hành
              </h1>
              <p className="text-xs sm:text-sm text-white/85 font-normal max-w-lg">
                Kiểm tra thời hạn và quyền lợi của từng loại máy.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                <button
                  onClick={handleGoToWarrantyLookup}
                  className="px-5 sm:px-6 py-2 rounded-full bg-white hover:bg-stone-100 text-[#143324] text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer min-h-[38px] flex items-center justify-center space-x-1.5"
                >
                  <span>Tra cứu bảo hành</span>
                </button>
                <button
                  onClick={scrollToTimeframes}
                  className="px-3 py-2 text-white/90 hover:text-white text-xs sm:text-sm font-semibold underline underline-offset-4 transition cursor-pointer min-h-[38px] flex items-center justify-center"
                >
                  <span>Xem thời hạn ↓</span>
                </button>
              </div>
            </div>
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <img
                src="/images/policy-iphone-hero.png"
                alt="iPhone 15 Pro Studio TKC Tech"
                aria-label="Mặt trước iPhone và cụm 3 camera sau"
                className="h-28 sm:h-36 lg:h-40 w-auto object-contain select-none"
              />
            </div>
          </div>
        </div>

        {/* Section: Thời hạn theo loại máy */}
        <section id="thoi-han" className="space-y-2.5 sm:space-y-3 pt-0.5">
          <div id="bang-thoi-han">
            <h2 className="text-lg sm:text-xl font-extrabold text-[#14281D] tracking-tight">
              Thời hạn theo loại máy
            </h2>
          </div>

          {/* 4 Responsive Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5">
            {/* Card 1: Máy cũ */}
            <div className="bg-[#D5EAD9] rounded-xl p-3.5 sm:p-4 border border-[#C2E0C7] flex flex-col justify-between shadow-2xs">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#14281D]">
                  <Smartphone className="w-4 h-4 text-[#143324] stroke-[1.75]" />
                  <span className="font-bold text-sm sm:text-base">Máy cũ</span>
                </div>
                <div className="text-2xl sm:text-[26px] font-black text-[#14281D] tracking-tight my-0.5">6 tháng</div>
                <ul className="text-xs text-[#14281D] space-y-1 leading-normal">
                  <li className="flex items-start space-x-1.5"><span className="font-bold shrink-0">•</span><span>Bảo hành tại TKC Tech</span></li>
                  <li className="flex items-start space-x-1.5"><span className="font-bold shrink-0">•</span><span>Bao test 7 ngày</span></li>
                </ul>
              </div>
              <div className="mt-2.5 pt-2 border-t border-[#C2E0C7]/80 text-[11px] text-[#14281D]/80 leading-snug">
                * 6 tháng tại TKC Tech. Khách chọn giá giảm khi bỏ gói bảo hành 6 tháng <strong>vẫn được bao test 7 ngày</strong>.
              </div>
            </div>

            {/* Card 2: Máy dựng theo yêu cầu */}
            <div className="bg-white rounded-xl p-3.5 sm:p-4 border border-stone-200/90 flex flex-col justify-between shadow-2xs">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#14281D]">
                  <Settings className="w-4 h-4 text-[#143324] stroke-[1.75]" />
                  <span className="font-bold text-sm sm:text-base">Máy dựng theo yêu cầu</span>
                </div>
                <div className="text-2xl sm:text-[26px] font-black text-[#14281D] tracking-tight my-0.5">1 tháng</div>
                <ul className="text-xs text-[#14281D] space-y-1 leading-normal">
                  <li className="flex items-start space-x-1.5"><span className="font-bold shrink-0">•</span><span>Bảo hành tại TKC Tech (1 tháng tại TKC Tech)</span></li>
                  <li className="flex items-start space-x-1.5"><span className="font-bold shrink-0">•</span><span>Bao test 7 ngày</span></li>
                </ul>
              </div>
              <div className="mt-2.5 pt-2 border-t border-stone-100 text-[11px] text-stone-500 leading-snug">
                * Phạm vi bảo hành theo phiếu đặt và phiếu bàn giao.
              </div>
            </div>

            {/* Card 3: Máy thanh lý */}
            <div className="bg-white rounded-xl p-3.5 sm:p-4 border border-stone-200/90 flex flex-col justify-between shadow-2xs">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#14281D]">
                  <Tag className="w-4 h-4 text-[#143324] stroke-[1.75]" />
                  <span className="font-bold text-sm sm:text-base">Máy thanh lý</span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-[#14281D] tracking-tight my-0.5">Chỉ bao test</div>
                <ul className="text-xs text-[#14281D] space-y-1 leading-normal">
                  <li className="flex items-start space-x-1.5"><span className="font-bold shrink-0">•</span><span>Theo thỏa thuận trên phiếu</span></li>
                </ul>
              </div>
              <div className="mt-2.5 pt-2 border-t border-stone-100 text-[11px] text-stone-500 leading-snug">
                * Máy dựng thanh lý theo hiện trạng: Thời hạn và chức năng được test do hai bên thống nhất, ghi trên phiếu bán. Không kèm gói bảo hành của TKC Tech. Không mặc định nhóm này có 7 ngày bao test.
              </div>
            </div>

            {/* Card 4: Máy mới & like new nguyên hộp */}
            <div className="bg-white rounded-xl p-3.5 sm:p-4 border border-stone-200/90 flex flex-col justify-between shadow-2xs">
              <div className="space-y-1.5">
                <div className="flex items-center space-x-1.5 text-[#14281D]">
                  <Package className="w-4 h-4 text-[#143324] stroke-[1.75]" />
                  <span className="font-bold text-sm sm:text-base leading-snug">Máy mới & like new nguyên hộp</span>
                </div>
                <div className="text-xl sm:text-2xl font-black text-[#14281D] tracking-tight my-0.5">Theo từng máy</div>
                <ul className="text-xs text-[#14281D] space-y-1 leading-normal">
                  <li className="flex items-start space-x-1.5"><span className="font-bold shrink-0">•</span><span>Xem điều kiện trên phiếu bán</span></li>
                </ul>
              </div>
              <div className="mt-2.5 pt-2 border-t border-stone-100 text-[11px] text-stone-500 leading-snug">
                * Máy mới và máy like new nguyên hộp: Xác nhận theo từng máy trước khi mua. Phiếu bán ghi thời hạn, phạm vi và đơn vị tiếp nhận bảo hành của chính chiếc máy đó. Không tự đặt một thời hạn chung hoặc mặc định tất cả đều có bảo hành hãng.
              </div>
            </div>
          </div>

          {/* Highlight Frame: Lưu Ý Về Hiển Thị Màn Hình */}
          <div className="bg-[#FFF6DB] rounded-xl p-3 sm:p-4 border border-[#FBE5A6] shadow-2xs">
            <div className="flex items-start space-x-3">
              <div className="flex items-center space-x-2.5 shrink-0 pt-0.5">
                <Monitor className="w-5 h-5 text-[#143324] stroke-[1.75]" />
                <div className="h-5 w-[1px] bg-amber-300"></div>
              </div>
              <div className="space-y-1.5 flex-1">
                <h3 className="text-sm sm:text-base font-bold text-[#14281D]">
                  Lưu ý về hiển thị màn hình
                </h3>
                <ul className="space-y-1 text-xs text-[#14281D]/90 leading-relaxed">
                  <li className="flex items-start space-x-1.5">
                    <span className="font-bold shrink-0">•</span>
                    <span>
                      <strong>Lỗi hiển thị mới phát sinh sau bàn giao</strong>: hỗ trợ sửa có phí, kể cả trong 7 ngày đầu. (Như <strong>sọc màn, đốm, chảy mực hoặc mất hình</strong>, nằm ngoài bao test và gói bảo hành của TKC Tech, ví dụ nếu xuất hiện sọc vào <strong>ngày thứ ba</strong>, kể cả khi tem còn nguyên và máy không có dấu hiệu rơi hoặc vào nước. Cửa hàng <strong>chỉ hỗ trợ sửa chữa có tính phí theo thỏa thuận</strong> với khách).
                    </span>
                  </li>
                  <li className="flex items-start space-x-1.5">
                    <span className="font-bold shrink-0">•</span>
                    <span>
                      <strong>Lỗi có sẵn khi giao nhưng khác mô tả</strong>: xử lý theo cam kết giao máy. (Nếu máy <strong>đã có sọc ngay lúc bàn giao</strong> trong khi phiếu bán ghi màn hình hiển thị bình thường, TKC Tech xử lý theo <strong>cam kết giao đúng mô tả</strong>: hoàn tiền 100%, đổi máy đúng mô tả hoặc thực hiện phương án khác được hai bên đồng ý).
                    </span>
                  </li>
                </ul>
                <p className="text-[11px] text-[#14281D]/70 pt-0.5">
                  * Giữ đúng phạm vi là “<strong>lỗi hiển thị</strong>”. Không tự mở rộng điều khoản thành loại trừ mọi lỗi cảm ứng hoặc mọi linh kiện thuộc cụm màn hình. Quyền lợi bảo hành hãng, nếu có, được ghi riêng theo phiếu.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Section: Chi Tiết Chính Sách (Accordion) */}
        <section className="space-y-2 pt-1">
          <h2 className="text-base sm:text-lg font-bold text-[#14281D] tracking-tight pb-0.5">
            Chi tiết chính sách & quy định
          </h2>

          {/* Item 1: Cam kết giao đúng mô tả */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <button
              onClick={() => toggleSection('cam-ket')}
              aria-expanded={!!openSections['cam-ket']}
              className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-stone-50/60 transition min-h-[42px]"
            >
              <div className="flex items-center space-x-3">
                <Handshake className="w-4 h-4 text-[#143324] shrink-0 stroke-[1.75]" />
                <div className="h-4 w-[1px] bg-stone-300"></div>
                <span className="font-bold text-xs sm:text-sm text-[#14281D]">
                  Cam kết giao đúng mô tả
                </span>
              </div>
              <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform duration-200 ${openSections['cam-ket'] ? 'rotate-180 text-[#143324]' : ''}`} />
            </button>
            {openSections['cam-ket'] && (
              <div className="px-4 pb-3.5 pt-0.5 text-xs text-[#14281D]/90 space-y-2 border-t border-stone-100 leading-relaxed">
                <p>TKC Tech cam kết giao <strong>đúng chiếc máy và đúng tình trạng đã mô tả</strong>. Trước khi thanh toán, quý khách có thể kiểm tra máy và đối chiếu với phiếu bán của cửa hàng.</p>
                <div className="bg-[#FAF5EF] rounded-lg p-2.5 border border-[#E5E0D8]/80 space-y-1.5">
                  <span className="font-bold text-[#14281D] text-[11px] block uppercase tracking-wider">Phiếu bán hàng của TKC Tech ghi rõ:</span>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-stone-700">
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Tên máy và dung lượng</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Mã số IMEI hoặc số sê-ri</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Đánh giá ngoại hình</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Tình trạng hiển thị và cảm ứng</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Lỗi đã biết</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Linh kiện đã thay</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Phụ kiện thực giao</span></li>
                    <li className="flex items-center space-x-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Máy like new nguyên hộp: hộp đi kèm có trùng IMEI hoặc số sê-ri với máy hay không</span></li>
                  </ul>
                </div>
                <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200/80 text-xs text-emerald-950 font-medium">
                  <strong>Cam kết xử lý: </strong>Nếu tình trạng máy ngay lúc bàn giao khác với mô tả đã cam kết, TKC Tech sẽ <strong>hoàn tiền</strong>, <strong>đổi máy đúng mô tả</strong> hoặc thực hiện phương án khác được hai bên đồng ý. Cam kết này áp dụng cả với <strong>máy thanh lý và máy cũ mua giá giảm</strong>.
                </div>
              </div>
            )}
          </div>

          {/* Item 2: Đặt máy và dựng máy theo yêu cầu */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <button
              onClick={() => toggleSection('dat-may')}
              aria-expanded={!!openSections['dat-may']}
              className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-stone-50/60 transition min-h-[42px]"
            >
              <div className="flex items-center space-x-3">
                <Wrench className="w-4 h-4 text-[#143324] shrink-0 stroke-[1.75]" />
                <div className="h-4 w-[1px] bg-stone-300"></div>
                <span className="font-bold text-xs sm:text-sm text-[#14281D]">
                  Đặt máy và dựng máy theo yêu cầu
                </span>
              </div>
              <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform duration-200 ${openSections['dat-may'] ? 'rotate-180 text-[#143324]' : ''}`} />
            </button>
            {openSections['dat-may'] && (
              <div className="px-4 pb-3.5 pt-0.5 text-xs text-[#14281D]/90 space-y-1.5 border-t border-stone-100 leading-relaxed">
                <p>Trước khi nhận đơn, TKC Tech cùng quý khách xác nhận mẫu máy, tình trạng hoặc cấu hình yêu cầu, linh kiện, giá, ngày giao dự kiến và điều kiện xử lý tiền cọc nếu có.</p>
                <p>Nếu cần thay đổi linh kiện, tình trạng, giá hoặc ngày giao, cửa hàng luôn trao đổi và <strong>nhận được sự đồng ý của khách trước khi tiếp tục</strong>.</p>
              </div>
            )}
          </div>

          {/* Item 3: Xử lý khi có lỗi bao test */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <button
              onClick={() => toggleSection('bao-test-loi')}
              aria-expanded={!!openSections['bao-test-loi']}
              className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-stone-50/60 transition min-h-[42px]"
            >
              <div className="flex items-center space-x-3">
                <Clock className="w-4 h-4 text-[#143324] shrink-0 stroke-[1.75]" />
                <div className="h-4 w-[1px] bg-stone-300"></div>
                <span className="font-bold text-xs sm:text-sm text-[#14281D]">
                  Khi máy phát sinh lỗi trong thời gian bao test
                </span>
              </div>
              <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform duration-200 ${openSections['bao-test-loi'] ? 'rotate-180 text-[#143324]' : ''}`} />
            </button>
            {openSections['bao-test-loi'] && (
              <div className="px-4 pb-3.5 pt-0.5 text-xs text-[#14281D]/90 space-y-1.5 border-t border-stone-100 leading-relaxed">
                <p>Nếu một chức năng thuộc phạm vi bao test phát sinh lỗi, quý khách có thể liên hệ trong thời hạn ghi trên phiếu. TKC Tech tiếp nhận máy, đối chiếu tình trạng lúc giao và trao đổi phương án xử lý cho lỗi đã xác nhận.</p>
                <p className="font-semibold text-stone-900">* Lưu ý: Không diễn giải “bao test” thành cam kết đổi trả vô điều kiện.</p>
              </div>
            )}
          </div>

          {/* Item 4: Tem rách, rơi vỡ và vào nước */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <button
              onClick={() => toggleSection('tem-roi-vo')}
              aria-expanded={!!openSections['tem-roi-vo']}
              className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-stone-50/60 transition min-h-[42px]"
            >
              <div className="flex items-center space-x-3">
                <ShieldAlert className="w-4 h-4 text-[#143324] shrink-0 stroke-[1.75]" />
                <div className="h-4 w-[1px] bg-stone-300"></div>
                <span className="font-bold text-xs sm:text-sm text-[#14281D]">
                  Tem bảo hành, rơi vỡ và vào nước
                </span>
              </div>
              <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform duration-200 ${openSections['tem-roi-vo'] ? 'rotate-180 text-[#143324]' : ''}`} />
            </button>
            {openSections['tem-roi-vo'] && (
              <div className="px-4 pb-3.5 pt-0.5 text-xs text-[#14281D]/90 space-y-2 border-t border-stone-100 leading-relaxed">
                <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200/60">
                  <strong className="text-stone-900 block font-bold mb-0.5">Khi tem bảo hành bị làm rách:</strong>
                  TKC Tech đối chiếu tem, IMEI hoặc số sê-ri và tình trạng lúc giao. Cửa hàng giải thích cho khách căn cứ từ chối bảo hành đối với hạng mục có tem bị rách.
                </div>
                <div className="p-2.5 bg-stone-50 rounded-lg border border-stone-200/60">
                  <strong className="text-stone-900 block font-bold mb-0.5">Rơi vỡ, va đập và chất lỏng xâm nhập:</strong>
                  Gói bảo hành của TKC Tech không bao gồm hư hỏng do rơi, va đập hoặc chất lỏng xâm nhập sau khi bàn giao. Cửa hàng kiểm tra và thông báo rõ hạng mục hư hỏng cùng lý do cho khách.
                </div>
              </div>
            )}
          </div>

          {/* Item 5: Hỗ trợ sửa chữa ngoài bảo hành */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <button
              onClick={() => toggleSection('sua-ngoai-bh')}
              aria-expanded={!!openSections['sua-ngoai-bh']}
              className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-stone-50/60 transition min-h-[42px]"
            >
              <div className="flex items-center space-x-3">
                <CheckCircle2 className="w-4 h-4 text-[#143324] shrink-0 stroke-[1.75]" />
                <div className="h-4 w-[1px] bg-stone-300"></div>
                <span className="font-bold text-xs sm:text-sm text-[#14281D]">
                  Hỗ trợ sửa chữa ngoài bảo hành
                </span>
              </div>
              <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform duration-200 ${openSections['sua-ngoai-bh'] ? 'rotate-180 text-[#143324]' : ''}`} />
            </button>
            {openSections['sua-ngoai-bh'] && (
              <div className="px-4 pb-3.5 pt-0.5 text-xs text-[#14281D]/90 space-y-1.5 border-t border-stone-100 leading-relaxed">
                <p>TKC Tech hỗ trợ giảm chi phí sửa chữa theo thỏa thuận riêng với từng khách và từng lỗi. Cửa hàng báo giá ban đầu, khoản giảm và số tiền cuối cùng quý khách cần trả.</p>
                <p className="font-semibold text-stone-900">* Cửa hàng chỉ tiến hành sửa sau khi khách đồng ý. Không tự ghi một tỷ lệ giảm hoặc số tiền giảm cố định lên website.</p>
              </div>
            )}
          </div>

          {/* Item 6: Cách liên hệ và yêu cầu hỗ trợ */}
          <div className="bg-white rounded-xl border border-stone-200/80 shadow-2xs overflow-hidden">
            <button
              onClick={() => toggleSection('lien-he')}
              aria-expanded={!!openSections['lien-he']}
              className="w-full p-3 sm:p-3.5 flex items-center justify-between text-left cursor-pointer hover:bg-stone-50/60 transition min-h-[42px]"
            >
              <div className="flex items-center space-x-3">
                <PhoneCall className="w-4 h-4 text-[#143324] shrink-0 stroke-[1.75]" />
                <div className="h-4 w-[1px] bg-stone-300"></div>
                <span className="font-bold text-xs sm:text-sm text-[#14281D]">
                  Cách yêu cầu hỗ trợ
                </span>
              </div>
              <ChevronDown className={`w-4 h-4 text-stone-400 transition-transform duration-200 ${openSections['lien-he'] ? 'rotate-180 text-[#143324]' : ''}`} />
            </button>
            {openSections['lien-he'] && (
              <div className="px-4 pb-3.5 pt-0.5 text-xs text-[#14281D]/90 space-y-2 border-t border-stone-100 leading-relaxed">
                <p>Quý khách có thể mang máy đến TKC Tech hoặc liên hệ qua số điện thoại hay Zalo ghi trên phiếu bán. Cung cấp số điện thoại đã đăng ký, mã phiếu hoặc IMEI/số sê-ri để nhân viên tìm đúng máy.</p>
                <p>Khi nhận máy bảo hành, cửa hàng lập phiếu ghi tình trạng, phụ kiện đi kèm và thời gian dự kiến xử lý.</p>
                <div className="p-2.5 bg-emerald-50 rounded-lg border border-emerald-200/80 text-xs text-emerald-950 font-medium space-y-1">
                  <p>• <strong>Thời gian thực hiện bảo hành không tính vào thời hạn bảo hành</strong> (thời hạn bảo hành sẽ được bảo lưu và cộng bù tương ứng).</p>
                  <p>• Chính sách của TKC Tech được áp dụng cùng các quyền của người tiêu dùng theo quy định pháp luật.</p>
                  <p className="text-stone-500 text-[11px] pt-0.5">• Quý khách vui lòng liên hệ qua số điện thoại hoặc Zalo in trực tiếp trên phiếu bán hàng / phiếu biên nhận thực tế của quý khách.</p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Bottom CTA Card */}
        <div className="bg-white rounded-2xl border border-stone-200/80 p-4 sm:p-5 text-center space-y-2 shadow-2xs">
          <div className="w-9 h-9 rounded-xl bg-[#D5EAD9] text-[#143324] mx-auto flex items-center justify-center">
            <Search className="w-5 h-5 stroke-[1.75]" />
          </div>
          <div className="space-y-0.5">
            <h3 className="text-sm sm:text-base font-bold text-[#14281D]">
              Quý khách cần tra cứu bảo hành hoặc tiến độ sửa chữa?
            </h3>
            <p className="text-xs text-stone-500 max-w-md mx-auto">
              Tra cứu nhanh thời hạn bảo hành bằng số điện thoại đăng ký lúc mua máy.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              onClick={handleGoToWarrantyLookup}
              className="w-full sm:w-auto px-6 py-2 rounded-full bg-[#143324] hover:bg-[#0f281c] text-white text-xs sm:text-sm font-bold shadow-xs transition active:scale-95 cursor-pointer min-h-[38px] flex items-center justify-center space-x-1.5"
            >
              <span>Tra cứu bảo hành</span>
            </button>
            <button
              onClick={handleGoToRepairTracking}
              className="w-full sm:w-auto px-6 py-2 rounded-full bg-[#FAF5EF] hover:bg-[#F2ECE3] text-[#14281D] text-xs sm:text-sm font-bold border border-stone-200 transition active:scale-95 cursor-pointer min-h-[38px] flex items-center justify-center space-x-1.5"
            >
              <span>Theo dõi sửa chữa</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <footer className="text-center text-xs text-stone-400 py-3 space-y-0.5 border-t border-[#E5E0D8]/60">
          <p>© {new Date().getFullYear()} TKC Tech • Cửa hàng điện thoại & Dịch vụ bảo hành, sửa chữa</p>
          <p className="text-[11px] text-stone-400/80">Giao đúng mô tả — Bao test rõ ràng — Bảo hành minh bạch</p>
        </footer>
      </div>
    </div>
  );
};
