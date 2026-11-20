import React, { useState } from 'react';
import {
  Users,
  Activity,
  DollarSign,
  QrCode,
  TrendingUp,
  ArrowDownRight,
  ShoppingCart,
  Wrench,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react';

interface DashboardPageProps {
  onNavigate?: (screenId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const [selectedTimeRange, setSelectedTimeRange] = useState<'24h' | '7d' | '30d'>('24h');

  // Apple Store inspired quick category links
  const quickActions = [
    { id: 'sales', label: 'Bán điện thoại', desc: 'Xuất kho & kích hoạt bảo hành', icon: ShoppingCart, color: 'from-blue-500 to-indigo-600' },
    { id: 'repairs', label: 'Tiếp nhận sửa chữa', desc: 'Lập phiếu, báo giá & điều phối', icon: Wrench, color: 'from-emerald-500 to-teal-600' },
    { id: 'warranties', label: 'Xử lý bảo hành', desc: 'Theo dõi quyền lợi & đổi linh kiện', icon: ShieldCheck, color: 'from-amber-500 to-orange-600' },
    { id: 'qr-studio', label: 'QR Studio', desc: 'Tạo mã tra cứu & quản lý tem máy', icon: QrCode, color: 'from-purple-500 to-pink-600' },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Top Welcome & Apple Store Inspired Store Operations Quick Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-1">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
            Overview
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-normal">
            Toàn cảnh hiệu năng hệ thống, lưu lượng API và hoạt động giao dịch tại quầy.
          </p>
        </div>

        {/* Time Filter Pills */}
        <div className="flex items-center space-x-1.5 p-1 bg-white border border-slate-200/80 rounded-full shadow-2xs self-start md:self-auto">
          {(['24h', '7d', '30d'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setSelectedTimeRange(r)}
              className={`px-3 py-1 text-xs font-semibold rounded-full transition-all cursor-pointer ${
                selectedTimeRange === r
                  ? 'bg-slate-900 text-white shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              {r.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {/* 4 Apple-style Stat KPI Cards (from Screenshot) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
        {/* Card 1: Active Users */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Active Users</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">148,290</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-blue-600 flex items-center">
              <TrendingUp className="w-3.5 h-3.5 mr-1" /> +12.4%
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

        {/* Card 2: System Uptime */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">System Uptime</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">99.98%</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-slate-500 flex items-center">
              Stable
            </span>
            <svg className="w-20 h-6 stroke-slate-400 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 15 L 30 15 L 45 12 L 60 17 L 75 14 L 100 15"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 3: Monthly Cost */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Monthly Cost</span>
            <DollarSign className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">$38,450</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-slate-500 flex items-center">
              <ArrowDownRight className="w-3.5 h-3.5 mr-0.5 text-slate-400" /> -4.2%
            </span>
            <svg className="w-20 h-6 stroke-slate-400 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 8 C 30 10, 60 20, 100 22"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 4: QR Verifications */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">QR Verifications</span>
            <QrCode className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">2.4M</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-blue-600 flex items-center">
              <TrendingUp className="w-3.5 h-3.5 mr-1" /> +18.7%
            </span>
            <svg className="w-20 h-6 stroke-blue-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 24 C 25 22, 50 16, 70 8 C 85 2, 95 14, 100 4"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* Middle Row: Performance & API Traffic (Left) + Resource Allocation (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left (2 cols): Performance & API Traffic Wave Chart */}
        <div className="lg:col-span-2 apple-card p-6 bg-white">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Performance & API Traffic
            </h2>
            <div className="flex items-center space-x-3 text-xs text-slate-500">
              <span className="flex items-center">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 mr-1.5"></span> Direct Tra cứu
              </span>
              <span className="flex items-center">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-300 mr-1.5"></span> Admin API
              </span>
            </div>
          </div>

          {/* Smooth Multi-Wave Gradient Chart (matching Image 5) */}
          <div className="relative h-60 w-full pt-4">
            <svg className="w-full h-full overflow-visible" viewBox="0 0 700 200" preserveAspectRatio="none">
              <defs>
                <linearGradient id="waveGradientBlue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.35" />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="waveGradientGray" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#cbd5e1" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              <line x1="0" y1="50" x2="700" y2="50" stroke="#f1f5f9" strokeWidth="1" />
              <line x1="0" y1="100" x2="700" y2="100" stroke="#f1f5f9" strokeWidth="1" />
              <line x1="0" y1="150" x2="700" y2="150" stroke="#f1f5f9" strokeWidth="1" />

              {/* Background Wave (Gray/Silver) */}
              <path
                d="M 0 160 Q 120 180 200 130 T 400 140 T 550 90 T 700 120 L 700 200 L 0 200 Z"
                fill="url(#waveGradientGray)"
              />
              <path
                d="M 0 160 Q 120 180 200 130 T 400 140 T 550 90 T 700 120"
                fill="none"
                stroke="#94a3b8"
                strokeWidth="2"
              />

              {/* Foreground Wave (Vibrant Blue - Image 5 exact shape) */}
              <path
                d="M 0 170 Q 100 160 170 120 T 320 80 T 450 140 T 580 160 T 700 70 L 700 200 L 0 200 Z"
                fill="url(#waveGradientBlue)"
              />
              <path
                d="M 0 170 Q 100 160 170 120 T 320 80 T 450 140 T 580 160 T 700 70"
                fill="none"
                stroke="#0071e3"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>

            {/* Time Markers */}
            <div className="flex justify-between text-[11px] text-slate-400 font-medium pt-3 border-t border-slate-100">
              <span>08:00</span>
              <span>10:00</span>
              <span>12:00</span>
              <span>14:00</span>
              <span>16:00</span>
              <span>18:00</span>
              <span>20:00</span>
            </div>
          </div>
        </div>

        {/* Right (1 col): Resource Allocation Donut Chart */}
        <div className="apple-card p-6 bg-white flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight mb-1">
              Resource Allocation
            </h2>
            <p className="text-xs text-slate-400">Database storage & memory utilization</p>
          </div>

          {/* Donut Visual with 78% Storage & 64% Memory in center */}
          <div className="relative my-6 flex items-center justify-center">
            <svg className="w-48 h-48 -rotate-90" viewBox="0 0 140 140">
              {/* Outer Ring Background (Storage) */}
              <circle cx="70" cy="70" r="54" stroke="#f1f5f9" strokeWidth="12" fill="none" />
              {/* Outer Ring Active (78% Storage) */}
              <circle
                cx="70"
                cy="70"
                r="54"
                stroke="#0071e3"
                strokeWidth="12"
                strokeDasharray="339.29"
                strokeDashoffset={339.29 * (1 - 0.78)}
                strokeLinecap="round"
                fill="none"
              />

              {/* Inner Ring Background (Memory) */}
              <circle cx="70" cy="70" r="40" stroke="#f1f5f9" strokeWidth="10" fill="none" />
              {/* Inner Ring Active (64% Memory) */}
              <circle
                cx="70"
                cy="70"
                r="40"
                stroke="#38bdf8"
                strokeWidth="10"
                strokeDasharray="251.32"
                strokeDashoffset={251.32 * (1 - 0.64)}
                strokeLinecap="round"
                fill="none"
              />
            </svg>

            {/* Centered Metrics Text (Exact from Image 5) */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
              <span className="text-base font-bold text-slate-900 leading-tight">78%</span>
              <span className="text-[10px] text-slate-400 font-medium">Storage</span>
              <span className="text-sm font-bold text-slate-700 leading-tight mt-1">64%</span>
              <span className="text-[10px] text-slate-400 font-medium">Memory</span>
            </div>
          </div>

          {/* Legend Items */}
          <div className="space-y-2 pt-2 border-t border-slate-50">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0071e3] mr-2"></span> NVMe Storage (SQLite)
              </span>
              <span className="font-semibold text-slate-900">78% (12.4 GB)</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center text-slate-600">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 mr-2"></span> Process RAM
              </span>
              <span className="font-semibold text-slate-900">64% (2.1 GB)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Apple Store Style Quick Operation Showcase Ribbon */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Nghiệp Vụ Cửa Hàng Nhanh
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {quickActions.map((action) => {
            const Icon = action.icon;
            return (
              <div
                key={action.id}
                onClick={() => onNavigate && onNavigate(action.id)}
                className="apple-card p-5 bg-white cursor-pointer group flex items-start justify-between hover:border-slate-300"
              >
                <div className="space-y-1">
                  <div className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${action.color} text-white flex items-center justify-center shadow-xs group-hover:scale-105 transition-transform`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 pt-2">{action.label}</h3>
                  <p className="text-xs text-slate-500 font-normal">{action.desc}</p>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-700 group-hover:translate-x-0.5 transition-all mt-1" />
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Card: Recent Activity (Exact replica from Image 5) */}
      <div className="apple-card p-6 bg-white overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Recent Activity
          </h2>
          <button
            onClick={() => onNavigate && onNavigate('workflows')}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
          >
            View All Events →
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3 font-semibold">Timestamp</th>
                <th className="pb-3 font-semibold">Event</th>
                <th className="pb-3 font-semibold">Source</th>
                <th className="pb-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {/* Row 1 */}
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3.5 text-slate-500 font-medium">12:38 PM</td>
                <td className="py-3.5 font-semibold text-slate-900">Configure Routing API</td>
                <td className="py-3.5 text-slate-500">TKC tech.com</td>
                <td className="py-3.5 text-right">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
                    Success
                  </span>
                </td>
              </tr>

              {/* Row 2 */}
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3.5 text-slate-500 font-medium">12:38 PM</td>
                <td className="py-3.5 font-semibold text-slate-900">Backup Sync completed</td>
                <td className="py-3.5 text-slate-500">Infrastructure</td>
                <td className="py-3.5 text-right">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200/60 shadow-2xs">
                    In Progress
                  </span>
                </td>
              </tr>

              {/* Row 3 */}
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3.5 text-slate-500 font-medium">12:30 PM</td>
                <td className="py-3.5 font-semibold text-slate-900">Refresh API Gateway</td>
                <td className="py-3.5 text-slate-500">Privacy & API</td>
                <td className="py-3.5 text-right">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200/80 shadow-2xs">
                    Archived
                  </span>
                </td>
              </tr>

              {/* Row 4 */}
              <tr className="hover:bg-slate-50/70 transition-colors">
                <td className="py-3.5 text-slate-500 font-medium">12:30 PM</td>
                <td className="py-3.5 font-semibold text-slate-900">Optimization Task</td>
                <td className="py-3.5 text-slate-500">Backup & Recovery</td>
                <td className="py-3.5 text-right">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
                    Success
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
