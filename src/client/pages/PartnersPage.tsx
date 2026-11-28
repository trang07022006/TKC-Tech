import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Phone,
  MapPin,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  X,
  UserCheck,
  Building2,
  Wrench,
  Search,
} from 'lucide-react';
import { partnersApi } from '../api';
import { PaginationBar } from '../components/PaginationBar';

export const PartnersPage: React.FC = () => {
  const [partners, setPartners] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [summary, setSummary] = useState({
    totalPartners: 0,
    customers: 0,
    suppliers: 0,
    contractors: 0,
  });
  const [loading, setLoading] = useState(false);
  const [filterRole, setFilterRole] = useState<'ALL' | 'CUSTOMER' | 'SUPPLIER' | 'CONTRACTOR'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [isCustomer, setIsCustomer] = useState(true);
  const [isSupplier, setIsSupplier] = useState(false);
  const [isContractor, setIsContractor] = useState(false);
  const [notes, setNotes] = useState('');

  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadData = async (targetPage = page) => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await partnersApi.getPartners({
        page: targetPage,
        limit: 10,
        is_customer: filterRole === 'CUSTOMER' ? 1 : undefined,
        is_supplier: filterRole === 'SUPPLIER' ? 1 : undefined,
        is_contractor: filterRole === 'CONTRACTOR' ? 1 : undefined,
        search: searchQuery.trim() || undefined,
      });
      if (res.partners) {
        setPartners(res.partners);
        setMeta({
          page: res.page || targetPage,
          totalPages: res.totalPages || 1,
          total: res.total ?? res.partners.length,
        });
        if (res.summary) {
          setSummary({
            totalPartners: res.summary.totalPartners ?? res.total ?? 0,
            customers: res.summary.customers ?? 0,
            suppliers: res.summary.suppliers ?? 0,
            contractors: res.summary.contractors ?? 0,
          });
        }
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải danh sách đối tác. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData(page);
  }, [page, filterRole, searchQuery]);

  const handleCreatePartner = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (!newName.trim()) throw new Error('Vui lòng nhập họ tên hoặc tên đối tác.');
      const res = await partnersApi.createPartner({
        partner_name: newName,
        phone: newPhone || undefined,
        address: newAddress || undefined,
        is_customer: isCustomer,
        is_supplier: isSupplier,
        is_contractor: isContractor,
        notes: notes || undefined,
      });

      setShowAddModal(false);
      setNewName('');
      setNewPhone('');
      setNewAddress('');
      setSuccessMsg(`Đã thêm đối tác mới thành công: ${res.partner_code}!`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi thêm đối tác');
    }
  };

  const filtered = partners;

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
            onClick={() => void loadData(page)}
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
            <Users className="w-6 h-6 mr-2 text-blue-600" />
            Khách Hàng & Đối Tác
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Một đối tác có thể vừa là người mua vừa là người bán; sổ nợ phải thu và phải trả theo dõi tách biệt
          </p>
        </div>

        <button
          onClick={() => {
            setErrorMsg(null);
            setShowAddModal(true);
          }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-full shadow-xs flex items-center cursor-pointer transition active:scale-95"
        >
          <Plus className="w-4 h-4 mr-1" /> Thêm Đối Tác
        </button>
      </div>

      {/* 4 Apple-style Partner KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Tổng đối tác</span>
            <Users className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {summary.totalPartners || meta.total} đối tác
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Cơ sở dữ liệu đối tác</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Khách mua hàng</span>
            <UserCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {summary.customers} khách
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">Tra cứu theo SĐT</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Nhà cung cấp máy / LK</span>
            <Building2 className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {summary.suppliers} đơn vị
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Đối tác nguồn hàng</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Thợ kỹ thuật ngoài</span>
            <Wrench className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {summary.contractors} thợ
          </div>
          <p className="text-[11px] text-amber-600 font-semibold mt-1">Gia công ép kính, main</p>
        </div>
      </div>

      {/* Search & Role Filters Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            onClick={() => {
              setFilterRole('ALL');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
              filterRole === 'ALL' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Tất cả đối tác ({summary.totalPartners || meta.total})
          </button>
          <button
            onClick={() => {
              setFilterRole('CUSTOMER');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
              filterRole === 'CUSTOMER' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Khách hàng
          </button>
          <button
            onClick={() => {
              setFilterRole('SUPPLIER');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
              filterRole === 'SUPPLIER' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Nhà cung cấp
          </button>
          <button
            onClick={() => {
              setFilterRole('CONTRACTOR');
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
              filterRole === 'CONTRACTOR' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50'
            }`}
          >
            Thợ ngoài
          </button>
        </div>

        <div className="relative sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên, SĐT, mã KH..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-200/80 rounded-full outline-none focus:ring-1 focus:ring-blue-500 shadow-2xs"
          />
        </div>
      </div>

      {/* Partners List Grid */}
      <div className="flex-1 flex flex-col justify-between min-h-[460px] space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {loading && partners.length === 0 ? (
            <div className="col-span-full py-16 text-center text-xs text-slate-400 font-medium">
              Đang tải danh sách đối tác...
            </div>
          ) : filtered.length === 0 ? (
            <div className="col-span-full py-16 text-center text-xs text-slate-400 font-medium">
              Chưa có dữ liệu đối tác nào trong hệ thống.
            </div>
          ) : (
            filtered.map((p) => (
              <div
                key={p.id || p.partner_code}
                className="bg-white rounded-2xl border border-slate-200/80 p-4.5 shadow-2xs hover:shadow-xs transition duration-200 space-y-2.5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.5 rounded uppercase">
                        {p.partner_code}
                      </span>
                      <h4 className="font-bold text-slate-900 text-sm leading-tight mt-1.5">{p.name}</h4>
                    </div>
                    <div className="flex flex-wrap gap-1 shrink-0">
                      {p.is_customer === 1 && (
                        <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200/60 rounded-full text-[10px] font-bold">Khách mua</span>
                      )}
                      {p.is_supplier === 1 && (
                        <span className="px-2 py-0.5 bg-blue-50 text-blue-700 border border-blue-200/60 rounded-full text-[10px] font-bold">NCC</span>
                      )}
                      {p.is_contractor === 1 && (
                        <span className="px-2 py-0.5 bg-purple-50 text-purple-700 border border-purple-200/60 rounded-full text-[10px] font-bold">Thợ</span>
                      )}
                    </div>
                  </div>

                  <div className="text-xs text-slate-600 space-y-1.5 pt-2">
                    {p.phone && (
                      <div className="flex items-center text-slate-500 font-mono text-[11px]">
                        <Phone className="w-3.5 h-3.5 mr-1.5 text-slate-400 shrink-0" /> {p.phone}
                      </div>
                    )}
                    {p.address && (
                      <div className="flex items-center text-slate-500 text-[11px] line-clamp-1">
                        <MapPin className="w-3.5 h-3.5 mr-1.5 text-slate-400 shrink-0" /> {p.address}
                      </div>
                    )}
                    {p.is_anonymized === 1 && (
                      <div className="flex items-center text-purple-600 font-semibold text-[10px] bg-purple-50 p-1.5 rounded-lg border border-purple-200/60">
                        <ShieldAlert className="w-3.5 h-3.5 mr-1 shrink-0" /> Khử nhận dạng bảo vệ PII (TH31)
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Sổ nợ riêng biệt</span>
                  <span className="text-slate-500 font-semibold">Chuẩn KT29</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Summary */}
        <PaginationBar
          page={meta.page}
          totalPages={meta.totalPages}
          total={meta.total}
          pageSize={10}
          currentCount={filtered.length}
          noteVi="Dữ liệu mã hóa và bảo vệ PII theo TH31"
          noteEn="PII-protected partner directory (TH31)"
          noteZh="依 TH31 個資去識別化保護規範納管"
          className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs"
          onPageChange={setPage}
        />
      </div>

      {/* Modal: Thêm Đối Tác Mới */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-black text-slate-900 flex items-center">
                <Plus className="w-4 h-4 mr-2 text-blue-600" />
                Thêm Khách Hàng / Đối Tác Mới
              </h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreatePartner} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tên khách hàng / Nhà cung cấp</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Họ tên hoặc tên công ty đối tác..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Số điện thoại liên hệ</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="09... (+84...)"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Địa chỉ</label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Địa chỉ liên lạc..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none focus:ring-1 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Vai trò đối tác</label>
                <div className="space-y-1.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isCustomer}
                      onChange={(e) => setIsCustomer(e.target.checked)}
                    />
                    <span>Khách mua hàng / Khách sửa máy</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isSupplier}
                      onChange={(e) => setIsSupplier(e.target.checked)}
                    />
                    <span>Nhà cung cấp linh kiện / máy</span>
                  </label>
                  <label className="flex items-center space-x-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isContractor}
                      onChange={(e) => setIsContractor(e.target.checked)}
                    />
                    <span>Thợ kỹ thuật ngoài (Gia công ép kính, sửa main)</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ghi chú</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-xs cursor-pointer"
                >
                  Lưu Đối Tác
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
