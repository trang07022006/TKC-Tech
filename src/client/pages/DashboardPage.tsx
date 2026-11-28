import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  Wrench,
  ShieldCheck,
  Package,
  ArrowUpRight,
  Clock,
  CheckCircle2,
  Smartphone,
  CreditCard,
  Banknote,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { salesApi, inventoryApi, repairApi, warrantyApi, financeApi } from '../api';
import { PaginationBar } from '../components/PaginationBar';
import { TravertineHeroHeader } from '../components/TravertineHeroHeader';

interface DashboardPageProps {
  onNavigate?: (screenId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [selectedTimeRange, setSelectedTimeRange] = useState<'hôm nay' | '7 ngày' | '30 ngày'>('hôm nay');

  // Store Real Metrics (strictly starts from 0 on clean DB)
  const [stats, setStats] = useState({
    totalSales: 0,
    grossProfit: 0,
    devicesInStock: 0,
    activeRepairs: 0,
    activeClaims: 0,
    cashBalance: 0,
    bankBalance: 0,
  });
  const [bankLabel, setBankLabel] = useState('Tài khoản ngân hàng');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);
  const [txPage, setTxPage] = useState(1);

  const loadStoreOverview = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [ordersRes, devicesRes, ticketsRes, claimsRes, accountsRes, pnlRes] = await Promise.all([
        salesApi.getOrders({ page: 1, limit: 10 }),
        inventoryApi.getDevices({ status: 'IN_STOCK', page: 1, limit: 10 }),
        repairApi.getTickets({ page: 1, limit: 10 }),
        warrantyApi.getClaims({ page: 1, limit: 10 }),
        financeApi.getAccounts(),
        financeApi.getPnL(),
      ]);

      const recentOrders = ordersRes.orders || [];
      const totalSales =
        ordersRes.summary?.recognizedRevenue ??
        recentOrders
          .filter((o) => ['DELIVERED', 'PAID'].includes(o.status))
          .reduce((sum, o) => sum + Number(o.final_amount || o.total_amount || 0), 0);

      const grossProfit = Number(pnlRes.pnl?.grossProfit ?? 0);

      const devicesCount =
        devicesRes.summary?.inStockStore ??
        devicesRes.total ??
        (devicesRes.devices || []).length;

      const recentTickets = ticketsRes.tickets || [];
      const repairsCount =
        ticketsRes.summary?.activeRepairs ??
        recentTickets.filter((t) => t.status !== 'DELIVERED' && t.status !== 'CANCELLED').length;

      const claimsCount =
        claimsRes.summary?.processingCount ??
        claimsRes.total ??
        (claimsRes.claims || []).length;

      let cash = 0;
      let bank = 0;
      if (accountsRes.accounts) {
        const cashAcc = accountsRes.accounts.find(
          (a: any) => a.account_type === 'CASH' || a.account_code === 'QUY_TM'
        );
        const bankAcc = accountsRes.accounts.find(
          (a: any) => a.account_type === 'BANK' || a.account_code === 'TK_MB' || a.account_code === 'TK_NH'
        );
        if (cashAcc) cash = Number(cashAcc.calculated_balance ?? cashAcc.current_balance ?? 0);
        if (bankAcc) {
          bank = Number(bankAcc.calculated_balance ?? bankAcc.current_balance ?? 0);
          if (bankAcc.account_name) setBankLabel(bankAcc.account_name);
        }
      }

      setStats({
        totalSales,
        grossProfit,
        devicesInStock: devicesCount,
        activeRepairs: repairsCount,
        activeClaims: claimsCount,
        cashBalance: cash,
        bankBalance: bank,
      });

      const transactions: any[] = [];
      recentOrders.slice(0, 6).forEach((o) => {
        transactions.push({
          id: `ord_${o.id}`,
          code: o.order_code || `DH-${o.id}`,
          type: 'Bán máy',
          customer: o.customer_name || 'Khách lẻ',
          phone: o.customer_phone || '-',
          amount: Number(o.final_amount || o.total_amount || 0),
          status:
            o.status === 'DELIVERED' || o.status === 'PAID'
              ? 'Đã giao máy'
              : o.status === 'DEPOSITED'
                ? 'Đã thu cọc'
                : o.status === 'RETURNED'
                  ? 'Đã trả hàng'
                  : 'Đơn nháp',
          statusClass:
            o.status === 'DELIVERED' || o.status === 'PAID'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
              : 'bg-amber-50 text-amber-700 border-amber-200/80',
          time: o.order_date || '-',
        });
      });

      recentTickets.slice(0, 6).forEach((t) => {
        transactions.push({
          id: `rep_${t.id}`,
          code: t.ticket_code || `SC-${t.id}`,
          type: 'Sửa chữa',
          customer: t.contact_name || t.customer_name || 'Khách sửa',
          phone: t.contact_phone || t.customer_phone || '-',
          amount: Number(t.collected_fee || t.quote_fee || t.estimated_fee || 0),
          status:
            t.status === 'DELIVERED'
              ? 'Đã trả máy'
              : t.status === 'REPAIRING' || t.status === 'IN_PROGRESS'
                ? 'Đang sửa'
                : 'Tiếp nhận',
          statusClass:
            t.status === 'DELIVERED'
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80'
              : 'bg-blue-50 text-blue-700 border-blue-200/80',
          time: t.created_at ? String(t.created_at).slice(0, 10) : '-',
        });
      });

      setRecentTransactions(transactions);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải số liệu tổng quan cửa hàng. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStoreOverview();
  }, []);

  const formatVND = (val: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  };

  const totalFunds = Math.max(0, stats.cashBalance + stats.bankBalance);
  const cashRatio = totalFunds > 0 ? Math.min(1, Math.max(0, stats.cashBalance / totalFunds)) : 0;
  const bankRatio = totalFunds > 0 ? Math.min(1, Math.max(0, stats.bankBalance / totalFunds)) : 0;

  return (
    <div className="space-y-6 flex-1 flex flex-col w-full pb-10">
      {loadError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center">
            <AlertCircle className="w-4 h-4 mr-2 text-rose-600 shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadStoreOverview()}
            className="px-3 py-1 bg-white hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg font-bold inline-flex items-center cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5 mr-1" /> Thử lại
          </button>
        </div>
      )}

      {/* Open Travertine Hero Band — iPhone visible on left, TKC Tech & counter actions floating cleanly on right (no giant white box) */}
      <TravertineHeroHeader
        compact
        title="Tổng quan Cửa hàng"
        subtitle="Kinh doanh, sửa chữa và tồn quỹ hôm nay tại TKC Tech."
        actions={
          <div className="space-y-2.5">
            <div className="inline-flex items-center space-x-1 p-1 bg-white/80 backdrop-blur-md border border-[#d9c7af]/80 rounded-full shadow-2xs">
              {(['hôm nay', '7 ngày', '30 ngày'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setSelectedTimeRange(r)}
                  className={`px-3 py-1 text-[11px] font-semibold rounded-full transition-all cursor-pointer capitalize ${
                    selectedTimeRange === r
                      ? 'bg-[#2c1a0e] text-white shadow-2xs'
                      : 'text-[#4f3a29] hover:text-[#2c1a0e]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onNavigate && onNavigate('sales')}
                className="px-3.5 py-2 rounded-xl bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold shadow-sm transition-all inline-flex items-center justify-center cursor-pointer active:scale-95"
              >
                <ShoppingCart className="w-3.5 h-3.5 mr-1.5 shrink-0" /> Bán ngay
              </button>
              <button
                onClick={() => onNavigate && onNavigate('repairs')}
                className="px-3.5 py-2 rounded-xl bg-white/85 backdrop-blur-md hover:bg-white text-slate-800 border border-[#d9c7af]/80 text-xs font-semibold shadow-2xs transition-all inline-flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Wrench className="w-3.5 h-3.5 mr-1.5 text-amber-600 shrink-0" /> Tiếp nhận sửa
              </button>
              <button
                onClick={() => onNavigate && onNavigate('warranties')}
                className="px-3.5 py-2 rounded-xl bg-white/85 backdrop-blur-md hover:bg-white text-slate-800 border border-[#d9c7af]/80 text-xs font-semibold shadow-2xs transition-all inline-flex items-center justify-center cursor-pointer active:scale-95"
              >
                <ShieldCheck className="w-3.5 h-3.5 mr-1.5 text-purple-600 shrink-0" /> Bảo hành
              </button>
              <button
                onClick={() => onNavigate && onNavigate('inventory')}
                className="px-3.5 py-2 rounded-xl bg-white/85 backdrop-blur-md hover:bg-white text-slate-800 border border-[#d9c7af]/80 text-xs font-semibold shadow-2xs transition-all inline-flex items-center justify-center cursor-pointer active:scale-95"
              >
                <Package className="w-3.5 h-3.5 mr-1.5 text-emerald-600 shrink-0" /> Kiểm kho IMEI
              </button>
            </div>
          </div>
        }
      />

      {/* 4 Apple-style Stat KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
        {/* Card 1: Doanh thu bán máy */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Doanh thu bán máy</span>
            <ShoppingCart className="w-4 h-4 text-blue-600" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">
              {formatVND(stats.totalSales)}
            </span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-emerald-600 flex items-center">
              <TrendingUp className="w-3.5 h-3.5 mr-1" /> Lãi gộp: {formatVND(stats.grossProfit)}
            </span>
            {/* Sparkline in SVG */}
            <svg className="w-20 h-6 stroke-blue-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 25 C 20 22, 35 12, 50 18 C 65 24, 80 5, 100 8"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 2: Máy sẵn bán tại quầy */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Điện thoại sẵn bán</span>
            <Smartphone className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">
              {stats.devicesInStock} máy
            </span>
            <span className="text-xs text-slate-400 font-normal">IMEI IN_STOCK</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-slate-600 flex items-center">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-emerald-500" /> Sẵn sàng xuất bán
            </span>
            <svg className="w-20 h-6 stroke-emerald-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 15 L 30 15 L 45 10 L 60 17 L 75 8 L 100 12"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 3: Máy đang sửa chữa */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Máy đang sửa chữa</span>
            <Wrench className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">
              {stats.activeRepairs} phiếu
            </span>
            <span className="text-xs text-amber-600 font-medium">Đang xử lý</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-slate-500 flex items-center">
              <Clock className="w-3.5 h-3.5 mr-1 text-amber-500" /> Hẹn trả đúng hạn
            </span>
            <svg className="w-20 h-6 stroke-amber-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 18 C 25 15, 50 25, 75 12 C 85 8, 95 10, 100 6"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 4: Hồ sơ bảo hành */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Bảo hành đang tiếp nhận</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">
              {stats.activeClaims} hồ sơ
            </span>
            <span className="text-xs text-purple-600 font-medium">Đối soát IMEI</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-slate-500 flex items-center">
              <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-purple-500" /> Quyền lợi theo hạn
            </span>
            <svg className="w-20 h-6 stroke-purple-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 20 C 30 18, 50 8, 70 14 C 85 20, 95 6, 100 8"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Middle Row: Charts & Resource Allocation */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Chart 1: Doanh thu & Thu chi theo thời gian (Apple Style Gradient Wave Chart) */}
        <div className="apple-card p-6 bg-white lg:col-span-2 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Dòng tiền & Hoạt động trong ngày
              </h2>
              <p className="text-xs text-slate-400">
                Lưu lượng bán máy và thu phí dịch vụ sửa chữa theo khung giờ cửa hàng
              </p>
            </div>
            <div className="flex items-center space-x-3 text-xs">
              <span className="flex items-center text-slate-600 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 mr-1.5 shadow-xs"></span>
                Bán máy
              </span>
              <span className="flex items-center text-slate-600 font-medium">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 mr-1.5 shadow-xs"></span>
                Sửa chữa
              </span>
            </div>
          </div>

          {/* SVG Wave Chart */}
          <div className="relative h-56 w-full pt-4">
            <svg
              className="w-full h-full overflow-visible"
              viewBox="0 0 500 160"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="appleGradientBlue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0071e3" stopOpacity="0.32" />
                  <stop offset="60%" stopColor="#0071e3" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="appleGradientSlate" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#ffffff" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line x1="0" y1="40" x2="500" y2="40" stroke="#f1f5f9" strokeDasharray="4 4" />
              <line x1="0" y1="90" x2="500" y2="90" stroke="#f1f5f9" strokeDasharray="4 4" />
              <line x1="0" y1="140" x2="500" y2="140" stroke="#f1f5f9" />

              {/* Slate / Secondary Wave Area (Sửa chữa) */}
              <path
                d="M 0 130 Q 80 110, 160 120 T 320 85 T 420 100 T 500 115 L 500 145 L 0 145 Z"
                fill="url(#appleGradientSlate)"
              />
              <path
                d="M 0 130 Q 80 110, 160 120 T 320 85 T 420 100 T 500 115"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2"
              />

              {/* Blue / Primary Wave Area (Bán máy) */}
              <path
                d="M 0 120 C 70 115, 120 70, 180 75 C 240 80, 270 45, 330 50 C 390 55, 430 30, 500 20 L 500 145 L 0 145 Z"
                fill="url(#appleGradientBlue)"
              />
              <path
                d="M 0 120 C 70 115, 120 70, 180 75 C 240 80, 270 45, 330 50 C 390 55, 430 30, 500 20"
                fill="none"
                stroke="#0071e3"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
          </div>

          {/* Time axis labels */}
          <div className="flex justify-between items-center text-[11px] text-slate-400 pt-2 border-t border-slate-100">
            <span>08:00 (Mở cửa)</span>
            <span>10:00</span>
            <span>12:00</span>
            <span>14:00</span>
            <span>16:00</span>
            <span>18:00</span>
            <span>20:00 (Đóng cửa)</span>
          </div>
        </div>

        {/* Chart 2: Cơ cấu Quỹ & Tài sản (Donut Ring Chart) */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">Cơ cấu Quỹ & Tài sản</h2>
            <p className="text-xs text-slate-400 mt-0.5">Số dư tiền mặt, tài khoản ngân hàng và kho</p>
          </div>

          {/* Donut Graphic */}
          <div className="relative flex items-center justify-center my-6">
            <svg className="w-44 h-44 -rotate-90" viewBox="0 0 100 100">
              {/* Outer Background Track */}
              <circle cx="50" cy="50" r="38" stroke="#f1f5f9" strokeWidth="9" fill="none" />
              {cashRatio > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  stroke="#0071e3"
                  strokeWidth="9"
                  strokeDasharray="238.76"
                  strokeDashoffset={String(238.76 * (1 - cashRatio))}
                  strokeLinecap="round"
                  fill="none"
                />
              )}
              <circle cx="50" cy="50" r="26" stroke="#f1f5f9" strokeWidth="7" fill="none" />
              {bankRatio > 0 && (
                <circle
                  cx="50"
                  cy="50"
                  r="26"
                  stroke="#10b981"
                  strokeWidth="7"
                  strokeDasharray="163.36"
                  strokeDashoffset={String(163.36 * (1 - bankRatio))}
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-slate-400 font-medium">Tổng tiền quỹ</span>
              <span className="text-base font-bold text-slate-900 tracking-tight">
                {formatVND(stats.cashBalance + stats.bankBalance)}
              </span>
            </div>
          </div>

          {/* Legend */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center text-slate-600 font-medium">
                <Banknote className="w-3.5 h-3.5 mr-2 text-blue-600" /> Quỹ tiền mặt
              </span>
              <span className="font-semibold text-slate-900">{formatVND(stats.cashBalance)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center text-slate-600 font-medium">
                <CreditCard className="w-3.5 h-3.5 mr-2 text-emerald-600" /> {bankLabel}
              </span>
              <span className="font-semibold text-slate-900">{formatVND(stats.bankBalance)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Table: Recent Store Transactions */}
      <div className="apple-card bg-white p-6 flex-1 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Giao dịch & Chứng từ gần nhất
            </h2>
            <p className="text-xs text-slate-400">
              Lịch sử các đơn bán máy, phiếu sửa chữa và bảo hành mới lập tại quầy
            </p>
          </div>
          <button
            onClick={() => onNavigate && onNavigate('finance')}
            className="text-xs text-blue-600 hover:text-blue-700 font-semibold flex items-center cursor-pointer group"
          >
            Xem tất cả báo cáo
            <ArrowUpRight className="w-3.5 h-3.5 ml-1 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </div>

        {/* Table Content */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 uppercase tracking-wider text-[10px]">
                <th className="pb-3 font-semibold">Mã chứng từ</th>
                <th className="pb-3 font-semibold">Nghiệp vụ</th>
                <th className="pb-3 font-semibold">Khách hàng & SĐT</th>
                <th className="pb-3 font-semibold">Thời gian</th>
                <th className="pb-3 font-semibold text-right">Số tiền</th>
                <th className="pb-3 font-semibold text-right">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400 font-medium">
                    Đang tải giao dịch gần nhất...
                  </td>
                </tr>
              ) : recentTransactions.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-slate-400 font-medium">
                    Chưa có dữ liệu giao dịch
                  </td>
                </tr>
              ) : (
                recentTransactions.slice((txPage - 1) * 10, txPage * 10).map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 font-mono font-medium text-slate-900">{tx.code}</td>
                    <td className="py-3.5 text-slate-600 font-medium">
                      <span className="inline-flex items-center">
                        {tx.type === 'Bán máy' ? (
                          <ShoppingCart className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                        ) : tx.type === 'Sửa chữa' ? (
                          <Wrench className="w-3.5 h-3.5 mr-1.5 text-amber-500" />
                        ) : (
                          <ShieldCheck className="w-3.5 h-3.5 mr-1.5 text-purple-600" />
                        )}
                        {tx.type}
                      </span>
                    </td>
                    <td className="py-3.5">
                      <div className="font-medium text-slate-800">{tx.customer}</div>
                      <div className="text-[11px] text-slate-400">{tx.phone}</div>
                    </td>
                    <td className="py-3.5 text-slate-400">{tx.time}</td>
                    <td className="py-3.5 text-right font-semibold text-slate-900 font-mono">
                      {tx.amount > 0 ? formatVND(tx.amount) : '0 ₫'}
                    </td>
                    <td className="py-3.5 text-right">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${tx.statusClass}`}
                      >
                        {tx.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="mt-4">
          <PaginationBar
            page={txPage}
            totalPages={Math.max(1, Math.ceil(recentTransactions.length / 10))}
            total={recentTransactions.length}
            pageSize={10}
            currentCount={recentTransactions.slice((txPage - 1) * 10, txPage * 10).length}
            className="rounded-xl border border-slate-100"
            onPageChange={setTxPage}
          />
        </div>
      </div>
    </div>
  );
};
