import React, { useState } from 'react';
import {
  Plus,
  Maximize2,
  ChevronDown,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Play,
  Check,
  Zap,
  SlidersHorizontal,
} from 'lucide-react';

interface WorkflowNode {
  id: string;
  name: string;
  type: string;
  subtext: string;
  iconName: 'trigger' | 'validation' | 'processing' | 'approval' | 'deploy';
  status: 'active' | 'completed' | 'pending';
}

export const WorkflowsPage: React.FC = () => {
  const [selectedNodeId, setSelectedNodeId] = useState<string>('trigger');
  const [manualOverrides, setManualOverrides] = useState<boolean>(false);
  const [visualOptions, setVisualOptions] = useState<boolean>(true);
  const [iosActives, setIosActives] = useState<boolean>(true);
  const [opacityParam, setOpacityParam] = useState<number>(75);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [savedNotification, setSavedNotification] = useState<boolean>(false);

  // Nodes defined from Image 4
  const nodes: WorkflowNode[] = [
    { id: 'trigger', name: 'Trigger', subtext: '(Webhook)', type: 'Webhook', iconName: 'trigger', status: 'completed' },
    { id: 'validation', name: 'Validation', subtext: '(Data)', type: 'Data Quality', iconName: 'validation', status: 'completed' },
    { id: 'processing', name: 'Processing', subtext: '(Transform)', type: 'Transform', iconName: 'processing', status: 'active' },
    { id: 'approval', name: 'Approval', subtext: '(Manager)', type: 'RBAC Approval', iconName: 'approval', status: 'pending' },
    { id: 'deploy', name: 'Deploy', subtext: '(Active)', type: 'Auto Deploy', iconName: 'deploy', status: 'pending' },
  ];

  // Pipeline Workflows from Image 4
  const workflows = [
    { name: 'Workflow Name 1', trigger: 'Webhook', lastRun: 'Today, 12:38 PM', status: 'In Progress', statusColor: 'bg-blue-50 text-blue-700 border-blue-200' },
    { name: 'Workflow Name 2', trigger: 'Validation Data', lastRun: 'Today, 12:38 PM', status: 'Approved', statusColor: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { name: 'Workflow Name 3', trigger: 'Validation Data', lastRun: 'Today, 12:38 PM', status: 'Automated', statusColor: 'bg-purple-50 text-purple-700 border-purple-200' },
    { name: 'Workflow Name 4', trigger: 'Processing', lastRun: 'Today, 12:38 PM', status: 'Automated', statusColor: 'bg-purple-50 text-purple-700 border-purple-200' },
    { name: 'Workflow Name 5', trigger: 'Validation Data', lastRun: 'Today, 12:38 PM', status: 'Automated', statusColor: 'bg-purple-50 text-purple-700 border-purple-200' },
  ];

  const handleSave = () => {
    setSavedNotification(true);
    setTimeout(() => setSavedNotification(false), 2500);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-10">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900">
            Workflows
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Quy trình tự động hóa tác vụ kiểm toán, kích hoạt bảo hành và đồng bộ dữ liệu.
          </p>
        </div>
      </div>

      {/* Main Grid: Canvas & Pipeline (Left) + Step Inspector (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Column (3 cols): Canvas + Operations Pipeline */}
        <div className="lg:col-span-3 space-y-6">
          {/* Top: Process Canvas (Exact replica from Image 4) */}
          <div className="apple-card p-6 bg-white overflow-hidden">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Process Canvas
              </h2>

              {/* Action Buttons: + Node, Zoom, Fit, Fullscreen */}
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => alert('Thêm node mới vào quy trình')}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full flex items-center gap-1 transition cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3.5 h-3.5" /> Node
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full flex items-center gap-1 transition cursor-pointer shadow-2xs"
                >
                  Zoom <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full transition cursor-pointer shadow-2xs"
                >
                  Fit
                </button>
                <button
                  type="button"
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-full transition cursor-pointer shadow-2xs"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Visual Flow Node Sequence with Curved SVG Connection lines */}
            <div className="py-8 px-4 overflow-x-auto">
              <div className="min-w-[680px] flex items-center justify-between relative">
                {/* SVG Connecting Curves */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none -z-0" viewBox="0 0 680 100" preserveAspectRatio="none">
                  {/* Curve 1: Node 1 -> Node 2 */}
                  <path d="M 110 50 C 130 50, 140 50, 160 50" stroke="#0071e3" strokeWidth="2.5" strokeDasharray="4 4" fill="none" />
                  {/* Curve 2: Node 2 -> Node 3 */}
                  <path d="M 230 50 C 250 50, 260 50, 280 50" stroke="#0071e3" strokeWidth="2.5" fill="none" />
                  {/* Curve 3: Node 3 -> Node 4 */}
                  <path d="M 350 50 C 370 50, 380 50, 400 50" stroke="#cbd5e1" strokeWidth="2" strokeDasharray="3 3" fill="none" />
                  {/* Curve 4: Node 4 -> Node 5 */}
                  <path d="M 470 50 C 490 50, 500 50, 520 50" stroke="#cbd5e1" strokeWidth="2" fill="none" />
                </svg>

                {/* The 5 Nodes */}
                {nodes.map((n) => {
                  const isSelected = selectedNodeId === n.id;
                  return (
                    <div
                      key={n.id}
                      onClick={() => setSelectedNodeId(n.id)}
                      className={`relative z-10 flex flex-col items-center justify-center p-4 w-28 h-28 rounded-2xl bg-white border cursor-pointer transition-all duration-300 ${
                        isSelected
                          ? 'border-[#0071e3] shadow-[0_8px_24px_rgba(0,113,227,0.18)] scale-105 ring-2 ring-blue-500/20'
                          : 'border-slate-200/90 hover:border-slate-300 shadow-xs hover:shadow-md'
                      }`}
                    >
                      {/* Node Icon */}
                      <div className="w-8 h-8 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-700 mb-2 shadow-2xs">
                        {n.iconName === 'trigger' && <Zap className="w-4 h-4 text-amber-500" />}
                        {n.iconName === 'validation' && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                        {n.iconName === 'processing' && <SlidersHorizontal className="w-4 h-4 text-blue-500" />}
                        {n.iconName === 'approval' && <Clock className="w-4 h-4 text-indigo-500" />}
                        {n.iconName === 'deploy' && <Play className="w-4 h-4 text-purple-500" />}
                      </div>

                      <span className="text-xs font-bold text-slate-900 leading-tight">{n.name}</span>
                      <span className="text-[10px] text-slate-400 font-medium">{n.subtext}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom: Operations Pipeline Table (Image 4 exact replica) */}
          <div className="apple-card p-6 bg-white overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Operations Pipeline
              </h2>

              <div className="flex items-center space-x-2">
                {/* Search Bar */}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search workflows..."
                    className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 hover:bg-slate-100/80 focus:bg-white border border-slate-200 rounded-full outline-none focus:ring-1 focus:ring-blue-500 transition w-44"
                  />
                </div>

                {/* Filters button */}
                <button
                  type="button"
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-full flex items-center gap-1 transition cursor-pointer shadow-2xs"
                >
                  <Filter className="w-3 h-3" /> Filters
                </button>

                {/* + New Workflow Blue Pill Button */}
                <button
                  type="button"
                  onClick={() => alert('Khởi tạo quy trình mới')}
                  className="px-4 py-1.5 bg-[#0071e3] hover:bg-[#0077ed] text-white text-xs font-semibold rounded-full flex items-center gap-1 shadow-sm transition active:scale-95 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Workflow
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider">
                    <th className="pb-3 font-semibold">Workflow Name</th>
                    <th className="pb-3 font-semibold">Trigger</th>
                    <th className="pb-3 font-semibold">Last Run</th>
                    <th className="pb-3 font-semibold text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {workflows.map((wf, idx) => (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 font-semibold text-slate-900">{wf.name}</td>
                      <td className="py-3.5 text-slate-600 font-medium">{wf.trigger}</td>
                      <td className="py-3.5 text-slate-400 font-normal">{wf.lastRun}</td>
                      <td className="py-3.5 text-right">
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border shadow-2xs ${wf.statusColor}`}>
                          {wf.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column (1 col): Step Inspector (Image 4 exact replica) */}
        <div className="apple-card p-6 bg-white space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900 tracking-tight">
              Step Inspector
            </h2>
            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-blue-50 text-blue-700">
              {nodes.find((n) => n.id === selectedNodeId)?.name}
            </span>
          </div>

          {/* Trigger Parameters (Dropdown) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">
              Trigger Parameters
            </label>
            <div className="relative">
              <select className="w-full appearance-none px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer">
                <option>Webhook</option>
                <option>Scheduled Cron (Daily 00:00)</option>
                <option>Database Mutation Hook</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Endpoint (Dropdown) */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700">Endpoint</label>
            <div className="relative">
              <select className="w-full appearance-none px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer">
                <option>/api/v1/events/inbound</option>
                <option>/api/v1/orders/webhook</option>
                <option>/api/v1/warranty/notify</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Input Data with Manual Overrides Switch */}
          <div className="flex items-center justify-between py-2 border-t border-slate-50">
            <div>
              <p className="text-xs font-semibold text-slate-800">Input Data</p>
              <p className="text-[10px] text-slate-400">Manual Overrides</p>
            </div>
            {/* Apple Style Toggle */}
            <button
              type="button"
              onClick={() => setManualOverrides(!manualOverrides)}
              className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                manualOverrides ? 'bg-[#34c759]' : 'bg-slate-300'
              }`}
            >
              <div
                className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                  manualOverrides ? 'translate-x-5' : 'translate-x-0'
                }`}
              ></div>
            </button>
          </div>

          {/* Conditions */}
          <div className="space-y-1.5 py-2 border-t border-slate-50">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">Conditions</span>
              <button
                type="button"
                onClick={() => alert('Chi tiết điều kiện logic')}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Details
              </button>
            </div>
            <div className="relative">
              <select className="w-full appearance-none px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer">
                <option>-- (No condition filter)</option>
                <option>status === "CONFIRMED"</option>
                <option>warranty_days &gt; 0</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Toggle Switches (Visual options, iOS actives) */}
          <div className="space-y-3 py-2 border-t border-slate-50">
            <span className="text-xs font-semibold text-slate-800">Toggle switches</span>

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">Visual options</span>
              <button
                type="button"
                onClick={() => setVisualOptions(!visualOptions)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                  visualOptions ? 'bg-[#34c759]' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                    visualOptions ? 'translate-x-5' : 'translate-x-0'
                  }`}
                ></div>
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-600">iOS actives</span>
              <button
                type="button"
                onClick={() => setIosActives(!iosActives)}
                className={`w-11 h-6 flex items-center rounded-full p-1 cursor-pointer transition-colors duration-300 ${
                  iosActives ? 'bg-[#34c759]' : 'bg-slate-300'
                }`}
              >
                <div
                  className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-300 ${
                    iosActives ? 'translate-x-5' : 'translate-x-0'
                  }`}
                ></div>
              </button>
            </div>
          </div>

          {/* Opacity/Parameters Slider */}
          <div className="space-y-2 py-2 border-t border-slate-50">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">Opacity/Parameters</span>
              <span className="text-slate-400 font-medium">{opacityParam}%</span>
            </div>
            <input
              type="range"
              min="0"
              max="100"
              value={opacityParam}
              onChange={(e) => setOpacityParam(Number(e.target.value))}
              className="w-full accent-[#0071e3] bg-slate-200 h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>

          {/* Save Changes Gradient Button */}
          <div className="pt-3">
            <button
              type="button"
              onClick={handleSave}
              className="w-full py-2.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-slate-900 hover:from-blue-700 hover:to-slate-950 text-white text-xs font-semibold rounded-xl shadow-md shadow-blue-500/10 cursor-pointer transition-all active:scale-98 flex items-center justify-center gap-1.5"
            >
              {savedNotification ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-300" /> Saved Successfully!
                </>
              ) : (
                'Save Changes'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
