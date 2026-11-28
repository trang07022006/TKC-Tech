import React, { useState, useEffect } from 'react';
import { Wrench, Plus, Copy, Check, MessageSquare, Package, CheckCircle2, X, AlertCircle, Clock } from 'lucide-react';
import { formatVND } from '../../domain/money';
import { AppleModelThumb } from '../components/AppleModelThumb';
import { PaginationBar } from '../components/PaginationBar';
import { repairApi, inventoryApi, partnersApi } from '../api';

export const RepairsPage: React.FC = () => {
  const [tickets, setTickets] = useState<any[]>([]);
  const [ticketsPage, setTicketsPage] = useState(1);
  const [ticketsMeta, setTicketsMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [repairsSummary, setRepairsSummary] = useState({
    totalTickets: 0,
    activeRepairs: 0,
    waitingAction: 0,
    deliveredCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [copiedText, setCopiedText] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [selectedTicketForZalo, setSelectedTicketForZalo] = useState<any>(null);
  const [showPartsModal, setShowPartsModal] = useState(false);
  const [partsTicket, setPartsTicket] = useState<any>(null);
  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [deliverTicket, setDeliverTicket] = useState<any>(null);

  // Form states
  const [customers, setCustomers] = useState<any[]>([]);
  const [partsList, setPartsList] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [newBrand, setNewBrand] = useState('Apple');
  const [newModel, setNewModel] = useState('');
  const [newImei, setNewImei] = useState('');
  const [newCondition, setNewCondition] = useState('');
  const [newFault, setNewFault] = useState('');
  const [newPromiseDate, setNewPromiseDate] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // Parts Issue State
  const [selectedPartId, setSelectedPartId] = useState<number | null>(null);
  const [partQty, setPartQty] = useState<number | ''>(1);

  // Deliver State
  const [deliverFinalAmount, setDeliverFinalAmount] = useState<number | ''>('');
  const [deliverPaymentMethod, setDeliverPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadTicketsPage = async (targetPage = ticketsPage) => {
    const ticketsRes = await repairApi.getTickets({ page: targetPage, limit: 10 });
    if (ticketsRes.tickets) {
      setTickets(ticketsRes.tickets);
      setTicketsMeta({
        page: ticketsRes.page || targetPage,
        totalPages: ticketsRes.totalPages || 1,
        total: ticketsRes.total ?? ticketsRes.tickets.length,
      });
      if (ticketsRes.summary) {
        setRepairsSummary({
          totalTickets: ticketsRes.summary.totalTickets ?? ticketsRes.total ?? 0,
          activeRepairs: ticketsRes.summary.activeRepairs ?? 0,
          waitingAction: ticketsRes.summary.waitingAction ?? 0,
          deliveredCount: ticketsRes.summary.deliveredCount ?? 0,
        });
      }
    }
  };

  const loadDropdownOptions = async () => {
    const [partnersRes, itemsRes] = await Promise.all([
      partnersApi.getPartners({ is_customer: 1, limit: 200 }),
      inventoryApi.getItems({ page: 1, limit: 200 }),
    ]);

    if (partnersRes.partners) {
      setCustomers(partnersRes.partners);
      if (partnersRes.partners.length > 0) {
        setSelectedCustomerId((prev) => prev || partnersRes.partners[0].id);
      }
    }

    if (itemsRes.items) {
      setPartsList(itemsRes.items);
      if (itemsRes.items.length > 0) {
        setSelectedPartId((prev) => prev || itemsRes.items[0].id);
      }
    }
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await Promise.all([loadTicketsPage(ticketsPage), loadDropdownOptions()]);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải danh sách phiếu sửa chữa. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDropdownOptions().catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    loadTicketsPage(ticketsPage)
      .catch((err: any) => setLoadError(err?.message || 'Không thể tải danh sách phiếu sửa chữa. Vui lòng thử lại.'))
      .finally(() => setLoading(false));
  }, [ticketsPage]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (!selectedCustomerId) throw new Error('Vui lòng chọn khách hàng.');

      const res = await repairApi.createTicket({
        customer_id: selectedCustomerId,
        contact_phone: contactPhone || undefined,
        brand: newBrand,
        model_name: newModel,
        imei: newImei || undefined,
        physical_condition: newCondition.trim() || 'Trầy viền nhẹ, màn hình chưa nứt',
        reported_fault: newFault.trim() || 'Cần kiểm tra máy',
        estimated_completion_date: newPromiseDate,
      });

      setShowCreateModal(false);
      setSuccessMsg(`Đã tiếp nhận máy thành công! Mã phiếu: ${res.ticket_code}. Mã tra cứu khách: ${res.tracking_token}`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi tiếp nhận máy sửa');
    }
  };

  const handleIssuePart = async () => {
    if (!partsTicket || !selectedPartId) return;
    setErrorMsg(null);
    try {
      const qty = Number(partQty) || 0;
      await repairApi.issueParts({
        ticket_id: partsTicket.id,
        item_id: selectedPartId,
        quantity: qty,
      });
      setShowPartsModal(false);
      setSuccessMsg(`Đã xuất ${qty} linh kiện từ kho cho phiếu ${partsTicket.ticket_code}.`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi xuất kho linh kiện');
    }
  };

  const handleDeliver = async () => {
    if (!deliverTicket) return;
    setErrorMsg(null);
    try {
      const finalAmt = Number(deliverFinalAmount) || 0;
      await repairApi.deliverRepair(deliverTicket.id, {
        final_amount: finalAmt,
        payment_method: deliverPaymentMethod,
        cash_amount: deliverPaymentMethod === 'CASH' ? finalAmt : 0,
        bank_amount: deliverPaymentMethod === 'BANK_TRANSFER' ? finalAmt : 0,
        warranty_months: 3,
      });
      setShowDeliverModal(false);
      setSuccessMsg(`Đã bàn giao máy trả khách, thu đủ tiền và kích hoạt quyền bảo hành sửa chữa cho ${deliverTicket.ticket_code}.`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi bàn giao máy sửa');
    }
  };

  const handleCopyZalo = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  return (
    <div className="space-y-6 flex-1 flex flex-col w-full pb-10">
      {/* Notifications */}
      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center shadow-xs">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs font-bold flex items-center shadow-xs">
          <AlertCircle className="w-4 h-4 mr-2 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loadError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center">
            <AlertCircle className="w-4 h-4 mr-2 text-rose-600 shrink-0" />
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center">
            <Wrench className="w-6 h-6 mr-2 text-indigo-600" />
            Tiếp Nhận, Báo Giá & Sửa Chữa
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Máy khách là tài sản giữ hộ (không tính vào vốn kho); soạn mẫu tin Zalo thủ công không tốn phí
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMsg(null);
            setShowCreateModal(true);
          }}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-full shadow-xs flex items-center cursor-pointer transition active:scale-95"
        >
          <Plus className="w-4 h-4 mr-1" /> Tiếp Nhận Máy Mới
        </button>
      </div>

      {/* 4 Apple-style Repairs KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Tổng máy nhận sửa</span>
            <Wrench className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {repairsSummary.totalTickets || ticketsMeta.total} máy
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Tài sản khách giữ hộ</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Đang sửa chữa</span>
            <Clock className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {repairsSummary.activeRepairs} máy
          </div>
          <p className="text-[11px] text-blue-600 font-semibold mt-1">Đang xử lý kỹ thuật</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Chờ duyệt giá / Hẹn trả</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {repairsSummary.waitingAction} máy
          </div>
          <p className="text-[11px] text-amber-600 font-semibold mt-1">Liên hệ Zalo khách</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Đã hoàn tất trả máy</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {repairsSummary.deliveredCount} máy
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">Đã thu phí & kích hoạt BH</p>
        </div>
      </div>

      {/* Tickets Table Card — Full Height Fluid Surface */}
      <div className="flex-1 flex flex-col justify-between min-h-[460px] bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-600 uppercase">
              <tr>
                <th className="py-3 px-4">Mã phiếu</th>
                <th className="py-3 px-4">Khách hàng</th>
                <th className="py-3 px-4">Thiết bị</th>
                <th className="py-3 px-4">Hiện trạng / Lỗi</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Báo giá</th>
                <th className="py-3 px-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500 font-medium">
                    Đang tải danh sách phiếu sửa chữa...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-xs text-slate-500 font-medium">
                    Chưa có dữ liệu phiếu sửa chữa nào trong hệ thống.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.id || t.ticket_code} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-indigo-700">{t.ticket_code}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">{t.contact_name || t.customer_name || 'Khách sửa máy'}</div>
                      <div className="text-xs text-slate-500 font-mono">{t.contact_phone || t.customer_phone || '-'}</div>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-800">
                      <div className="flex items-center gap-2.5">
                        <AppleModelThumb
                          model={`${t.device_brand || t.brand || ''} ${t.device_model || t.model_name || ''}`}
                          size="md"
                        />
                        <div>
                          <div>{t.device_brand || t.brand} {t.device_model || t.model_name}</div>
                          {t.imei && <span className="block text-[11px] font-mono text-slate-400">IMEI: {t.imei}</span>}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                      {t.customer_reported_fault || t.reported_fault}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                          t.status === 'DELIVERED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : t.status === 'WAITING_CUSTOMER_PICKUP'
                            ? 'bg-blue-100 text-blue-800'
                            : t.status === 'WAITING_QUOTE_APPROVAL'
                            ? 'bg-amber-100 text-amber-800'
                            : t.status === 'SENT_OUT'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}
                      >
                        {t.status === 'DELIVERED'
                          ? 'ĐÃ BÀN GIAO'
                          : t.status === 'WAITING_CUSTOMER_PICKUP'
                          ? 'CHỜ KHÁCH NHẬN'
                          : t.status === 'WAITING_QUOTE_APPROVAL'
                          ? 'CHỜ DUYỆT GIÁ'
                          : t.status === 'SENT_OUT'
                          ? 'GỬI THỢ NGOÀI'
                          : t.status === 'REPAIRING'
                          ? 'ĐANG SỬA'
                          : 'TIẾP NHẬN'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatVND(t.quote_fee || t.agreed_check_fee || 0)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center space-x-1.5">
                        <button
                          onClick={() => setSelectedTicketForZalo(t)}
                          className="px-2 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded text-xs font-bold inline-flex items-center shadow-xs cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5 mr-1 text-indigo-600" /> Zalo
                        </button>
                        {t.status !== 'DELIVERED' && (
                          <button
                            onClick={() => {
                              setPartsTicket(t);
                              setShowPartsModal(true);
                            }}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-xs font-bold inline-flex items-center shadow-xs cursor-pointer"
                          >
                            <Package className="w-3.5 h-3.5 mr-1" /> Xuất Kho
                          </button>
                        )}
                        {t.status !== 'DELIVERED' && (
                          <button
                            onClick={() => {
                              setDeliverTicket(t);
                              setDeliverFinalAmount(t.quote_fee || t.agreed_check_fee || '');
                              setShowDeliverModal(true);
                            }}
                            className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold inline-flex items-center shadow-xs cursor-pointer"
                          >
                            Trả Máy
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={ticketsMeta.page}
          totalPages={ticketsMeta.totalPages}
          total={ticketsMeta.total}
          pageSize={10}
          currentCount={tickets.length}
          noteVi="Soạn mẫu tin Zalo thủ công không tốn phí SMS • Tra cứu bằng SĐT"
          noteEn="Zero-cost manual Zalo templates • Phone-based progress lookup"
          noteZh="免簡訊費手動複製 Zalo 通知範本 • 依電話查詢進度"
          onPageChange={setTicketsPage}
        />
      </div>

      {/* Modal: Tiếp Nhận Máy Mới */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <Plus className="w-4 h-4 mr-2 text-indigo-600" />
                Tiếp Nhận Máy Sửa Chữa Mới
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Khách hàng</label>
                <select
                  value={selectedCustomerId || ''}
                  onChange={(e) => setSelectedCustomerId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600 bg-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || 'Chưa có SĐT'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">SĐT người gửi máy (nếu khác chủ hồ sơ)</label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="09... (Lưu số người trực tiếp mang máy đến)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600 font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hãng</label>
                  <input
                    type="text"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Model máy</label>
                  <input
                    type="text"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">IMEI / Serial</label>
                <input
                  type="text"
                  value={newImei}
                  onChange={(e) => setNewImei(e.target.value)}
                  placeholder="35... (Nếu có)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hiện trạng ngoại quan khi nhận</label>
                <input
                  type="text"
                  value={newCondition}
                  onChange={(e) => setNewCondition(e.target.value)}
                  placeholder="Mô tả ngoại quan khi tiếp nhận..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hiện tượng lỗi khách báo</label>
                <textarea
                  rows={2}
                  value={newFault}
                  onChange={(e) => setNewFault(e.target.value)}
                  placeholder="Mô tả lỗi khách hàng báo..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ngày hẹn trả dự kiến</label>
                <input
                  type="date"
                  value={newPromiseDate}
                  onChange={(e) => setNewPromiseDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Tạo Phiếu Tiếp Nhận
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Xuất Linh Kiện Cho Phiếu Sửa */}
      {showPartsModal && partsTicket && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <Package className="w-4 h-4 mr-2 text-indigo-600" />
                Xuất Linh Kiện Sửa Chữa ({partsTicket.ticket_code})
              </h3>
              <button onClick={() => setShowPartsModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn linh kiện xuất kho</label>
                <select
                  value={selectedPartId || ''}
                  onChange={(e) => setSelectedPartId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600 bg-white"
                >
                  {partsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.item_code} - {p.name} ({p.quality_grade})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Số lượng xuất</label>
                <input
                  type="number"
                  min={1}
                  value={partQty}
                  onChange={(e) => setPartQty(e.target.value === '' ? '' : Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600"
                />
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                <strong>Lưu ý nghiệp vụ:</strong> Linh kiện xuất ra sẽ tự động ghi sổ kho và trừ tồn kho, tính vào giá vốn trực tiếp của phiếu sửa theo chuẩn bình quân gia quyền.
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowPartsModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                onClick={handleIssuePart}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Xác Nhận Xuất Kho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Trả Máy & Thu Tiền */}
      {showDeliverModal && deliverTicket && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900">
                Bàn Giao Máy & Thu Phí ({deliverTicket.ticket_code})
              </h3>
              <button onClick={() => setShowDeliverModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Khách hàng:</span>
                  <span className="font-bold text-slate-900">{deliverTicket.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Thiết bị:</span>
                  <span className="font-bold text-slate-900">{deliverTicket.device_model || deliverTicket.model_name}</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Số tiền thanh toán (VNĐ)</label>
                <input
                  type="number"
                  value={deliverFinalAmount}
                  onChange={(e) => setDeliverFinalAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="0"
                  step={50000}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hình thức thu tiền</label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center space-x-2 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="del_rep_pay"
                      checked={deliverPaymentMethod === 'CASH'}
                      onChange={() => setDeliverPaymentMethod('CASH')}
                    />
                    <span>Tiền mặt tại két</span>
                  </label>
                  <label className="flex items-center space-x-2 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="del_rep_pay"
                      checked={deliverPaymentMethod === 'BANK_TRANSFER'}
                      onChange={() => setDeliverPaymentMethod('BANK_TRANSFER')}
                    />
                    <span>Chuyển khoản ngân hàng</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowDeliverModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                onClick={handleDeliver}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                Hoàn Tất Bàn Giao
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manual Zalo Template Copy Modal */}
      {selectedTicketForZalo && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 text-slate-900 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-base text-slate-900 flex items-center">
                <MessageSquare className="w-5 h-5 text-indigo-600 mr-2" />
                Soạn Tin Nhắn Zalo Cho Khách
              </h3>
              <button
                onClick={() => setSelectedTicketForZalo(null)}
                className="text-slate-400 hover:text-slate-600 font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase text-slate-500 mb-1">
                  Nội dung soạn sẵn (Bấm để sao chép):
                </label>
                {(() => {
                  const contactPhone = selectedTicketForZalo.contact_phone || selectedTicketForZalo.customer_phone;
                  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
                  const contactName = selectedTicketForZalo.contact_name || selectedTicketForZalo.customer_name || 'Khách';

                  return (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs font-medium text-slate-800 leading-relaxed font-mono">
                      {selectedTicketForZalo.status === 'WAITING_QUOTE_APPROVAL' &&
                        `TKC Tech gửi báo giá phiếu [${selectedTicketForZalo.ticket_code}]. Anh/chị [${contactName}] vui lòng xác nhận: Tra cứu tiến độ tại ${currentOrigin} bằng SĐT [${contactPhone}].`}
                      {selectedTicketForZalo.status === 'WAITING_CUSTOMER_PICKUP' &&
                        `TKC Tech thông báo phiếu sửa [${selectedTicketForZalo.ticket_code}] đã hoàn tất. Anh/chị có thể nhận máy trong khung giờ 8h30 - 20h00 tại cửa hàng. SĐT liên hệ: [${contactPhone}]. Cảm ơn anh/chị.`}
                      {selectedTicketForZalo.status !== 'WAITING_QUOTE_APPROVAL' &&
                        selectedTicketForZalo.status !== 'WAITING_CUSTOMER_PICKUP' &&
                        `TKC Tech thông báo tiến độ phiếu [${selectedTicketForZalo.ticket_code}]: Thiết bị [${selectedTicketForZalo.device_model || selectedTicketForZalo.model_name}] đang được xử lý theo lịch hẹn. Tra cứu tại ${currentOrigin} bằng SĐT [${contactPhone}].`}
                    </div>
                  );
                })()}
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => {
                    const contactPhone = selectedTicketForZalo.contact_phone || selectedTicketForZalo.customer_phone;
                    const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
                    handleCopyZalo(
                      `TKC Tech thông báo phiếu [${selectedTicketForZalo.ticket_code}]: Tra cứu tiến độ tại ${currentOrigin} bằng SĐT [${contactPhone}]`
                    );
                  }}
                  className="flex-1 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow flex items-center justify-center cursor-pointer transition"
                >
                  {copiedText ? (
                    <>
                      <Check className="w-4 h-4 mr-1 text-emerald-300" /> Đã sao chép vào bộ nhớ tạm
                    </>
                  ) : (
                    <>
                      <Copy className="w-4 h-4 mr-1" /> Sao Chép Nội Dung
                    </>
                  )}
                </button>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900">
                <strong>Quy tắc bất biến:</strong> Sao chép tin nhắn không chứng minh đã gửi; ghi nhận đã liên hệ không tự duyệt báo giá. Hãy dán gửi vào Zalo khách, sau đó ghi nhận khi có phản hồi.
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  onClick={async () => {
                    try {
                      await repairApi.recordContactLog(selectedTicketForZalo.id, {
                        channel: 'ZALO',
                        contact_type:
                          selectedTicketForZalo.status === 'WAITING_QUOTE_APPROVAL'
                            ? 'QUOTE'
                            : selectedTicketForZalo.status === 'WAITING_CUSTOMER_PICKUP'
                            ? 'READY'
                            : 'INTAKE',
                        contact_result: 'CONNECTED',
                        notes: 'Nhân viên đã gửi nội dung thông báo qua Zalo và ghi nhận phản hồi từ khách',
                      });
                      setSuccessMsg(`Đã ghi nhận nhật ký liên hệ khách hàng qua Zalo cho phiếu ${selectedTicketForZalo.ticket_code}!`);
                      setSelectedTicketForZalo(null);
                      setTimeout(() => setSuccessMsg(null), 3000);
                    } catch (err: any) {
                      setErrorMsg(err.message || 'Lỗi ghi nhật ký liên hệ');
                    }
                  }}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg cursor-pointer transition"
                >
                  Đã Liên Hệ Thành Công
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
