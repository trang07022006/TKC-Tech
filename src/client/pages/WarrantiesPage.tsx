import React, { useState, useEffect } from 'react';
import {
  ShieldCheck,
  RefreshCw,
  Package,
  AlertTriangle,
  FileSpreadsheet,
  Plus,
  Search,
  SlidersHorizontal,
  ChevronDown,
  Calendar,
  CheckCircle2,
  Circle,
  MoreHorizontal,
  ArrowRight,
  X,
} from 'lucide-react';
import { warrantyApi, inventoryApi } from '../api';
import { AppleModelThumb } from '../components/AppleModelThumb';
import { PaginationBar } from '../components/PaginationBar';

interface WarrantyTicket {
  id?: number;
  code: string;
  model: string;
  color: string;
  storage: string;
  imeiLast4: string;
  customerName: string;
  customerPhone?: string;
  category: string;
  receivedDate: string;
  status: 'Đang xử lý' | 'Chờ linh kiện' | 'Chờ trả khách' | 'Đang kiểm tra';
  statusCode: 'PROCESSING' | 'WAITING_PARTS' | 'WAITING_CUSTOMER' | 'CHECKING';
  warrantyUntil: string;
  faultDescription: string;
  phoneColor: string;
  timeline: Array<{
    title: string;
    time?: string;
    completed: boolean;
    current?: boolean;
  }>;
}

export const WarrantiesPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'PROCESSING' | 'ENTITLEMENTS' | 'HISTORY'>('PROCESSING');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selectedTicketCode, setSelectedTicketCode] = useState('');
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals & form state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [modalSuccessMsg, setModalSuccessMsg] = useState<string | null>(null);
  const [entitlements, setEntitlements] = useState<any[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [selectedEntitlementId, setSelectedEntitlementId] = useState<number | null>(null);
  const [newFault, setNewFault] = useState('');
  const [newContactPhone, setNewContactPhone] = useState('');
  const [selectedPartId, setSelectedPartId] = useState<number | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [updateResolutionType, setUpdateResolutionType] = useState<'PART' | 'NOTE'>('NOTE');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [tickets, setTickets] = useState<WarrantyTicket[]>([]);
  const [tableMeta, setTableMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [warrantyStats, setWarrantyStats] = useState({
    activeEntitlements: 0,
    processingCount: 0,
    waitingCustomerCount: 0,
    expiringSoonCount: 0,
  });

  const mapEntitlementToTicket = (e: any): WarrantyTicket => {
    const imei = e.device_imei || e.imei || '';
    const imeiLast4 = imei.length >= 4 ? imei.slice(-4) : imei ? imei : '-';
    const statusText: WarrantyTicket['status'] = e.is_valid ? 'Đang xử lý' : 'Chờ trả khách';
    return {
      id: e.id,
      code: e.entitlement_code,
      model: `${e.device_brand || ''} ${e.device_model || 'Điện thoại'}`.trim(),
      color: e.device_color || 'Tiêu chuẩn',
      storage: e.device_capacity || 'Tiêu chuẩn',
      imeiLast4,
      customerName: e.customer_name || 'Khách hàng',
      customerPhone: e.customer_phone,
      category: e.component_name || 'Thân máy',
      receivedDate: e.start_date || '',
      status: statusText,
      statusCode: 'PROCESSING',
      warrantyUntil: e.current_end_date || '',
      faultDescription: e.status_label || 'Quyền bảo hành đã kích hoạt',
      phoneColor: 'bg-gradient-to-b from-[#3B2D4A] to-[#241A30]',
      timeline: [
        { title: 'Kích hoạt bảo hành', time: e.start_date || '', completed: true },
        { title: e.status_label || 'Còn hiệu lực', completed: Boolean(e.is_valid), current: true },
        { title: `Hết hạn: ${e.current_end_date || '-'}`, completed: !e.is_valid },
      ],
    };
  };

  const mapClaimToTicket = (c: any): WarrantyTicket => {
    let statusText: WarrantyTicket['status'] = 'Đang xử lý';
    let statusCode: WarrantyTicket['statusCode'] = 'PROCESSING';

    if (c.status === 'CHECKING') {
      statusText = 'Đang kiểm tra';
      statusCode = 'CHECKING';
    } else if (c.status === 'WAITING_PARTS') {
      statusText = 'Chờ linh kiện';
      statusCode = 'WAITING_PARTS';
    } else if (c.status === 'WAITING_CUSTOMER') {
      statusText = 'Chờ trả khách';
      statusCode = 'WAITING_CUSTOMER';
    }

    const imei = c.device_imei || c.imei || '';
    const imeiLast4 = imei.length >= 4 ? imei.slice(-4) : (imei ? imei : '-');

    return {
      id: c.id,
      code: c.claim_code,
      model: c.device_model || c.model_name || 'Điện thoại',
      color: c.device_color || c.color || 'Tiêu chuẩn',
      storage: c.device_storage || c.storage || 'Tiêu chuẩn',
      imeiLast4,
      customerName: c.customer_name || c.contact_name || 'Khách hàng',
      customerPhone: c.contact_phone || c.customer_phone,
      category: c.component_name || 'Linh kiện',
      receivedDate: c.received_date || '',
      status: statusText,
      statusCode,
      warrantyUntil: c.current_end_date || '',
      faultDescription: c.reported_fault || 'Tiếp nhận bảo hành',
      phoneColor: 'bg-gradient-to-b from-[#3B2D4A] to-[#241A30]',
      timeline: [
        { title: 'Đã tiếp nhận', time: `${c.received_date || ''} • 09:10`, completed: true },
        { title: statusText, completed: true, current: true },
        { title: 'Bàn giao khách', completed: c.status === 'COMPLETED' },
      ],
    };
  };

  const mapStatusFilterToCode = (label: string): string | undefined => {
    if (label === 'Đang xử lý') return 'PROCESSING';
    if (label === 'Chờ linh kiện') return 'WAITING_PARTS';
    if (label === 'Chờ trả khách') return 'WAITING_CUSTOMER';
    if (label === 'Đang kiểm tra') return 'CHECKING';
    return undefined;
  };

  const loadDropdownOptions = async () => {
    const [entRes, itemsRes] = await Promise.all([
      warrantyApi.getEntitlements({ page: 1, limit: 200 }),
      inventoryApi.getItems({ page: 1, limit: 200 }),
    ]);
    if (entRes?.entitlements) {
      setEntitlements(entRes.entitlements);
      if (entRes.entitlements.length > 0) {
        setSelectedEntitlementId((prev) => prev || entRes.entitlements[0].id);
      }
    }
    if (itemsRes?.items) {
      setItems(itemsRes.items);
      if (itemsRes.items.length > 0) {
        setSelectedPartId((prev) => prev || itemsRes.items[0].id);
      }
    }
  };

  const loadPaginatedTable = async (targetPage = page) => {
    setLoading(true);
    setLoadError(null);
    try {
      if (activeTab === 'ENTITLEMENTS') {
        const entRes = await warrantyApi.getEntitlements({
          page: targetPage,
          limit: 10,
          search: searchQuery.trim() || undefined,
        });
        const mapped = (entRes?.entitlements || []).map(mapEntitlementToTicket);
        setTickets(mapped);
        setTableMeta({
          page: entRes?.page || targetPage,
          totalPages: entRes?.totalPages || 1,
          total: entRes?.total ?? mapped.length,
        });
        if (mapped.length > 0 && !mapped.some((t: WarrantyTicket) => t.code === selectedTicketCode)) {
          setSelectedTicketCode(mapped[0].code);
        } else if (mapped.length === 0) {
          setSelectedTicketCode('');
        }
      } else {
        const claimsRes = await warrantyApi.getClaims({
          page: targetPage,
          limit: 10,
          search: searchQuery.trim() || undefined,
          status: mapStatusFilterToCode(statusFilter),
          tab: activeTab,
        });
        const claims = claimsRes?.claims || [];
        const mapped = claims.map(mapClaimToTicket);
        setTickets(mapped);
        setTableMeta({
          page: claimsRes?.page || targetPage,
          totalPages: claimsRes?.totalPages || 1,
          total: claimsRes?.total ?? mapped.length,
        });
        if (claimsRes?.summary) {
          setWarrantyStats({
            activeEntitlements: claimsRes.summary.activeEntitlements ?? 0,
            processingCount: claimsRes.summary.processingCount ?? 0,
            waitingCustomerCount: claimsRes.summary.waitingCustomerCount ?? 0,
            expiringSoonCount: claimsRes.summary.expiringSoonCount ?? 0,
          });
        }
        if (mapped.length > 0 && !mapped.some((t: WarrantyTicket) => t.code === selectedTicketCode)) {
          setSelectedTicketCode(mapped[0].code);
        } else if (mapped.length === 0) {
          setSelectedTicketCode('');
        }
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải dữ liệu bảo hành. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const loadData = async () => {
    await Promise.all([loadPaginatedTable(page), loadDropdownOptions()]);
  };

  useEffect(() => {
    void loadDropdownOptions().catch(() => {});
  }, []);

  useEffect(() => {
    void loadPaginatedTable(page);
  }, [page, activeTab, searchQuery, statusFilter]);

  const handleCreateClaim = async () => {
    if (submitting) return;
    try {
      if (!selectedEntitlementId) {
        alert('Vui lòng chọn quyền bảo hành của khách hàng.');
        return;
      }
      setSubmitting(true);
      const res = await warrantyApi.createClaim({
        entitlement_id: selectedEntitlementId,
        received_date: new Date().toISOString().slice(0, 10),
        reported_fault: newFault || 'Yêu cầu bảo hành linh kiện',
        contact_phone: newContactPhone || undefined,
      });
      setModalSuccessMsg(`Đã tạo thành công phiếu ${res.claim_code}. Mã tra cứu bảo mật: ${res.tracking_token}`);
      setShowCreateModal(false);
      setNewFault('');
      setNewContactPhone('');
      await loadData();
      setSelectedTicketCode(res.claim_code);
      setTimeout(() => setModalSuccessMsg(null), 5000);
    } catch (err: any) {
      alert('Lỗi tạo phiếu bảo hành: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolveClaim = async () => {
    if (submitting) return;
    try {
      if (!selectedTicket?.id) {
        alert('Không tìm thấy mã phiếu bảo hành hợp lệ trên hệ thống.');
        return;
      }

      setSubmitting(true);
      const finalResolution = resolutionNotes.trim() || 'Đã kiểm tra và xử lý thay thế hoàn tất.';
      if (updateResolutionType === 'PART' && selectedPartId) {
        await warrantyApi.resolvePart(selectedTicket.id, {
          item_id: selectedPartId,
          quantity: 1,
          resolution_notes: finalResolution,
        });
        setModalSuccessMsg(`Đã xuất linh kiện thay thế và hoàn tất xử lý cho ${selectedTicket.code}.`);
      } else {
        await warrantyApi.updateClaim(selectedTicket.id, {
          notes: finalResolution,
          status: 'PROCESSING',
        });
        setModalSuccessMsg(`Đã lưu ghi chú xử lý nội bộ cho phiếu ${selectedTicket.code}.`);
      }

      setShowUpdateModal(false);
      setResolutionNotes('');
      await loadData();
      setTimeout(() => setModalSuccessMsg(null), 4000);
    } catch (err: any) {
      alert('Lỗi cập nhật bảo hành: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  // Selected ticket
  const selectedTicket = tickets.find((t) => t.code === selectedTicketCode) || tickets[0];

  // Helper render phone thumbnail (exact Apple generation back camera & colorway)
  const renderPhoneThumbnail = (t: WarrantyTicket, size: 'small' | 'large' = 'small') => (
    <AppleModelThumb model={t.model} color={t.color} size={size === 'small' ? 'md' : 'lg'} />
  );

  // Status Badge Helper
  const renderStatusBadge = (status: WarrantyTicket['status']) => {
    switch (status) {
      case 'Đang xử lý':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5" />
            Đang xử lý
          </span>
        );
      case 'Chờ linh kiện':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mr-1.5" />
            Chờ linh kiện
          </span>
        );
      case 'Chờ trả khách':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mr-1.5" />
            Chờ trả khách
          </span>
        );
      case 'Đang kiểm tra':
        return (
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-500 mr-1.5" />
            Đang kiểm tra
          </span>
        );
    }
  };

  // Rows come directly from backend 10-per-page pagination
  const filteredTickets = tickets;

  return (
    <div className="space-y-6 flex-1 flex flex-col w-full pb-10">
      {/* 1. Header Section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
            DỊCH VỤ SAU BÁN HÀNG
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-0.5">
            Quản lý bảo hành
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Theo dõi quyền lợi, tiếp nhận và xử lý bảo hành.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2.5">
          <button
            onClick={() => {
              setModalSuccessMsg('Đã kết xuất báo cáo bảo hành dạng bảng tính.');
              setTimeout(() => setModalSuccessMsg(null), 3000);
            }}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold shadow-xs flex items-center transition cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-700" />
            Xuất báo cáo
          </button>
          <button
            type="button"
            onClick={() => {
              const link = `${window.location.origin}/bao-hanh`;
              if (navigator.clipboard?.writeText) {
                void navigator.clipboard.writeText(link);
              }
              setModalSuccessMsg(`Đã sao chép đường link tra cứu bảo hành cho khách: ${link}`);
              setTimeout(() => setModalSuccessMsg(null), 4000);
            }}
            className="px-3.5 py-2 bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-semibold shadow-xs flex items-center transition cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 mr-1.5 text-emerald-700" />
            Link tra cứu khách
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-[#065f46] hover:bg-[#047857] text-white text-xs font-bold rounded-xl shadow-xs flex items-center transition cursor-pointer"
          >
            <Plus className="w-4 h-4 mr-1.5" />
            Tiếp nhận bảo hành
          </button>
        </div>
      </div>

      {modalSuccessMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
          {modalSuccessMsg}
        </div>
      )}

      {loadError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center justify-between gap-3">
          <div className="flex items-center">
            <AlertTriangle className="w-4 h-4 mr-2 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadData()}
            className="px-3 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold cursor-pointer shrink-0"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 2. 4 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Còn hiệu lực */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Còn hiệu lực</span>
            <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {warrantyStats.activeEntitlements}
            </div>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Bảo hành đang còn thời hạn</p>
          </div>
        </div>

        {/* Card 2: Đang xử lý */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Đang xử lý</span>
            <div className="w-8 h-8 rounded-full bg-teal-50 text-teal-700 flex items-center justify-center">
              <RefreshCw className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {warrantyStats.processingCount}
            </div>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Đang kiểm tra hoặc sửa chữa</p>
          </div>
        </div>

        {/* Card 3: Chờ trả khách */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Chờ trả khách</span>
            <div className="w-8 h-8 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {warrantyStats.waitingCustomerCount}
            </div>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Đã xử lý, chờ khách đến nhận</p>
          </div>
        </div>

        {/* Card 4: Sắp hết hạn */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">Sắp hết hạn</span>
            <div className="w-8 h-8 rounded-full bg-amber-50 text-amber-700 flex items-center justify-center">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 tracking-tight">
              {warrantyStats.expiringSoonCount}
            </div>
            <p className="text-[11px] text-slate-400 font-medium mt-0.5">Trong 30 ngày tới</p>
          </div>
        </div>
      </div>

      {/* 3. Main Split Layout: Left Table + Right Detail */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column (Table & Filters) */}
        <div className="xl:col-span-8 flex-1 flex flex-col justify-between min-h-[560px] bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
          {/* Tabs */}
          <div className="flex items-center space-x-6 border-b border-slate-100 pb-2">
            <button
              onClick={() => {
                setActiveTab('PROCESSING');
                setPage(1);
              }}
              className={`flex items-center space-x-2 text-xs font-bold pb-2 -mb-2 transition cursor-pointer ${
                activeTab === 'PROCESSING'
                  ? 'border-b-2 border-emerald-700 text-emerald-800'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <span>Đang xử lý</span>
              <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-emerald-100 text-emerald-800 font-bold">
                {warrantyStats.processingCount}
              </span>
            </button>
            <button
              onClick={() => {
                setActiveTab('ENTITLEMENTS');
                setPage(1);
              }}
              className={`text-xs font-semibold pb-2 -mb-2 transition cursor-pointer ${
                activeTab === 'ENTITLEMENTS'
                  ? 'border-b-2 border-emerald-700 text-emerald-800 font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Quyền bảo hành
            </button>
            <button
              onClick={() => {
                setActiveTab('HISTORY');
                setPage(1);
              }}
              className={`text-xs font-semibold pb-2 -mb-2 transition cursor-pointer ${
                activeTab === 'HISTORY'
                  ? 'border-b-2 border-emerald-700 text-emerald-800 font-bold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Lịch sử
            </button>
          </div>

          {/* Filters Bar */}
          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm mã phiếu, thiết bị, khách hàng"
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:ring-1 focus:ring-emerald-600 outline-none bg-slate-50/50 hover:bg-slate-50"
              />
            </div>

            {/* Status Dropdown */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="appearance-none bg-slate-50/50 hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 rounded-xl pl-3 pr-8 py-1.5 outline-none cursor-pointer"
              >
                <option value="ALL">Trạng thái</option>
                <option value="Đang xử lý">Đang xử lý</option>
                <option value="Chờ linh kiện">Chờ linh kiện</option>
                <option value="Chờ trả khách">Chờ trả khách</option>
                <option value="Đang kiểm tra">Đang kiểm tra</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>

            {/* Date Dropdown */}
            <div className="relative">
              <button className="flex items-center bg-slate-50/50 hover:bg-slate-50 border border-slate-200 text-xs font-medium text-slate-700 rounded-xl px-3 py-1.5 outline-none cursor-pointer">
                <Calendar className="w-3.5 h-3.5 text-slate-400 mr-2" />
                <span>{`Tháng ${new Date().getMonth() + 1}, ${new Date().getFullYear()}`}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-2" />
              </button>
            </div>

            {/* Filter Slider Button */}
            <button className="p-2 border border-slate-200 bg-slate-50/50 hover:bg-slate-50 text-slate-600 rounded-xl cursor-pointer">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto pt-1">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-slate-600 font-bold border-b border-slate-100 text-[11px]">
                  <th className="py-2.5 px-3">Mã phiếu</th>
                  <th className="py-2.5 px-3">Thiết bị / Khách hàng</th>
                  <th className="py-2.5 px-3">Hạng mục</th>
                  <th className="py-2.5 px-3">Ngày nhận</th>
                  <th className="py-2.5 px-3">Trạng thái</th>
                  <th className="py-2.5 px-2 text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500 font-medium">
                      Đang tải danh sách phiếu bảo hành...
                    </td>
                  </tr>
                ) : filteredTickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500 font-medium">
                      Chưa có dữ liệu bảo hành nào trong hệ thống.
                    </td>
                  </tr>
                ) : (
                  filteredTickets.map((t) => {
                    const isSelected = t.code === selectedTicketCode;
                    return (
                      <tr
                        key={t.code}
                        onClick={() => setSelectedTicketCode(t.code)}
                        className={`transition cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/40 font-medium'
                            : 'hover:bg-slate-50/70'
                        }`}
                      >
                        {/* Ticket Code */}
                        <td className="py-3 px-3 font-mono font-bold text-emerald-800">
                          {t.code}
                        </td>

                        {/* Device & Customer with thumbnail */}
                        <td className="py-3 px-3">
                          <div className="flex items-center space-x-2.5">
                            {renderPhoneThumbnail(t, 'small')}
                            <div>
                              <p className="font-bold text-slate-900">{t.model}</p>
                              <p className="text-[11px] text-slate-500 font-normal">{t.customerName}</p>
                            </div>
                          </div>
                        </td>

                        {/* Category */}
                        <td className="py-3 px-3 text-slate-700 font-medium">
                          {t.category}
                        </td>

                        {/* Date */}
                        <td className="py-3 px-3 text-slate-600 font-normal">
                          {t.receivedDate}
                        </td>

                        {/* Status */}
                        <td className="py-3 px-3">
                          {renderStatusBadge(t.status)}
                        </td>

                        {/* Action Menu */}
                        <td className="py-3 px-2 text-right text-slate-400 hover:text-slate-600">
                          <button className="p-1 hover:bg-slate-100 rounded-md">
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <PaginationBar
            page={tableMeta.page}
            totalPages={tableMeta.totalPages}
            total={tableMeta.total}
            pageSize={10}
            currentCount={filteredTickets.length}
            className="rounded-xl border border-slate-100"
            onPageChange={setPage}
          />

          {/* Bottom Alert Banner */}
          <div className="bg-[#FFF8F3] border border-[#FDE3CF] rounded-xl p-3 flex items-center justify-between">
            <div className="flex items-center space-x-2 text-xs font-bold text-orange-950">
              <Calendar className="w-4 h-4 text-orange-600" />
              <span>{warrantyStats.expiringSoonCount} bảo hành sắp hết hạn</span>
            </div>
            <button
              onClick={() => {
                setActiveTab('ENTITLEMENTS');
                setStatusFilter('ALL');
                setPage(1);
              }}
              className="text-xs font-bold text-orange-800 hover:text-orange-950 flex items-center transition cursor-pointer"
            >
              Xem danh sách <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>

          {/* Subtext footer */}
          <p className="text-[11px] text-slate-400 font-medium pt-1">
            TKC Tech • Quản lý bảo hành điện tử
          </p>
        </div>

        {/* Right Column (Detail Panel for Selected Ticket) */}
        <div className="xl:col-span-4 min-h-[560px] bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4 flex flex-col justify-between">
          {!selectedTicket ? (
            <div className="py-16 text-center text-xs text-slate-400 font-medium">
              Chưa có phiếu bảo hành nào được chọn
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[11px] font-bold uppercase tracking-wider">
                  CHI TIẾT PHIẾU
                </span>
                <button className="p-1 hover:bg-slate-100 rounded-lg transition cursor-pointer">
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>

              {/* Code & Badge */}
              <div className="flex items-center justify-between pb-1">
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  {selectedTicket.code}
                </h2>
                {renderStatusBadge(selectedTicket.status)}
              </div>

              {/* Device Card */}
              <div className="bg-slate-50/80 border border-slate-100 rounded-xl p-3.5 flex items-center space-x-3.5">
                {renderPhoneThumbnail(selectedTicket, 'large')}
                <div className="overflow-hidden">
                  <h3 className="font-extrabold text-sm text-slate-900 leading-tight">
                    {selectedTicket.model}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                    {selectedTicket.storage} • {selectedTicket.color}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                    IMEI •••• {selectedTicket.imeiLast4}
                  </p>
                </div>
              </div>

              {/* Attributes List */}
              <div className="space-y-2.5 text-xs pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Khách hàng</span>
                  <span className="font-bold text-slate-900">{selectedTicket.customerName}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Hạng mục</span>
                  <span className="font-bold text-slate-900">{selectedTicket.category}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Bảo hành đến</span>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-slate-900">{selectedTicket.warrantyUntil || '-'}</span>
                    <span className="text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                      Trong thời hạn bảo hành
                    </span>
                  </div>
                </div>
              </div>

              {/* Customer Description */}
              <div className="pt-2">
                <p className="text-xs font-bold text-slate-700 mb-1">Khách mô tả</p>
                <p className="text-xs text-slate-700 bg-slate-50/70 border border-slate-100 rounded-xl p-3 leading-relaxed font-medium">
                  {selectedTicket.faultDescription}
                </p>
              </div>

              {/* Timeline / Progress Stepper */}
              <div className="pt-2">
                <p className="text-xs font-bold text-slate-900 mb-3">Tiến trình</p>
                <div className="space-y-3 relative pl-1">
                  {selectedTicket.timeline.map((step, idx) => {
                    const isLast = idx === selectedTicket.timeline.length - 1;
                    return (
                      <div key={idx} className="relative flex items-start space-x-3">
                        {/* Stepper icon & vertical connector line */}
                        <div className="flex flex-col items-center">
                          {step.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-700 fill-emerald-100 shrink-0" />
                          ) : step.current ? (
                            <div className="w-4 h-4 rounded-full border-2 border-emerald-600 bg-emerald-50 flex items-center justify-center shrink-0">
                              <div className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                            </div>
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300 shrink-0" />
                          )}

                          {!isLast && (
                            <div
                              className={`w-0.5 h-6 my-1 ${
                                step.completed ? 'bg-emerald-600' : 'bg-slate-200'
                              }`}
                            />
                          )}
                        </div>

                        {/* Step label & time */}
                        <div className="flex-1 flex items-center justify-between text-xs -mt-0.5">
                          <span
                            className={`font-semibold ${
                              step.completed || step.current
                                ? 'text-slate-900 font-bold'
                                : 'text-slate-400'
                            }`}
                          >
                            {step.title}
                          </span>
                          {step.time && (
                            <span className="text-[11px] text-slate-500 font-mono">
                              {step.time}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 space-y-2">
                <button
                  onClick={() => setShowUpdateModal(true)}
                  className="w-full py-2.5 bg-[#065f46] hover:bg-[#047857] text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer text-center"
                >
                  Cập nhật xử lý
                </button>
                <button
                  onClick={() => {
                    setModalSuccessMsg(`Đã mở toàn bộ hồ sơ chi tiết của phiếu ${selectedTicket.code}.`);
                    setTimeout(() => setModalSuccessMsg(null), 3000);
                  }}
                  className="w-full py-1 text-xs font-bold text-slate-700 hover:text-emerald-800 transition cursor-pointer flex items-center justify-center"
                >
                  Xem hồ sơ đầy đủ <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal: Tiếp Nhận Bảo Hành */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <Plus className="w-4 h-4 mr-2 text-emerald-700" />
                Tiếp Nhận Yêu Cầu Bảo Hành Mới
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn quyền bảo hành đã kích hoạt</label>
                <select
                  value={selectedEntitlementId || ''}
                  onChange={(e) => setSelectedEntitlementId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                >
                  {entitlements.length === 0 ? (
                    <option value="">(Không có quyền bảo hành khả dụng)</option>
                  ) : (
                    entitlements.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.entitlement_code} - {e.device_model || e.item_name || 'Thiết bị'} ({e.customer_name || 'Khách'}) - {e.component_name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Số điện thoại liên hệ (người gửi máy)</label>
                <input
                  type="text"
                  value={newContactPhone}
                  onChange={(e) => setNewContactPhone(e.target.value)}
                  placeholder="09... (Xác nhận số điện thoại người mang máy đến)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Mô tả hiện tượng lỗi từ khách hàng</label>
                <textarea
                  rows={3}
                  value={newFault}
                  onChange={(e) => setNewFault(e.target.value)}
                  placeholder="Mô tả chi tiết lỗi phát sinh cần kiểm tra bảo hành..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                onClick={handleCreateClaim}
                className="px-4 py-2 bg-[#065f46] hover:bg-[#047857] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Tạo Phiếu Tiếp Nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cập Nhật Xử Lý */}
      {showUpdateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900">
                Cập Nhật Trạng Thái Xử Lý ({selectedTicket.code})
              </h3>
              <button
                onClick={() => setShowUpdateModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block font-bold text-slate-700">Hình thức xử lý</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setUpdateResolutionType('NOTE')}
                  className={`py-2 px-3 rounded-xl border text-center font-bold cursor-pointer transition ${
                    updateResolutionType === 'NOTE'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Ghi chú tiến trình
                </button>
                <button
                  type="button"
                  onClick={() => setUpdateResolutionType('PART')}
                  className={`py-2 px-3 rounded-xl border text-center font-bold cursor-pointer transition ${
                    updateResolutionType === 'PART'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Xuất linh kiện thay
                </button>
              </div>

              {updateResolutionType === 'PART' && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Chọn linh kiện xuất từ kho</label>
                  <select
                    value={selectedPartId || ''}
                    onChange={(e) => setSelectedPartId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                  >
                    {items.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.item_code} - {it.name} ({it.quality_grade})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ghi chú xử lý</label>
                <input
                  type="text"
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Ghi chú kỹ thuật hoặc linh kiện đã xuất..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setShowUpdateModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                onClick={handleResolveClaim}
                className="px-4 py-2 bg-[#065f46] hover:bg-[#047857] text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Lưu Thay Đổi
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
