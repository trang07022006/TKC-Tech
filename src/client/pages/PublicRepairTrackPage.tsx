import React, { useState } from 'react';
import {
  Phone,
  Wrench,
  AlertCircle,
  CheckCircle2,
  QrCode,
  Smartphone,
  Calendar,
  Clock,
  ChevronRight,
  HelpCircle,
  Circle,
  ShieldCheck,
} from 'lucide-react';
import { formatVietnamDate } from '../../domain/dates';

interface RepairTicketItem {
  ticket_code: string;
  device: string;
  received_date: string;
  promise_date?: string | null;
  status: string;
  status_label: string;
  progress_step: number; // 1 to 4
  is_in_progress: boolean;
  fault: string;
}

interface PublicRepairTrackPageProps {
  onNavigate?: (screenId: string) => void;
}

export const PublicRepairTrackPage: React.FC<PublicRepairTrackPageProps> = ({ onNavigate }) => {
  // Method: 'PHONE' (default) or 'TOKEN' (supplementary)
  const [lookupMethod, setLookupMethod] = useState<'PHONE' | 'TOKEN'>('PHONE');

  // Input states
  const [phoneInput, setPhoneInput] = useState('');
  const [tokenInput, setTokenInput] = useState(() => {
    const path = window.location.pathname;
    if (path.startsWith('/track/repair/')) {
      return path.replace('/track/repair/', '').trim();
    }
    const params = new URLSearchParams(window.location.search);
    return params.get('token') || params.get('code') || '';
  });

  // Results & status states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchedPhone, setSearchedPhone] = useState<string | null>(null);
  const [tickets, setTickets] = useState<RepairTicketItem[]>([]);
  const [selectedTicketCode, setSelectedTicketCode] = useState<string | null>(null);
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
    setTickets([]);
    setSelectedTicketCode(null);
    setHasSearched(false);

    try {
      const res = await fetch(`/api/public/track/${encodeURIComponent(clean)}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không tìm thấy hồ sơ sửa chữa với mã này');
      }

      if (data.type !== 'REPAIR') {
        throw new Error('Mã này là phiếu bảo hành. Vui lòng chuyển sang cổng Tra cứu bảo hành.');
      }

      const t = data.ticket;
      const singleTicket: RepairTicketItem = {
        ticket_code: t.ticket_code,
        device: t.device,
        received_date: t.created_at ? t.created_at.slice(0, 10) : '',
        promise_date: t.promise_date || null,
        status: t.status,
        status_label: t.status_label || t.status,
        progress_step: t.progress_step || 2,
        is_in_progress: !['DELIVERED', 'CANCELLED_CANNOT_REPAIR'].includes(t.status),
        fault: t.fault,
      };

      setSearchedPhone(null);
      setTickets([singleTicket]);
      setSelectedTicketCode(singleTicket.ticket_code);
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
    setTickets([]);
    setSelectedTicketCode(null);
    setHasSearched(false);

    try {
      const res = await fetch('/api/public/repair/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clean }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Lỗi tra cứu hồ sơ sửa chữa');
      }

      setSearchedPhone(data.phone_searched || clean);
      const ticketList: RepairTicketItem[] = data.tickets || [];
      setTickets(ticketList);
      if (ticketList.length > 0) {
        setSelectedTicketCode(ticketList[0].ticket_code);
      }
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
    setTickets([]);
    setSelectedTicketCode(null);
    setHasSearched(false);

    try {
      const res = await fetch(`/api/public/track/${encodeURIComponent(clean)}`);
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Không tìm thấy hồ sơ sửa chữa với mã này');
      }

      if (data.type !== 'REPAIR') {
        throw new Error('Mã này là phiếu bảo hành. Vui lòng chuyển sang cổng Tra cứu bảo hành.');
      }

      const t = data.ticket;
      const singleTicket: RepairTicketItem = {
        ticket_code: t.ticket_code,
        device: t.device,
        received_date: t.created_at ? t.created_at.slice(0, 10) : '',
        promise_date: t.promise_date || null,
        status: t.status,
        status_label: t.status_label || t.status,
        progress_step: t.progress_step || 2,
        is_in_progress: !['DELIVERED', 'CANCELLED_CANNOT_REPAIR'].includes(t.status),
        fault: t.fault,
      };

      setSearchedPhone(null);
      setTickets([singleTicket]);
      setSelectedTicketCode(singleTicket.ticket_code);
      setHasSearched(true);
    } catch (err: any) {
      setError(err.message || 'Lỗi tra cứu mã bí mật');
    } finally {
      setLoading(false);
    }
  };

  const selectedTicket = tickets.find((t) => t.ticket_code === selectedTicketCode) || tickets[0];

  const renderStatusBadge = (ticket: RepairTicketItem) => {
    if (ticket.is_in_progress) {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
          {ticket.status_label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 mr-1.5" />
        {ticket.status_label}
      </span>
    );
  };

  return (
    <div className="max-w-3xl mx-auto py-8 px-4 sm:px-6">
      {/* Title Header */}
      <div className="text-center mb-8">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#065f46] text-white shadow-md mb-3">
          <Wrench className="w-8 h-8" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Theo Dõi Tiến Độ Sửa Chữa
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-lg mx-auto">
          Nhập số điện thoại khi gửi máy để xem tình trạng kiểm tra, sửa chữa và ngày hẹn trả máy tại TKC Tech.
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
            Mã QR / Mã tra cứu (Bổ sung)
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
                * Tra cứu tiến độ thời gian thực. Thông tin cá nhân và chi tiết nội bộ được bảo vệ nghiêm ngặt.
              </p>
              <button
                type="submit"
                disabled={loading || !phoneInput.trim()}
                className="px-6 py-2.5 bg-[#065f46] hover:bg-[#047857] disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
              >
                {loading ? 'Đang kiểm tra...' : 'Theo dõi sửa chữa'}
              </button>
            </div>
          </form>
        ) : (
          // Form 2: Token Search (Supplementary)
          <form onSubmit={handleTokenSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                Nhập mã tra cứu trên phiếu tiếp nhận hoặc quét mã QR
              </label>
              <div className="relative">
                <QrCode className="absolute left-3.5 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Ví dụ: SC-2026-0001 hoặc mã token bí mật..."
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
                {loading ? 'Đang kiểm tra...' : 'Tra cứu mã'}
              </button>
            </div>
          </form>
        )}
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
        <div className="space-y-5 animate-in fade-in">
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-slate-200">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                {tickets.length > 0 ? (
                  <>
                    Tìm thấy <span className="text-emerald-700">{tickets.length}</span> phiếu sửa chữa
                    {searchedPhone ? ` cho số ${searchedPhone}` : ''}
                  </>
                ) : (
                  'Không tìm thấy hồ sơ sửa chữa'
                )}
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Ưu tiên hiển thị phiếu đang trong tiến trình xử lý
              </p>
            </div>
            {tickets.length > 0 && (
              <span className="text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1 rounded-full">
                Xác thực hệ thống
              </span>
            )}
          </div>

          {/* Empty State */}
          {tickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center shadow-xs">
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center mb-3">
                <HelpCircle className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-800">
                Không tìm thấy máy đang sửa cho số điện thoại này
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
                Vui lòng kiểm tra lại số điện thoại quý khách đã để lại khi gửi máy tại quầy tiếp nhận. Nếu vừa gửi máy, vui lòng chờ ít phút để kỹ thuật viên nhập phiếu vào hệ thống.
              </p>
              <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-center text-xs text-slate-600">
                <span>Hotline hỗ trợ kỹ thuật TKC Tech: </span>
                <span className="font-bold text-emerald-800 ml-1">0900.000.000</span>
              </div>
            </div>
          ) : (
            // Results: Multi-ticket selector + Detail view
            <div className="space-y-4">
              {/* If multiple tickets, display selectable list with in-progress priority */}
              {tickets.length > 1 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Chọn máy cần theo dõi ({tickets.length} thiết bị):
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {tickets.map((t) => {
                      const isSelected = t.ticket_code === selectedTicket?.ticket_code;
                      return (
                        <button
                          key={t.ticket_code}
                          type="button"
                          onClick={() => setSelectedTicketCode(t.ticket_code)}
                          className={`p-3 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'bg-emerald-50/70 border-emerald-600 ring-1 ring-emerald-600'
                              : 'bg-white border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <div className="overflow-hidden pr-2">
                            <div className="flex items-center space-x-2">
                              <span className="font-mono font-bold text-xs text-emerald-800">
                                {t.ticket_code}
                              </span>
                              {t.is_in_progress && (
                                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded">
                                  Đang xử lý
                                </span>
                              )}
                            </div>
                            <p className="font-bold text-xs text-slate-900 truncate mt-0.5">
                              {t.device}
                            </p>
                          </div>
                          <ChevronRight
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? 'text-emerald-700' : 'text-slate-400'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Detail Card of Selected Ticket */}
              {selectedTicket && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 sm:p-6 space-y-5">
                  {/* Card Header: Code & Status */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3.5 border-b border-slate-100 gap-2">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        Mã tiếp nhận sửa chữa
                      </span>
                      <span className="text-xl font-mono font-black text-emerald-800">
                        {selectedTicket.ticket_code}
                      </span>
                    </div>

                    {renderStatusBadge(selectedTicket)}
                  </div>

                  {/* Device & Dates Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                    <div className="flex items-start space-x-2.5">
                      <Smartphone className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Thiết bị</span>
                        <strong className="text-slate-900 font-bold text-sm">
                          {selectedTicket.device}
                        </strong>
                      </div>
                    </div>

                    <div className="flex items-start space-x-2.5">
                      <Calendar className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Ngày tiếp nhận</span>
                        <span className="text-slate-800 font-semibold">
                          {formatVietnamDate(selectedTicket.received_date)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start space-x-2.5 sm:col-span-2">
                      <Clock className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <span className="text-slate-400 font-medium block">Ngày hẹn trả dự kiến</span>
                        <strong className="text-emerald-800 font-bold text-xs sm:text-sm">
                          {selectedTicket.promise_date
                            ? formatVietnamDate(selectedTicket.promise_date)
                            : 'Đang cập nhật sau khi hoàn tất kiểm tra lỗi'}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Customer Reported Fault */}
                  <div className="p-3 bg-slate-50/80 border border-slate-100 rounded-xl text-xs">
                    <span className="font-bold text-slate-600 block mb-1">Hiện tượng lỗi tiếp nhận:</span>
                    <p className="text-slate-800 font-medium leading-relaxed">
                      {selectedTicket.fault || 'Đang chờ kỹ thuật viên phân tích lỗi'}
                    </p>
                  </div>

                  {/* 4-Step Progress Stepper */}
                  <div className="pt-2">
                    <span className="text-xs font-bold text-slate-800 block mb-3">
                      Tiến trình thực tế tại cửa hàng:
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { step: 1, title: 'Tiếp nhận máy' },
                        { step: 2, title: 'Kiểm tra & Sửa' },
                        { step: 3, title: 'Chờ khách nhận' },
                        { step: 4, title: 'Hoàn tất bàn giao' },
                      ].map((s) => {
                        const isDone = selectedTicket.progress_step > s.step;
                        const isCurrent = selectedTicket.progress_step === s.step;
                        return (
                          <div
                            key={s.step}
                            className={`p-2.5 rounded-xl border text-center transition ${
                              isCurrent
                                ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500'
                                : isDone
                                ? 'bg-emerald-50/40 border-emerald-200'
                                : 'bg-slate-50/50 border-slate-200'
                            }`}
                          >
                            <div className="flex justify-center mb-1">
                              {isDone ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                              ) : isCurrent ? (
                                <div className="w-4 h-4 rounded-full border-2 border-emerald-600 bg-emerald-100 flex items-center justify-center">
                                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-700 animate-ping" />
                                </div>
                              ) : (
                                <Circle className="w-4 h-4 text-slate-300" />
                              )}
                            </div>
                            <span
                              className={`text-[11px] block ${
                                isCurrent
                                  ? 'font-bold text-emerald-900'
                                  : isDone
                                  ? 'font-semibold text-emerald-800'
                                  : 'font-medium text-slate-400'
                              }`}
                            >
                              {s.title}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Read-only Security Disclaimer */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-400 gap-2">
                    <span className="flex items-center text-slate-600">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 mr-1.5 shrink-0" />
                      Chế độ chỉ đọc tiến độ. Duyệt báo giá cần xác nhận trực tiếp qua Zalo hoặc mã bí mật.
                    </span>
                    <span className="font-mono text-slate-400">TKC Tech Care</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Customer Portal Footer */}
      <footer className="mt-12 pt-6 border-t border-slate-200/80 text-center text-xs text-slate-500 space-y-3">
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-medium">
          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('chinh-sach') : (window.location.href = '/chinh-sach')}
            className="text-slate-600 hover:text-blue-600 transition underline underline-offset-4 cursor-pointer"
          >
            Chính sách bán hàng & bảo hành
          </button>
          <span className="text-slate-300">•</span>
          <button
            type="button"
            onClick={() => onNavigate ? onNavigate('track-warranty') : (window.location.href = '/track')}
            className="text-slate-600 hover:text-blue-600 transition underline underline-offset-4 cursor-pointer"
          >
            Tra cứu bảo hành điện tử
          </button>
        </div>
        <p className="text-[11px] text-slate-400">
          © {new Date().getFullYear()} TKC Tech • Cửa hàng điện thoại & Dịch vụ sửa chữa uy tín
        </p>
      </footer>
    </div>
  );
};
