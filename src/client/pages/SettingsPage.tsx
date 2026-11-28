import React, { useState, useEffect } from 'react';
import {
  Settings,
  Shield,
  UserCheck,
  Lock,
  Unlock,
  Key,
  Database,
  Download,
  UploadCloud,
  UserX,
  AlertTriangle,
  CheckCircle2,
  FileText,
  Building,
  RefreshCw,
  Search,
} from 'lucide-react';
import { settingsApi } from '../api';
import { ExchangeRateSettingsCard } from '../components/ExchangeRateSettingsCard';
import { PaginationBar } from '../components/PaginationBar';

interface SettingsPageProps {
  currentUsername?: string;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ currentUsername = '' }) => {
  const [activeTab, setActiveTab] = useState<'store' | 'admins' | 'privacy' | 'backup' | 'audit'>('store');

  // Store Configuration State
  const [storeInfo, setStoreInfo] = useState({
    storeName: 'TKC Tech',
    tagline: 'Điện thoại • Sửa chữa • Bảo hành',
    hotline: '',
    address: '',
    bankName: '',
    bankAccountNumber: '',
    bankAccountHolder: '',
    vatRateNote: 'Chưa tính thuế VAT',
  });
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Admin Accounts State (3 equal admins, no superadmin)
  const [admins, setAdmins] = useState<
    Array<{ id: number; username: string; fullName: string; role: string; status: string; lastLogin: string }>
  >([]);
  const [adminMessage, setAdminMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [selectedAdminId, setSelectedAdminId] = useState<number | null>(null);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showPasswordModal, setShowPasswordModal] = useState(false);

  // Privacy / Anonymization State
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [privacyCheckResult, setPrivacyCheckResult] = useState<{
    eligible: boolean;
    customerName: string;
    phone: string;
    reasons: string[];
    customerId: string;
  } | null>(null);
  const [privacyMessage, setPrivacyMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Backup & Recovery Drill State
  const [backupPassphrase, setBackupPassphrase] = useState('');
  const [backupStatus, setBackupStatus] = useState<string | null>(null);
  const [drillRunning, setDrillRunning] = useState(false);
  const [drillResult, setDrillResult] = useState<string | null>(null);

  // Audit Logs State (paginated 10 per page from backend)
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditMeta, setAuditMeta] = useState({ page: 1, totalPages: 1, total: 0 });

  const loadAuditLogsPage = async (targetPage = auditPage) => {
    const logsRes = await settingsApi.getAuditLogs({ page: targetPage, limit: 10 });
    if (logsRes.logs) {
      setAuditLogs(
        logsRes.logs.map((l: any) => ({
          id: l.id,
          action: l.action,
          user: l.username || l.user_name || `Admin #${l.user_id}`,
          time: l.created_at,
          details: l.details || l.new_values || `${l.action} (${l.entity_type || 'system'})`,
        }))
      );
      setAuditMeta({
        page: logsRes.page || targetPage,
        totalPages: logsRes.totalPages || 1,
        total: logsRes.total ?? logsRes.logs.length,
      });
    }
  };

  const loadData = async () => {
    setLoadError(null);
    try {
      const storeRes = await settingsApi.getStore();
      if (storeRes.store) {
        setStoreInfo({
          storeName: storeRes.store.name || 'TKC Tech',
          tagline: storeRes.store.tagline || 'Điện thoại • Sửa chữa • Bảo hành',
          hotline: storeRes.store.phone || '',
          address: storeRes.store.address || '',
          bankName: storeRes.store.bank_name || '',
          bankAccountNumber: storeRes.store.bank_account_no || '',
          bankAccountHolder: storeRes.store.bank_account_name || '',
          vatRateNote: storeRes.store.vat_policy_notes || 'Chưa tính thuế VAT',
        });
      }

      const adminRes = await settingsApi.getAdmins();
      if (adminRes.admins) {
        setAdmins(
          adminRes.admins.map((a: any) => ({
            id: a.id,
            username: a.username,
            fullName: a.full_name || a.username,
            role: 'Đồng quản trị viên (Quyền ngang nhau)',
            status: a.status || 'ACTIVE',
            lastLogin: a.last_login_at || 'Mới khởi tạo',
          }))
        );
      }

      await loadAuditLogsPage(auditPage);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải cấu hình hệ thống. Vui lòng thử lại.');
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    void loadAuditLogsPage(auditPage).catch(() => {});
  }, [auditPage]);

  const handleSaveStoreInfo = async () => {
    try {
      await settingsApi.updateStore({
        name: storeInfo.storeName,
        tagline: storeInfo.tagline,
        phone: storeInfo.hotline,
        address: storeInfo.address,
        bank_name: storeInfo.bankName,
        bank_account_no: storeInfo.bankAccountNumber,
        bank_account_name: storeInfo.bankAccountHolder,
        vat_policy_notes: storeInfo.vatRateNote,
      });
      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err: any) {
      alert('Lỗi lưu cấu hình cửa hàng: ' + err.message);
    }
  };

  // Handle Admin Lock / Unlock with KT01 guard
  const handleToggleAdminStatus = async (id: number) => {
    const target = admins.find((a) => a.id === id);
    if (!target) return;

    try {
      if (target.status === 'ACTIVE') {
        await settingsApi.lockAdmin(id);
        setAdminMessage({
          type: 'success',
          text: `Đã khóa tài khoản ${target.username}. Tài khoản này không thể đăng nhập cho đến khi được mở lại.`,
        });
      } else {
        await settingsApi.unlockAdmin(id);
        setAdminMessage({
          type: 'success',
          text: `Đã mở khóa tài khoản ${target.username} thành công.`,
        });
      }
      await loadData();
    } catch (err: any) {
      setAdminMessage({
        type: 'error',
        text: err.message || 'Lỗi thao tác tài khoản quản trị',
      });
    }
  };

  const handleChangePassword = async () => {
    if (!oldPassword) {
      setAdminMessage({
        type: 'error',
        text: 'Vui lòng nhập mật khẩu hiện tại để xác thực.',
      });
      return;
    }
    if (!newPassword || newPassword.length < 8) {
      setAdminMessage({
        type: 'error',
        text: 'Mật khẩu phải có tối thiểu 8 ký tự theo tiêu chuẩn bảo mật.',
      });
      return;
    }
    try {
      await settingsApi.changePassword({
        old_password: oldPassword,
        new_password: newPassword,
      });
      setAdminMessage({
        type: 'success',
        text: `Đã cập nhật mật khẩu mới thành công (Đã mã hóa PBKDF2-SHA256). Các phiên cũ đã được thu hồi.`,
      });
      setShowPasswordModal(false);
      setOldPassword('');
      setNewPassword('');
    } catch (err: any) {
      setAdminMessage({
        type: 'error',
        text: err.message || 'Lỗi đổi mật khẩu',
      });
    }
  };

  // Handle Privacy Check
  const handleCheckPrivacy = async () => {
    if (!customerSearchQuery.trim()) return;
    try {
      const res = await settingsApi.checkPrivacy(customerSearchQuery);
      setPrivacyCheckResult({
        eligible: res.eligible,
        customerId: String(res.customerId),
        customerName: res.customerName,
        phone: res.phone,
        reasons: res.reasons || [],
      });
      setPrivacyMessage(null);
    } catch (err: any) {
      setPrivacyMessage({
        type: 'error',
        text: err.message || 'Lỗi kiểm tra tính hợp lệ khử nhận dạng',
      });
    }
  };

  const handleExecuteAnonymization = async () => {
    if (!privacyCheckResult || !privacyCheckResult.eligible) return;
    try {
      await settingsApi.anonymizeCustomer(Number(privacyCheckResult.customerId), 'Yêu cầu của khách hàng theo TH31');
      setPrivacyMessage({
        type: 'success',
        text: `Đã ẩn danh hóa thành công khách hàng #${privacyCheckResult.customerId}. Tên đổi thành "KH-ẨN DANH", SĐT và địa chỉ đã xóa. Toàn bộ chứng từ tiền và doanh thu được bảo toàn cho kế toán.`,
      });
      setPrivacyCheckResult(null);
      setCustomerSearchQuery('');
      await loadData();
    } catch (err: any) {
      setPrivacyMessage({
        type: 'error',
        text: err.message || 'Lỗi khử nhận dạng khách hàng',
      });
    }
  };

  // Handle Encrypted Backup Download
  const handleExportBackup = async () => {
    const passphrase = backupPassphrase.trim();
    if (passphrase.length < 8) {
      setBackupStatus('Lỗi: Vui lòng nhập khóa mã hóa sao lưu tối thiểu 8 ký tự trước khi tải về.');
      return;
    }
    setBackupStatus('Đang đóng băng snapshot SQLite và mã hóa AES-256-GCM...');
    try {
      const res = await settingsApi.exportBackup(passphrase);
      const { success: _ok, ...encryptedPkg } = res as any;
      const blob = new Blob([JSON.stringify(encryptedPkg, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const fileName = `tkc_tech_backup_${new Date().toISOString().slice(0, 10)}.enc.json`;
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
      setBackupPassphrase('');
      setBackupStatus(
        `Đã mã hóa AES-256-GCM và tải về '${fileName}' thành công (SHA-256: ${String(encryptedPkg.sha256 || '').slice(0, 16)}...).`
      );
    } catch (err: any) {
      setBackupStatus('Lỗi kết xuất bản sao lưu: ' + err.message);
    }
  };

  // Handle Recovery Drill
  const handleRunRecoveryDrill = async () => {
    setDrillRunning(true);
    setDrillResult(null);
    try {
      const res = await settingsApi.runBackupDrill();
      setDrillRunning(false);
      setDrillResult(
        `Diễn tập phục hồi hoàn tất! Trạng thái: ${res.status}. Khôi phục: ${res.restored_tables}/${res.exported_tables} bảng (${res.total_rows} dòng). Vi phạm khóa ngoại: ${res.fk_violations ?? 'Chưa kiểm tra'}. Khớp bản ghi: ${res.row_parity_verified ? '100% ĐẠT' : 'CHƯA ĐẠT'}. Dữ liệu ẩn danh: ${res.anonymized_pii_preserved ? 'ĐƯỢC BẢO TOÀN' : 'KHÔNG ĐẠT'}.`
      );
    } catch (err: any) {
      setDrillRunning(false);
      setDrillResult('Lỗi diễn tập phục hồi: ' + err.message);
    }
  };

  return (
    <div className="space-y-6 flex-1 flex flex-col w-full pb-10">
      {loadError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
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

      {/* Top Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-slate-500 text-xs font-semibold uppercase tracking-wider mb-1">
              <Settings className="w-4 h-4 text-blue-600" />
              <span>Hệ Thống & Quản Trị</span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 tracking-tight">Cài Đặt & Quản Trị Hệ Thống</h1>
            <p className="text-xs text-slate-500 mt-1">
              Cấu hình cửa hàng, tài khoản 3 quản trị viên bình quyền, bảo vệ dữ liệu PII và sao lưu dự phòng.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-3 py-1.5 rounded-full font-bold flex items-center shadow-2xs">
              <Shield className="w-3.5 h-3.5 mr-1.5" /> 3 Quản Trị Bình Quyền
            </span>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap gap-1.5 mt-6 border-b border-slate-100 pb-2">
          <button
            onClick={() => setActiveTab('store')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition cursor-pointer flex items-center ${
              activeTab === 'store' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Building className="w-3.5 h-3.5 mr-1.5" /> Thông Tin Cửa Hàng
          </button>
          <button
            onClick={() => setActiveTab('admins')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition cursor-pointer flex items-center ${
              activeTab === 'admins' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 mr-1.5" /> 3 Tài Khoản Quản Trị
          </button>
          <button
            onClick={() => setActiveTab('privacy')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition cursor-pointer flex items-center ${
              activeTab === 'privacy' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <UserX className="w-3.5 h-3.5 mr-1.5" /> Bảo Vệ Dữ Liệu & Ẩn Danh (TH31)
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition cursor-pointer flex items-center ${
              activeTab === 'backup' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <Database className="w-3.5 h-3.5 mr-1.5" /> Sao Lưu & Diễn Tập (TH32)
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition cursor-pointer flex items-center ${
              activeTab === 'audit' ? 'bg-slate-900 text-white shadow-xs' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <FileText className="w-3.5 h-3.5 mr-1.5" /> Nhật Ký Hệ Thống (Audit Log)
          </button>
        </div>
      </div>

      {/* Tab 1: Store Information */}
      {activeTab === 'store' && (
        <div className="flex-1 flex flex-col justify-between min-h-[520px] bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-800 flex items-center">
              <Building className="w-4 h-4 mr-2 text-blue-600" />
              Thông Tin Định Danh Cửa Hàng (Hiển Thị Hóa Đơn & Tra Cứu)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Thông tin này in trên phiếu nhận sửa, phiếu xuất hàng, và trang tra cứu bảo hành công khai.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tên Cửa Hàng</label>
              <input
                type="text"
                value={storeInfo.storeName}
                onChange={(e) => setStoreInfo({ ...storeInfo, storeName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Khẩu Hiệu / Dòng Phụ</label>
              <input
                type="text"
                value={storeInfo.tagline}
                onChange={(e) => setStoreInfo({ ...storeInfo, tagline: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Số Điện Thoại Hotline / Zalo</label>
              <input
                type="text"
                value={storeInfo.hotline}
                onChange={(e) => setStoreInfo({ ...storeInfo, hotline: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Địa Chỉ Cửa Hàng</label>
              <input
                type="text"
                value={storeInfo.address}
                onChange={(e) => setStoreInfo({ ...storeInfo, address: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Ngân Hàng Nhận Thanh Toán</label>
              <input
                type="text"
                value={storeInfo.bankName}
                onChange={(e) => setStoreInfo({ ...storeInfo, bankName: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Số Tài Khoản Ngân Hàng</label>
              <input
                type="text"
                value={storeInfo.bankAccountNumber}
                onChange={(e) => setStoreInfo({ ...storeInfo, bankAccountNumber: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none font-mono"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1.5">Tên Chủ Tài Khoản</label>
              <input
                type="text"
                value={storeInfo.bankAccountHolder}
                onChange={(e) => setStoreInfo({ ...storeInfo, bankAccountHolder: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start space-x-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-800 space-y-1">
              <p className="font-bold">Lưu ý trước khi vận hành thực tế (Tài liệu docs/CAN_CHOT.md):</p>
              <p>
                Các thông tin hotline, địa chỉ và thuế suất VAT trên đây hiện đang sử dụng nhãn kiểm thử. Cửa hàng cần xác nhận thông tin chính thức trước khi cấp quyền truy cập cho khách hàng thực tế.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={handleSaveStoreInfo}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer"
            >
              Lưu Cấu Hình Cửa Hàng
            </button>
          </div>

          {savedSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center">
              <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
              Đã lưu thành công cấu hình cửa hàng.
            </div>
          )}

          <ExchangeRateSettingsCard />
        </div>
      )}

      {/* Tab 2: 3 Equal Admin Accounts */}
      {activeTab === 'admins' && (
        <div className="flex-1 flex flex-col justify-between min-h-[520px] bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-800 flex items-center">
                  <UserCheck className="w-4 h-4 mr-2 text-emerald-600" />
                  Quản Trị 3 Tài Khoản (Quyền Nghiệp Vụ Ngang Nhau)
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Các tài khoản quản trị viên có quyền ngang nhau và đều được ghi nhật ký thao tác.
                </p>
              </div>
              <span className="text-xs font-mono bg-slate-100 text-slate-700 px-3 py-1 rounded-lg">
                Đang đăng nhập: <b>{currentUsername}</b>
              </span>
            </div>
          </div>

          {adminMessage && (
            <div
              className={`p-3 text-xs font-bold rounded-xl flex items-center ${
                adminMessage.type === 'error'
                  ? 'bg-rose-50 border border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              }`}
            >
              {adminMessage.type === 'error' ? (
                <AlertTriangle className="w-4 h-4 mr-2 text-rose-600 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
              )}
              {adminMessage.text}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <th className="p-3">Tài Khoản</th>
                  <th className="p-3">Họ Tên</th>
                  <th className="p-3">Vai Trò</th>
                  <th className="p-3">Đăng Nhập Cuối</th>
                  <th className="p-3">Trạng Thái</th>
                  <th className="p-3 text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-xs text-slate-400 font-medium">
                      Chưa có dữ liệu tài khoản quản trị viên.
                    </td>
                  </tr>
                ) : admins.map((adm) => (
                  <tr key={adm.id} className="hover:bg-slate-50">
                    <td className="p-3 font-mono font-bold text-slate-900">{adm.username}</td>
                    <td className="p-3 text-slate-800 font-medium">{adm.fullName}</td>
                    <td className="p-3 text-slate-600">
                      <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full text-[11px] font-semibold">
                        {adm.role}
                      </span>
                    </td>
                    <td className="p-3 text-slate-500 font-mono text-[11px]">{adm.lastLogin}</td>
                    <td className="p-3">
                      {adm.status === 'ACTIVE' ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3 h-3 mr-1" /> Hoạt động
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800">
                          <Lock className="w-3 h-3 mr-1" /> Đã khóa
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right space-x-2">
                      <button
                        onClick={() => {
                          setSelectedAdminId(adm.id);
                          setShowPasswordModal(true);
                        }}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-lg text-[11px] transition cursor-pointer"
                      >
                        <Key className="w-3 h-3 inline mr-1" /> Đổi MK
                      </button>
                      <button
                        onClick={() => handleToggleAdminStatus(adm.id)}
                        className={`px-2.5 py-1.5 font-bold rounded-lg text-[11px] transition cursor-pointer ${
                          adm.status === 'ACTIVE'
                            ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                        }`}
                      >
                        {adm.status === 'ACTIVE' ? (
                          <>
                            <Lock className="w-3 h-3 inline mr-1" /> Khóa
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3 inline mr-1" /> Mở khóa
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1">
            <p className="font-bold text-slate-800">Bảo Vệ Bất Biến KT01:</p>
            <p>
              Bất biến kiểm thử KT01 ngăn chặn khóa tài khoản quản trị viên duy nhất còn lại đang hoạt động. Cả ba tài khoản đều có thẩm quyền xem giá vốn, lợi nhuận, lập giao dịch và chốt kỳ như nhau.
            </p>
          </div>
        </div>
      )}

      {/* Tab 3: Privacy & Anonymization (TH31, NT23, KT34) */}
      {activeTab === 'privacy' && (
        <div className="flex-1 flex flex-col justify-between min-h-[520px] bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-800 flex items-center">
              <UserX className="w-4 h-4 mr-2 text-rose-600" />
              Bảo Vệ Dữ Liệu Cá Nhân & Ẩn Danh Hóa Khách Hàng (TH31, NT23)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Khách hàng có quyền yêu cầu xóa dữ liệu cá nhân. Hệ thống chỉ cho phép ẩn danh khi đã thỏa mãn toàn bộ ràng buộc: không còn bảo hành, không còn máy giữ, không nợ tồn.
            </p>
          </div>

          {privacyMessage && (
            <div
              className={`p-3 text-xs font-bold rounded-xl flex items-center ${
                privacyMessage.type === 'error'
                  ? 'bg-rose-50 border border-rose-200 text-rose-800'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
              {privacyMessage.text}
            </div>
          )}

          {/* Search Customer */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={customerSearchQuery}
                onChange={(e) => setCustomerSearchQuery(e.target.value)}
                placeholder="Nhập mã khách hàng (KH-...) hoặc số điện thoại..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <button
              onClick={handleCheckPrivacy}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer"
            >
              Kiểm Tra Điều Kiện Xóa (KT34)
            </button>
          </div>

          {/* Result Card */}
          {privacyCheckResult && (
            <div
              className={`p-5 rounded-2xl border ${
                privacyCheckResult.eligible
                  ? 'bg-emerald-50/60 border-emerald-200'
                  : 'bg-rose-50/60 border-rose-200'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                      privacyCheckResult.eligible
                        ? 'bg-emerald-200 text-emerald-800'
                        : 'bg-rose-200 text-rose-800'
                    }`}
                  >
                    {privacyCheckResult.eligible ? 'ĐỦ ĐIỀU KIỆN ẨN DANH' : 'CHƯA ĐỦ ĐIỀU KIỆN (BỊ CHẶN)'}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 mt-2">
                    {privacyCheckResult.customerName} ({privacyCheckResult.customerId}) - SĐT: {privacyCheckResult.phone}
                  </h3>
                </div>
              </div>

              <div className="mt-3 text-xs space-y-1">
                <p className="font-bold text-slate-700">Kết quả đánh giá tiêu chí bảo vệ dữ liệu:</p>
                <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
                  {privacyCheckResult.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>

              {privacyCheckResult.eligible ? (
                <div className="mt-4 pt-3 border-t border-emerald-200/60 flex items-center justify-between">
                  <p className="text-xs text-emerald-800 font-medium">
                    Hệ thống sẽ thay tên thành "KH-ẨN DANH-XXXX", xóa SĐT & địa chỉ. Lịch sử tiền và phiếu bán vẫn giữ nguyên.
                  </p>
                  <button
                    onClick={handleExecuteAnonymization}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer"
                  >
                    Xác Nhận Ẩn Danh Hóa
                  </button>
                </div>
              ) : (
                <div className="mt-4 pt-3 border-t border-rose-200/60 text-xs text-rose-800 font-medium">
                  Cửa hàng không được tự ý xóa dữ liệu của khách hàng này khi nghĩa vụ bảo hành hoặc sửa chữa còn hiệu lực.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Backup & Recovery Drill (TH32, NT24, NT25) */}
      {activeTab === 'backup' && (
        <div className="flex-1 flex flex-col justify-between min-h-[520px] bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-800 flex items-center">
              <Database className="w-4 h-4 mr-2 text-indigo-600" />
              Sao Lưu Cơ Sở Dữ Liệu & Diễn Tập Phục Hồi Thảm Họa (TH32, NT24, NT25)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Toàn bộ dữ liệu 26 bảng D1/SQLite được sao lưu dạng JSON manifest có kiểm tra hash sha256 và diễn tập khôi phục trên môi trường cô lập.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Export Card */}
            <div className="p-5 border border-slate-200 rounded-2xl bg-slate-50 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center mb-3">
                  <Download className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Tải Bản Sao Lưu Mã Hóa AES-256-GCM (NT24)</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Kết xuất toàn bộ snapshot 27 bảng dữ liệu và mã hóa bằng khóa riêng trước khi tải về trình duyệt.
                </p>
                <div className="mt-3">
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Khóa mã hóa sao lưu (tối thiểu 8 ký tự)
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={backupPassphrase}
                    onChange={(e) => setBackupPassphrase(e.target.value)}
                    placeholder="Nhập khóa mã hóa AES-256-GCM..."
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl font-mono outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200">
                <button
                  onClick={handleExportBackup}
                  className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer flex items-center justify-center"
                >
                  <Download className="w-4 h-4 mr-2" /> Mã Hóa & Tải Về Ngay
                </button>
                {backupStatus && <p className="text-[11px] text-emerald-700 font-bold mt-2 text-center">{backupStatus}</p>}
              </div>
            </div>

            {/* Drill Card */}
            <div className="p-5 border border-slate-200 rounded-2xl bg-slate-50 flex flex-col justify-between">
              <div>
                <div className="w-10 h-10 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center mb-3">
                  <UploadCloud className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Kích Hoạt Diễn Tập Phục Hồi (KT35, NT25)</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Khởi chạy quy trình phục hồi tự động lên cơ sở dữ liệu cô lập, đối chiếu tính toàn vẹn 100% dòng dữ liệu và số dư VND.
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200">
                <button
                  onClick={handleRunRecoveryDrill}
                  disabled={drillRunning}
                  className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer flex items-center justify-center"
                >
                  <RefreshCw className={`w-4 h-4 mr-2 ${drillRunning ? 'animate-spin' : ''}`} />
                  {drillRunning ? 'Đang chạy diễn tập...' : 'Chạy Diễn Tập Khôi Phục'}
                </button>
                {drillResult && <p className="text-[11px] text-emerald-700 font-bold mt-2">{drillResult}</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: Audit Logs */}
      {activeTab === 'audit' && (
        <div className="flex-1 flex flex-col justify-between min-h-[520px] bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs space-y-6">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-base font-bold text-slate-800 flex items-center">
              <FileText className="w-4 h-4 mr-2 text-slate-700" />
              Nhật Ký Kiểm Toán Hệ Thống (Audit Trail)
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Ghi nhận bất biến mọi hành động quan trọng: đăng nhập, chốt/mở kỳ, xuất kho, xóa PII và thay đổi cấu hình.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                  <th className="p-3">Thời Gian</th>
                  <th className="p-3">Hành Động</th>
                  <th className="p-3">Người Thực Hiện</th>
                  <th className="p-3">Chi Tiết Hành Động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-6 text-center text-xs text-slate-400 font-sans font-medium">
                      Chưa có dữ liệu nhật ký hệ thống.
                    </td>
                  </tr>
                ) : auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="p-3 text-slate-500">{log.time}</td>
                    <td className="p-3 font-bold text-blue-700">{log.action}</td>
                    <td className="p-3 font-bold text-slate-800">{log.user}</td>
                    <td className="p-3 text-slate-600 font-sans text-xs">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationBar
            page={auditMeta.page}
            totalPages={auditMeta.totalPages}
            total={auditMeta.total}
            pageSize={10}
            currentCount={auditLogs.length}
            className="rounded-xl border border-slate-100"
            onPageChange={setAuditPage}
          />
        </div>
      )}

      {/* Modal Change Password */}
      {showPasswordModal && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 flex items-center">
              <Key className="w-4 h-4 mr-2 text-blue-600" /> Đổi Mật Khẩu Quản Trị ({admins.find(a => a.id === selectedAdminId)?.username})
            </h3>
            <p className="text-xs text-slate-500">
              Nhập mật khẩu mới cho tài khoản (tối thiểu 8 ký tự). Mật khẩu sẽ được băm bằng PBKDF2-SHA256 với muối riêng biệt.
            </p>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu hiện tại</label>
              <input
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                placeholder="Nhập mật khẩu đang dùng..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mật khẩu mới</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Nhập ít nhất 8 ký tự..."
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setShowPasswordModal(false);
                  setOldPassword('');
                  setNewPassword('');
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                onClick={handleChangePassword}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow transition cursor-pointer"
              >
                Cập Nhật Mật Khẩu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
