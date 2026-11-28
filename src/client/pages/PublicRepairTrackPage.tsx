import React, { useState } from 'react';
import {
  Phone,
  AlertCircle,
  CheckCircle2,
  QrCode,
  Calendar,
  Clock,
  ChevronRight,
  HelpCircle,
  Circle,
  ShieldCheck,
} from 'lucide-react';
import { formatVietnamDate } from '../../domain/dates';
import { AppleModelThumb } from '../components/AppleModelThumb';
import { ThemeLangSwitcher } from '../components/ThemeLangSwitcher';
import { PaginationBar } from '../components/PaginationBar';
import { TravertineHeroHeader } from '../components/TravertineHeroHeader';
import { usePreferences } from '../i18n/preferences';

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
  isAdminViewing?: boolean;
}

export const PublicRepairTrackPage: React.FC<PublicRepairTrackPageProps> = ({ onNavigate, isAdminViewing = false }) => {
  const { tr } = usePreferences();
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
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [selectedTicketCode, setSelectedTicketCode] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [storePhone, setStorePhone] = useState('');

  React.useEffect(() => {
    fetch('/api/public/store-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.store?.phone) setStorePhone(d.store.phone);
      })
      .catch(() => {});
  }, []);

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
      setMeta({ page: 1, totalPages: 1, total: 1 });
      setSelectedTicketCode(singleTicket.ticket_code);
      setHasSearched(true);
    } catch (err: any) {
      setError(err.message || 'Lỗi tra cứu mã bí mật');
    } finally {
      setLoading(false);
    }
  };

  const fetchPhonePage = async (clean: string, targetPage = 1) => {
    setLoading(true);
    setError(null);
    if (targetPage === 1) {
      setTickets([]);
      setSelectedTicketCode(null);
      setHasSearched(false);
    }

    try {
      const res = await fetch('/api/public/repair/phone', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clean, page: targetPage, limit: 10 }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.error || 'Lỗi tra cứu hồ sơ sửa chữa');
      }

      setSearchedPhone(data.phone_searched || clean);
      const ticketList: RepairTicketItem[] = data.tickets || [];
      setTickets(ticketList);
      setMeta({
        page: data.page || targetPage,
        totalPages: data.totalPages || 1,
        total: data.total ?? ticketList.length,
      });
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

  // Handle Lookup by Phone Number via POST
  const handlePhoneSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = phoneInput.trim();
    if (!clean) return;
    await fetchPhonePage(clean, 1);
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
      setMeta({ page: 1, totalPages: 1, total: 1 });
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
    <div className="min-h-screen tkc-bg-travertine">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-10">
        <TravertineHeroHeader
          topRight={
            <>
              {isAdminViewing && onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate('repairs')}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold bg-[#2c1a0e] text-[#faf4eb] hover:bg-[#3d2817] transition cursor-pointer shadow-xs"
                >
                  {tr('Quay về quản trị', 'Back to Admin', '返回管理後台')}
                </button>
              )}
              <ThemeLangSwitcher compact />
            </>
          }
          title={tr('Theo Dõi Tiến Độ Sửa Chữa', 'Repair Progress Tracking', '手機維修進度查詢')}
          subtitle={tr(
            'Nhập số điện thoại khi gửi máy để xem tình trạng kiểm tra, sửa chữa và ngày hẹn trả máy tại TKC Tech.',
            'Enter the phone number left at intake to view inspection status, repair progress, and estimated pickup date.',
            '輸入送修時登記之電話號碼，即可查看檢測進度、維修狀態與預計交機日期。'
          )}
          actions={
            <div className="inline-flex flex-wrap gap-1 bg-white/75 backdrop-blur-md border border-[#d9c7af]/80 p-1 rounded-xl text-xs font-semibold shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  setLookupMethod('PHONE');
                  setError(null);
                  setHasSearched(false);
                }}
                className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center ${
                  lookupMethod === 'PHONE'
                    ? 'bg-[#2c1a0e] text-white font-bold shadow-xs'
                    : 'text-[#3d2817] hover:bg-white/80'
                }`}
              >
                <Phone className="w-3.5 h-3.5 mr-1.5" />
                {tr('Tra cứu bằng Số điện thoại', 'By Phone Number', '依電話號碼查詢')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLookupMethod('TOKEN');
                  setError(null);
                  setHasSearched(false);
                }}
                className={`px-3.5 py-1.5 rounded-lg transition cursor-pointer flex items-center ${
                  lookupMethod === 'TOKEN'
                    ? 'bg-[#2c1a0e] text-white font-bold shadow-xs'
                    : 'text-[#3d2817] hover:bg-white/80'
                }`}
              >
                <QrCode className="w-3.5 h-3.5 mr-1.5" />
                {tr('Mã QR / Mã tra cứu (Bổ sung)', 'QR / Tracking Code', 'QR 碼／維修單查詢碼')}
              </button>
            </div>
          }
        />

        {/* Focused Search & Results Column */}
        <div className="max-w-3xl mx-auto">
          {/* Main Search Card */}
          <div className="tkc-surface-card rounded-2xl p-5 sm:p-6 mb-6">
        {lookupMethod === 'PHONE' ? (
          // Form 1: Phone Search (Primary)
          <form onSubmit={handlePhoneSearch} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider mb-1.5">
                {tr('Nhập số điện thoại của bạn', 'Enter your phone number', '請輸入您的電話號碼')}
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-3.5 w-5 h-5 text-slate-400 pointer-events-none" />
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={tr('Nhập số điện thoại của bạn', 'Enter your phone number', '請輸入您的電話號碼')}
                  required
                  autoFocus
                  className="w-full pl-11 pr-4 py-3 bg-slate-50/50 hover:bg-white focus:bg-white border border-slate-300 rounded-xl text-sm sm:text-base font-semibold shadow-xs focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 transition"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-[11px] text-slate-400 font-medium leading-relaxed">
                {tr(
                  '* Tra cứu tiến độ thời gian thực. Thông tin cá nhân và chi tiết nội bộ được bảo vệ nghiêm ngặt.',
                  '* Real-time progress lookup. Personal details and internal notes are strictly protected.',
                  '* 即時查詢維修進度，個人資訊與內部備註均受嚴格保護。'
                )}
              </p>
              <button
                type="submit"
                disabled={loading || !phoneInput.trim()}
                className="px-6 py-2.5 bg-[#0071e3] hover:bg-[#0077ed] disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
              >
                {loading
                  ? tr('Đang kiểm tra...', 'Checking...', '查詢中...')
                  : tr('Theo dõi sửa chữa', 'Track Repair', '查詢維修進度')}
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
                  placeholder={tr('Nhập mã phiếu sửa chữa hoặc mã tra cứu...', 'Enter repair ticket code or tracking token...', '請輸入維修單號或查詢碼...')}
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
                className="px-6 py-2.5 bg-[#0071e3] hover:bg-[#0077ed] disabled:opacity-50 text-white font-bold text-xs sm:text-sm rounded-xl shadow-xs transition cursor-pointer flex items-center justify-center"
              >
                {loading ? 'Đang kiểm tra...' : 'Tra cứu mã'}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Error Notice */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 flex items-center justify-between gap-3 mb-6 animate-in fade-in">
          <div className="flex items-start space-x-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-rose-600" />
            <div className="text-xs sm:text-sm font-medium leading-relaxed">{error}</div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (lookupMethod === 'PHONE' && phoneInput.trim()) {
                void fetchPhonePage(phoneInput.trim(), meta.page || 1);
              } else if (lookupMethod === 'TOKEN' && tokenInput.trim()) {
                void handleTokenSearchWithVal(tokenInput.trim());
              }
            }}
            className="px-3 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Results Section */}
      {hasSearched && (
        <div className="space-y-5 animate-in fade-in">
          {/* Header */}
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-200">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                {tickets.length > 0 ? (
                  <>
                    Tìm thấy <span className="text-blue-600">{meta.total || tickets.length}</span> phiếu sửa chữa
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
              <span className="text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 px-3 py-1 rounded-full">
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
                {storePhone ? (
                  <>
                    <span>Hotline hỗ trợ kỹ thuật TKC Tech: </span>
                    <span className="font-bold text-emerald-800 ml-1">{storePhone}</span>
                  </>
                ) : (
                  <span>Cần hỗ trợ? Vui lòng liên hệ số điện thoại hoặc Zalo in trên phiếu tiếp nhận.</span>
                )}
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
                          <div className="flex items-center gap-2.5 overflow-hidden pr-2">
                            <AppleModelThumb model={t.device || 'iPhone'} size="sm" />
                            <div className="overflow-hidden">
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
                    <div className="flex items-center space-x-3">
                      <AppleModelThumb model={selectedTicket.device || 'iPhone'} size="md" />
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

              {lookupMethod === 'PHONE' && (
                <PaginationBar
                  page={meta.page}
                  totalPages={meta.totalPages}
                  total={meta.total}
                  pageSize={10}
                  currentCount={tickets.length}
                  className="rounded-2xl border border-slate-200/90 bg-white shadow-xs"
                  onPageChange={(nextPage) => void fetchPhonePage(phoneInput.trim(), nextPage)}
                />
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
              {tr('Chính sách bán hàng & bảo hành', 'Sales & Warranty Policy', '購機與保固條款')}
            </button>
            <span className="text-slate-300">•</span>
            <button
              type="button"
              onClick={() => onNavigate ? onNavigate('track-warranty') : (window.location.href = '/bao-hanh')}
              className="text-slate-600 hover:text-blue-600 transition underline underline-offset-4 cursor-pointer"
            >
              {tr('Tra cứu bảo hành điện tử', 'Electronic Warranty Lookup', '電子保固查詢')}
            </button>
          </div>
          <p className="text-[11px] text-[#6b5340]">
            © {new Date().getFullYear()} TKC Tech • {tr('Cửa hàng điện thoại & Dịch vụ sửa chữa uy tín', 'Trusted Mobile Store & Repair Service', '值得信賴的手機專賣與維修門市')}
          </p>
        </footer>
        </div>
      </div>
    </div>
  );
};
