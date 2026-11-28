import React, { useState, useEffect } from 'react';
import { ShoppingCart, Plus, Printer, RefreshCw, CheckCircle2, X, AlertCircle, RotateCcw, DollarSign, ShieldCheck } from 'lucide-react';
import { formatVND } from '../../domain/money';
import { AppleModelThumb } from '../components/AppleModelThumb';
import { PrintInvoice } from '../components/PrintInvoice';
import { PaginationBar } from '../components/PaginationBar';
import { salesApi, inventoryApi, partnersApi } from '../api';

export const SalesPage: React.FC = () => {
  const [orders, setOrders] = useState<any[]>([]);
  const [ordersPage, setOrdersPage] = useState(1);
  const [ordersMeta, setOrdersMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [salesSummary, setSalesSummary] = useState({
    totalOrders: 0,
    recognizedRevenue: 0,
    deliveredCount: 0,
    totalReceivables: 0,
  });
  const [loading, setLoading] = useState(false);
  const [selectedOrderForPrint, setSelectedOrderForPrint] = useState<any>(null);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTradeInModal, setShowTradeInModal] = useState(false);
  const [showDeliverModal, setShowDeliverModal] = useState(false);
  const [deliveringOrder, setDeliveringOrder] = useState<any>(null);
  const [showReturnModal, setShowReturnModal] = useState(false);
  const [returningOrder, setReturningOrder] = useState<any>(null);
  const [returnReason, setReturnReason] = useState('');
  const [returnPaymentMethod, setReturnPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');

  // Form selections & data
  const [customers, setCustomers] = useState<any[]>([]);
  const [availableDevices, setAvailableDevices] = useState<any[]>([]);

  // Create Order State
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [selectedDeviceId, setSelectedDeviceId] = useState<number | null>(null);
  const [orderType, setOrderType] = useState<'SALE' | 'DEPOSIT'>('SALE');
  const [salePrice, setSalePrice] = useState<number | ''>('');
  const [depositAmount, setDepositAmount] = useState<number | ''>('');
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'SPLIT'>('CASH');
  const [warrantyMonths, setWarrantyMonths] = useState<number | ''>(12);

  // Trade-in State
  const [tradeInCustomerId, setTradeInCustomerId] = useState<number | null>(null);
  const [tradeInNewDeviceId, setTradeInNewDeviceId] = useState<number | null>(null);
  const [tradeInNewPrice, setTradeInNewPrice] = useState<number | ''>('');
  const [tradeInOldBrand, setTradeInOldBrand] = useState('Apple');
  const [tradeInOldModel, setTradeInOldModel] = useState('');
  const [tradeInOldImei, setTradeInOldImei] = useState('');
  const [tradeInOldValuation, setTradeInOldValuation] = useState<number | ''>('');
  const [tradeInOldCondition, setTradeInOldCondition] = useState('');
  const [tradeInPaymentMethod, setTradeInPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');

  // Deliver Modal State
  const [deliverPaymentMethod, setDeliverPaymentMethod] = useState<'CASH' | 'BANK_TRANSFER'>('CASH');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadOrdersPage = async (targetPage = ordersPage) => {
    const ordersRes = await salesApi.getOrders({ page: targetPage, limit: 10 });
    if (ordersRes.orders) {
      setOrders(ordersRes.orders);
      setOrdersMeta({
        page: ordersRes.page || targetPage,
        totalPages: ordersRes.totalPages || 1,
        total: ordersRes.total ?? ordersRes.orders.length,
      });
      if (ordersRes.summary) {
        setSalesSummary({
          totalOrders: ordersRes.summary.totalOrders ?? ordersRes.total ?? 0,
          recognizedRevenue: ordersRes.summary.recognizedRevenue ?? 0,
          deliveredCount: ordersRes.summary.deliveredCount ?? 0,
          totalReceivables: ordersRes.summary.totalReceivables ?? 0,
        });
      }
    }
  };

  const loadDropdownOptions = async () => {
    const [partnersRes, devicesRes] = await Promise.all([
      partnersApi.getPartners({ is_customer: 1, limit: 200 }),
      inventoryApi.getDevices({ status: 'IN_STOCK', limit: 200 }),
    ]);

    if (partnersRes.partners) {
      setCustomers(partnersRes.partners);
      if (partnersRes.partners.length > 0) {
        setSelectedCustomerId((prev) => prev || partnersRes.partners[0].id);
        setTradeInCustomerId((prev) => prev || partnersRes.partners[0].id);
      }
    }

    if (devicesRes.devices) {
      setAvailableDevices(devicesRes.devices);
      if (devicesRes.devices.length > 0) {
        setSelectedDeviceId(devicesRes.devices[0].id);
        setTradeInNewDeviceId(devicesRes.devices[0].id);
      }
    }
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await Promise.all([loadOrdersPage(ordersPage), loadDropdownOptions()]);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải dữ liệu đơn hàng. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDropdownOptions().catch(() => { });
  }, []);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    loadOrdersPage(ordersPage)
      .catch((err: any) => setLoadError(err?.message || 'Không thể tải dữ liệu đơn hàng. Vui lòng thử lại.'))
      .finally(() => setLoading(false));
  }, [ordersPage]);

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (!selectedCustomerId || !selectedDeviceId) {
        throw new Error('Vui lòng chọn khách hàng và máy điện thoại.');
      }

      const chosenDevice = availableDevices.find((d) => d.id === selectedDeviceId);

      const finalPrice = Number(salePrice) || 0;
      const finalDeposit = Number(depositAmount) || 0;
      const finalWarranty = Number(warrantyMonths) || 0;

      await salesApi.createOrder({
        customer_id: selectedCustomerId,
        order_type: orderType,
        deliver_immediately: orderType === 'SALE',
        deposit_amount: orderType === 'DEPOSIT' ? finalDeposit : undefined,
        lines: [
          {
            device_id: selectedDeviceId,
            quantity: 1,
            unit_price: finalPrice,
            warranty_months: finalWarranty,
          },
        ],
        payment_method: paymentMethod,
        cash_amount: paymentMethod === 'CASH' ? (orderType === 'DEPOSIT' ? finalDeposit : finalPrice) : 0,
        bank_amount: paymentMethod === 'BANK_TRANSFER' ? (orderType === 'DEPOSIT' ? finalDeposit : finalPrice) : 0,
        bank_code: paymentMethod === 'BANK_TRANSFER' ? 'VCB' : undefined,
      });

      setShowCreateModal(false);
      setSuccessMsg(
        orderType === 'SALE'
          ? `Đã bán ngay và giao máy ${chosenDevice?.model_name || ''}, thu đủ tiền và kích hoạt bảo hành!`
          : `Đã tạo thành công đơn đặt cọc máy ${chosenDevice?.model_name || ''}!`
      );
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khi tạo đơn hàng');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTradeIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      if (!tradeInCustomerId || !tradeInNewDeviceId) {
        throw new Error('Vui lòng chọn khách hàng và máy bán mới.');
      }

      const finalNewPrice = Number(tradeInNewPrice) || 0;
      const finalOldVal = Number(tradeInOldValuation) || 0;
      const customerCash = tradeInPaymentMethod === 'CASH' ? finalNewPrice - finalOldVal : 0;
      const customerBank = tradeInPaymentMethod === 'BANK_TRANSFER' ? finalNewPrice - finalOldVal : 0;

      await salesApi.tradeIn({
        customer_id: tradeInCustomerId,
        new_device_id: tradeInNewDeviceId,
        sale_price: finalNewPrice,
        old_device: {
          brand: tradeInOldBrand,
          model_name: tradeInOldModel,
          imei: tradeInOldImei,
          trade_in_value: finalOldVal,
          condition_notes: tradeInOldCondition,
        },
        payment_method: tradeInPaymentMethod,
        customer_cash_payment: customerCash > 0 ? customerCash : 0,
        customer_bank_payment: customerBank > 0 ? customerBank : 0,
        warranty_months: 12,
      });

      setShowTradeInModal(false);
      setSuccessMsg('Đã hoàn tất nghiệp vụ Thu Cũ Đổi Mới! Nhập kho máy cũ và xuất kho máy mới thành công.');
      await loadData();
      setTimeout(() => setSuccessMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi xử lý thu cũ đổi mới');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeliver = async () => {
    if (!deliveringOrder || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const remaining = deliveringOrder.remaining_debt || deliveringOrder.total_amount - deliveringOrder.paid_amount;
      await salesApi.deliverOrder(deliveringOrder.id, {
        payment_method: deliverPaymentMethod,
        cash_amount: deliverPaymentMethod === 'CASH' ? remaining : 0,
        bank_amount: deliverPaymentMethod === 'BANK_TRANSFER' ? remaining : 0,
        bank_code: deliverPaymentMethod === 'BANK_TRANSFER' ? 'VCB' : undefined,
      });

      setShowDeliverModal(false);
      setDeliveringOrder(null);
      setSuccessMsg(`Đã bàn giao đơn ${deliveringOrder.order_code}, thu đủ tiền và kích hoạt quyền bảo hành.`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi bàn giao máy');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReturnOrder = async () => {
    if (!returningOrder || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await salesApi.returnOrder(returningOrder.id, {
        reason: returnReason.trim() || 'Khách hàng đổi trả máy',
        payment_method: returnPaymentMethod,
      });

      setShowReturnModal(false);
      setReturningOrder(null);
      setSuccessMsg(`Đã hoàn tất trả hàng đơn ${returningOrder.order_code}. Phiếu nhập kho: ${res.voucherCode}`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi trả hàng sau bán');
    } finally {
      setSubmitting(false);
    }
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
            <ShoppingCart className="w-6 h-6 mr-2 text-emerald-600" />
            Bán Hàng, Đặt Cọc & Thu Cũ Đổi Mới
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Doanh thu ghi nhận tại thời điểm bàn giao máy; cọc không tính doanh thu kép; in hóa đơn A4/A5
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              setErrorMsg(null);
              setShowCreateModal(true);
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-full shadow-xs flex items-center cursor-pointer transition active:scale-95"
          >
            <Plus className="w-4 h-4 mr-1" /> Tạo Đơn Bán / Nhận Cọc
          </button>
          <button
            onClick={() => {
              setErrorMsg(null);
              setShowTradeInModal(true);
            }}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-full shadow-xs flex items-center cursor-pointer transition active:scale-95"
          >
            <RefreshCw className="w-4 h-4 mr-1" /> Thu Cũ Đổi Mới
          </button>
        </div>
      </div>

      {/* 4 Apple-style Sales KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Doanh thu ghi nhận</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {formatVND(salesSummary.recognizedRevenue)}
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">Lãi gộp ước tính ~20%</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Tổng đơn bán & cọc</span>
            <ShoppingCart className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {salesSummary.totalOrders || ordersMeta.total} đơn hàng
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Cập nhật thời gian thực</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Đã bàn giao máy</span>
            <CheckCircle2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {salesSummary.deliveredCount} đơn
          </div>
          <p className="text-[11px] text-indigo-600 font-semibold mt-1">Đã kích hoạt bảo hành</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Công nợ khách mua</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {formatVND(salesSummary.totalReceivables)}
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Không phát sinh nợ đọng</p>
        </div>
      </div>

      {/* Orders Table Card — Full Height Fluid Surface */}
      <div className="flex-1 flex flex-col justify-between min-h-[460px] bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto flex-1">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-600 uppercase">
              <tr>
                <th className="py-3 px-4">Mã đơn</th>
                <th className="py-3 px-4">Ngày</th>
                <th className="py-3 px-4">Khách hàng</th>
                <th className="py-3 px-4">Hình thức</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Tổng tiền</th>
                <th className="py-3 px-4 text-right">Đã thu</th>
                <th className="py-3 px-4 text-right">Còn nợ</th>
                <th className="py-3 px-4 text-center">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-slate-500 font-medium">
                    Đang tải danh sách đơn hàng...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-xs text-slate-500 font-medium">
                    Chưa có dữ liệu đơn hàng nào trong hệ thống.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => (
                  <tr key={ord.id || ord.order_code} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-emerald-700">{ord.order_code}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{ord.order_date}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      <div className="flex items-center gap-2.5">
                        {ord.lines?.[0]?.device_model && (
                          <AppleModelThumb model={ord.lines[0].device_model} size="sm" />
                        )}
                        <div>
                          <div>{ord.customer_name || 'Khách vãng lai'}</div>
                          <span className="block text-[11px] font-normal text-slate-400">
                            {ord.lines?.[0]?.device_model
                              ? `${ord.lines[0].device_model}${ord.customer_phone ? ` • ${ord.customer_phone}` : ''}`
                              : ord.customer_phone || ''}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-xs font-semibold bg-slate-100 text-slate-700">
                        {ord.order_type === 'TRADE_IN' ? 'Thu cũ đổi mới' : 'Bán lẻ'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {(() => {
                        if (ord.status === 'DRAFT') {
                          return (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                              Nháp
                            </span>
                          );
                        }
                        if (ord.status === 'DEPOSITED') {
                          return (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800">
                              Đã cọc
                            </span>
                          );
                        }
                        if (ord.status === 'DELIVERED' || ord.status === 'PAID') {
                          const isFullyPaid = ord.status === 'PAID' || Number(ord.remaining_debt || 0) <= 0;
                          return isFullyPaid ? (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                              Đã thanh toán
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
                              Đã giao
                            </span>
                          );
                        }
                        if (ord.status === 'CANCELLED') {
                          return (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800">
                              Đã hủy
                            </span>
                          );
                        }
                        if (ord.status === 'RETURNED') {
                          return (
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-rose-100 text-rose-800">
                              Đã trả hàng
                            </span>
                          );
                        }
                        return (
                          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-700">
                            {ord.status}
                          </span>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">{formatVND(ord.total_amount)}</td>
                    <td className="py-3 px-4 text-right font-semibold text-emerald-600">{formatVND(ord.paid_amount)}</td>
                    <td className="py-3 px-4 text-right font-bold text-red-600">
                      {ord.remaining_debt > 0 ? formatVND(ord.remaining_debt) : '-'}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center space-x-1.5">
                        {(ord.status === 'DEPOSITED' || ord.status === 'DRAFT') && (
                          <button
                            onClick={() => {
                              setDeliveringOrder(ord);
                              setShowDeliverModal(true);
                            }}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold inline-flex items-center shadow-xs cursor-pointer"
                          >
                            Giao Máy
                          </button>
                        )}
                        {['DELIVERED', 'PAID'].includes(ord.status) && (
                          <button
                            onClick={() => {
                              setReturningOrder(ord);
                              setShowReturnModal(true);
                            }}
                            className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-xs font-bold inline-flex items-center shadow-xs cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5 mr-1 text-rose-600" /> Trả Hàng
                          </button>
                        )}
                        <button
                          onClick={() => setSelectedOrderForPrint(ord)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold inline-flex items-center shadow-xs cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5 mr-1 text-slate-600" /> In Hóa Đơn
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <PaginationBar
          page={ordersMeta.page}
          totalPages={ordersMeta.totalPages}
          total={ordersMeta.total}
          pageSize={10}
          currentCount={orders.length}
          noteVi="Bàn giao xuất kho nguyên tử • Bảo hành theo SĐT"
          noteEn="Atomic handover & stock-out • Phone-based warranty"
          noteZh="交機同步扣庫存 • 依電話啟用保固"
          onPageChange={setOrdersPage}
        />
      </div>

      {/* Modal: Tạo Đơn Bán / Nhận Cọc */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <Plus className="w-4 h-4 mr-2 text-emerald-700" />
                Tạo Đơn Bán Hàng / Nhận Đặt Cọc
              </h3>
              <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Khách hàng</label>
                <select
                  value={selectedCustomerId || ''}
                  onChange={(e) => setSelectedCustomerId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || 'Chưa có SĐT'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn điện thoại trong kho</label>
                <select
                  value={selectedDeviceId || ''}
                  onChange={(e) => setSelectedDeviceId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                >
                  {availableDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.device_code} - {d.brand} {d.model_name} (IMEI: {d.imei1 || 'Chưa gán'}) - {d.notes || d.appearance_grade || d.physical_grade || '99%'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Hình thức</label>
                  <select
                    value={orderType}
                    onChange={(e: any) => setOrderType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600 bg-white"
                  >
                    <option value="SALE">Bán ngay (Giao máy)</option>
                    <option value="DEPOSIT">Nhận tiền cọc (Giữ máy)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Thời hạn BH (tháng)</label>
                  <input
                    type="number"
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    min={0}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    step={100000}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
                {orderType === 'DEPOSIT' && (
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Tiền cọc nhận trước</label>
                    <input
                      type="number"
                      value={depositAmount}
                      onChange={(e) => setDepositAmount(e.target.value === '' ? '' : Number(e.target.value))}
                      onFocus={(e) => e.target.select()}
                      placeholder="0"
                      step={100000}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-emerald-600"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Phương thức thanh toán</label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center space-x-2 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="pay_method"
                      checked={paymentMethod === 'CASH'}
                      onChange={() => setPaymentMethod('CASH')}
                    />
                    <span>Tiền mặt tại két</span>
                  </label>
                  <label className="flex items-center space-x-2 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="pay_method"
                      checked={paymentMethod === 'BANK_TRANSFER'}
                      onChange={() => setPaymentMethod('BANK_TRANSFER')}
                    />
                    <span>Chuyển khoản ngân hàng</span>
                  </label>
                </div>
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
                  disabled={submitting}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  {submitting ? 'Đang xử lý...' : 'Xác Nhận Tạo Đơn'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Thu Cũ Đổi Mới */}
      {showTradeInModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <RefreshCw className="w-4 h-4 mr-2 text-indigo-600" />
                Nghiệp Vụ Thu Cũ Đổi Mới (Trade-In)
              </h3>
              <button onClick={() => setShowTradeInModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleTradeIn} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Khách hàng thực hiện</label>
                <select
                  value={tradeInCustomerId || ''}
                  onChange={(e) => setTradeInCustomerId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-indigo-600 bg-white"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone || 'Chưa có SĐT'})
                    </option>
                  ))}
                </select>
              </div>

              {/* New Device to Sell */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <span className="font-bold text-slate-900 block">1. Máy Bán Mới Cho Khách</span>
                <div>
                  <select
                    value={tradeInNewDeviceId || ''}
                    onChange={(e) => setTradeInNewDeviceId(Number(e.target.value))}
                    className="w-full px-3 py-1.5 border border-slate-200 rounded-lg outline-none bg-white text-xs"
                  >
                    {availableDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.device_code} - {d.brand} {d.model_name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between">
                  <span>Giá bán máy mới:</span>
                  <input
                    type="number"
                    value={tradeInNewPrice}
                    onChange={(e) => setTradeInNewPrice(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    step={100000}
                    className="w-36 px-2 py-1 border border-slate-200 rounded-lg text-right font-bold"
                  />
                </div>
              </div>

              {/* Old Device to Take In */}
              <div className="p-3 bg-indigo-50/50 border border-indigo-200 rounded-xl space-y-2">
                <span className="font-bold text-indigo-900 block">2. Máy Cũ Thu Lại Từ Khách</span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tradeInOldBrand}
                    onChange={(e) => setTradeInOldBrand(e.target.value)}
                    placeholder="Hãng máy cũ"
                    className="px-2 py-1 border border-indigo-200 rounded-lg bg-white"
                  />
                  <input
                    type="text"
                    value={tradeInOldModel}
                    onChange={(e) => setTradeInOldModel(e.target.value)}
                    placeholder="Tên dòng máy cũ"
                    className="px-2 py-1 border border-indigo-200 rounded-lg bg-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={tradeInOldImei}
                    onChange={(e) => setTradeInOldImei(e.target.value)}
                    placeholder="IMEI máy cũ"
                    className="px-2 py-1 border border-indigo-200 rounded-lg bg-white font-mono"
                  />
                  <input
                    type="text"
                    value={tradeInOldCondition}
                    onChange={(e) => setTradeInOldCondition(e.target.value)}
                    placeholder="Tình trạng ngoại quan"
                    className="px-2 py-1 border border-indigo-200 rounded-lg bg-white"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-indigo-900">Định giá thu cũ:</span>
                  <input
                    type="number"
                    value={tradeInOldValuation}
                    onChange={(e) => setTradeInOldValuation(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    step={100000}
                    className="w-36 px-2 py-1 border border-indigo-200 rounded-lg text-right font-bold text-indigo-900"
                  />
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-semibold text-slate-700">Hình thức thu bù:</span>
                  <select
                    value={tradeInPaymentMethod}
                    onChange={(e: any) => setTradeInPaymentMethod(e.target.value)}
                    className="px-2 py-1 border border-indigo-200 rounded-lg bg-white text-xs"
                  >
                    <option value="CASH">Tiền mặt tại két</option>
                    <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>
                  </select>
                </div>
              </div>

              {/* Summary Difference */}
              <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 flex justify-between items-center text-xs font-bold text-emerald-900">
                <span>Số tiền khách cần bù thêm:</span>
                <span className="text-sm font-black text-emerald-700">
                  {formatVND(Math.max(0, (Number(tradeInNewPrice) || 0) - (Number(tradeInOldValuation) || 0)))}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowTradeInModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  {submitting ? 'Đang xử lý...' : 'Xác Nhận Thu Cũ Đổi Mới'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Giao Máy Đã Đặt Cọc */}
      {showDeliverModal && deliveringOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900">
                Bàn Giao Máy & Thu Đủ Tiền ({deliveringOrder.order_code})
              </h3>
              <button onClick={() => setShowDeliverModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Khách hàng:</span>
                  <span className="font-bold text-slate-900">{deliveringOrder.customer_name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tổng tiền đơn:</span>
                  <span className="font-bold text-slate-900">{formatVND(deliveringOrder.total_amount)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Đã cọc trước:</span>
                  <span className="font-bold text-emerald-600">{formatVND(deliveringOrder.paid_amount)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-slate-200">
                  <span className="font-bold text-slate-900">Cần thu thêm:</span>
                  <span className="font-black text-red-600 text-sm">
                    {formatVND(deliveringOrder.remaining_debt || deliveringOrder.total_amount - deliveringOrder.paid_amount)}
                  </span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hình thức thu tiền còn lại</label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center space-x-2 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="del_pay"
                      checked={deliverPaymentMethod === 'CASH'}
                      onChange={() => setDeliverPaymentMethod('CASH')}
                    />
                    <span>Tiền mặt tại két</span>
                  </label>
                  <label className="flex items-center space-x-2 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="del_pay"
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
                disabled={submitting}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {submitting ? 'Đang xử lý...' : 'Xác Nhận Bàn Giao Máy'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Trả Hàng Sau Bán (NT06) */}
      {showReturnModal && returningOrder && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <RotateCcw className="w-4 h-4 mr-1.5 text-rose-600" />
                Trả Hàng & Hoàn Tiền ({returningOrder.order_code})
              </h3>
              <button onClick={() => setShowReturnModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-200/80 space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-slate-500">Khách hàng:</span>
                  <span className="font-bold text-slate-900">{returningOrder.customer_name || 'Khách lẻ'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Tổng giá trị đơn:</span>
                  <span className="font-bold text-slate-900">{formatVND(returningOrder.total_amount)}</span>
                </div>
                <div className="flex justify-between border-t border-rose-200/60 pt-1">
                  <span className="text-rose-700 font-bold">Số tiền thực hoàn:</span>
                  <span className="font-extrabold text-rose-700 text-sm">{formatVND(returningOrder.paid_amount)}</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Lý do trả hàng</label>
                <input
                  type="text"
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-rose-600 bg-white"
                  placeholder="Nhập lý do trả hàng..."
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hoàn tiền từ quỹ</label>
                <div className="flex space-x-3">
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="returnPayment"
                      value="CASH"
                      checked={returnPaymentMethod === 'CASH'}
                      onChange={() => setReturnPaymentMethod('CASH')}
                    />
                    <span>Tiền mặt</span>
                  </label>
                  <label className="flex items-center space-x-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="returnPayment"
                      value="BANK_TRANSFER"
                      checked={returnPaymentMethod === 'BANK_TRANSFER'}
                      onChange={() => setReturnPaymentMethod('BANK_TRANSFER')}
                    />
                    <span>Ngân hàng</span>
                  </label>
                </div>
              </div>

              <p className="text-[11px] text-slate-500 italic">
                * Thiết bị sẽ được nhập lại vào kho chính, quyền bảo hành sẽ bị thu hồi và doanh thu/giá vốn được hoàn nhập chính xác.
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowReturnModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Hủy
              </button>
              <button
                onClick={handleReturnOrder}
                disabled={submitting}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
              >
                {submitting ? 'Đang xử lý...' : 'Xác Nhận Trả Hàng'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {selectedOrderForPrint && (
        <PrintInvoice
          order={selectedOrderForPrint}
          onClose={() => setSelectedOrderForPrint(null)}
        />
      )}
    </div>
  );
};
