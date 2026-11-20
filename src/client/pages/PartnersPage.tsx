import React, { useState, useEffect } from 'react';
import { Users, Plus, Phone, MapPin, ShieldAlert, CheckCircle2, AlertCircle, X } from 'lucide-react';
import { partnersApi } from '../api';

export const PartnersPage: React.FC = () => {
  const [partners, setPartners] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterRole, setFilterRole] = useState<'ALL' | 'CUSTOMER' | 'SUPPLIER' | 'CONTRACTOR'>('ALL');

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

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await partnersApi.getPartners();
      if (res.partners) {
        setPartners(res.partners);
      }
    } catch (err: any) {
      console.warn('API partners fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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

  const filtered = partners.filter((p) => {
    if (filterRole === 'ALL') return true;
    if (filterRole === 'CUSTOMER') return p.is_customer === 1;
    if (filterRole === 'SUPPLIER') return p.is_supplier === 1;
    if (filterRole === 'CONTRACTOR') return p.is_contractor === 1;
    return true;
  });

  return (
    <div className="space-y-6">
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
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
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow flex items-center cursor-pointer transition"
        >
          <Plus className="w-4 h-4 mr-1" /> Thêm Đối Tác
        </button>
      </div>

      {/* Role Filters */}
      <div className="flex gap-2">
        <button
          onClick={() => setFilterRole('ALL')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
            filterRole === 'ALL' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Tất cả đối tác ({partners.length})
        </button>
        <button
          onClick={() => setFilterRole('CUSTOMER')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
            filterRole === 'CUSTOMER' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Khách hàng
        </button>
        <button
          onClick={() => setFilterRole('SUPPLIER')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
            filterRole === 'SUPPLIER' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Nhà cung cấp
        </button>
        <button
          onClick={() => setFilterRole('CONTRACTOR')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition ${
            filterRole === 'CONTRACTOR' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          Thợ ngoài
        </button>
      </div>

      {/* Partners List */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading && partners.length === 0 ? (
          <div className="col-span-full py-8 text-center text-xs text-slate-500 font-medium">
            Đang tải danh sách đối tác...
          </div>
        ) : filtered.length === 0 ? (
          <div className="col-span-full py-8 text-center text-xs text-slate-500 font-medium">
            Không có đối tác nào phù hợp bộ lọc.
          </div>
        ) : (
          filtered.map((p) => (
            <div key={p.id || p.partner_code} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm space-y-2.5">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-[11px] font-mono font-bold text-blue-600 uppercase">{p.partner_code}</span>
                  <h4 className="font-bold text-slate-900 text-sm leading-tight mt-0.5">{p.name}</h4>
                </div>
                <div className="flex flex-wrap gap-1">
                  {p.is_customer === 1 && (
                    <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded text-[10px] font-bold">Khách mua</span>
                  )}
                  {p.is_supplier === 1 && (
                    <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-bold">NCC</span>
                  )}
                  {p.is_contractor === 1 && (
                    <span className="px-2 py-0.5 bg-purple-50 text-purple-700 rounded text-[10px] font-bold">Thợ</span>
                  )}
                </div>
              </div>

              <div className="text-xs text-slate-600 space-y-1">
                {p.phone && (
                  <div className="flex items-center text-slate-500">
                    <Phone className="w-3.5 h-3.5 mr-1 text-slate-400" /> {p.phone}
                  </div>
                )}
                {p.address && (
                  <div className="flex items-center text-slate-500">
                    <MapPin className="w-3.5 h-3.5 mr-1 text-slate-400" /> {p.address}
                  </div>
                )}
                {p.is_anonymized === 1 && (
                  <div className="flex items-center text-purple-600 font-semibold text-[11px]">
                    <ShieldAlert className="w-3.5 h-3.5 mr-1" /> Đã xóa thông tin cá nhân (Khử nhận dạng TH31)
                  </div>
                )}
              </div>
            </div>
          ))
        )}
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
