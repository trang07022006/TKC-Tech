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
import { AppleModelThumb } from '../components/AppleModelThumb';
import { PhonePurchaseModal } from '../components/PhonePurchaseModal';
import { PaginationBar } from '../components/PaginationBar';
import { TravertineHeroHeader } from '../components/TravertineHeroHeader';
import { inventoryApi, partnersApi } from '../api';

export const InventoryPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'PHONES' | 'PARTS' | 'TRANSFER' | 'AUDIT'>('PHONES');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(false);

  // Pagination states (10 items per page from backend)
  const [phonesPage, setPhonesPage] = useState(1);
  const [phonesMeta, setPhonesMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [partsPage, setPartsPage] = useState(1);
  const [partsMeta, setPartsMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [invSummary, setInvSummary] = useState({
    totalDevices: 0,
    inStockStore: 0,
    customerCustody: 0,
    faultyCount: 0,
    totalItems: 0,
  });

  // Paginated table rows (10 per page) + full options for select dropdowns
  const [phones, setPhones] = useState<any[]>([]);
  const [parts, setParts] = useState<any[]>([]);
  const [allPhonesOptions, setAllPhonesOptions] = useState<any[]>([]);
  const [allPartsOptions, setAllPartsOptions] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);

  // Modals & Feedback
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showPhonePurchaseModal, setShowPhonePurchaseModal] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Purchase Form State
  const [purchaseSupplierId, setPurchaseSupplierId] = useState<number | null>(null);
  const [purchaseItemId, setPurchaseItemId] = useState<number | null>(null);
  const [purchaseQty, setPurchaseQty] = useState<number | ''>(1);
  const [purchaseUnitCost, setPurchaseUnitCost] = useState<number | ''>('');
  const [purchasePayMethod, setPurchasePayMethod] = useState<'CASH' | 'BANK_TRANSFER' | 'DEBT'>('BANK_TRANSFER');

  // Transfer Form State
  const [transferType, setTransferType] = useState<'DEVICE' | 'PART'>('DEVICE');
  const [transferDeviceId, setTransferDeviceId] = useState<number | null>(null);
  const [transferItemId, setTransferItemId] = useState<number | null>(null);
  const [transferQty, setTransferQty] = useState<number | ''>(1);
  const [fromLoc, setFromLoc] = useState<'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR'>('MAIN_STORE');
  const [toLoc, setToLoc] = useState<'MAIN_STORE' | 'COUNTER' | 'CONTRACTOR'>('COUNTER');
  const [transferReason, setTransferReason] = useState('');

  // Audit Form State
  const [auditItemId, setAuditItemId] = useState<number | null>(null);
  const [auditActualQty, setAuditActualQty] = useState<number | ''>(0);
  const [auditReason, setAuditReason] = useState('');

  const loadPhonesPage = async (targetPage = phonesPage, query = searchTerm) => {
    const devRes = await inventoryApi.getDevices({
      page: targetPage,
      limit: 10,
      search: query.trim() || undefined,
    });
    if (devRes.devices) {
      setPhones(devRes.devices);
      setPhonesMeta({
        page: devRes.page || targetPage,
        totalPages: devRes.totalPages || 1,
        total: devRes.total ?? devRes.devices.length,
      });
      if (devRes.summary) {
        setInvSummary((prev) => ({
          ...prev,
          totalDevices: devRes.summary.totalDevices ?? prev.totalDevices,
          inStockStore: devRes.summary.inStockStore ?? prev.inStockStore,
          customerCustody: devRes.summary.customerCustody ?? prev.customerCustody,
          faultyCount: devRes.summary.faultyCount ?? prev.faultyCount,
        }));
      }
    }
  };

  const loadPartsPage = async (targetPage = partsPage, query = searchTerm) => {
    const itemRes = await inventoryApi.getItems({
      page: targetPage,
      limit: 10,
      search: query.trim() || undefined,
    });
    if (itemRes.items) {
      setParts(itemRes.items);
      setPartsMeta({
        page: itemRes.page || targetPage,
        totalPages: itemRes.totalPages || 1,
        total: itemRes.total ?? itemRes.items.length,
      });
      if (itemRes.summary) {
        setInvSummary((prev) => ({
          ...prev,
          totalItems: itemRes.summary.totalItems ?? prev.totalItems,
        }));
      }
    }
  };

  const loadDropdownOptions = async () => {
    const [allDevs, allItms, supRes] = await Promise.all([
      inventoryApi.getDevices({ page: 1, limit: 200 }),
      inventoryApi.getItems({ page: 1, limit: 200 }),
      partnersApi.getPartners({ is_supplier: 1, limit: 200 }),
    ]);
    if (allDevs.devices) {
      setAllPhonesOptions(allDevs.devices);
      if (allDevs.devices.length > 0) {
        setTransferDeviceId((prev) => prev || allDevs.devices[0].id);
      }
    }
    if (allItms.items) {
      setAllPartsOptions(allItms.items);
      if (allItms.items.length > 0) {
        setPurchaseItemId((prev) => prev || allItms.items[0].id);
        setTransferItemId((prev) => prev || allItms.items[0].id);
        setAuditItemId((prev) => prev || allItms.items[0].id);
        setAuditActualQty(allItms.items[0].stock_quantity || 0);
      }
    }
    if (supRes.partners) {
      setSuppliers(supRes.partners);
      if (supRes.partners.length > 0) {
        setPurchaseSupplierId((prev) => prev || supRes.partners[0].id);
      }
    }
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      await Promise.all([
        loadPhonesPage(phonesPage, searchTerm),
        loadPartsPage(partsPage, searchTerm),
        loadDropdownOptions(),
      ]);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải dữ liệu kho hàng. Vui lòng thử lại.');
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
    Promise.all([loadPhonesPage(phonesPage, searchTerm), loadPartsPage(partsPage, searchTerm)])
      .catch((err: any) => setLoadError(err?.message || 'Không thể tải dữ liệu kho hàng. Vui lòng thử lại.'))
      .finally(() => setLoading(false));
  }, [phonesPage, partsPage, searchTerm]);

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
        reason: transferReason.trim() || 'Chuyển vị trí nội bộ',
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
      const selectedItem = allPartsOptions.find((p) => p.id === auditItemId) || parts.find((p) => p.id === auditItemId);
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

  const filteredPhones = phones;
  const filteredParts = parts;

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

      {/* Header & Tabs */}
      <TravertineHeroHeader compact
        title="Kho hàng & nhập xuất tồn"
        subtitle="Theo dõi máy của cửa hàng, tài sản khách gửi và vị trí lưu kho."
        actions={
          <div className="tkc-tab-shell inline-flex max-w-full flex-wrap items-center gap-1 p-1 rounded-2xl shadow-xs">
            <button
              onClick={() => setActiveTab('PHONES')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                activeTab === 'PHONES' ? 'tkc-tab-pill-active shadow-xs' : 'tkc-tab-pill-idle'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 inline mr-1 shrink-0" /> Điện Thoại ({invSummary.totalDevices || phonesMeta.total})
            </button>
            <button
              onClick={() => setActiveTab('PARTS')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                activeTab === 'PARTS' ? 'tkc-tab-pill-active shadow-xs' : 'tkc-tab-pill-idle'
              }`}
            >
              Linh Kiện ({invSummary.totalItems || partsMeta.total})
            </button>
            <button
              onClick={() => setActiveTab('TRANSFER')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                activeTab === 'TRANSFER' ? 'tkc-tab-pill-active shadow-xs' : 'tkc-tab-pill-idle'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5 inline mr-1 shrink-0" /> Chuyển Vị Trí
            </button>
            <button
              onClick={() => setActiveTab('AUDIT')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer whitespace-nowrap inline-flex items-center ${
                activeTab === 'AUDIT' ? 'tkc-tab-pill-active shadow-xs' : 'tkc-tab-pill-idle'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5 inline mr-1 shrink-0" /> Kiểm Kê
            </button>
          </div>
        }
      />

      {/* 4 Apple-style Inventory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="tkc-surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Máy sẵn bán (IN_STOCK)</span>
            <Smartphone className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {invSummary.inStockStore} máy
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">Sẵn sàng xuất giao ngay</p>
        </div>

        <div className="tkc-surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Linh kiện & phụ kiện</span>
            <Package className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {invSummary.totalItems || partsMeta.total} mặt hàng
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Quản lý giá vốn BQGQ</p>
        </div>

        <div className="tkc-surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Máy khách gửi giữ hộ</span>
            <ArrowLeftRight className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {invSummary.customerCustody} máy
          </div>
          <p className="text-[11px] text-purple-600 font-semibold mt-1">Không tính vào vốn cửa hàng</p>
        </div>

        <div className="tkc-surface-card rounded-2xl p-4">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Máy bảo hành / Lỗi</span>
            <AlertCircle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {invSummary.faultyCount} máy
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Chờ đổi trả nhà cung cấp</p>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPhonesPage(1);
              setPartsPage(1);
            }}
            placeholder="Tìm theo mã máy, IMEI hoặc model..."
            className="w-full pl-10 pr-4 py-2.5 sm:py-2 bg-white/95 backdrop-blur-md border border-[#d6c3aa]/85 rounded-full text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-xs"
          />
        </div>

        {(activeTab === 'PHONES' || activeTab === 'PARTS') && (
          <button
            onClick={() => {
              setErrorMsg(null);
              if (activeTab === 'PHONES') {
                setShowPhonePurchaseModal(true);
              } else {
                setShowPurchaseModal(true);
              }
            }}
            className="w-full sm:w-auto justify-center shrink-0 whitespace-nowrap px-4 py-2.5 sm:py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-full shadow-xs flex items-center cursor-pointer transition active:scale-95"
          >
            <Plus className="w-4 h-4 mr-1 shrink-0" />
            {activeTab === 'PHONES' ? 'Nhập Máy Mới' : 'Nhập Linh Kiện Mới'}
          </button>
        )}
      </div>

      {/* Main Tab Content */}
      {activeTab === 'PHONES' && (
        <div className="tkc-data-surface flex-1 flex flex-col justify-between min-h-[460px] rounded-2xl overflow-hidden">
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
                ) : filteredPhones.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-xs text-slate-500 font-medium">
                      Chưa có dữ liệu thiết bị nào trong kho.
                    </td>
                  </tr>
                ) : filteredPhones.map((dev) => (
                  <tr key={dev.id || dev.device_code} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-bold text-blue-700">{dev.device_code}</td>
                    <td className="py-3 px-4 font-semibold text-slate-800">
                      <div className="flex items-center gap-3">
                        <AppleModelThumb model={`${dev.brand || ''} ${dev.model_name || ''}`} color={dev.color || ''} size="md" />
                        <div>
                          <div>{dev.brand} {dev.model_name}</div>
                          <span className="block text-xs font-normal text-slate-400">
                            {dev.notes || dev.appearance_grade || dev.physical_grade || '99%'}
                            {dev.color ? ` • ${dev.color}` : ''}
                          </span>
                        </div>
                      </div>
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
                      {(dev.current_location || dev.location) === 'MAIN_STORE'
                        ? 'Kho chính'
                        : (dev.current_location || dev.location) === 'COUNTER'
                          ? 'Quầy bán'
                          : 'Thợ ngoài'}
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
                      {dev.ownership === 'CUSTOMER' ? '-' : formatVND(dev.unit_cost ?? dev.cost_price ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationBar
            page={phonesMeta.page}
            totalPages={phonesMeta.totalPages}
            total={phonesMeta.total}
            pageSize={10}
            currentCount={filteredPhones.length}
            noteVi="Quản lý theo từng số IMEI / Serial duy nhất"
            noteEn="Tracked individually by unique IMEI / Serial"
            noteZh="依唯一 IMEI／序號逐機納管"
            onPageChange={setPhonesPage}
          />
        </div>
      )}

      {activeTab === 'PARTS' && (
        <div className="tkc-data-surface flex-1 flex flex-col justify-between min-h-[460px] rounded-2xl overflow-hidden">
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
                {loading && parts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                      Đang tải danh sách linh kiện...
                    </td>
                  </tr>
                ) : filteredParts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-xs text-slate-500 font-medium">
                      Chưa có dữ liệu linh kiện / phụ kiện nào trong kho.
                    </td>
                  </tr>
                ) : filteredParts.map((p) => (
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

          <PaginationBar
            page={partsMeta.page}
            totalPages={partsMeta.totalPages}
            total={partsMeta.total}
            pageSize={10}
            currentCount={filteredParts.length}
            noteVi="Tính giá vốn theo phương pháp BQGQ"
            noteEn="Moving average cost (MAC) valuation"
            noteZh="採用移動平均法計算單位成本"
            onPageChange={setPartsPage}
          />
        </div>
      )}

      {activeTab === 'TRANSFER' && (
        <div className="tkc-data-surface rounded-2xl p-6 max-w-xl">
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
                  {(allPhonesOptions.length > 0 ? allPhonesOptions : phones).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.device_code} - {d.brand} {d.model_name} (Hiện ở: {d.current_location || d.location})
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
                    {(allPartsOptions.length > 0 ? allPartsOptions : parts).map((p) => (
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
                placeholder="Nhập ghi chú chuyển kho..."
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
        <div className="tkc-data-surface rounded-2xl p-6 max-w-xl">
          <h3 className="font-bold text-slate-900 text-base mb-1">Biên Bản Kiểm Kê & Cân Đối Tồn Kho</h3>
          <p className="text-xs text-slate-500 mb-4">
            Ghi nhận chênh lệch thực tế với sổ kho; tự động tạo chứng từ điều chỉnh có lý do bắt buộc.
          </p>

          <form onSubmit={handleAudit} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">Chọn linh kiện cần kiểm kê</label>
              <select
                value={auditItemId || ''}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setAuditItemId(id);
                  const found = (allPartsOptions.length > 0 ? allPartsOptions : parts).find((p) => p.id === id);
                  if (found) setAuditActualQty(found.stock_quantity ?? 0);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none bg-white text-xs"
              >
                {(allPartsOptions.length > 0 ? allPartsOptions : parts).map((p) => (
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
                  {(allPartsOptions.length > 0 ? allPartsOptions : parts).find((p) => p.id === auditItemId)?.stock_quantity ?? 0}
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
                placeholder="Nhập lý do điều chỉnh kiểm kê..."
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

      {/* Modal: Nhập Điện Thoại Mua Mới */}
      {showPhonePurchaseModal && (
        <PhonePurchaseModal
          suppliers={suppliers}
          defaultSupplierId={purchaseSupplierId}
          onClose={() => setShowPhonePurchaseModal(false)}
          onSuccess={async (msg) => {
            setSuccessMsg(msg);
            await loadData();
            setTimeout(() => setSuccessMsg(null), 4000);
          }}
        />
      )}

      {/* Modal: Nhập Kho Linh Kiện Mới */}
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
                  {(allPartsOptions.length > 0 ? allPartsOptions : parts).map((p) => (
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
