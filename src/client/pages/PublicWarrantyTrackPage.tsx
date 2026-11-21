import React, { useState } from 'react';
import {
  Phone,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  QrCode,
  Smartphone,
  Calendar,
  Layers,
  Clock,
  HelpCircle,
  FileText,
  ArrowRight,
} from 'lucide-react';
import { formatVietnamDate } from '../../domain/dates';

interface WarrantyItem {
  entitlement_code: string;
  device: string;
  component: string;
  start_date: string;
  end_date: string;
  status: string;
  status_label: string;
  is_valid: boolean;
  days_remaining?: number;
  terms?: string;
}

interface PublicWarrantyTrackPageProps {
  onNavigate?: (screenId: string) => void;
}

export const PublicWarrantyTrackPage: React.FC<PublicWarrantyTrackPageProps> = ({ onNavigate }) => {
  // Method: 'PHONE' (default) or 'TOKEN' (supplementary)
  const [lookupMethod, setLookupMethod] = useState<'PHONE' | 'TOKEN'>('PHONE');

  const handleGoToPolicy = () => {
    if (onNavigate) {
      onNavigate('chinh-sach');
    } else {
      window.location.href = '/chinh-sach';
    }
  };

  // Input states
  const [phoneInput, setPhoneInput] = useState('');
  const [tokenInput, setTokenInput] = useState(() => {
    // Check if token was provided in URL path e.g. /track/:token or query ?token=...
    const path = window.location.pathname;
    if (path.startsWith('/track/') && !path.startsWith('/track/warranty') && !path.startsWith('/track/repair')) {
      return path.replace('/track/', '').trim();
    }
    const params = new URLSearchParams(window.location.search);
    return params.get('token') || params.get('code') || '';
  });

  // Results & status states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchedPhone, setSearchedPhone] = useState<string | null>(null);
  const [warranties, setWarranties] = useState<WarrantyItem[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Auto-trigger token lookup if URL contained token
  React.useEffect(() => {
    if (tokenInput && lookupMethod === 'PHONE') {
      setLookupMethod('TOKEN');
      handleTokenSearchWithVal(tokenInput);
    }
  }, []);

  const handleTokenSearchWithVal = async (val: string) => {
    const clean = val.trim();
    if (!clean) return;

    setLoading(true);
    setError(null);
    setWarranties([]);
    setHasSearched(false);

    try {
      const res = await fetch(`/api/public/track/${encodeURIComponent(clean)}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không tìm thấy thông tin bảo hành với mã này');
      }

      if (data.type !== 'WARRANTY') {
        throw new Error('Mã này là phiếu sửa chữa. Vui lòng chuyển sang cổng Theo dõi sửa chữa.');
      }

      setSearchedPhone(null);
      setWarranties([data.warranty]);
      setHasSearched(true);
    } catch (err: any) {
      setError(err.message || 'Lỗi tra cứu mã bí mật');
    } finally {
      setLoading(false);
    }
  };

  // Handle Lookup by Phone Number via POST
  const handlePhoneSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phoneInput.trim();
    if (!clean) return;

    setLoading(true);
    setError(null);
    setWarranties([]);
    setHasSearched(false);

    try {
      const res = await fetch('/api/public/warranty/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clean }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Lỗi tra cứu thông tin bảo hành');
      }

      setSearchedPhone(data.phone_searched || clean);
      setWarranties(data.warranties || []);
      setHasSearched(true);
    } catch (err: any) {
      setError(err.message || 'Không thể kết nối đến máy chủ tra cứu');
    } finally {
      setLoading(false);
    }
  };

  // Handle Supplementary Lookup by Secret Token / QR code
  const handleTokenSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tokenInput.trim();
    if (!clean) return;

    setLoading(true);
    setError(null);
    setWarranties([]);
    setHasSearched(false);

    try {
      const res = await fetch(`/api/public/track/${encodeURIComponent(clean)}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không tìm thấy thông tin bảo hành với mã này');
      }

      if (data.type !== 'WARRANTY') {
        throw new Error('Mã này là phiếu sửa chữa. Vui lòng chuyển sang cổng Theo dõi sửa chữa.');
      }

      setSearchedPhone(null);
      setWarranties([data.warranty]);
      setHasSearched(true);
    } catch (err: any) {
      setError(err.message || 'Lỗi tra cứu mã bí mật');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto py-8 px-4 sm:px-6">
      {/* Title Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#065f46] text-white shadow-md mb-3">
          <ShieldCheck className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Tra Cứu Bảo Hành Điện Tử
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-lg mx-auto">
          Tra cứu thời hạn và quyền lợi bảo hành bằng số điện thoại đăng ký khi mua hoặc sửa máy tại TKC Tech.
        </p>

        {/* Lookup Method Switcher */}
        <div className="inline-flex bg-slate-200/70 p-1 rounded-xl mt-5 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setLookupMethod('PHONE');
              setError(null);
              setHasSearched(false);
            }}
            className={`px-4 py-1.5 rounded-lg transition cursor-pointer flex items-center ${
              lookupMethod === 'PHONE'
                ? 'bg-white text-emerald-800 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Phone className="w-3.5 h-3.5 mr-1.5" />
            Tra cứu bằng Số điện thoại
          </button>
          <button
            type="button"
            onClick={() => {
              setLookupMethod('TOKEN');
              setError(null);
              setHasSearched(false);
            }}
            className={`px-4 py-1.5 rounded-lg transition cursor-pointer flex items-center ${
              lookupMethod === 'TOKEN'
                ? 'bg-white text-emerald-800 font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 mr-1.5" />
            Mã QR / Mã bí mật (Bổ sung)
          </button>
        </div>
      </div>

      {/* Main Search Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-6 mb-6">
        {lookupMethod === 'PHONE' ? (
          // Form 1: Phone Search (Primary)
          <form onSubmit={handlePhoneSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Nhập số điện thoại của bạn
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Nhập số điện thoại của bạn (ví dụ: 0901234567)"
                  required
                  autoFocus
                  className="w-full pl-11 pr-4 py-3 bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl text-sm sm:text-base font-semibold shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 transition"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-400 font-medium leading-relaxed">
                * Kết quả chỉ hiển thị thông tin bảo hành thiết bị và thời hạn; không lộ tên đầy đủ hay số liệu tài chính.
              </p>
              <button
                type="submit"
                disabled={loading || !phoneInput.trim()}
                className="px-6 py-2.5 bg-[#065f46] hover:bg-[#047857] disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
              >
                {loading ? 'Đang kiểm tra...' : 'Tra cứu bảo hành'}
              </button>
            </div>
          </form>
        ) : (
          // Form 2: Token Search (Supplementary)
          <form onSubmit={handleTokenSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Nhập mã bí mật hoặc quét mã QR in trên phiếu
              </label>
              <div className="relative">
                <QrCode className="absolute left-3.5 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Ví dụ: BH-2026-0001 hoặc mã token bí mật..."
                  required
                  autoFocus
                  className="w-full pl-11 pr-4 py-3 bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl text-sm sm:text-base font-mono font-semibold shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 transition"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={loading || !tokenInput.trim()}
                className="px-6 py-2.5 bg-[#065f46] hover:bg-[#047857] disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center"
              >
                {loading ? 'Đang kiểm tra...' : 'Tra cứu mã bí mật'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Policy Link Near Search Form */}
      <div className="flex items-center justify-center -mt-2 mb-6">
        <button
          type="button"
          onClick={handleGoToPolicy}
          className="inline-flex items-center space-x-2 px-4 py-2 rounded-full bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 hover:text-[#0071e3] border border-slate-200/90 shadow-2xs transition-all cursor-pointer group"
        >
          <FileText className="w-3.5 h-3.5 text-blue-600 group-hover:scale-110 transition-transform" />
          <span>Chính sách bán hàng & bảo hành tại TKC Tech</span>
          <ArrowRight className="w-3.5 h-3.5 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
        </button>
      </div>

      {/* Error Notice */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-start space-x-3 mb-6 animate-in fade-in">
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
          <div className="text-xs sm:text-sm font-medium leading-relaxed">{error}</div>
        </div>
      )}

      {/* Results Section */}
      {hasSearched && (
        <div className="space-y-4 animate-in fade-in">
          {/* Result Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                {warranties.length > 0 ? (
                  <>
                    Tìm thấy <span className="text-emerald-700">{warranties.length}</span> quyền bảo hành
                    {searchedPhone ? ` cho số ${searchedPhone}` : ''}
                  </>
                ) : (
                  'Không tìm thấy thông tin bảo hành'
                )}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Dữ liệu bảo hành điện tử chính thức từ TKC Tech
              </p>
            </div>
            {warranties.length > 0 && (
              <span className="text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full">
                Xác thực hệ thống
              </span>
            )}
          </div>

          {/* Empty State */}
          {warranties.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-xs">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
                <HelpCircle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                Chưa có dữ liệu bảo hành cho số điện thoại này
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                Vui lòng kiểm tra lại số điện thoại đã cung cấp khi mua máy hoặc làm phiếu sửa chữa. Nếu bạn vừa hoàn tất giao dịch, hệ thống có thể cần ít phút để đồng bộ dữ liệu.
              </p>
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-center text-xs text-slate-600">
                <span>Cần trợ giúp? Liên hệ hotline cửa hàng: </span>
                <span className="font-bold text-emerald-800 ml-1">0900.000.000</span>
              </div>
            </div>
          ) : (
            // List of Warranty Cards (Handles both 1 ticket or multiple tickets)
            <div className="space-y-4">
              {warranties.map((w, idx) => (
                <div
                  key={w.entitlement_code || idx}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 hover:border-emerald-300 transition"
                >
                  {/* Card Header: Code & Status */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 border-b border-slate-100 gap-2">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Mã bảo hành điện tử
                      </span>
                      <span className="text-base font-mono font-black text-emerald-800">
                        {w.entitlement_code}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center self-start sm:self-auto px-3 py-1 rounded-full text-xs font-bold ${
                        w.is_valid
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full mr-1.5 ${
                          w.is_valid ? 'bg-emerald-600' : 'bg-slate-400'
                        }`}
                      />
                      {w.status_label || (w.is_valid ? 'Còn hiệu lực' : 'Hết hạn bảo hành')}
                    </span>
                  </div>

                  {/* Strictly Whitelisted Body Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 text-xs">
                    {/* Device */}
                    <div className="flex items-start space-x-2.5">
                      <Smartphone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Thiết bị</span>
                        <strong className="text-slate-900 font-bold text-sm">{w.device}</strong>
                      </div>
                    </div>

                    {/* Component */}
                    <div className="flex items-start space-x-2.5">
                      <Layers className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Hạng mục bảo hành</span>
                        <span className="text-slate-800 font-semibold">{w.component}</span>
                      </div>
                    </div>

                    {/* Start Date */}
                    <div className="flex items-start space-x-2.5">
                      <Calendar className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Ngày bắt đầu</span>
                        <span className="text-slate-700 font-medium">
                          {formatVietnamDate(w.start_date)}
                        </span>
                      </div>
                    </div>

                    {/* End Date */}
                    <div className="flex items-start space-x-2.5">
                      <Clock className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Ngày hết hạn</span>
                        <div className="flex items-center flex-wrap gap-1">
                          <strong className="text-emerald-800 font-bold">
                            {formatVietnamDate(w.end_date)}
                          </strong>
                          {w.is_valid && w.days_remaining !== undefined && (
                            <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                              (Còn {w.days_remaining} ngày)
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Policy Terms (if present) */}
                  {w.terms && (
                    <div className="mt-4 p-3 bg-slate-50/70 border border-slate-100 rounded-xl text-[11px] text-slate-600 leading-relaxed">
                      <span className="font-bold text-slate-700 block mb-0.5">Chính sách bảo hành:</span>
                      {w.terms}
                    </div>
                  )}

                  {/* Trust Footer */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                    <span className="flex items-center text-emerald-700 font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                      Cam kết bảo hành TKC Tech
                    </span>
                    <span>Quyền lợi được bảo lưu khi sửa chữa</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Customer Portal Footer */}
      <footer className="mt-12 pt-6 border-t border-slate-200/80 text-center text-xs text-slate-500 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium">
          <button
            type="button"
            onClick={handleGoToPolicy}
            className="text-slate-600 hover:text-blue-600 transition underline underline-offset-4 cursor-pointer"
          >
            Chính sách bán hàng & bảo hành
          </button>
          <span className="text-slate-300">•</span>
          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('track-repair') : (window.location.href = '/track/repair')}
            className="text-slate-600 hover:text-blue-600 transition underline underline-offset-4 cursor-pointer"
          >
            Theo dõi tiến độ sửa chữa
          </button>
        </div>
        <p className="text-[11px] text-slate-400">
          © {new Date().getFullYear()} TKC Tech • Giao đúng mô tả — Bao test rõ ràng — Bảo hành minh bạch
        </p>
      </footer>
    </div>
  );
};
