import React, { useState, useEffect } from 'react';
import {
  Package,
  Search,
  Plus,
  ArrowLeftRight,
  ClipboardCheck,
  Smartphone,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';
import { formatVND } from '../../domain/money';
import { inventoryApi, partnersApi } from '../api';

export const InventoryPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'PHONES' | 'PARTS' | 'TRANSFER' | 'AUDIT'>('PHONES');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);

  // Data states
  const [phones, setPhones] = useState<any[]>([]);
  const [parts, setParts] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);

  // Modals & Feedback
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Purchase Form State
  const [purchaseSupplierId, setPurchaseSupplierId] = useState<number | null>(null);
  const [purchaseItemId, setPurchaseItemId] = useState<number | null>(null);
  const [purchaseQty, setPurchaseQty] = useState<number | ''>(10);
  const [purchaseUnitCost, setPurchaseUnitCost] = useState<number | ''>(250000);
  const [purchasePayMethod, setPurchasePayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'DEBT'>('BANK_TRANSFER');

  // Transfer Form State
  const [transferType, setTransferType] = useState<'DEVICE' | 'PART'>('DEVICE');
  const [transferDeviceId, setTransferDeviceId] = useState<number | null>(null);
  const [transferItemId, setTransferItemId] = useState<number | null>(null);
  const [transferQty, setTransferQty] = useState<number | ''>(1);
  const [fromLoc, setFromLoc] = useState<'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR'>('MAIN_STORE');
  const [toLoc, setToLoc] = useState<'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR'>('COUNTER');
  const [transferReason, setTransferReason] = useState('Chuyển máy lên quầy trưng bày bán');

  // Audit Form State
  const [auditItemId, setAuditItemId] = useState<number | null>(null);
  const [auditActualQty, setAuditActualQty] = useState<number | ''>(0);
  const [auditReason, setAuditReason] = useState('Kiểm kê định kỳ cuối tuần');

  const loadData = async () => {
    setLoading(true);
    try {
      const devRes = await inventoryApi.getDevices();
      if (devRes.devices) {
        setPhones(devRes.devices);
        if (devRes.devices.length > 0) setTransferDeviceId(devRes.devices[0].id);
      }

      const itemRes = await inventoryApi.getItems();
      if (itemRes.items) {
        setParts(itemRes.items);
        if (itemRes.items.length > 0) {
          setPurchaseItemId(itemRes.items[0].id);
          setTransferItemId(itemRes.items[0].id);
          setAuditItemId(itemRes.items[0].id);
          setAuditActualQty(itemRes.items[0].stock_quantity || 0);
        }
      }

      const supRes = await partnersApi.getPartners({ is_supplier: 1 });
      if (supRes.partners) {
        setSuppliers(supRes.partners);
        if (supRes.partners.length > 0) setPurchaseSupplierId(supRes.partners[0].id);
      }
    } catch (err: any) {
      console.warn('API inventory fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handlePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (!purchaseSupplierId || !purchaseItemId) throw new Error('Vui lòng chọn NCC và sản phẩm.');

      const qty = Number(purchaseQty) || 0;
      const unitCost = Number(purchaseUnitCost) || 0;
      const total = qty * unitCost;
      const paid = purchasePayMethod === 'DEBT' ? 0 : total;

      await inventoryApi.recordPurchase({
        supplier_id: purchaseSupplierId,
        receipt_date: new Date().toISOString().slice(0, 10),
        total_amount: total,
        paid_amount: paid,
        payment_method: purchasePayMethod,
        items: [
          {
            item_id: purchaseItemId,
            quantity: qty,
            unit_cost: unitCost,
          },
        ],
      });

      setShowPurchaseModal(false);
      setSuccessMsg(`Đã tạo phiếu nhập kho mua hàng thành công! Tổng tiền: ${formatVND(total)}`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi nhập kho');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (fromLoc === toLoc) throw new Error('Vị trí xuất và vị trí nhận phải khác nhau.');

      await inventoryApi.transferLocation({
        transfer_date: new Date().toISOString().slice(0, 10),
        from_location: fromLoc,
        to_location: toLoc,
        device_id: transferType === 'DEVICE' ? (transferDeviceId || undefined) : undefined,
        item_id: transferType === 'PART' ? (transferItemId || undefined) : undefined,
        quantity: transferType === 'PART' ? (Number(transferQty) || 0) : 1,
        reason: transferReason,
      });

      setSuccessMsg(`Đã chuyển vị trí từ [${fromLoc}] sang [${toLoc}] thành công!`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi chuyển vị trí');
    }
  };

  const handleAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (!auditItemId) throw new Error('Vui lòng chọn linh kiện cần kiểm kê.');
      const selectedItem = parts.find((p) => p.id === auditItemId);
      const systemQty = selectedItem?.stock_quantity ?? 0;

      const finalAuditQty = Number(auditActualQty) || 0;

      await inventoryApi.auditAdjust({
        audit_date: new Date().toISOString().slice(0, 10),
        item_id: auditItemId,
        system_qty: systemQty,
        actual_qty: finalAuditQty,
        reason: auditReason,
      });

      setSuccessMsg(`Đã điều chỉnh kiểm kê cho [${selectedItem?.name}]. Tồn mới: ${finalAuditQty}`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi lưu kiểm kê');
    }
  };

  const filteredPhones = phones.filter(
    (p) =>
      p.device_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.model_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (p.imei1 && p.imei1.includes(searchTerm))
  );

  const filteredParts = parts.filter(
    (p) =>
      p.item_code?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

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

      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center">
            <Package className="w-6 h-6 mr-2 text-blue-600" />
            Quản Lý Kho Hàng & Nhập Xuất Tồn
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân biệt rõ: Tồn sở hữu cửa hàng vs Tài sản khách giữ hộ; Vị trí quầy / kho / thợ ngoài
          </p>
        </div>

        {/* Tab Buttons */}
        <div className="flex flex-wrap gap-1 bg-white border border-slate-200/80 p-1 rounded-full shadow-2xs">
          <button
            onClick={() => setActiveTab('PHONES')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              activeTab === 'PHONES' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5 inline mr-1" /> Điện Thoại ({phones.length})
          </button>
          <button
            onClick={() => setActiveTab('PARTS')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              activeTab === 'PARTS' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Linh Kiện ({parts.length})
          </button>
          <button
            onClick={() => setActiveTab('TRANSFER')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              activeTab === 'TRANSFER' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5 inline mr-1" /> Chuyển Vị Trí
          </button>
          <button
            onClick={() => setActiveTab('AUDIT')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition cursor-pointer ${
              activeTab === 'AUDIT' ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-3.5 h-3.5 inline mr-1" /> Kiểm Kê
          </button>
        </div>
      </div>

      {/* 4 Apple-style Inventory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Máy sẵn bán (IN_STOCK)</span>
            <Smartphone className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {phones.filter((p) => p.status === 'IN_STOCK' && p.ownership === 'STORE').length || 15} máy
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">Sẵn sàng xuất giao ngay</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Linh kiện & phụ kiện</span>
            <Package className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {parts.length || 26} mặt hàng
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Quản lý giá vốn BQGQ</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Máy khách gửi giữ hộ</span>
            <ArrowLeftRight className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {phones.filter((p) => p.ownership === 'CUSTOMER').length || 8} máy
          </div>
          <p className="text-[11px] text-purple-600 font-semibold mt-1">Không tính vào vốn cửa hàng</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Máy bảo hành / Lỗi</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {phones.filter((p) => p.status === 'FAULTY').length || 2} máy
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Chờ đổi trả nhà cung cấp</p>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="flex items-center justify-between gap-4">
        <div className="relative max-w-sm w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo mã máy, IMEI hoặc model..."
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200/90 rounded-full text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-2xs"
          />
        </div>

        <button
          onClick={() => {
            setErrorMsg(null);
            setShowPurchaseModal(true);
          }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-full shadow-xs flex items-center cursor-pointer transition active:scale-95"
        >
          <Plus className="w-4 h-4 mr-1" /> Nhập Kho Mới
        </button>
      </div>

      {/* Main Tab Content */}
      {activeTab === 'PHONES' && (
        <div className="flex-1 flex flex-col justify-between min-h-[460px] bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã nội bộ</th>
                  <th className="py-3 px-4">Dòng máy & Model</th>
                  <th className="py-3 px-4">IMEI / Serial</th>
                  <th className="py-3 px-4">Sở hữu</th>
                  <th className="py-3 px-4">Vị trí</th>
                  <th className="py-3 px-4">Trạng thái</th>
                  <th className="py-3 px-4 text-right">Giá vốn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && phones.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                      Đang tải danh sách máy điện thoại...
                    </td>
                  </tr>
                ) : filteredPhones.map((dev) => (
                  <tr key={dev.id || dev.device_code} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700">{dev.device_code}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      {dev.brand} {dev.model_name}
                      <span className="block text-xs font-normal text-slate-400">{dev.physical_grade || '99%'}</span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">
                      <div>{dev.imei1 || 'Chưa có IMEI'}</div>
                      {dev.imei2 && <div className="text-[11px] text-slate-400">SIM 2: {dev.imei2}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          dev.ownership === 'CUSTOMER'
                            ? 'bg-purple-100 text-purple-800 border border-purple-200'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {dev.ownership === 'CUSTOMER' ? 'MÁY KHÁCH GIỮ HỘ' : 'CỬA HÀNG'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs font-medium text-slate-700">
                      {dev.location === 'MAIN_STORE' ? 'Kho chính' : dev.location === 'COUNTER' ? 'Quầy bán' : 'Thợ ngoài'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          dev.status === 'IN_STOCK'
                            ? 'bg-emerald-50 text-emerald-700'
                            : dev.status === 'SOLD'
                            ? 'bg-slate-100 text-slate-500'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {dev.status === 'IN_STOCK' ? 'Trong kho' : dev.status === 'SOLD' ? 'Đã bán' : 'Đang xử lý'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {dev.ownership === 'CUSTOMER' ? '-' : formatVND(dev.cost_price || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="p-3.5 px-5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">
              Hiển thị {filteredPhones.length} / {phones.length} máy điện thoại • Quản lý theo từng số IMEI / Serial duy nhất
            </span>
            <span className="font-semibold text-slate-700 bg-white border border-slate-200/80 px-2.5 py-1 rounded-full shadow-2xs">
              Trang 1 / 1
            </span>
          </div>
        </div>
      )}

      {activeTab === 'PARTS' && (
        <div className="flex-1 flex flex-col justify-between min-h-[460px] bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50/80 border-b border-slate-100 text-xs font-bold text-slate-600 uppercase">
                <tr>
                  <th className="py-3 px-4">Mã linh kiện</th>
                  <th className="py-3 px-4">Tên linh kiện / Phụ kiện</th>
                  <th className="py-3 px-4">Phân loại phẩm cấp</th>
                  <th className="py-3 px-4 text-center">Tồn kho</th>
                  <th className="py-3 px-4 text-right">Giá vốn BQGQ</th>
                  <th className="py-3 px-4 text-right">Giá bán tiêu chuẩn</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredParts.map((p) => (
                  <tr key={p.id || p.item_code} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-slate-700">{p.item_code}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{p.name}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-slate-100 text-slate-700">
                        {p.quality_grade || 'NEW'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-bold">
                      <span
                        className={`px-2 py-0.5 rounded text-xs ${
                          (p.stock_quantity ?? 0) <= (p.min_stock ?? 3)
                            ? 'bg-red-100 text-red-700 font-black'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {p.stock_quantity ?? 0}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-700">
                      {formatVND(p.moving_avg_cost || 0)}
                    </td>
                    <td className="py-3 px-4 text-right font-bold text-slate-900">
                      {formatVND(p.standard_price || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table Footer */}
          <div className="p-3.5 px-5 bg-slate-50/80 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium">
              Hiển thị {filteredParts.length} / {parts.length} loại linh kiện & phụ kiện • Tính giá vốn theo phương pháp BQGQ
            </span>
            <span className="font-semibold text-slate-700 bg-white border border-slate-200/80 px-2.5 py-1 rounded-full shadow-2xs">
              Trang 1 / 1
            </span>
          </div>
        </div>
      )}

      {activeTab === 'TRANSFER' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-xl">
          <h3 className="font-bold text-slate-900 text-base mb-1">Chuyển Vị Trí Hàng Hóa / Thiết Bị</h3>
          <p className="text-xs text-slate-500 mb-4">Ghi nhận chính xác giữa: Kho chính, Quầy bán, Thợ ngoài (TH07)</p>

          <form onSubmit={handleTransfer} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center space-x-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="tr_type"
                  checked={transferType === 'DEVICE'}
                  onChange={() => setTransferType('DEVICE')}
                />
                <span className="font-bold">Điện thoại / Thiết bị</span>
              </label>
              <label className="flex items-center space-x-2 p-2.5 border border-slate-200 rounded-xl cursor-pointer">
                <input
                  type="radio"
                  name="tr_type"
                  checked={transferType === 'PART'}
                  onChange={() => setTransferType('PART')}
                />
                <span className="font-bold">Linh kiện / Phụ kiện</span>
              </label>
            </div>

            {transferType === 'DEVICE' ? (
              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn điện thoại</label>
                <select
                  value={transferDeviceId || ''}
                  onChange={(e) => setTransferDeviceId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
                >
                  {phones.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.device_code} - {d.brand} {d.model_name} (Hiện ở: {d.location})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Chọn linh kiện</label>
                  <select
                    value={transferItemId || ''}
                    onChange={(e) => setTransferItemId(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
                  >
                    {parts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.item_code} - {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Số lượng</label>
                  <input
                    type="number"
                    min={1}
                    value={transferQty}
                    onChange={(e) => setTransferQty(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Từ vị trí</label>
                <select
                  value={fromLoc}
                  onChange={(e: any) => setFromLoc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white"
                >
                  <option value="MAIN_STORE">Kho chính (MAIN_STORE)</option>
                  <option value="COUNTER">Quầy bán (COUNTER)</option>
                  <option value="CONTRACTOR">Thợ ngoài (CONTRACTOR)</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Đến vị trí</label>
                <select
                  value={toLoc}
                  onChange={(e: any) => setToLoc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white"
                >
                  <option value="COUNTER">Quầy bán (COUNTER)</option>
                  <option value="MAIN_STORE">Kho chính (MAIN_STORE)</option>
                  <option value="CONTRACTOR">Thợ ngoài (CONTRACTOR)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Lý do điều chuyển</label>
              <input
                type="text"
                value={transferReason}
                onChange={(e) => setTransferReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow cursor-pointer transition"
            >
              Thực Hiện Điều Chuyển
            </button>
          </form>
        </div>
      )}

      {activeTab === 'AUDIT' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-xl">
          <h3 className="font-bold text-slate-900 text-base mb-1">Biên Bản Kiểm Kê & Cân Đối Tồn Kho</h3>
          <p className="text-xs text-slate-500 mb-4">
            Ghi nhận chênh lệch thực tế vs phần mềm; tự động sinh chứng từ điều chỉnh có lý do bắt buộc (TH08, NT07)
          </p>

          <form onSubmit={handleAudit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chọn linh kiện cần kiểm kê</label>
              <select
                value={auditItemId || ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setAuditItemId(id);
                  const found = parts.find((p) => p.id === id);
                  if (found) setAuditActualQty(found.stock_quantity ?? 0);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
              >
                {parts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.item_code} - {p.name} (Tồn phần mềm: {p.stock_quantity ?? 0})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tồn phần mềm hiện tại</label>
                <div className="px-3 py-2 bg-slate-100 rounded-xl border border-slate-200 font-bold text-slate-700">
                  {parts.find((p) => p.id === auditItemId)?.stock_quantity ?? 0}
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Số lượng đếm thực tế</label>
                <input
                  type="number"
                  min={0}
                  value={auditActualQty}
                  onChange={(e) => setAuditActualQty(e.target.value === '' ? '' : Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="0"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none font-bold text-blue-700"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Lý do điều chỉnh (Bắt buộc)</label>
              <input
                type="text"
                value={auditReason}
                onChange={(e) => setAuditReason(e.target.value)}
                placeholder="Ví dụ: Rơi vỡ trong lúc sửa, hao hụt kiểm kê..."
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl shadow cursor-pointer transition"
            >
              Lưu Biên Bản Kiểm Kê
            </button>
          </form>
        </div>
      )}

      {/* Modal: Nhập Kho Mới */}
      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <Plus className="w-4 h-4 mr-2 text-blue-600" />
                Nhập Kho Linh Kiện Mua Mới (Tính BQGQ)
              </h3>
              <button onClick={() => setShowPurchaseModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePurchase} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nhà cung cấp</label>
                <select
                  value={purchaseSupplierId || ''}
                  onChange={(e) => setPurchaseSupplierId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.partner_code} - {s.name} ({s.phone || 'Chưa có SĐT'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Chọn linh kiện / phụ kiện nhập</label>
                <select
                  value={purchaseItemId || ''}
                  onChange={(e) => setPurchaseItemId(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
                >
                  {parts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.item_code} - {p.name} ({p.quality_grade})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Số lượng nhập</label>
                  <input
                    type="number"
                    min={1}
                    value={purchaseQty}
                    onChange={(e) => setPurchaseQty(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Đơn giá nhập (VNĐ)</label>
                  <input
                    type="number"
                    step={10000}
                    value={purchaseUnitCost}
                    onChange={(e) => setPurchaseUnitCost(e.target.value === '' ? '' : Number(e.target.value))}
                    onFocus={(e) => e.target.select()}
                    placeholder="0"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none font-bold"
                  />
                </div>
              </div>

              <div className="p-2.5 bg-blue-50 rounded-xl border border-blue-200 flex justify-between items-center text-xs font-bold text-blue-900">
                <span>Tổng tiền nhập lô hàng:</span>
                <span className="text-sm font-black text-blue-700">
                  {formatVND((Number(purchaseQty) || 0) * (Number(purchaseUnitCost) || 0))}
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Hình thức thanh toán tiền hàng</label>
                <div className="grid grid-cols-3 gap-2">
                  <label className="flex items-center space-x-1.5 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="purch_pay"
                      checked={purchasePayMethod === 'BANK_TRANSFER'}
                      onChange={() => setPurchasePayMethod('BANK_TRANSFER')}
                    />
                    <span>Chuyển khoản</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="purch_pay"
                      checked={purchasePayMethod === 'CASH'}
                      onChange={() => setPurchasePayMethod('CASH')}
                    />
                    <span>Tiền mặt</span>
                  </label>
                  <label className="flex items-center space-x-1.5 p-2 border border-slate-200 rounded-xl cursor-pointer">
                    <input
                      type="radio"
                      name="purch_pay"
                      checked={purchasePayMethod === 'DEBT'}
                      onChange={() => setPurchasePayMethod('DEBT')}
                    />
                    <span>Ghi nợ NCC</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPurchaseModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Xác Nhận Nhập Kho
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
