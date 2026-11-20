import React, { useState } from 'react';
import {
  Cpu,
  HardDrive,
  Activity,
  DollarSign,
  Plus,
  RotateCcw,
  CheckCircle2,
  Database,
} from 'lucide-react';

export const InfrastructurePage: React.FC = () => {
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [snapshotSuccess, setSnapshotSuccess] = useState(false);

  const handleCreateSnapshot = () => {
    setSnapshotLoading(true);
    setTimeout(() => {
      setSnapshotLoading(false);
      setSnapshotSuccess(true);
      setTimeout(() => setSnapshotSuccess(false), 3000);
    }, 1200);
  };

  // Timeline entries from Image 2
  const backupTimeline = [
    { timestamp: '10:45 AM', name: 'prod_db_enc_01', type: 'Automated (Encrypted)', size: '12.4 GB', status: 'Verified' },
    { timestamp: '09:12 AM', name: 'storage_blob_secure', type: 'Manual (Encrypted)', size: '84.5 GB', status: 'Verified' },
    { timestamp: '06:00 AM', name: 'system_config_05', type: 'Automated', size: '142 MB', status: 'Verified' },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
          Infrastructure
        </h1>
        <p className="text-xs text-slate-500 mt-1">
          Giám sát tài nguyên máy chủ, cụm kết nối toàn cầu và tiến trình sao lưu bảo vệ dữ liệu.
        </p>
      </div>

      {/* Top 4 KPI Cards (Image 2 exact replica) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
        {/* Card 1: CPU Utilization */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">CPU Utilization</span>
            <Cpu className="w-4 h-4 text-blue-500" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">74.2%</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-blue-600 flex items-center">
              +2.4% last hour
            </span>
            <svg className="w-20 h-6 stroke-blue-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 24 C 20 22, 40 18, 60 12 C 75 16, 85 8, 100 6"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 2: Memory Usage */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Memory Usage</span>
            <HardDrive className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">68.5%</span>
          </div>
          <div className="space-y-1 mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-medium text-slate-500 block">87.7 GB / 128 GB</span>
            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div className="bg-[#0071e3] h-1.5 rounded-full" style={{ width: '68.5%' }}></div>
            </div>
          </div>
        </div>

        {/* Card 3: API Latency */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">API Latency</span>
            <Activity className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">42 ms</span>
          </div>
          <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-emerald-600 flex items-center">
              Optimal
            </span>
            <svg className="w-20 h-6 stroke-emerald-500 fill-none" viewBox="0 0 100 30">
              <path
                d="M0 16 Q 25 10 50 16 T 100 14"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* Card 4: Cost & Quota Limits */}
        <div className="apple-card p-5 bg-white">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-500">Cost & Quota Limits</span>
            <DollarSign className="w-4 h-4 text-slate-400" />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-2xl font-bold text-slate-900 tracking-tight">$42,150</span>
            <span className="text-xs text-slate-400 font-medium">/ $50,000</span>
          </div>
          <div className="space-y-1 mt-2 pt-2 border-t border-slate-50">
            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
              <div className="bg-[#0071e3] h-1.5 rounded-full" style={{ width: '84.3%' }}></div>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Card: Regional Infrastructure & Topology (Image 2 exact replica) */}
      <div className="apple-card p-6 bg-white overflow-hidden">
        <h2 className="text-base font-bold text-slate-900 tracking-tight mb-6">
          Regional Infrastructure & Topology
        </h2>

        {/* Tree Topology Diagram */}
        <div className="py-6 px-4 flex items-center justify-center">
          <div className="flex items-center space-x-12 max-w-2xl w-full justify-center relative">
            {/* Left Central Node: Global Gateway */}
            <div className="px-5 py-2.5 rounded-full bg-white border border-slate-300 shadow-sm text-xs font-bold text-slate-800 z-10">
              Global Gateway
            </div>

            {/* Connecting Tree SVG */}
            <div className="flex flex-col space-y-4">
              {/* Region 1: US-East */}
              <div className="flex items-center space-x-3">
                <div className="w-8 h-0.5 bg-slate-300"></div>
                <div className="flex items-center space-x-2 px-4 py-2 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs min-w-[170px] justify-between">
                  <span>US-East Region</span>
                  <span className="flex items-center text-[11px] text-emerald-600 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span> Active
                  </span>
                </div>
              </div>

              {/* Region 2: EU-West */}
              <div className="flex items-center space-x-3">
                <div className="w-8 h-0.5 bg-slate-300"></div>
                <div className="flex items-center space-x-2 px-4 py-2 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs min-w-[170px] justify-between">
                  <span>EU-West Region</span>
                  <span className="flex items-center text-[11px] text-emerald-600 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span> Active
                  </span>
                </div>
              </div>

              {/* Region 3: AP-South */}
              <div className="flex items-center space-x-3">
                <div className="w-8 h-0.5 bg-slate-300"></div>
                <div className="flex items-center space-x-2 px-4 py-2 rounded-full bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-800 shadow-2xs min-w-[170px] justify-between">
                  <span>AP-South Region</span>
                  <span className="flex items-center text-[11px] text-emerald-600 font-medium">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span> Active
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Card: Backup & Recovery Timeline (Image 2 exact replica) */}
      <div className="apple-card p-6 bg-white overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <h2 className="text-base font-bold text-slate-900 tracking-tight">
            Backup & Recovery Timeline
          </h2>

          <div className="flex items-center space-x-2.5">
            {/* + Create Snapshot Button */}
            <button
              type="button"
              onClick={handleCreateSnapshot}
              disabled={snapshotLoading}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full flex items-center gap-1.5 transition cursor-pointer shadow-2xs disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              {snapshotLoading ? 'Creating...' : 'Create Snapshot'}
            </button>

            {/* One-Click Restore Blue Pill Button */}
            <button
              type="button"
              onClick={() => alert('Mở bảng điều khiển phục hồi độc lập One-Click Restore')}
              className="px-4 py-1.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold rounded-full flex items-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> One-Click Restore
            </button>
          </div>
        </div>

        {snapshotSuccess && (
          <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200/80 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Đã tạo snapshot điểm-thời-gian thành công qua SQLite VACUUM INTO và mã hóa AES-256-GCM.
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                <th className="pb-3 font-semibold">Timestamp</th>
                <th className="pb-3 font-semibold">Backup / Snapshot</th>
                <th className="pb-3 font-semibold">Type</th>
                <th className="pb-3 font-semibold">File Size</th>
                <th className="pb-3 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {backupTimeline.map((item, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3.5 text-slate-500 font-medium">{item.timestamp}</td>
                  <td className="py-3.5 font-mono text-[11px] font-semibold text-slate-800 flex items-center gap-1.5">
                    <Database className="w-3.5 h-3.5 text-slate-400" />
                    {item.name}
                  </td>
                  <td className="py-3.5 text-slate-600 font-medium">{item.type}</td>
                  <td className="py-3.5 text-slate-500 font-medium">{item.size}</td>
                  <td className="py-3.5 text-right">
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/60 shadow-2xs">
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
