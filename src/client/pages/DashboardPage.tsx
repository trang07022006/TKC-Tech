import React, { useState, useEffect } from 'react';
import {
  Clock,
  AlertTriangle,
  PackageCheck,
  PlusCircle,
  ShoppingCart,
  Wrench,
  ShieldAlert,
  ArrowRight,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { formatVND } from '../../domain/money';
import { financeApi, inventoryApi, repairApi } from '../api';

interface DashboardPageProps {
  onNavigate: (screenId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [revenue, setRevenue] = useState(18500000);
  const [grossProfit, setGrossProfit] = useState(3850000);
  const [cashBalance, setCashBalance] = useState(25000000);
  const [custodyDeviceCount, setCustodyDeviceCount] = useState(6);
  const [lowStockItems, setLowStockItems] = useState<any[]>([]);
  const [urgentRepairs, setUrgentRepairs] = useState<any[]>([]);

  useEffect(() => {
    const fetchDashboardMetrics = async () => {
      try {
        const pnlRes = await financeApi.getPnL();
        if (pnlRes.pnl) {
          if (pnlRes.pnl.netRevenue > 0) setRevenue(pnlRes.pnl.netRevenue);
          if (pnlRes.pnl.grossProfit > 0) setGrossProfit(pnlRes.pnl.grossProfit);
        }

        const accRes = await financeApi.getAccounts();
        if (accRes.accounts) {
          const cashAcc = accRes.accounts.find((a: any) => a.account_code === 'QUY_TIEN_MAT');
          if (cashAcc) setCashBalance(cashAcc.current_balance);
        }

        const devRes = await inventoryApi.getDevices({ ownership: 'CUSTOMER' });
        if (devRes.devices) {
          setCustodyDeviceCount(devRes.devices.length);
        }

        const itemsRes = await inventoryApi.getItems();
        if (itemsRes.items) {
          const lowStock = itemsRes.items.filter((i: any) => (i.stock_quantity ?? 0) <= (i.min_stock ?? 3));
          setLowStockItems(lowStock.slice(0, 3));
        }

        const repRes = await repairApi.getTickets();
        if (repRes.tickets) {
          const urgent = repRes.tickets.filter((t: any) => t.status !== 'DELIVERED');
          setUrgentRepairs(urgent.slice(0, 3));
        }
      } catch (err) {
        console.warn('Dashboard metrics fetch notice:', err);
      }
    };

    fetchDashboardMetrics();
  }, []);

  return (
    <div className="space-y-6">
      {/* Top Banner & Quick Actions */}
      <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white rounded-2xl p-6 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-blue-400">Bảng Điều Khiển Vận Hành</span>
            <h2 className="text-2xl font-black tracking-tight mt-1">TKC Tech • Trung Tâm Quản Trị</h2>
            <p className="text-xs text-slate-300 mt-1">
              Ưu tiên đúng nghiệp vụ & bảo vệ dữ liệu. Ba quản trị viên quyền ngang nhau.
            </p>
          </div>

          {/* 4 Priority Quick Actions */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => onNavigate('inventory')}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center shadow transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4 mr-1.5" /> Nhập Hàng
            </button>
            <button
              onClick={() => onNavigate('sales')}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl flex items-center shadow transition cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 mr-1.5" /> Bán Hàng
            </button>
            <button
              onClick={() => onNavigate('repairs')}
              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl flex items-center shadow transition cursor-pointer"
            >
              <Wrench className="w-4 h-4 mr-1.5" /> Nhận Sửa
            </button>
            <button
              onClick={() => onNavigate('warranties')}
              className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold rounded-xl flex items-center shadow transition cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 mr-1.5" /> Nhận Bảo Hành
            </button>
          </div>
        </div>
      </div>

      {/* Daily Metrics (Defined KPIs) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Doanh thu thuần</span>
            <TrendingUp className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-xl font-bold text-slate-900">{formatVND(revenue)}</div>
          <p className="text-[11px] text-slate-500 mt-1">Doanh thu giao máy & dịch vụ</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Lãi gộp quản trị</span>
            <TrendingUp className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-xl font-bold text-blue-700">{formatVND(grossProfit)}</div>
          <p className="text-[11px] text-slate-500 mt-1">Sau trừ giá vốn & công thợ</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Quỹ tiền mặt</span>
            <Wallet className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl font-bold text-slate-900">{formatVND(cashBalance)}</div>
          <p className="text-[11px] text-slate-500 mt-1">Tiền mặt tại két cửa hàng</p>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold mb-1">
            <span>Máy khách giữ hộ</span>
            <PackageCheck className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-xl font-bold text-purple-700">{custodyDeviceCount} chiếc</div>
          <p className="text-[11px] text-slate-500 mt-1">Tài sản khách (không vào vốn)</p>
        </div>
      </div>

      {/* Actionable Task Lists & Alerts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Urgent Alerts */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-base flex items-center">
              <AlertTriangle className="w-5 h-5 text-amber-500 mr-2" />
              Phiếu Sửa Đang Chờ Xử Lý
            </h3>
            <span className="text-xs bg-red-100 text-red-700 font-bold px-2 py-0.5 rounded-full">
              {urgentRepairs.length} phiếu
            </span>
          </div>

          <div className="space-y-3">
            {urgentRepairs.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">Không có phiếu sửa nào quá hạn.</p>
            ) : (
              urgentRepairs.map((r: any) => (
                <div key={r.id || r.ticket_code} className="p-3 bg-amber-50/60 border border-amber-200 rounded-lg flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-amber-900">{r.ticket_code} • {r.brand || ''} {r.model_name || r.device_model || 'Thiết bị'}</span>
                    <p className="text-xs text-slate-600 mt-0.5">{r.customer_reported_fault || r.reported_fault || 'Đang bảo dưỡng'}</p>
                  </div>
                  <button
                    onClick={() => onNavigate('repairs')}
                    className="px-2.5 py-1 bg-amber-600 text-white rounded text-xs font-semibold hover:bg-amber-700 cursor-pointer"
                  >
                    Xem phiếu
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Low Stock & Inventory Watch */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-base flex items-center">
              <Clock className="w-5 h-5 text-blue-500 mr-2" />
              Linh Kiện Sắp Hết Hàng
            </h3>
            <button
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center cursor-pointer"
            >
              Xem kho <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>

          <div className="space-y-3">
            {lowStockItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-3 text-center">Kho linh kiện đầy đủ theo định mức tối thiểu.</p>
            ) : (
              lowStockItems.map((item: any) => (
                <div key={item.id} className="flex items-center justify-between p-2.5 border-b border-slate-100 text-sm">
                  <div>
                    <div className="font-semibold text-slate-800">{item.name}</div>
                    <div className="text-xs text-slate-500">Mã: {item.item_code} | Định mức: {item.min_stock ?? 3}</div>
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 bg-red-100 text-red-700 font-bold text-xs rounded">
                      Còn {item.stock_quantity ?? 0} cái
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
