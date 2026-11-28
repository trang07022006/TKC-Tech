import { Monitor, Package, PhoneCall, Search, Smartphone, Tag, Wrench } from 'lucide-react';
import { ThemeLangSwitcher } from '../components/ThemeLangSwitcher';
import { TravertineHeroHeader } from '../components/TravertineHeroHeader';
import { usePreferences } from '../i18n/preferences';

interface PublicPolicyPageProps {
  onNavigate?: (screenId: string) => void;
  isAdminViewing?: boolean;
}

// Mobile-first text scale: 15px body with 24px line height, slightly larger from sm upward.
const bodyText = 'text-[15px] leading-6 text-pretty sm:text-base sm:leading-relaxed';

export function PublicPolicyPage({ onNavigate, isAdminViewing }: PublicPolicyPageProps) {
  const { tr } = usePreferences();

  const coverage = [
    {
      title: tr('Máy cũ', 'Pre-owned Phone', '二手機'),
      icon: Smartphone,
      term: tr('Bảo hành 6 tháng', '6-Month Warranty', '保固 6 個月'),
      detail: tr(
        'Bao test 7 ngày, kể cả khi chọn giá giảm để bỏ gói bảo hành.',
        '7-day functional trial included, even when choosing the discounted no-warranty price.',
        '含 7 天功能測試期，即使選擇折價不附保固方案亦同享 7 天測試。'
      ),
    },
    {
      title: tr('Máy dựng theo yêu cầu', 'Custom-Built Phone', '客製組裝機'),
      icon: Wrench,
      term: tr('Bảo hành 1 tháng', '1-Month Warranty', '保固 1 個月'),
      detail: tr(
        'Bao test 7 ngày. Hạng mục bảo hành ghi trên phiếu đặt và phiếu bàn giao.',
        '7-day functional trial. Covered components are specified on the order and handover slips.',
        '含 7 天測試期。保固項目依訂購單與交機單所載為準。'
      ),
    },
    {
      title: tr('Máy thanh lý theo hiện trạng', 'As-Is Clearance Phone', '現況出清機'),
      icon: Tag,
      term: tr('Chỉ bao test', 'Trial Only', '僅提供測試期'),
      detail: tr(
        'Thời hạn và chức năng được test theo thỏa thuận ghi trên phiếu bán.',
        'Trial duration and tested functions follow the mutual agreement printed on the sales slip.',
        '測試期限與測試功能項目依雙方約定並記載於銷售單上。'
      ),
    },
    {
      title: tr('Máy mới và máy like new nguyên hộp', 'Brand-New & Boxed Like-New', '全新機與原盒近新機'),
      icon: Package,
      term: tr('Theo từng máy', 'Per Device', '依個別機型'),
      detail: tr(
        'Trước khi mua, xem thời hạn, phạm vi và nơi tiếp nhận trên phiếu bán. Bảo hành hãng (nếu có) ghi riêng.',
        'Check duration, scope, and service provider on the sales slip before purchase. Official brand warranty (if any) is noted separately.',
        '購買前請於銷售單確認保固期限、範圍與受理單位；原廠保固（如有）將另行註明。'
      ),
    },
  ];

  const navigate = (screen: string, path: string) => {
    if (onNavigate) onNavigate(screen);
    else window.location.assign(path);
  };

  return (
    <div className="min-h-screen overflow-x-hidden tkc-bg-travertine text-[#24160c] antialiased">
      <div className="mx-auto max-w-6xl space-y-5 px-4 pb-10 sm:space-y-6 sm:px-6 lg:px-8">
        <TravertineHeroHeader
          topRight={
            <div className="flex items-center gap-2 sm:gap-3">
              <ThemeLangSwitcher compact />
              <nav
                aria-label={tr('Điều hướng', 'Navigation', '導覽')}
                className="flex items-center gap-1 whitespace-nowrap text-[13px] font-semibold sm:gap-2 sm:text-sm"
              >
                <button
                  onClick={() => navigate('track-repair', '/track/repair')}
                  className="min-h-10 px-3 rounded-full bg-white/75 backdrop-blur-md border border-[#d9c7af]/80 text-[#2c1a0e] hover:bg-white transition cursor-pointer"
                >
                  {tr('Theo dõi sửa chữa', 'Repair Tracking', '維修進度')}
                </button>
                {isAdminViewing && onNavigate && (
                  <button
                    onClick={() => onNavigate('dashboard')}
                    className="min-h-10 px-3 rounded-full bg-[#2c1a0e] text-[#faf4eb] hover:bg-[#3d2817] transition cursor-pointer"
                  >
                    <span className="sm:hidden">{tr('Quản trị', 'Admin', '後台')}</span>
                    <span className="hidden sm:inline">{tr('Về bảng quản trị', 'Back to Admin', '返回管理後台')}</span>
                  </button>
                )}
              </nav>
            </div>
          }
          title={tr('Quy định bảo hành', 'Sales & Warranty Policy', '購機與保固條款')}
          subtitle={tr(
            'Thời hạn bao test và bảo hành theo từng loại máy.',
            'Trial period and warranty coverage by device category.',
            '各類手機之測試期限與保固權益說明。'
          )}
          actions={
            <button
              onClick={() => navigate('track-warranty', '/bao-hanh')}
              className="inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#2c1a0e] px-5 py-2.5 text-center text-sm font-semibold leading-snug text-[#faf4eb] hover:bg-[#3d2817] shadow-md transition cursor-pointer"
            >
              <Search aria-hidden="true" size={16} className="shrink-0" />
              {tr(
                'Tra cứu bảo hành bằng số điện thoại',
                'Look up warranty by phone number',
                '以電話號碼查詢保固'
              )}
            </button>
          }
        />

        <section id="thoi-han" aria-labelledby="bang-thoi-han">
          <h2 id="bang-thoi-han" className="text-lg font-bold sm:text-xl">
            {tr('Thời hạn theo loại máy', 'Coverage by Device Category', '各機型測試與保固期限')}
          </h2>
          <p className="mt-0.5 text-sm text-stone-600">
            {tr(
              'Thời hạn tại TKC Tech tính từ ngày bàn giao máy.',
              'Warranty periods at TKC Tech start from the device handover date.',
              'TKC Tech 保固與測試期均自交機當日起算。'
            )}
          </p>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:gap-3 md:grid-cols-2 lg:grid-cols-4">
            {coverage.map(({ title, icon: Icon, term, detail }) => (
              <article
                key={title}
                className="flex gap-3 rounded-xl border border-stone-200 bg-white p-3.5 first:border-emerald-200 first:bg-[#E2EFE3] sm:p-4 lg:flex-col lg:gap-2"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#143324]/10 text-[#143324]">
                  <Icon aria-hidden="true" className="size-[18px]" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-semibold leading-snug">{title}</h3>
                  <p className="mt-0.5 text-lg font-bold leading-tight sm:text-xl">{term}</p>
                  <p className="mt-1 text-sm leading-6 text-pretty text-stone-700">{detail}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-amber-200 bg-[#FFF6DB] p-4 sm:p-5" aria-labelledby="hien-thi">
          <h2 id="hien-thi" className="flex items-center gap-2 text-base font-bold sm:text-lg">
            <Monitor aria-hidden="true" size={20} className="shrink-0" />{' '}
            {tr('Lỗi hiển thị màn hình', 'Screen Display Faults', '螢幕顯示異常特別條款')}
          </h2>
          <div className={`mt-3 space-y-3 ${bodyText}`}>
            <p className="border-l-2 border-amber-400 pl-3">
              <strong className="block">
                {tr('Sau khi giao máy.', 'After handover.', '交機之後新發生：')}
              </strong>{' '}
              {tr(
                'Sọc, đốm, chảy mực hoặc mất hình mới phát sinh chỉ được hỗ trợ sửa có phí, kể cả trong 7 ngày bao test và khi tem còn nguyên.',
                'Newly occurring lines, spots, ink bleed, or blank display are supported via paid repair only, even within the 7-day trial and with intact warranty seals.',
                '新出現之線條、黑點、漏液或無畫面僅提供付費維修優惠協助，即使於 7 天測試期內且保固貼紙完整亦同。'
              )}
            </p>
            <p className="border-l-2 border-emerald-600 pl-3">
              <strong className="block">
                {tr('Ngay lúc giao máy.', 'At handover.', '交機當下即存在：')}
              </strong>{' '}
              {tr(
                'Nếu màn hình hoặc tình trạng máy khác mô tả đã cam kết, TKC Tech hoàn tiền, đổi máy đúng mô tả hoặc cùng khách thống nhất cách xử lý khác. Áp dụng cả với máy thanh lý và máy mua giá giảm.',
                'If the screen or device condition differs from the committed description on the slip, TKC Tech offers a full refund, a matching replacement, or another mutually agreed remedy—including clearance and discounted devices.',
                '若螢幕或機況與銷售單承諾之描述不符，TKC Tech 將全額退款、更換相符手機或依雙方同意方式處理（現況出清機與折價機亦適用）。'
              )}
            </p>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5" aria-labelledby="tiep-nhan">
          <h2 id="tiep-nhan" className="flex items-center gap-2 text-base font-bold sm:text-lg">
            <PhoneCall aria-hidden="true" size={19} className="shrink-0" />{' '}
            {tr('Tiếp nhận và hỗ trợ', 'Claims & Support', '保固受理與支援方式')}
          </h2>
          <p className={`mt-2 ${bodyText}`}>
            {tr(
              'Khi máy có lỗi, hãy mang máy đến TKC Tech hoặc liên hệ số điện thoại, Zalo trên phiếu bán. Cung cấp số điện thoại đã đăng ký, mã phiếu hoặc IMEI để cửa hàng tra cứu.',
              'If an issue arises, bring the device to TKC Tech or contact the phone/Zalo number printed on your sales slip. Share your registered phone number, slip code, or IMEI for lookup.',
              '手機發生異常時，請攜帶手機至 TKC Tech 或透過銷售單上之電話／Zalo 聯繫，並提供登記電話、單號或 IMEI 以便查詢。'
            )}
          </p>
          <ul className={`mt-3 list-disc space-y-2.5 pl-5 marker:text-emerald-700 ${bodyText}`}>
            <li>
              <strong>{tr('Trong hạn.', 'Within coverage.', '保固期限內：')}</strong>{' '}
              {tr(
                'Cửa hàng đối chiếu lỗi với phạm vi bao test hoặc bảo hành ghi trên phiếu. Thời gian cửa hàng giữ máy để bảo hành được cộng bù vào thời hạn bảo hành.',
                'We verify the fault against the trial or warranty scope on your slip. Time spent holding your device for warranty service is added back to your warranty period.',
                '門市將核對銷售單所載之測試或保固範圍；留機保固維修期間將順延補回保固效期。'
              )}
            </li>
            <li>
              <strong>{tr('Ngoài phạm vi bảo hành.', 'Exclusions.', '非保固範圍：')}</strong>{' '}
              {tr(
                'TKC Tech kiểm tra và giải thích khi từ chối bảo hành hạng mục có tem bị rách hoặc hư hỏng do rơi, va đập hay vào nước sau bàn giao.',
                'TKC Tech inspects and explains warranty refusal for components with torn seals or damage caused by drops, impacts, or liquid ingress after handover.',
                '若保固貼紙破損，或交機後因摔落、撞擊、進水受潮導致損壞，門市檢測後將清楚說明不予保固之原因。'
              )}
            </li>
            <li>
              <strong>{tr('Sửa có phí.', 'Discounted paid repair.', '付費維修支援：')}</strong>{' '}
              {tr(
                'Cửa hàng báo giá, thỏa thuận mức giảm với khách và chỉ sửa khi khách đồng ý số tiền cuối cùng.',
                'We quote the repair cost, agree on a support discount with you, and proceed only after you approve the final amount.',
                '門市會先報價並與客戶協議優惠折減金額，經客戶同意最終費用後才會進行維修。'
              )}
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
