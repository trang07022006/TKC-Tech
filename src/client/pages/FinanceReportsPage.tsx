import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Wallet,
  Lock,
  Unlock,
  ArrowDownUp,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  DollarSign,
  PiggyBank,
  ShieldCheck,
} from 'lucide-react';
import { formatVND } from '../../domain/money';
import { financeApi } from '../api';
import { PaginationBar } from '../components/PaginationBar';

export const FinanceReportsPage: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'PNL' | 'NXT' | 'CASH' | 'DEBT' | 'LOCK'>('PNL');
  const [, setLoading] = useState(false);

  // Pagination states (10 items per page from backend)
  const [txPage, setTxPage] = useState(1);
  const [txMeta, setTxMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [debtsPage, setDebtsPage] = useState(1);
  const [debtsMeta, setDebtsMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [debtsSummary, setDebtsSummary] = useState({ totalReceivables: 0, totalPayables: 0, openCount: 0 });
  const [nxtItemsPage, setNxtItemsPage] = useState(1);
  const [nxtDevicesPage, setNxtDevicesPage] = useState(1);
  const [nxtItemsMeta, setNxtItemsMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [nxtDevicesMeta, setNxtDevicesMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [nxtTotalRows, setNxtTotalRows] = useState(0);
  const [periodsPage, setPeriodsPage] = useState(1);
  const [periodsMeta, setPeriodsMeta] = useState({ page: 1, totalPages: 1, total: 0 });

  // P&L State
  const [pnl, setPnl] = useState<any>({
    grossRevenue: 0,
    discounts: 0,
    returns: 0,
    netRevenue: 0,
    cogs: 0,
    serviceDirectCost: 0,
    grossProfit: 0,
    grossMarginPercent: '0.00%',
    warrantyCost: 0,
    operatingExpenses: 0,
    managerialNetProfit: 0,
  });

  // Accounts & Funds State
  const [accounts, setAccounts] = useState<any[]>([]);
  const [transactions, setTransactions] = useState<any[]>([]);
  const [fromAccountId, setFromAccountId] = useState<number>(1);
  const [toAccountId, setToAccountId] = useState<number>(2);
  const [transferAmount, setTransferAmount] = useState<number | ''>('');
  const [transferNotes, setTransferNotes] = useState('');

  // Debts State
  const [debts, setDebts] = useState<any[]>([]);
  const [collectDebtId, setCollectDebtId] = useState<number | null>(null);
  const [collectPartnerId, setCollectPartnerId] = useState<number | null>(null);
  const [collectAmount, setCollectAmount] = useState<number | ''>('');
  const [collectDebtType, setCollectDebtType] = useState<'RECEIVABLE' | 'PAYABLE'>('RECEIVABLE');
  const [collectAccountId, setCollectAccountId] = useState<number>(1);
  const [showCollectModal, setShowCollectModal] = useState(false);

  // NXT State
  const [nxtData, setNxtData] = useState<{ items: any[]; devices: any[] }>({ items: [], devices: [] });

  // Period Lock State
  const [periods, setPeriods] = useState<any[]>([]);
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenPeriodId, setReopenPeriodId] = useState<number | null>(null);

  // Feedback notifications
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadTransactionsPage = async (targetPage = txPage) => {
    const txRes = await financeApi.getTransactions({ page: targetPage, limit: 10 });
    if (txRes.transactions) {
      setTransactions(txRes.transactions);
      setTxMeta({
        page: txRes.page || targetPage,
        totalPages: txRes.totalPages || 1,
        total: txRes.total ?? txRes.transactions.length,
      });
    }
  };

  const loadDebtsPage = async (targetPage = debtsPage) => {
    const debtsRes = await financeApi.getDebts({ page: targetPage, limit: 10 });
    if (debtsRes.debts) {
      setDebts(debtsRes.debts);
      setDebtsMeta({
        page: debtsRes.page || targetPage,
        totalPages: debtsRes.totalPages || 1,
        total: debtsRes.total ?? debtsRes.debts.length,
      });
      if (debtsRes.summary) {
        setDebtsSummary({
          totalReceivables: debtsRes.summary.totalReceivables ?? 0,
          totalPayables: debtsRes.summary.totalPayables ?? 0,
          openCount: debtsRes.summary.openCount ?? 0,
        });
      }
    }
  };

  const loadNxtPages = async (iPage = nxtItemsPage, dPage = nxtDevicesPage) => {
    const nxtRes = await financeApi.getNXT(undefined, undefined, {
      itemsPage: iPage,
      devicesPage: dPage,
      limit: 10,
    });
    if (nxtRes.nxt) {
      setNxtData({ items: nxtRes.nxt.items || [], devices: nxtRes.nxt.devices || [] });
      const ip = nxtRes.nxt.itemsPagination;
      const dp = nxtRes.nxt.devicesPagination;
      if (ip) setNxtItemsMeta({ page: ip.page, totalPages: ip.totalPages, total: ip.total });
      if (dp) setNxtDevicesMeta({ page: dp.page, totalPages: dp.totalPages, total: dp.total });
      setNxtTotalRows(
        nxtRes.nxt.totalRows ?? (ip?.total ?? nxtRes.nxt.items.length) + (dp?.total ?? nxtRes.nxt.devices.length)
      );
    }
  };

  const loadPeriodsPage = async (targetPage = periodsPage) => {
    const periodRes = await financeApi.getPeriods({ page: targetPage, limit: 10 });
    if (periodRes.periods) {
      setPeriods(periodRes.periods);
      setPeriodsMeta({
        page: periodRes.page || targetPage,
        totalPages: periodRes.totalPages || 1,
        total: periodRes.total ?? periodRes.periods.length,
      });
    }
  };

  const loadData = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [pnlRes, accRes] = await Promise.all([financeApi.getPnL(), financeApi.getAccounts()]);
      if (pnlRes.pnl) {
        setPnl(pnlRes.pnl);
      }
      if (accRes.accounts) {
        setAccounts(accRes.accounts);
        if (accRes.accounts.length >= 2) {
          setFromAccountId((prev) => prev || accRes.accounts[0].id);
          setToAccountId((prev) => prev || accRes.accounts[1].id);
        }
      }
      await Promise.all([
        loadTransactionsPage(txPage),
        loadDebtsPage(debtsPage),
        loadNxtPages(nxtItemsPage, nxtDevicesPage),
        loadPeriodsPage(periodsPage),
      ]);
    } catch (err: any) {
      setLoadError(err?.message || 'Không thể tải báo cáo tài chính. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  useEffect(() => {
    void loadTransactionsPage(txPage).catch(() => { });
  }, [txPage]);

  useEffect(() => {
    void loadDebtsPage(debtsPage).catch(() => { });
  }, [debtsPage]);

  useEffect(() => {
    void loadNxtPages(nxtItemsPage, nxtDevicesPage).catch(() => { });
  }, [nxtItemsPage, nxtDevicesPage]);

  useEffect(() => {
    void loadPeriodsPage(periodsPage).catch(() => { });
  }, [periodsPage]);

  const handleTransferFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (fromAccountId === toAccountId) throw new Error('Tài khoản nguồn và đích phải khác nhau.');
      const amount = Number(transferAmount) || 0;
      await financeApi.transferFunds({
        from_account_id: fromAccountId,
        to_account_id: toAccountId,
        amount: amount,
        notes: transferNotes,
      });

      setSuccessMsg(`Đã chuyển ${formatVND(amount)} giữa 2 tài khoản quỹ thành công (Không ảnh hưởng P&L).`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi chuyển quỹ');
    }
  };

  const handleCollectDebt = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (!collectPartnerId) throw new Error('Vui lòng chọn đối tác.');
      const amount = Number(collectAmount) || 0;
      await financeApi.collectDebt({
        debt_id: collectDebtId ?? undefined,
        partner_id: collectPartnerId,
        amount: amount,
        debt_type: collectDebtType,
        account_id: collectAccountId,
        notes: collectDebtType === 'PAYABLE' ? 'Chi trả công nợ đối tác' : 'Thu công nợ khách hàng tại quầy',
      });

      setShowCollectModal(false);
      setSuccessMsg(`Đã ghi nhận thanh toán công nợ ${formatVND(amount)} thành công!`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi thu/trả nợ');
    }
  };

  const handleLockPeriod = async (period: any) => {
    setErrorMsg(null);
    try {
      if (!confirm(`Xác nhận khóa kỳ ${period.period_name}? Toàn bộ số liệu sẽ được chụp snapshot và ngăn chỉnh sửa.`)) return;

      await financeApi.lockPeriod({
        period_name: period.period_name,
        start_date: period.start_date,
        end_date: period.end_date,
      });

      setSuccessMsg(`Đã khóa thành công kỳ ${period.period_name}!`);
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi khóa kỳ');
    }
  };

  const handleReopenPeriod = async () => {
    setErrorMsg(null);
    try {
      if (!reopenPeriodId) return;
      if (reopenReason.trim().length < 5) {
        throw new Error('Lý do mở lại kỳ phải có tối thiểu 5 ký tự!');
      }

      await financeApi.reopenPeriod({
        period_id: reopenPeriodId,
        reason: reopenReason,
      });

      setShowReopenModal(false);
      setReopenReason('');
      setSuccessMsg('Đã mở lại kỳ tháng thành công và ghi nhận nhật ký kiểm tra.');
      await loadData();
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Lỗi mở lại kỳ');
    }
  };

  const totalFundBalance = accounts.reduce(
    (sum, a) => sum + Number(a.calculated_balance ?? a.current_balance ?? 0),
    0
  );
  const totalReceivables =
    debtsSummary.totalReceivables ||
    debts.reduce((sum, d) => sum + Number(d.receivable_amount ?? 0), 0);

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
            <BarChart3 className="w-6 h-6 mr-2 text-blue-600" />
            Thu Chi, Công Nợ & Báo Cáo Tháng
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân loại dòng tiền chặt chẽ; P&L tính đúng chi phí dịch vụ/bảo hành; quy trình chốt khóa kỳ tháng
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-1 bg-white border border-slate-200/80 p-1 rounded-full text-xs font-bold shadow-2xs">
          <button
            onClick={() => setActiveSubTab('PNL')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${activeSubTab === 'PNL' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Kết Quả Kinh Doanh (P&L)
          </button>
          <button
            onClick={() => setActiveSubTab('NXT')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${activeSubTab === 'NXT' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Nhập Xuất Tồn ({nxtTotalRows || nxtData.items.length + nxtData.devices.length})
          </button>
          <button
            onClick={() => setActiveSubTab('CASH')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${activeSubTab === 'CASH' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Sổ Quỹ & Chuyển Tiền
          </button>
          <button
            onClick={() => setActiveSubTab('DEBT')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${activeSubTab === 'DEBT' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Công Nợ ({debtsMeta.total || debts.length})
          </button>
          <button
            onClick={() => setActiveSubTab('LOCK')}
            className={`px-3.5 py-1.5 rounded-full transition cursor-pointer ${activeSubTab === 'LOCK' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
          >
            Khóa Kỳ Tháng
          </button>
        </div>
      </div>

      {/* 4 Apple-style Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Doanh thu thuần</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {formatVND(pnl.netRevenue || 0)}
          </div>
          <p className="text-[11px] text-emerald-600 font-semibold mt-1">Đã trừ chiết khấu & trả hàng</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Lãi gộp quản trị</span>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {formatVND(pnl.grossProfit || 0)}
          </div>
          <p className="text-[11px] text-blue-600 font-semibold mt-1">
            Biên lãi gộp: {pnl.grossMarginPercent || '0.00%'}
          </p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Tổng số dư các quỹ</span>
            <PiggyBank className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {formatVND(totalFundBalance)}
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Tiền mặt & Ngân hàng</p>
        </div>

        <div className="apple-card p-4 bg-white">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-slate-500">Công nợ phải thu</span>
            <ShieldCheck className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-bold text-slate-900 tracking-tight">
            {formatVND(totalReceivables)}
          </div>
          <p className="text-[11px] text-slate-400 font-medium mt-1">Theo dõi riêng theo đối tác</p>
        </div>
      </div>

      {/* P&L Report Tab */}
      {activeSubTab === 'PNL' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Báo Cáo Kết Quả Kinh Doanh Quản Trị</h3>
                <p className="text-xs text-slate-500">{`Kỳ báo cáo: Tháng ${new Date().getMonth() + 1}/${new Date().getFullYear()}`}</p>
              </div>
              <button
                onClick={() => {
                  const csv = `Chỉ tiêu,Số tiền (VNĐ)\nDoanh thu thuần,${pnl.netRevenue}\nGiá vốn hàng bán,${pnl.cogs}\nChi phí trực tiếp dịch vụ,${pnl.serviceDirectCost}\nLãi gộp,${pnl.grossProfit}\nChi phí bảo hành,${pnl.warrantyCost}\nChi phí hoạt động,${pnl.operatingExpenses}\nLợi nhuận quản trị ròng,${pnl.managerialNetProfit}`;
                  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `pnl_report_${Date.now()}.csv`;
                  a.click();
                }}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-full text-xs font-bold flex items-center cursor-pointer transition"
              >
                <FileSpreadsheet className="w-4 h-4 mr-1.5 text-emerald-600" /> Xuất Excel/CSV
              </button>
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-2 border-b border-slate-100">
                <span className="font-semibold text-slate-800">1. Doanh thu bán hàng & dịch vụ ghi nhận:</span>
                <span className="font-bold text-slate-900">{formatVND(pnl.grossRevenue || 0)}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 pl-4 text-xs text-slate-500">
                <span>Trừ: Giảm giá / Chiết khấu:</span>
                <span>- {formatVND(pnl.discounts || 0)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-200 bg-slate-50 px-3 rounded-xl font-bold">
                <span className="text-blue-900">Doanh thu thuần:</span>
                <span className="text-blue-900">{formatVND(pnl.netRevenue || 0)}</span>
              </div>

              <div className="flex justify-between py-2 border-b border-slate-100 pl-4">
                <span className="text-slate-700">2. Giá vốn hàng bán (máy & phụ kiện xuất bán):</span>
                <span className="font-semibold text-slate-800">{formatVND(pnl.cogs || 0)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 pl-4">
                <span className="text-slate-700">3. Chi phí trực tiếp dịch vụ (linh kiện sửa + công thợ ngoài):</span>
                <span className="font-semibold text-slate-800">{formatVND(pnl.serviceDirectCost || 0)}</span>
              </div>

              <div className="flex justify-between py-2.5 border-b-2 border-slate-200 bg-emerald-50 px-3 rounded-xl font-bold text-base">
                <span className="text-emerald-950">LÃI GỘP (Gross Profit):</span>
                <span className="text-emerald-700">{formatVND(pnl.grossProfit || 0)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-500 px-3 italic">
                <span>Tỷ suất lãi gộp (Lãi gộp / Doanh thu thuần):</span>
                <span className="font-bold text-slate-700">{pnl.grossMarginPercent || '0.00%'}</span>
              </div>

              <div className="flex justify-between py-2 border-b border-slate-100 pl-4">
                <span className="text-slate-700">4. Chi phí bảo hành trong kỳ (linh kiện BH miễn phí):</span>
                <span className="font-semibold text-red-600">{formatVND(pnl.warrantyCost || 0)}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-100 pl-4">
                <span className="text-slate-700">5. Chi phí hoạt động chung (mặt bằng, điện nước, vật tư):</span>
                <span className="font-semibold text-red-600">{formatVND(pnl.operatingExpenses || 0)}</span>
              </div>

              <div className="flex justify-between py-3 bg-slate-900 text-white px-4 rounded-xl font-bold text-base mt-4 shadow-sm">
                <span>LỢI NHUẬN QUẢN TRỊ TRƯỚC THUẾ:</span>
                <span className="text-emerald-400 font-mono text-lg">{formatVND(pnl.managerialNetProfit || 0)}</span>
              </div>
            </div>
          </div>

          {/* Right Insights Column */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
              <h4 className="font-bold text-slate-900 text-sm">Chỉ Số Hiệu Quả Kinh Doanh</h4>
              <div className="space-y-3 pt-1 text-xs">
                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 font-medium">Biên Lãi Gộp (Gross Margin)</span>
                  <div className="text-lg font-bold text-emerald-600">{pnl.grossMarginPercent || '0.00%'}</div>
                  <p className="text-[11px] text-slate-400">Tỷ lệ lãi gộp trên doanh thu thuần</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 font-medium">Tỷ Suất Chi Phí Bảo Hành</span>
                  <div className="text-lg font-bold text-slate-700">
                    {pnl.netRevenue > 0 ? ((pnl.warrantyCost / pnl.netRevenue) * 100).toFixed(1) + '%' : '0.0%'}
                  </div>
                  <p className="text-[11px] text-slate-400">Kiểm soát trong ngưỡng an toàn &lt; 3%</p>
                </div>
                <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                  <span className="text-slate-500 font-medium">Chuẩn Đối Soát Kế Toán</span>
                  <div className="text-xs font-semibold text-slate-800">Doanh thu ghi nhận khi giao máy</div>
                  <p className="text-[11px] text-slate-400">Đơn cọc không tính vào doanh thu</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* NXT Report Tab */}
      {activeSubTab === 'NXT' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              1. Báo Cáo Nhập Xuất Tồn Linh Kiện & Phụ Kiện (Phương pháp BQGQ)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-bold uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Mã hàng</th>
                    <th className="py-2.5 px-3">Tên sản phẩm</th>
                    <th className="py-2.5 px-3 text-right">Tồn đầu</th>
                    <th className="py-2.5 px-3 text-right">Nhập trong kỳ</th>
                    <th className="py-2.5 px-3 text-right">Xuất bán / Sửa</th>
                    <th className="py-2.5 px-3 text-right">Tồn cuối kỳ</th>
                    <th className="py-2.5 px-3 text-right">Giá trị tồn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {nxtData.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-slate-400 font-medium">
                        Chưa có dữ liệu nhập xuất tồn linh kiện.
                      </td>
                    </tr>
                  ) : nxtData.items.map((it: any, idx: number) => (
                    <tr key={it.itemId ?? it.item_id ?? idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-700">{it.itemCode ?? it.item_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{it.itemName ?? it.name}</td>
                      <td className="py-2.5 px-3 text-right">{it.openingQty ?? it.opening_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-blue-600 font-bold">+{it.inQty ?? it.in_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-red-600 font-bold">-{it.outQty ?? it.out_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900">{it.closingQty ?? it.closing_qty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        {formatVND(it.closingCost ?? it.closing_value ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={nxtItemsMeta.page}
              totalPages={nxtItemsMeta.totalPages}
              total={nxtItemsMeta.total}
              pageSize={10}
              currentCount={nxtData.items.length}
              onPageChange={setNxtItemsPage}
            />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-4 bg-slate-50 border-b border-slate-200 font-bold text-sm text-slate-800">
              2. Báo Cáo Tồn Kho Máy Điện Thoại (Theo Từng Serial / IMEI)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 font-bold uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Mã máy</th>
                    <th className="py-2.5 px-3">Dòng máy</th>
                    <th className="py-2.5 px-3">IMEI</th>
                    <th className="py-2.5 px-3 text-right">Tồn đầu</th>
                    <th className="py-2.5 px-3 text-right">Nhập</th>
                    <th className="py-2.5 px-3 text-right">Xuất</th>
                    <th className="py-2.5 px-3 text-right">Tồn cuối / Giá vốn</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {nxtData.devices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-slate-400 font-medium">
                        Chưa có dữ liệu nhập xuất tồn thiết bị.
                      </td>
                    </tr>
                  ) : nxtData.devices.map((d: any, idx: number) => (
                    <tr key={d.deviceId ?? d.device_id ?? idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-bold text-blue-700">{d.deviceCode ?? d.device_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800">{d.deviceName ?? `${d.brand || ''} ${d.model_name || ''}`.trim()}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{d.imei || d.imei1 || '-'}</td>
                      <td className="py-2.5 px-3 text-right">{d.openingQty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-blue-600 font-bold">+{d.inQty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right text-red-600 font-bold">-{d.outQty ?? 0}</td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                        {d.closingQty ?? 0} ({formatVND(d.closingCost ?? d.cost_price ?? 0)})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={nxtDevicesMeta.page}
              totalPages={nxtDevicesMeta.totalPages}
              total={nxtDevicesMeta.total}
              pageSize={10}
              currentCount={nxtData.devices.length}
              onPageChange={setNxtDevicesPage}
            />
          </div>
        </div>
      )}

      {/* Cash Fund Tab */}
      {activeSubTab === 'CASH' && (
        <div className="space-y-6 w-full">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {accounts.map((acc) => (
              <div key={acc.id} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-2xs">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
                  <span>{acc.account_name}</span>
                  <Wallet className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">
                  {formatVND(acc.calculated_balance ?? acc.current_balance ?? 0)}
                </div>
                <span className="text-[11px] bg-slate-100 px-2.5 py-0.5 rounded-full text-slate-600 mt-2 inline-block font-mono font-medium">
                  {acc.account_code}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form onSubmit={handleTransferFunds} className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
              <h4 className="font-bold text-slate-900 text-sm flex items-center">
                <ArrowDownUp className="w-4 h-4 mr-1.5 text-blue-600" />
                Chuyển Tiền Giữa Các Quỹ Nội Bộ
              </h4>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Từ quỹ nguồn</label>
                  <select
                    value={fromAccountId}
                    onChange={(e) => setFromAccountId(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_name} ({formatVND(a.calculated_balance ?? a.current_balance ?? 0)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-600 mb-1">Sang quỹ nhận</label>
                  <select
                    value={toAccountId}
                    onChange={(e) => setToAccountId(Number(e.target.value))}
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.account_name} ({formatVND(a.calculated_balance ?? a.current_balance ?? 0)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1 text-xs">Số tiền chuyển (VNĐ)</label>
                <input
                  type="number"
                  step={100000}
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="0"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1 text-xs">Ghi chú giao dịch</label>
                <input
                  type="text"
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  placeholder="Nhập ghi chú chuyển quỹ..."
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-full text-xs cursor-pointer transition active:scale-95 shadow-xs"
              >
                Xác Nhận Chuyển Quỹ (Không ảnh hưởng P&L)
              </button>
            </form>

            {/* Recent transactions (10 per page from backend) */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-2xs flex flex-col justify-between">
              <div className="p-4 bg-slate-50/80 border-b border-slate-100 font-bold text-xs text-slate-700 flex items-center justify-between">
                <span>Nhật ký giao dịch thu chi gần nhất</span>
                <span className="text-[11px] font-normal text-slate-400">Giao dịch đối soát</span>
              </div>
              <div className="divide-y divide-slate-100 text-xs">
                {transactions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 font-medium">
                    Chưa có dữ liệu giao dịch thu chi.
                  </div>
                ) : transactions.map((t) => {
                  const isOut =
                    t.direction === 'OUT' ||
                    (typeof t.tx_type === 'string' && t.tx_type.startsWith('OUT_')) ||
                    Number(t.amount) < 0;
                  return (
                    <div key={t.id} className="p-3.5 flex items-center justify-between hover:bg-slate-50/50 transition">
                      <div>
                        <span className="font-bold text-slate-800">{t.tx_type}</span>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {t.description || t.notes || t.account_name || '-'}
                        </p>
                      </div>
                      <span className={`font-bold font-mono text-sm ${isOut ? 'text-red-600' : 'text-emerald-600'}`}>
                        {isOut ? '-' : '+'}{formatVND(Math.abs(Number(t.amount || 0)))}
                      </span>
                    </div>
                  );
                })}
              </div>
              <PaginationBar
                page={txMeta.page}
                totalPages={txMeta.totalPages}
                total={txMeta.total}
                pageSize={10}
                currentCount={transactions.length}
                onPageChange={setTxPage}
              />
            </div>
          </div>
        </div>
      )}

      {/* Debt Management Tab */}
      {activeSubTab === 'DEBT' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Theo Dõi Sổ Nợ Phải Thu & Phải Trả</h3>
              <p className="text-xs text-slate-500">Phân biệt rõ nợ khách mua (phải thu) vs nợ NCC/thợ ngoài (phải trả)</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 font-bold uppercase">
                <tr>
                  <th className="py-2.5 px-3">Đối tác</th>
                  <th className="py-2.5 px-3">Loại đối tác</th>
                  <th className="py-2.5 px-3">SĐT</th>
                  <th className="py-2.5 px-3 text-right">Phải thu (Khách nợ)</th>
                  <th className="py-2.5 px-3 text-right">Phải trả (Nợ NCC/Thợ)</th>
                  <th className="py-2.5 px-3 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {debts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-slate-400 font-medium">
                      Chưa có dữ liệu công nợ phải thu / phải trả.
                    </td>
                  </tr>
                ) : debts.map((d: any) => (
                  <tr key={d.id || d.partner_id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-bold text-slate-800">{d.partner_name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{d.role}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{d.phone || '-'}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                      {d.receivable_amount > 0 ? formatVND(d.receivable_amount) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-red-600">
                      {d.payable_amount > 0 ? formatVND(d.payable_amount) : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {(d.receivable_amount > 0 || d.payable_amount > 0) && (
                        <button
                          onClick={() => {
                            setCollectDebtId(d.id ?? null);
                            setCollectPartnerId(d.partner_id);
                            const isPayable = d.debt_type === 'PAYABLE' || Number(d.payable_amount) > 0;
                            setCollectDebtType(isPayable ? 'PAYABLE' : 'RECEIVABLE');
                            setCollectAmount(isPayable ? d.payable_amount : d.receivable_amount);
                            setShowCollectModal(true);
                          }}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold cursor-pointer"
                        >
                          {d.debt_type === 'PAYABLE' || Number(d.payable_amount) > 0 ? 'Trả Nợ' : 'Thu Nợ'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={debtsMeta.page}
            totalPages={debtsMeta.totalPages}
            total={debtsMeta.total}
            pageSize={10}
            currentCount={debts.length}
            onPageChange={setDebtsPage}
          />
        </div>
      )}

      {/* Month Closing Tab */}
      {activeSubTab === 'LOCK' && (
        <div className="space-y-4 w-full">
          <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-2xs space-y-4">
            <h3 className="font-bold text-slate-900 text-base">Danh Sách Kỳ Kế Toán & Trạng Thái Khóa Sổ</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Khóa kỳ tháng sẽ lưu lại snapshot toàn bộ báo cáo và <strong>chặn hoàn toàn</strong> việc thêm, sửa hoặc xóa giao dịch trong kỳ đã khóa (TH30, KT28, NT21).
            </p>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {periods.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400 font-medium">
                  Chưa có dữ liệu kỳ kế toán đã khóa.
                </div>
              ) : periods.map((p: any) => (
                <div key={p.id} className="p-4 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-900 text-sm">Kỳ: {p.period_name}</span>
                    <p className="text-xs text-slate-500">
                      {p.start_date} đến {p.end_date}
                    </p>
                    {p.locked_at && (
                      <p className="text-[11px] text-slate-400">Khóa lúc: {p.locked_at}</p>
                    )}
                  </div>
                  <div className="flex items-center space-x-2">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${p.status === 'LOCKED' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                        }`}
                    >
                      {p.status === 'LOCKED' ? 'ĐÃ KHÓA' : 'ĐANG MỞ'}
                    </span>
                    {p.status === 'OPEN' ? (
                      <button
                        onClick={() => handleLockPeriod(p)}
                        className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer flex items-center"
                      >
                        <Lock className="w-3.5 h-3.5 mr-1" /> Khóa Kỳ
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setReopenPeriodId(p.id);
                          setShowReopenModal(true);
                        }}
                        className="px-3 py-1 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs cursor-pointer flex items-center"
                      >
                        <Unlock className="w-3.5 h-3.5 mr-1" /> Mở Lại
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <PaginationBar
              page={periodsMeta.page}
              totalPages={periodsMeta.totalPages}
              total={periodsMeta.total}
              pageSize={10}
              currentCount={periods.length}
              className="rounded-xl border border-slate-200"
              onPageChange={setPeriodsPage}
            />
          </div>

          {/* Reopen Modal */}
          {showReopenModal && (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
                <h4 className="font-bold text-base text-slate-900">Yêu Cầu Mở Lại Kỳ Đã Khóa</h4>
                <p className="text-xs text-slate-500">
                  Hệ thống bắt buộc ghi nhận lý do mở lại vào nhật ký kiểm tra (Audit Log).
                </p>
                <div>
                  <label className="block text-xs font-bold uppercase text-slate-600 mb-1">Lý do mở lại kỳ</label>
                  <textarea
                    rows={3}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Nhập lý do chi tiết (tối thiểu 5 ký tự)..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div className="flex justify-end space-x-2">
                  <button
                    onClick={() => setShowReopenModal(false)}
                    className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    onClick={handleReopenPeriod}
                    className="px-4 py-2 bg-amber-600 text-white rounded-lg text-xs font-bold cursor-pointer"
                  >
                    Xác Nhận Mở Lại
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal: Thu / Trả Nợ */}
      {showCollectModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h4 className="font-bold text-base text-slate-900">
              {collectDebtType === 'RECEIVABLE' ? 'Thu Tiền Công Nợ Khách Hàng' : 'Chi Trả Tiền Nợ Nhà Cung Cấp'}
            </h4>
            <form onSubmit={handleCollectDebt} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Số tiền thanh toán (VNĐ)</label>
                <input
                  type="number"
                  step={100000}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value === '' ? '' : Number(e.target.value))}
                  onFocus={(e) => e.target.select()}
                  placeholder="0"
                  className="w-full p-2.5 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {collectDebtType === 'RECEIVABLE' ? 'Thu vào quỹ' : 'Chi trả từ quỹ'}
                </label>
                <select
                  value={collectAccountId}
                  onChange={(e) => setCollectAccountId(Number(e.target.value))}
                  className="w-full p-2.5 border border-slate-200 rounded-xl bg-white"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end space-x-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowCollectModal(false)}
                  className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg font-bold"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg font-bold shadow-xs cursor-pointer"
                >
                  Xác Nhận Thanh Toán
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
