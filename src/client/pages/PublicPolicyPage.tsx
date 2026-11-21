import React from 'react';
import {
  Tag,
  CheckCircle2,
  Calendar,
  AlertTriangle,
  ShoppingBag,
  Clock,
  ShieldAlert,
  Wrench,
  PhoneCall,
  Search,
  ArrowDown,
  ShieldCheck,
} from 'lucide-react';

interface PublicPolicyPageProps {
  onNavigate?: (screenId: string) => void;
  isAdminViewing?: boolean;
}

export const PublicPolicyPage: React.FC<PublicPolicyPageProps> = ({ onNavigate, isAdminViewing }) => {
  const scrollToPricingTable = () => {
    document.getElementById('bang-thoi-han')?.scrollIntoView({ behavior: 'smooth' });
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
    <div className="min-h-screen bg-[#f0f2f5] text-slate-800 antialiased py-6 sm:py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {isAdminViewing && onNavigate && (
          <div className="bg-white/80 backdrop-blur-md border border-slate-200/80 px-4 py-2.5 rounded-2xl flex items-center justify-between text-xs shadow-2xs">
            <span className="text-slate-500 font-medium">Đang xem trước giao diện công khai cho khách</span>
            <button
              onClick={() => onNavigate('dashboard')}
              className="px-3 py-1 bg-slate-900 text-white font-bold rounded-full hover:bg-slate-800 cursor-pointer transition"
            >
              Về bảng quản trị
            </button>
          </div>
        )}

        {/* Hero Section */}
        <header className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs text-center relative overflow-hidden">
          <div className="inline-flex items-center space-x-2 px-3 py-1 bg-emerald-50 border border-emerald-200/80 rounded-full text-emerald-800 text-xs font-bold mb-4">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>TKC Tech • Quy Trình Bán Hàng & Dịch Vụ Khách Hàng</span>
          </div>

          {/* iPhone Wireframe + 3-Camera Icon */}
          <div className="flex items-center justify-center space-x-4 my-2">
            <svg className="w-9 h-14 text-slate-800" viewBox="0 0 40 64" fill="none" aria-label="Mặt trước iPhone">
              <rect x="2" y="2" width="36" height="60" rx="9" stroke="currentColor" strokeWidth="2.5" />
              <rect x="13" y="6" width="14" height="4" rx="2" fill="currentColor" />
              <line x1="8" y1="56" x2="32" y2="56" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
            <svg className="w-9 h-14 text-slate-700" viewBox="0 0 40 64" fill="none" aria-label="Mặt sau 3 camera">
              <rect x="2" y="2" width="36" height="60" rx="9" stroke="currentColor" strokeWidth="2.5" fill="#f8fafc" />
              <rect x="5" y="5" width="16" height="18" rx="4" stroke="currentColor" strokeWidth="1.5" fill="#f1f5f9" />
              <circle cx="10" cy="10" r="2.5" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="10" cy="18" r="2.5" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="16" cy="14" r="2.5" stroke="currentColor" strokeWidth="1.5" />
              <circle cx="20" cy="33" r="3" fill="currentColor" opacity="0.3" />
            </svg>
          </div>

          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-slate-900 tracking-tight mt-3">
            Chính Sách Bán Điện Thoại & Bảo Hành
          </h1>

          <div className="mt-4 p-4 bg-slate-50/90 border border-slate-200/80 rounded-2xl max-w-2xl mx-auto text-xs sm:text-sm text-slate-700 font-medium leading-relaxed">
            <strong className="text-slate-900 font-bold block mb-1">Cam kết cốt lõi tại TKC Tech:</strong>
            TKC Tech cam kết giao đúng chiếc máy và đúng tình trạng đã mô tả. Trước khi thanh toán, quý khách luôn có thể kiểm tra máy và đối chiếu từng chi tiết trên phiếu bán.
          </div>

          <div className="mt-5">
            <button
              onClick={scrollToPricingTable}
              className="inline-flex items-center space-x-2 px-5 py-2.5 rounded-full bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-bold shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <span>Xem thời hạn theo loại máy</span>
              <ArrowDown className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Section A: Cam kết giao máy đúng mô tả */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <Tag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">A. Cam Kết Giao Máy Đúng Mô Tả</h2>
              <p className="text-xs text-slate-500">Minh bạch từng linh kiện, ngoại hình và đối chiếu phiếu bán trước thanh toán</p>
            </div>
          </div>

          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-3">
            <p>
              TKC Tech giao đúng chiếc máy và đúng tình trạng đã mô tả. Trước khi thanh toán, quý khách có thể kiểm tra máy và đối chiếu với phiếu bán hàng của cửa hàng.
            </p>
            <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-4 space-y-2">
              <span className="font-bold text-slate-900 text-xs block uppercase tracking-wider">Phiếu bán hàng của TKC Tech ghi rõ:</span>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600">
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Tên máy và phiên bản bộ nhớ (dung lượng)</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Mã số IMEI hoặc số sê-ri duy nhất của máy</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Đánh giá tình trạng ngoại hình thực tế</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Tình trạng hiển thị và cảm ứng</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Lỗi đã biết trước (nếu có thỏa thuận)</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Linh kiện đã thay mà cửa hàng xác minh được</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Phụ kiện thực giao</span></li>
                <li className="flex items-center space-x-2"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /><span>Máy like new nguyên hộp: ghi rõ hộp đi kèm có trùng IMEI hoặc số sê-ri với máy hay không</span></li>
              </ul>
            </div>
            <div className="p-3.5 bg-blue-50/80 border border-blue-200/70 rounded-2xl text-xs text-blue-950 font-medium">
              <strong className="font-bold">Cam kết xử lý sai khác: </strong>
              Nếu tình trạng máy ngay lúc bàn giao khác với mô tả đã cam kết, TKC Tech sẽ hoàn tiền, đổi máy đúng mô tả hoặc thực hiện phương án khác mà hai bên đồng ý. Cam kết này áp dụng cả với máy thanh lý và máy cũ mua giá giảm do quý khách không chọn gói bảo hành.
            </div>
          </div>
        </section>

        {/* Section B: Bao test và bảo hành theo từng loại máy */}
        <section id="bang-thoi-han" className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">B. Bao Test Và Bảo Hành Theo Từng Loại Máy</h2>
              <p className="text-xs text-slate-500">Quy định cụ thể về thời gian dùng thử (bao test) và gói bảo hành tại TKC Tech</p>
            </div>
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200/80 shadow-2xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-700 font-bold uppercase text-[11px]">
                  <th className="py-3 px-4 w-1/4">Loại máy</th>
                  <th className="py-3 px-4 w-1/4">Bao test</th>
                  <th className="py-3 px-4 w-1/2">Bảo hành</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                <tr className="hover:bg-slate-50/50">
                  <td className="py-3.5 px-4 font-bold text-slate-900">Máy cũ</td>
                  <td className="py-3.5 px-4 font-semibold text-emerald-700">7 ngày</td>
                  <td className="py-3.5 px-4">
                    6 tháng tại TKC Tech. Quý khách có thể chọn giá giảm nếu không lấy gói bảo hành 6 tháng. Quý khách chọn phương án này <strong>vẫn được bao test 7 ngày</strong>.
                  </td>
                </tr>
                <tr className="hover:bg-slate-50/50">
                  <td className="py-3.5 px-4 font-bold text-slate-900">Máy dựng theo yêu cầu</td>
                  <td className="py-3.5 px-4 font-semibold text-emerald-700">7 ngày</td>
                  <td className="py-3.5 px-4">1 tháng tại TKC Tech. Hạng mục được bảo hành ghi trên phiếu đặt và phiếu bàn giao.</td>
                </tr>
                <tr className="hover:bg-slate-50/50">
                  <td className="py-3.5 px-4 font-bold text-slate-900">Máy dựng thanh lý theo hiện trạng</td>
                  <td className="py-3.5 px-4 text-slate-600">Thời hạn và chức năng được test do hai bên thống nhất, ghi trên phiếu bán.</td>
                  <td className="py-3.5 px-4 text-amber-700 font-medium">Chỉ bao test theo thỏa thuận, không kèm gói bảo hành của TKC Tech. Không mặc định nhóm này có 7 ngày bao test.</td>
                </tr>
                <tr className="hover:bg-slate-50/50">
                  <td className="py-3.5 px-4 font-bold text-slate-900">Máy mới và máy like new nguyên hộp</td>
                  <td className="py-3.5 px-4 text-slate-600">Xác nhận theo từng máy trước khi mua</td>
                  <td className="py-3.5 px-4">Phiếu bán ghi thời hạn, phạm vi và đơn vị tiếp nhận bảo hành của chính chiếc máy đó. Không tự đặt một thời hạn chung hoặc mặc định tất cả đều có bảo hành hãng.</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Mobile Card-Based Responsive View */}
          <div className="md:hidden space-y-3">
            <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900 text-sm">Máy cũ</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">Phổ biến</span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div className="bg-white p-2 rounded-xl border border-slate-200/60"><span className="text-[10px] text-slate-400 font-bold block uppercase">Bao test</span><span className="text-emerald-700 font-extrabold text-xs">7 ngày</span></div>
                <div className="bg-white p-2 rounded-xl border border-slate-200/60"><span className="text-[10px] text-slate-400 font-bold block uppercase">Bảo hành</span><span className="text-slate-900 font-extrabold text-xs">6 tháng tại TKC Tech</span></div>
              </div>
              <p className="text-xs text-slate-600 pt-1 leading-relaxed">
                Quý khách có thể chọn giá giảm nếu không lấy gói bảo hành 6 tháng. Quý khách chọn phương án này <strong>vẫn được bao test 7 ngày</strong>.
              </p>
            </div>

            <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-4 space-y-2">
              <span className="font-bold text-slate-900 text-sm block">Máy dựng theo yêu cầu</span>
              <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                <div className="bg-white p-2 rounded-xl border border-slate-200/60"><span className="text-[10px] text-slate-400 font-bold block uppercase">Bao test</span><span className="text-emerald-700 font-extrabold text-xs">7 ngày</span></div>
                <div className="bg-white p-2 rounded-xl border border-slate-200/60"><span className="text-[10px] text-slate-400 font-bold block uppercase">Bảo hành</span><span className="text-slate-900 font-extrabold text-xs">1 tháng tại TKC Tech</span></div>
              </div>
              <p className="text-xs text-slate-600 pt-1 leading-relaxed">Hạng mục được bảo hành ghi trên phiếu đặt và phiếu bàn giao.</p>
            </div>

            <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-4 space-y-2">
              <span className="font-bold text-slate-900 text-sm block">Máy dựng thanh lý theo hiện trạng</span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/60"><span className="text-[10px] text-slate-400 font-bold block uppercase">Bao test</span><span className="text-slate-700 font-medium text-xs block">Thời hạn và chức năng được test do hai bên thống nhất, ghi trên phiếu bán (Không mặc định 7 ngày).</span></div>
                <div className="bg-white p-2.5 rounded-xl border border-slate-200/60"><span className="text-[10px] text-slate-400 font-bold block uppercase">Bảo hành</span><span className="text-amber-700 font-bold text-xs block">Chỉ bao test theo thỏa thuận, không kèm gói bảo hành của TKC Tech.</span></div>
              </div>
            </div>

            <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-4 space-y-2">
              <span className="font-bold text-slate-900 text-sm block">Máy mới và máy like new nguyên hộp</span>
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/60 text-xs">
                <span className="text-[10px] text-slate-400 font-bold block uppercase">Bao test & Bảo hành</span>
                <span className="text-slate-700 font-medium text-xs block leading-relaxed">
                  Xác nhận theo từng máy trước khi mua. Phiếu bán ghi thời hạn, phạm vi và đơn vị tiếp nhận bảo hành của chính chiếc máy đó. Không tự đặt một thời hạn chung hoặc mặc định tất cả đều có bảo hành hãng.
                </span>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-600 bg-slate-50 p-3.5 rounded-2xl border border-slate-100 space-y-1">
            <p>• Quý khách có thể xem ngày bàn giao, ngày cuối bao test và ngày hết hạn bảo hành của từng hạng mục trên phiếu bán.</p>
            <p>• Với máy cũ mua theo giá giảm, phiếu ghi lựa chọn của khách, số tiền giảm và giá thực trả.</p>
          </div>

          {/* Highlight Frame: LƯU Ý VỀ HIỂN THỊ MÀN HÌNH */}
          <div className="p-5 sm:p-6 bg-amber-50/90 border-2 border-amber-300 rounded-3xl text-amber-950 space-y-3.5 shadow-xs">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-full bg-amber-200 text-amber-900 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <h3 className="text-base sm:text-lg font-black tracking-tight text-amber-950 uppercase">
                Lưu Ý Về Hiển Thị Màn Hình
              </h3>
            </div>

            <div className="text-xs sm:text-sm leading-relaxed space-y-3">
              <div className="p-3.5 bg-white/80 rounded-2xl border border-amber-200 space-y-1.5">
                <strong className="text-amber-900 font-bold block text-xs sm:text-sm">
                  1. Lỗi hiển thị mới phát sinh sau bàn giao:
                </strong>
                <p>
                  Lỗi hiển thị mới phát sinh sau bàn giao, như <strong>sọc màn, đốm, chảy mực hoặc mất hình</strong>, nằm ngoài phạm vi bao test và gói bảo hành của TKC Tech.
                </p>
                <div className="p-2.5 bg-amber-100/60 rounded-xl text-xs text-amber-900 italic">
                  <strong>Ví dụ cụ thể: </strong>
                  Nếu lúc giao màn hình hiển thị bình thường nhưng đến <strong>ngày thứ ba</strong> mới xuất hiện sọc, cửa hàng chỉ hỗ trợ sửa chữa có tính phí theo thỏa thuận. Điều này áp dụng kể cả khi tem còn nguyên và máy không có dấu hiệu rơi hoặc vào nước.
                </div>
              </div>

              <div className="p-3.5 bg-white/80 rounded-2xl border border-amber-200 space-y-1.5">
                <strong className="text-amber-900 font-bold block text-xs sm:text-sm">
                  2. Máy đã có sọc ngay lúc bàn giao:
                </strong>
                <p>
                  Nếu máy đã có sọc ngay lúc bàn giao trong khi phiếu bán ghi màn hình hiển thị bình thường, TKC Tech xử lý theo <strong>cam kết giao đúng mô tả</strong>: hoàn tiền, đổi máy đúng mô tả hoặc thực hiện phương án khác mà hai bên đồng ý.
                </p>
              </div>

              <p className="text-[11px] sm:text-xs text-amber-900 font-medium pt-1">
                * Giữ đúng phạm vi là “lỗi hiển thị”. Không tự mở rộng điều khoản thành loại trừ mọi lỗi cảm ứng hoặc mọi linh kiện thuộc cụm màn hình. Đây là phạm vi gói của cửa hàng. Quyền lợi bảo hành hãng, nếu có, được ghi riêng trên phiếu.
              </p>
            </div>
          </div>
        </section>

        {/* Section C: Đặt máy và dựng máy theo yêu cầu */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">C. Đặt Máy Và Dựng Máy Theo Yêu Cầu</h2>
              <p className="text-xs text-slate-500">Xác nhận chi tiết trước khi nhận cọc và trao đổi trước khi thay đổi</p>
            </div>
          </div>
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-2">
            <p>
              Trước khi nhận đơn, TKC Tech cùng khách xác nhận mẫu máy, tình trạng hoặc cấu hình yêu cầu, linh kiện, giá, ngày giao dự kiến và điều kiện xử lý tiền cọc nếu có.
            </p>
            <p>
              Nếu cần thay đổi linh kiện, tình trạng, giá hoặc ngày giao, cửa hàng trao đổi và nhận được sự đồng ý của khách trước khi tiếp tục.
            </p>
          </div>
        </section>

        {/* Section D: Khi máy phát sinh lỗi trong thời gian bao test */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">D. Khi Máy Phát Sinh Lỗi Trong Thời Gian Bao Test</h2>
              <p className="text-xs text-slate-500">Tiếp nhận, đối chiếu tình trạng và phương án xử lý cho lỗi đã xác nhận</p>
            </div>
          </div>
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-2">
            <p>
              Nếu một chức năng thuộc phạm vi bao test phát sinh lỗi, khách có thể liên hệ trong thời hạn ghi trên phiếu. TKC Tech tiếp nhận máy, đối chiếu tình trạng lúc giao và trao đổi phương án xử lý cho lỗi đã xác nhận.
            </p>
            <p className="font-semibold text-slate-900">
              * Không diễn giải “bao test” thành cam kết đổi trả vô điều kiện.
            </p>
          </div>
        </section>

        {/* Section E: Tem bảo hành, rơi vỡ và vào nước */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">E. Tem Bảo Hành, Rơi Vỡ Và Vào Nước</h2>
              <p className="text-xs text-slate-500">Quy tắc đối chiếu tem và các trường hợp từ chối bảo hành</p>
            </div>
          </div>
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-2.5">
            <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-2xl">
              <strong className="text-slate-900 block font-bold mb-0.5">Khi tem bảo hành bị làm rách:</strong>
              TKC Tech đối chiếu tem, IMEI hoặc số sê-ri và tình trạng lúc giao. Cửa hàng giải thích cho khách căn cứ từ chối bảo hành đối với hạng mục có tem bị rách.
            </div>
            <div className="p-3 bg-slate-50 border border-slate-200/60 rounded-2xl">
              <strong className="text-slate-900 block font-bold mb-0.5">Rơi vỡ và chất lỏng xâm nhập:</strong>
              Gói bảo hành của TKC Tech không bao gồm hư hỏng do máy bị rơi, va đập hoặc chất lỏng xâm nhập sau khi bàn giao. Cửa hàng kiểm tra và thông báo hạng mục bị hư hỏng cùng lý do cho khách.
            </div>
          </div>
        </section>

        {/* Section F: Hỗ trợ sửa chữa ngoài bảo hành */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">F. Hỗ Trợ Sửa Chữa Ngoài Bảo Hành</h2>
              <p className="text-xs text-slate-500">Giảm chi phí theo thỏa thuận riêng, minh bạch báo giá trước khi sửa</p>
            </div>
          </div>
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-2">
            <p>
              TKC Tech hỗ trợ giảm chi phí sửa chữa theo thỏa thuận riêng với từng khách và từng lỗi. Cửa hàng báo giá ban đầu, khoản giảm và số tiền cuối cùng khách cần trả.
            </p>
            <p>
              Cửa hàng chỉ tiến hành sửa sau khi khách đồng ý. Không tự ghi một tỷ lệ giảm hoặc số tiền giảm cố định lên website.
            </p>
          </div>
        </section>

        {/* Section G: Cách yêu cầu hỗ trợ */}
        <section className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-7 shadow-2xs space-y-4">
          <div className="flex items-center space-x-3 pb-3 border-b border-slate-100">
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <PhoneCall className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900">G. Cách Yêu Cầu Hỗ Trợ</h2>
              <p className="text-xs text-slate-500">Kênh liên hệ, phiếu nhận máy và bảo lưu thời hạn bảo hành</p>
            </div>
          </div>
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed space-y-2.5">
            <p>
              Khách có thể mang máy đến TKC Tech hoặc liên hệ qua số điện thoại hay Zalo ghi trên phiếu bán. Khách có thể cung cấp số điện thoại đã đăng ký, mã phiếu hoặc IMEI/số sê-ri để nhân viên tìm đúng máy.
            </p>
            <p>
              Khi nhận máy bảo hành, cửa hàng lập phiếu ghi tình trạng, phụ kiện đi kèm và thời gian dự kiến xử lý.
            </p>
            <div className="p-3 bg-emerald-50/80 border border-emerald-200/70 rounded-2xl text-xs text-emerald-900 space-y-1 font-medium">
              <p>• <strong>Thời gian thực hiện bảo hành không tính vào thời hạn bảo hành</strong> (thời hạn bảo hành sẽ được bảo lưu và cộng bù tương ứng).</p>
              <p>• Chính sách của TKC Tech được áp dụng cùng các quyền của người tiêu dùng theo quy định pháp luật.</p>
              <p className="text-slate-500 text-[11px] pt-0.5">• Lưu ý: Quý khách vui lòng liên hệ qua số điện thoại hoặc Zalo in trực tiếp trên phiếu bán hàng / phiếu biên nhận thực tế của quý khách.</p>
            </div>
          </div>
        </section>

        {/* Bottom CTA / Action Bar */}
        <div className="bg-white rounded-3xl border border-slate-200/80 p-6 sm:p-8 shadow-2xs text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 mx-auto flex items-center justify-center">
            <Search className="w-6 h-6" />
          </div>
          <h3 className="text-lg sm:text-xl font-bold text-slate-900">
            Quý Khách Cần Tra Cứu Bảo Hành Hoặc Tiến Độ Sửa Chữa?
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
            Quý khách có thể tra cứu nhanh thời hạn bảo hành còn lại bằng số điện thoại đăng ký lúc mua máy.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              onClick={handleGoToWarrantyLookup}
              className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs sm:text-sm font-bold shadow-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center space-x-2"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Tra cứu bảo hành</span>
            </button>
            <button
              onClick={handleGoToRepairTracking}
              className="w-full sm:w-auto px-6 py-3 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center space-x-2"
            >
              <Wrench className="w-4 h-4" />
              <span>Theo dõi sửa chữa</span>
            </button>
          </div>
        </div>

        {/* Public Footer */}
        <footer className="text-center text-xs text-slate-400 py-4 space-y-1">
          <p>© {new Date().getFullYear()} TKC Tech • Cửa hàng điện thoại & Dịch vụ bảo hành, sửa chữa</p>
          <p className="text-[11px]">Giao đúng mô tả — Bao test rõ ràng — Bảo hành minh bạch</p>
        </footer>
      </div>
    </div>
  );
};
