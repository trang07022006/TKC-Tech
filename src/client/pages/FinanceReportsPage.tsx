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
} from 'lucide-react';
import { formatVND } from '../../domain/money';
import { financeApi } from '../api';

export const FinanceReportsPage: React.FC = () => {
  const [activeSubTab, setActiveSubTab] = useState<'PNL' | 'NXT' | 'CASH' | 'DEBT' | 'LOCK'>('PNL');
  const [, setLoading] = useState(false);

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
  const [transferAmount, setTransferAmount] = useState<number>(5000000);
  const [transferNotes, setTransferNotes] = useState('Chuyển tiền mặt từ két nộp vào ngân hàng');

  // Debts State
  const [debts, setDebts] = useState<any[]>([]);
  const [collectPartnerId, setCollectPartnerId] = useState<number | null>(null);
  const [collectAmount, setCollectAmount] = useState<number>(1000000);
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

  const loadData = async () => {
    setLoading(true);
    try {
      const pnlRes = await financeApi.getPnL();
      if (pnlRes.pnl) {
        setPnl(pnlRes.pnl);
      }

      const accRes = await financeApi.getAccounts();
      if (accRes.accounts) {
        setAccounts(accRes.accounts);
        if (accRes.accounts.length >= 2) {
          setFromAccountId(accRes.accounts[0].id);
          setToAccountId(accRes.accounts[1].id);
        }
      }

      const txRes = await financeApi.getTransactions(20);
      if (txRes.transactions) setTransactions(txRes.transactions);

      const debtsRes = await financeApi.getDebts();
      if (debtsRes.debts) setDebts(debtsRes.debts);

      const nxtRes = await financeApi.getNXT();
      if (nxtRes.nxt) setNxtData(nxtRes.nxt);

      const periodRes = await financeApi.getPeriods();
      if (periodRes.periods) setPeriods(periodRes.periods);
    } catch (err: any) {
      console.warn('API finance fetch error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTransferFunds = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      if (fromAccountId === toAccountId) throw new Error('Tài khoản nguồn và đích phải khác nhau.');
      await financeApi.transferFunds({
        from_account_id: fromAccountId,
        to_account_id: toAccountId,
        amount: transferAmount,
        notes: transferNotes,
      });

      setSuccessMsg(`Đã chuyển ${formatVND(transferAmount)} giữa 2 tài khoản quỹ thành công (Không ảnh hưởng P&L).`);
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
      await financeApi.collectDebt({
        partner_id: collectPartnerId,
        amount: collectAmount,
        debt_type: collectDebtType,
        account_id: collectAccountId,
        notes: 'Thanh toán công nợ tại quầy',
      });

      setShowCollectModal(false);
      setSuccessMsg(`Đã ghi nhận thanh toán công nợ ${formatVND(collectAmount)} thành công!`);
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
            <BarChart3 className="w-6 h-6 mr-2 text-blue-600" />
            Thu Chi, Công Nợ & Báo Cáo Tháng
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Phân loại dòng tiền chặt chẽ; P&L tính đúng chi phí dịch vụ/bảo hành; quy trình chốt khóa kỳ tháng
          </p>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
          <button
            onClick={() => setActiveSubTab('PNL')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeSubTab === 'PNL' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kết Quả Kinh Doanh (P&L)
          </button>
          <button
            onClick={() => setActiveSubTab('NXT')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeSubTab === 'NXT' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nhập Xuất Tồn ({nxtData.items.length + nxtData.devices.length})
          </button>
          <button
            onClick={() => setActiveSubTab('CASH')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeSubTab === 'CASH' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sổ Quỹ & Chuyển Tiền
          </button>
          <button
            onClick={() => setActiveSubTab('DEBT')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeSubTab === 'DEBT' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Công Nợ ({debts.length})
          </button>
          <button
            onClick={() => setActiveSubTab('LOCK')}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeSubTab === 'LOCK' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Khóa Kỳ Tháng
          </button>
        </div>
      </div>

      {/* P&L Report Tab */}
      {activeSubTab === 'PNL' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm max-w-3xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-bold text-slate-900 text-base">Báo Cáo Kết Quả Kinh Doanh Quản Trị</h3>
              <p className="text-xs text-slate-500">Kỳ báo cáo: Tháng 11/2026</p>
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
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold flex items-center cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 mr-1 text-emerald-600" /> Xuất Excel/CSV
            </button>
          </div>

          <div className="space-y-2 text-sm">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="font-semibold text-slate-800">1. Doanh thu bán hàng & dịch vụ ghi nhận:</span>
              <span className="font-bold text-slate-900">{formatVND(pnl.grossRevenue || 0)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 pl-4 text-xs text-slate-500">
              <span>Trừ: Giảm giá / Chiết khấu:</span>
              <span>- {formatVND(pnl.discounts || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-200 bg-slate-50 px-2 rounded font-bold">
              <span className="text-blue-900">Doanh thu thuần:</span>
              <span className="text-blue-900">{formatVND(pnl.netRevenue || 0)}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100 pl-4">
              <span className="text-slate-700">2. Giá vốn hàng bán (máy & phụ kiện xuất bán):</span>
              <span className="font-semibold text-slate-800">{formatVND(pnl.cogs || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 pl-4">
              <span className="text-slate-700">3. Chi phí trực tiếp dịch vụ (linh kiện sửa + công thợ ngoài):</span>
              <span className="font-semibold text-slate-800">{formatVND(pnl.serviceDirectCost || 0)}</span>
            </div>

            <div className="flex justify-between py-2 border-b-2 border-slate-300 bg-emerald-50 px-2 rounded font-bold text-base">
              <span className="text-emerald-950">LÃI GỘP (Gross Profit):</span>
              <span className="text-emerald-700">{formatVND(pnl.grossProfit || 0)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-500 px-2 italic">
              <span>Tỷ suất lãi gộp (Lãi gộp / Doanh thu thuần):</span>
              <span className="font-bold text-slate-700">{pnl.grossMarginPercent || '0.00%'}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100 pl-4">
              <span className="text-slate-700">4. Chi phí bảo hành trong kỳ (linh kiện BH miễn phí):</span>
              <span className="font-semibold text-red-600">{formatVND(pnl.warrantyCost || 0)}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-slate-100 pl-4">
              <span className="text-slate-700">5. Chi phí hoạt động chung (mặt bằng, điện nước, vật tư):</span>
              <span className="font-semibold text-red-600">{formatVND(pnl.operatingExpenses || 0)}</span>
            </div>

            <div className="flex justify-between py-2.5 bg-blue-900 text-white px-3 rounded-xl font-bold text-lg mt-4">
              <span>LỢI NHUẬN QUẢN TRỊ TRƯỚC THUẾ:</span>
              <span className="text-emerald-300">{formatVND(pnl.managerialNetProfit || 0)}</span>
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
                  {nxtData.items.map((it: any, idx: number) => (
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
                  {nxtData.devices.map((d: any, idx: number) => (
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
          </div>
        </div>
      )}

      {/* Cash Fund Tab */}
      {activeSubTab === 'CASH' && (
        <div className="space-y-4 max-w-2xl">
          <div className="grid grid-cols-2 gap-4">
            {accounts.map((acc) => (
              <div key={acc.id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
                  <span>{acc.account_name}</span>
                  <Wallet className="w-4 h-4 text-blue-500" />
                </div>
                <div className="text-2xl font-black text-slate-900">
                  {formatVND(acc.calculated_balance ?? acc.current_balance ?? 0)}
                </div>
                <span className="text-[11px] bg-slate-100 px-2 py-0.5 rounded text-slate-600 mt-2 inline-block font-mono">
                  {acc.account_code}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={handleTransferFunds} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
            <h4 className="font-bold text-slate-900 text-sm flex items-center">
              <ArrowDownUp className="w-4 h-4 mr-1.5 text-blue-600" />
              Chuyển Tiền Giữa Các Quỹ Nội Bộ
            </h4>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold uppercase text-slate-600 mb-1">Từ quỹ nguồn</label>
                <select
                  value={fromAccountId}
                  onChange={(e) => setFromAccountId(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.account_name} ({formatVND(a.calculated_balance ?? a.current_balance ?? 0)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold uppercase text-slate-600 mb-1">Sang quỹ nhận</label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(Number(e.target.value))}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg"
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
              <label className="block font-bold uppercase text-slate-600 mb-1 text-xs">Số tiền chuyển (VNĐ)</label>
              <input
                type="number"
                step={100000}
                value={transferAmount}
                onChange={(e) => setTransferAmount(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm font-bold"
              />
            </div>
            <div>
              <label className="block font-bold uppercase text-slate-600 mb-1 text-xs">Ghi chú giao dịch</label>
              <input
                type="text"
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-sm cursor-pointer transition"
            >
              Xác Nhận Chuyển Quỹ (Không ảnh hưởng P&L)
            </button>
          </form>

          {/* Recent transactions */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="p-3 bg-slate-50 border-b border-slate-200 font-bold text-xs text-slate-700">
              Nhật ký giao dịch thu chi gần nhất
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {transactions.slice(0, 5).map((t) => (
                <div key={t.id} className="p-3 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-slate-800">{t.tx_type}</span>
                    <p className="text-[11px] text-slate-500">{t.description || t.notes || '-'}</p>
                  </div>
                  <span className={`font-bold ${t.amount >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {formatVND(Math.abs(t.amount))}
                  </span>
                </div>
              ))}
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
                {debts.map((d: any) => (
                  <tr key={d.partner_id} className="hover:bg-slate-50">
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
                            setCollectPartnerId(d.partner_id);
                            setCollectDebtType(d.receivable_amount > 0 ? 'RECEIVABLE' : 'PAYABLE');
                            setCollectAmount(d.receivable_amount > 0 ? d.receivable_amount : d.payable_amount);
                            setShowCollectModal(true);
                          }}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded font-bold cursor-pointer"
                        >
                          {d.receivable_amount > 0 ? 'Thu Nợ' : 'Trả Nợ'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Month Closing Tab */}
      {activeSubTab === 'LOCK' && (
        <div className="space-y-4 max-w-2xl">
          <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4">
            <h3 className="font-bold text-slate-900 text-base">Danh Sách Kỳ Kế Toán & Trạng Thái Khóa Sổ</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Khóa kỳ tháng sẽ lưu lại snapshot toàn bộ báo cáo và <strong>chặn hoàn toàn</strong> việc thêm, sửa hoặc xóa giao dịch trong kỳ đã khóa (TH30, KT28, NT21).
            </p>

            <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
              {periods.map((p: any) => (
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
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        p.status === 'LOCKED' ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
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
                  onChange={(e) => setCollectAmount(Number(e.target.value))}
                  className="w-full p-2.5 border border-slate-200 rounded-xl font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Ghi nhận vào quỹ</label>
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
